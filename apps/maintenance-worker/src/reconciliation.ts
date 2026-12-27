// Bounded, durable reconciliation for pending operations. Production paths
// read authoritative disposition state and pending rows from PostgreSQL via the
// narrow Stage B 009 execute-only functions; no in-memory state is authoritative
// and no disposition state/effective time is fabricated.
import type { KmsOperationType } from "@platform/jcs-vectors/envelope";
import {
  generateUuidV7,
  produceSignedKmsRequest,
  type ProducedKmsRequest
} from "./request-producer.ts";
import type { KmsProviderAdapter } from "@platform/kms-adapter";
import type {
  MaintenanceStatePort,
  PendingOperationRecord
} from "./db-transitions.ts";

export const MAX_RECONCILIATION_ATTEMPTS_ERROR = "MAX_RECONCILIATION_ATTEMPTS_EXCEEDED";

export interface ReconciliationCandidate {
  readonly schoolId: string;
  readonly pepperVersion: number;
  readonly dispositionOperationId: string;
  readonly kmsKeyArn: string;
  readonly dispositionState: string;
  readonly legalHoldCancellationRequired: boolean;
  readonly kmsDeletionEffectiveAt: string | null;
  readonly originalOperationType?: KmsOperationType;
}

// Chooses an operation strictly from authoritative DB disposition state and the
// stored effective time. Returns null when no operation is currently authorized.
export function chooseReconciliationOperation(
  candidate: ReconciliationCandidate,
  nowMs = Date.now()
): KmsOperationType | null {
  if (candidate.dispositionState === "DISPOSITION_ELIGIBLE") {
    return candidate.originalOperationType === "SCHEDULE_KEY_DELETION"
      ? "SCHEDULE_KEY_DELETION"
      : null;
  }
  if (candidate.dispositionState !== "KMS_DELETION_SCHEDULED") return null;
  if (!candidate.kmsDeletionEffectiveAt) return null;
  const effectiveMs = Date.parse(candidate.kmsDeletionEffectiveAt);
  if (!Number.isFinite(effectiveMs)) return null;
  if (nowMs < effectiveMs) {
    return candidate.legalHoldCancellationRequired ? "CANCEL_KEY_DELETION" : null;
  }
  return candidate.legalHoldCancellationRequired
    ? "CANCEL_FAILED_KEY_DESTROYED"
    : "CONFIRM_KEY_DESTROYED";
}

export function computeRetryDelayMs(
  attemptCount: number,
  baseDelayMs: number,
  maxDelayMs: number
): number {
  const safeAttempt = Number.isSafeInteger(attemptCount) && attemptCount >= 1 ? attemptCount : 1;
  const exponent = Math.min(safeAttempt - 1, 30);
  const raw = Math.min(maxDelayMs, baseDelayMs * 2 ** exponent);
  return Math.max(baseDelayMs, raw);
}

export interface ReconciliationAttemptState {
  readonly attemptsByKey: Map<string, number>;
  readonly deadLetter: Array<{ key: string; reason: string }>;
}

export function createReconciliationState(): ReconciliationAttemptState {
  return { attemptsByKey: new Map(), deadLetter: [] };
}

export function reconciliationKey(candidate: ReconciliationCandidate): string {
  return `${candidate.schoolId}:${candidate.pepperVersion}:${candidate.dispositionOperationId}`;
}

export function shouldRetryReconciliation(
  state: ReconciliationAttemptState,
  candidate: ReconciliationCandidate,
  maxAttempts: number
): boolean {
  const attempts = state.attemptsByKey.get(reconciliationKey(candidate)) ?? 0;
  return attempts < maxAttempts;
}

export interface ReconcileCandidateDeps {
  readonly adapter: KmsProviderAdapter;
  readonly signingKeyId: string;
  readonly enqueue: (request: ProducedKmsRequest) => Promise<void>;
  readonly nowMs?: number;
  readonly maxAttempts?: number;
  readonly state?: ReconciliationAttemptState;
}

export type ReconciliationOutcome =
  | { readonly outcome: "NOT_ELIGIBLE" }
  | { readonly outcome: "NOT_CLAIMED" }
  | { readonly outcome: "DEAD_LETTERED"; readonly reason: string }
  | {
      readonly outcome: "ENQUEUED";
      readonly operationType: KmsOperationType;
      readonly request: ProducedKmsRequest;
      readonly attempt: number;
    };

// Pure bounded helper retained for deterministic candidate validation tests.
// Production reconciliation uses reconcileDurablePendingOperation below.
export async function reconcileCandidate(
  candidate: ReconciliationCandidate,
  deps: ReconcileCandidateDeps
): Promise<ReconciliationOutcome> {
  const state = deps.state ?? createReconciliationState();
  const maxAttempts = deps.maxAttempts ?? 5;
  const nowMs = deps.nowMs ?? Date.now();
  const operationType = chooseReconciliationOperation(candidate, nowMs);
  if (!operationType) return { outcome: "NOT_ELIGIBLE" };
  const key = reconciliationKey(candidate);
  const previous = state.attemptsByKey.get(key) ?? 0;
  if (previous >= maxAttempts) {
    const last = state.deadLetter[state.deadLetter.length - 1];
    if (!last || last.key !== key) {
      state.deadLetter.push({ key, reason: MAX_RECONCILIATION_ATTEMPTS_ERROR });
    }
    return { outcome: "DEAD_LETTERED", reason: MAX_RECONCILIATION_ATTEMPTS_ERROR };
  }
  const request = await produceSignedKmsRequest({
    adapter: deps.adapter,
    signingKeyId: deps.signingKeyId,
    operationType,
    schoolId: candidate.schoolId,
    pepperVersion: candidate.pepperVersion,
    kmsKeyArn: candidate.kmsKeyArn,
    dispositionOperationId: candidate.dispositionOperationId,
    nowMs
  });
  await deps.enqueue(request);
  const attempt = previous + 1;
  state.attemptsByKey.set(key, attempt);
  return { outcome: "ENQUEUED", operationType, request, attempt };
}

export interface ReconciliationSweepDeps extends ReconcileCandidateDeps {
  readonly findCandidates: () => Promise<readonly ReconciliationCandidate[]>;
}

export async function runReconciliationSweep(
  deps: ReconciliationSweepDeps
): Promise<ReconciliationOutcome[]> {
  const candidates = await deps.findCandidates();
  const outcomes: ReconciliationOutcome[] = [];
  for (const candidate of candidates) {
    outcomes.push(await reconcileCandidate(candidate, deps));
  }
  return outcomes;
}

export interface DurableReconcileDeps {
  readonly adapter: KmsProviderAdapter;
  readonly signingKeyId: string;
  readonly state: MaintenanceStatePort;
  readonly enqueue: (request: ProducedKmsRequest) => Promise<void>;
  readonly nowMs?: number;
  readonly staleBeforeMs?: number;
}

export async function produceAndClaimRetry(
  record: PendingOperationRecord,
  deps: DurableReconcileDeps
): Promise<ReconciliationOutcome> {
  const nowMs = deps.nowMs ?? Date.now();
  if (record.status !== "RETRY_SCHEDULED" || !record.nextAttemptAt) {
    return { outcome: "NOT_ELIGIBLE" };
  }
  const dueMs = Date.parse(record.nextAttemptAt);
  if (!Number.isFinite(dueMs) || nowMs < dueMs) {
    return { outcome: "NOT_ELIGIBLE" };
  }
  if (record.attemptCount >= record.maxAttempts) {
    await deps.state.completePendingOperation(
      record.requestId,
      "DEAD_LETTERED",
      MAX_RECONCILIATION_ATTEMPTS_ERROR
    );
    return { outcome: "DEAD_LETTERED", reason: MAX_RECONCILIATION_ATTEMPTS_ERROR };
  }
  const newRequestId = generateUuidV7(nowMs);
  const request = await produceSignedKmsRequest({
    adapter: deps.adapter,
    signingKeyId: deps.signingKeyId,
    operationType: record.operationType,
    schoolId: record.schoolId,
    pepperVersion: record.pepperVersion,
    kmsKeyArn: record.kmsKeyArn,
    dispositionOperationId: record.dispositionOperationId,
    nowMs,
    requestId: newRequestId
  });
  const claimed = await deps.state.claimPendingRetry(record.requestId, newRequestId);
  if (!claimed) return { outcome: "NOT_CLAIMED" };
  await deps.enqueue(request);
  return {
    outcome: "ENQUEUED",
    operationType: claimed.operationType,
    request,
    attempt: claimed.attemptCount
  };
}

export async function reconcileDurablePendingOperation(
  record: PendingOperationRecord,
  deps: DurableReconcileDeps
): Promise<ReconciliationOutcome> {
  const nowMs = deps.nowMs ?? Date.now();
  const staleBeforeMs = deps.staleBeforeMs ?? nowMs - 600_000;
  const nowIso = new Date(nowMs).toISOString();
  const staleBeforeIso = new Date(staleBeforeMs).toISOString();

  if (record.reconciliationAttemptCount >= record.maxReconciliationAttempts) {
    await deps.state.completePendingOperation(
      record.requestId,
      "DEAD_LETTERED",
      MAX_RECONCILIATION_ATTEMPTS_ERROR
    );
    return { outcome: "DEAD_LETTERED", reason: MAX_RECONCILIATION_ATTEMPTS_ERROR };
  }

  const disposition = await deps.state.getDispositionState(
    record.schoolId,
    record.pepperVersion
  );
  if (!disposition) {
    await deps.state.completePendingOperation(
      record.requestId,
      "DEAD_LETTERED",
      "AUTHORITATIVE_DISPOSITION_STATE_MISSING"
    );
    return { outcome: "DEAD_LETTERED", reason: "AUTHORITATIVE_DISPOSITION_STATE_MISSING" };
  }
  if (
    (disposition.dispositionOperationId !== null &&
      disposition.dispositionOperationId !== record.dispositionOperationId) ||
    (disposition.kmsKeyArn !== null && disposition.kmsKeyArn !== record.kmsKeyArn)
  ) {
    await deps.state.completePendingOperation(
      record.requestId,
      "DEAD_LETTERED",
      "DISPOSITION_BINDING_MISMATCH"
    );
    return { outcome: "DEAD_LETTERED", reason: "DISPOSITION_BINDING_MISMATCH" };
  }

  const operationType = chooseReconciliationOperation(
    {
      schoolId: record.schoolId,
      pepperVersion: record.pepperVersion,
      dispositionOperationId: record.dispositionOperationId,
      kmsKeyArn: record.kmsKeyArn,
      dispositionState: disposition.dispositionState,
      legalHoldCancellationRequired: disposition.legalHoldCancellationRequired,
      kmsDeletionEffectiveAt: disposition.kmsDeletionEffectiveAt,
      originalOperationType: record.operationType
    },
    nowMs
  );
  if (!operationType) return { outcome: "NOT_ELIGIBLE" };

  const newRequestId = generateUuidV7(nowMs);
  const request = await produceSignedKmsRequest({
    adapter: deps.adapter,
    signingKeyId: deps.signingKeyId,
    operationType,
    schoolId: record.schoolId,
    pepperVersion: record.pepperVersion,
    kmsKeyArn: record.kmsKeyArn,
    dispositionOperationId: record.dispositionOperationId,
    nowMs,
    requestId: newRequestId
  });
  const claimed = await deps.state.claimPendingReconciliation({
    requestId: record.requestId,
    newRequestId,
    operationType,
    now: nowIso,
    staleBefore: staleBeforeIso
  });
  if (!claimed) return { outcome: "NOT_CLAIMED" };
  await deps.enqueue(request);
  return {
    outcome: "ENQUEUED",
    operationType,
    request,
    attempt: claimed.reconciliationAttemptCount
  };
}
