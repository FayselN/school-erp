// Calls updated 6-argument internal_maintenance.* transition functions with
// requestId-bound PostgreSQL-verifiable success evidence only. Failure
// envelopes are rejected before any query is issued; no direct table writes.
// Durable pending/retry/reconciliation state is accessed exclusively through
// the narrow execute-only SECURITY DEFINER functions from Stage B 009.
import pg from "pg";
import type { Pool as PgPool, PoolClient, QueryResultRow } from "pg";
import type { VerifiedDbEvidence } from "./response-verifier.ts";
import type { KmsOperationType } from "@platform/jcs-vectors/envelope";

const { Pool } = pg;

export const MAINTENANCE_DB_SESSION_LOGIN = "svc_maintenance_login";
export const MAINTENANCE_DB_EXEC_ROLE = "app_maintenance";

export type PendingOperationStatus =
  | "PENDING"
  | "RETRY_SCHEDULED"
  | "RECONCILIATION_PENDING"
  | "COMPLETED"
  | "DEAD_LETTERED";

const PENDING_STATUSES: readonly PendingOperationStatus[] = Object.freeze([
  "PENDING",
  "RETRY_SCHEDULED",
  "RECONCILIATION_PENDING",
  "COMPLETED",
  "DEAD_LETTERED"
]);
const OPERATION_TYPES: readonly KmsOperationType[] = Object.freeze([
  "SCHEDULE_KEY_DELETION",
  "CANCEL_KEY_DELETION",
  "CONFIRM_KEY_DESTROYED",
  "CANCEL_FAILED_KEY_DESTROYED"
]);

const TRANSITION_SQL: Readonly<Record<KmsOperationType, string>> = Object.freeze({
  SCHEDULE_KEY_DELETION:
    "SELECT internal_maintenance.record_kms_deletion_scheduled($1::uuid, $2::smallint, $3::uuid, $4::uuid, $5::text, $6::text)",
  CANCEL_KEY_DELETION:
    "SELECT internal_maintenance.cancel_kms_deletion_for_legal_hold($1::uuid, $2::smallint, $3::uuid, $4::uuid, $5::text, $6::text) AS result",
  CONFIRM_KEY_DESTROYED:
    "SELECT internal_maintenance.confirm_kms_key_destroyed($1::uuid, $2::smallint, $3::uuid, $4::uuid, $5::text, $6::text)",
  CANCEL_FAILED_KEY_DESTROYED:
    "SELECT internal_maintenance.record_kms_cancellation_failed_key_destroyed($1::uuid, $2::smallint, $3::uuid, $4::uuid, $5::text, $6::text)"
});

const STATE_SQL = Object.freeze({
  recordPending:
    "SELECT internal_maintenance.record_kms_pending_operation($1::uuid, $2::smallint, $3::uuid, $4::uuid, $5::text, $6::text, $7::integer, $8::integer)",
  getPending:
    "SELECT * FROM internal_maintenance.get_kms_pending_operation($1::uuid)",
  recordRetryableFailure:
    "SELECT status, attempt_count, max_attempts, next_attempt_at FROM internal_maintenance.record_kms_retryable_failure($1::uuid, $2::text, $3::timestamptz)",
  markReconciliationPending:
    "SELECT internal_maintenance.mark_kms_reconciliation_pending($1::uuid, $2::text)",
  completePending:
    "SELECT internal_maintenance.complete_kms_pending_operation($1::uuid, $2::text, $3::text)",
  listDue:
    "SELECT * FROM internal_maintenance.list_due_kms_pending_operations($1::timestamptz, $2::timestamptz, $3::integer)",
  claimRetry:
    "SELECT * FROM internal_maintenance.claim_kms_pending_retry($1::uuid, $2::uuid)",
  claimReconciliation:
    "SELECT * FROM internal_maintenance.claim_kms_pending_reconciliation($1::uuid, $2::uuid, $3::text, $4::timestamptz, $5::timestamptz)",
  getDispositionState:
    "SELECT * FROM internal_maintenance.get_kms_disposition_state($1::uuid, $2::smallint)"
});

export class KmsEvidenceRejectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KmsEvidenceRejectionError";
  }
}

export class MaintenanceDbRoleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MaintenanceDbRoleError";
  }
}

export interface QueryableClient {
  query(
    text: string,
    params?: readonly unknown[]
  ): Promise<{ rows: QueryResultRow[] }>;
}

export interface PoolLike {
  connect(): Promise<QueryableClient & { release(): void }>;
}

export function assertDbVerifiableEvidence(evidence: unknown): VerifiedDbEvidence {
  if (!evidence || typeof evidence !== "object") {
    throw new KmsEvidenceRejectionError("Missing PostgreSQL-verifiable evidence");
  }
  const candidate = evidence as Record<string, unknown>;
  if (candidate.kind !== "POSTGRESQL_SUCCESS_EVIDENCE") {
    throw new KmsEvidenceRejectionError(
      "Only POSTGRESQL_SUCCESS_EVIDENCE may be passed to database transition functions"
    );
  }
  if (candidate.responseStatus !== "SUCCEEDED") {
    throw new KmsEvidenceRejectionError("Failure responses are never valid PostgreSQL evidence");
  }
  if ("errorCode" in candidate || "retryable" in candidate) {
    throw new KmsEvidenceRejectionError("Failure metadata cannot be passed to PostgreSQL");
  }
  const payload = candidate.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new KmsEvidenceRejectionError("Missing verified evidence payload");
  }
  const p = payload as Record<string, unknown>;
  if (p.responseStatus !== "SUCCEEDED") {
    throw new KmsEvidenceRejectionError("Evidence payload responseStatus must be SUCCEEDED");
  }
  if ("errorCode" in p || "retryable" in p) {
    throw new KmsEvidenceRejectionError("Evidence payload contains forbidden failure metadata");
  }
  if (typeof candidate.envelope !== "string" || !candidate.envelope.startsWith("v2.")) {
    throw new KmsEvidenceRejectionError("Evidence envelope must be a v2 signed envelope");
  }
  if (typeof candidate.requestId !== "string" || candidate.requestId !== p.requestId) {
    throw new KmsEvidenceRejectionError("Evidence requestId mismatch");
  }
  return evidence as VerifiedDbEvidence;
}

export function createMaintenanceDbPool(dbUrl: string): PgPool {
  return new Pool({
    connectionString: dbUrl,
    max: 4,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    application_name: "maintenance-worker"
  });
}

export async function assertMaintenanceDbRole(client: QueryableClient): Promise<void> {
  const result = await client.query(
    "SELECT session_user::text AS session_user, current_user::text AS current_user"
  );
  const row = result.rows[0] as { session_user?: unknown; current_user?: unknown } | undefined;
  if (row?.session_user !== MAINTENANCE_DB_SESSION_LOGIN) {
    throw new MaintenanceDbRoleError("maintenance-worker must connect as svc_maintenance_login");
  }
  if (row?.current_user !== MAINTENANCE_DB_EXEC_ROLE) {
    throw new MaintenanceDbRoleError("maintenance-worker must execute as app_maintenance role");
  }
}

export async function withMaintenanceClient<T>(
  pool: PoolLike,
  operation: (client: QueryableClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE app_maintenance");
    await assertMaintenanceDbRole(client);
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve original error.
    }
    throw error;
  } finally {
    client.release();
  }
}

export interface TransitionResult {
  readonly outcome: "APPLIED" | "CANCELLED" | "ALREADY_CANCELLED";
  readonly rowCount: number;
}

export interface TransitionOptions {
  readonly completePendingRequestId?: string;
}

export async function executeKmsTransitionWithClient(
  client: QueryableClient,
  operationType: KmsOperationType,
  evidenceInput: unknown,
  options: TransitionOptions = {}
): Promise<TransitionResult> {
  const evidence = assertDbVerifiableEvidence(evidenceInput);
  const sql = TRANSITION_SQL[operationType];
  if (!sql) {
    throw new KmsEvidenceRejectionError(`Unsupported transition operationType: ${operationType}`);
  }
  const { payload } = evidence;
  if (payload.operationType !== operationType) {
    throw new KmsEvidenceRejectionError("Evidence operationType mismatch");
  }
  const result = await client.query(sql, [
    payload.schoolId,
    payload.pepperVersion,
    payload.dispositionOperationId,
    payload.requestId,
    payload.kmsKeyArn,
    evidence.envelope
  ]);
  let transition: TransitionResult;
  if (operationType === "CANCEL_KEY_DELETION") {
    const first = result.rows[0] as { result?: unknown } | undefined;
    if (first?.result === "ALREADY_CANCELLED") {
      transition = { outcome: "ALREADY_CANCELLED", rowCount: result.rows.length };
    } else if (first?.result === "CANCELLED") {
      transition = { outcome: "CANCELLED", rowCount: result.rows.length };
    } else {
      throw new Error("Unexpected cancel_kms_deletion_for_legal_hold return value");
    }
  } else {
    transition = { outcome: "APPLIED", rowCount: result.rows.length };
  }
  if (options.completePendingRequestId !== undefined) {
    await client.query(STATE_SQL.completePending, [
      options.completePendingRequestId,
      "COMPLETED",
      null
    ]);
  }
  return transition;
}

export async function callKmsTransition(
  pool: PoolLike,
  operationType: KmsOperationType,
  evidence: VerifiedDbEvidence,
  options: TransitionOptions = {}
): Promise<TransitionResult> {
  assertDbVerifiableEvidence(evidence);
  if (evidence.payload.operationType !== operationType) {
    throw new KmsEvidenceRejectionError("Evidence operationType does not match transition");
  }
  return withMaintenanceClient(pool, (client) =>
    executeKmsTransitionWithClient(client, operationType, evidence, options)
  );
}

// Applies a verified PostgreSQL success evidence transition and marks the
// matching durable pending row COMPLETED atomically in one transaction.
export async function applyKmsTransitionAndCompletePending(
  pool: PoolLike,
  operationType: KmsOperationType,
  evidenceInput: unknown
): Promise<TransitionResult> {
  const evidence = assertDbVerifiableEvidence(evidenceInput);
  if (evidence.payload.operationType !== operationType) {
    throw new KmsEvidenceRejectionError("Evidence operationType does not match transition");
  }
  return withMaintenanceClient(pool, (client) =>
    executeKmsTransitionWithClient(client, operationType, evidence, {
      completePendingRequestId: evidence.requestId
    })
  );
}

export interface PendingOperationRecord {
  readonly requestId: string;
  readonly schoolId: string;
  readonly pepperVersion: number;
  readonly dispositionOperationId: string;
  readonly operationType: KmsOperationType;
  readonly kmsKeyArn: string;
  readonly status: PendingOperationStatus;
  readonly attemptCount: number;
  readonly maxAttempts: number;
  readonly reconciliationAttemptCount: number;
  readonly maxReconciliationAttempts: number;
  readonly nextAttemptAt: string | null;
  readonly lastErrorCode: string | null;
  readonly requestedAt: string;
}

export interface DuePendingOperationRecord extends PendingOperationRecord {
  readonly dueReason: "RETRY_DUE" | "RECONCILIATION_PENDING" | "REQUEST_TIMEOUT";
}

export interface RetryableFailureRecord {
  readonly status: "RETRY_SCHEDULED" | "DEAD_LETTERED";
  readonly attemptCount: number;
  readonly maxAttempts: number;
  readonly nextAttemptAt: string | null;
}

export interface KmsDispositionState {
  readonly dispositionState: string;
  readonly legalHoldCancellationRequired: boolean;
  readonly kmsDeletionEffectiveAt: string | null;
  readonly dispositionOperationId: string | null;
  readonly kmsKeyArn: string | null;
}

function requireString(row: QueryResultRow, key: string): string {
  const value = row[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Maintenance state row missing ${key}`);
  }
  return value;
}

function requireNullableString(row: QueryResultRow, key: string): string | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new Error(`Maintenance state row invalid ${key}`);
  return value;
}

function requireInteger(row: QueryResultRow, key: string): number {
  const value = row[key];
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new Error(`Maintenance state row invalid ${key}`);
  }
  return value;
}

function mapTimestamp(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.length > 0) return value;
  throw new Error("Maintenance state row invalid timestamp");
}

function mapNullableTimestamp(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return mapTimestamp(value);
}

function mapPendingRow(row: QueryResultRow): PendingOperationRecord {
  const operationType = requireString(row, "operation_type");
  if (!OPERATION_TYPES.includes(operationType as KmsOperationType)) {
    throw new Error("Maintenance state row invalid operation_type");
  }
  const status = requireString(row, "status");
  if (!PENDING_STATUSES.includes(status as PendingOperationStatus)) {
    throw new Error("Maintenance state row invalid status");
  }
  return {
    requestId: requireString(row, "request_id"),
    schoolId: requireString(row, "school_id"),
    pepperVersion: requireInteger(row, "pepper_version"),
    dispositionOperationId: requireString(row, "disposition_operation_id"),
    operationType: operationType as KmsOperationType,
    kmsKeyArn: requireString(row, "kms_key_arn"),
    status: status as PendingOperationStatus,
    attemptCount: requireInteger(row, "attempt_count"),
    maxAttempts: requireInteger(row, "max_attempts"),
    reconciliationAttemptCount: requireInteger(row, "reconciliation_attempt_count"),
    maxReconciliationAttempts: requireInteger(row, "max_reconciliation_attempts"),
    nextAttemptAt: mapNullableTimestamp(row.next_attempt_at),
    lastErrorCode: requireNullableString(row, "last_error_code"),
    requestedAt: mapTimestamp(row.requested_at)
  };
}

export interface MaintenanceStatePort {
  recordPendingOperation(args: {
    schoolId: string;
    pepperVersion: number;
    dispositionOperationId: string;
    requestId: string;
    operationType: KmsOperationType;
    kmsKeyArn: string;
    maxAttempts: number;
    maxReconciliationAttempts: number;
  }): Promise<void>;
  getPendingOperation(requestId: string): Promise<PendingOperationRecord | null>;
  recordRetryableFailure(
    requestId: string,
    errorCode: string,
    nextAttemptAt: string
  ): Promise<RetryableFailureRecord>;
  markReconciliationPending(requestId: string, errorCode: string): Promise<void>;
  completePendingOperation(
    requestId: string,
    finalStatus: "COMPLETED" | "DEAD_LETTERED",
    errorCode: string | null
  ): Promise<void>;
  listDuePendingOperations(
    now: string,
    staleBefore: string,
    limit: number
  ): Promise<readonly DuePendingOperationRecord[]>;
  claimPendingRetry(
    requestId: string,
    newRequestId: string
  ): Promise<PendingOperationRecord | null>;
  claimPendingReconciliation(args: {
    requestId: string;
    newRequestId: string;
    operationType: KmsOperationType;
    now: string;
    staleBefore: string;
  }): Promise<PendingOperationRecord | null>;
  getDispositionState(
    schoolId: string,
    pepperVersion: number
  ): Promise<KmsDispositionState | null>;
}

export class PostgresMaintenanceState implements MaintenanceStatePort {
  readonly #pool: PoolLike;

  constructor(pool: PoolLike) {
    this.#pool = pool;
  }

  async recordPendingOperation(args: {
    schoolId: string;
    pepperVersion: number;
    dispositionOperationId: string;
    requestId: string;
    operationType: KmsOperationType;
    kmsKeyArn: string;
    maxAttempts: number;
    maxReconciliationAttempts: number;
  }): Promise<void> {
    await withMaintenanceClient(this.#pool, async (client) => {
      await client.query(STATE_SQL.recordPending, [
        args.schoolId,
        args.pepperVersion,
        args.dispositionOperationId,
        args.requestId,
        args.operationType,
        args.kmsKeyArn,
        args.maxAttempts,
        args.maxReconciliationAttempts
      ]);
    });
  }

  async getPendingOperation(requestId: string): Promise<PendingOperationRecord | null> {
    return withMaintenanceClient(this.#pool, async (client) => {
      const result = await client.query(STATE_SQL.getPending, [requestId]);
      const row = result.rows[0];
      return row ? mapPendingRow(row) : null;
    });
  }

  async recordRetryableFailure(
    requestId: string,
    errorCode: string,
    nextAttemptAt: string
  ): Promise<RetryableFailureRecord> {
    return withMaintenanceClient(this.#pool, async (client) => {
      const result = await client.query(STATE_SQL.recordRetryableFailure, [
        requestId,
        errorCode,
        nextAttemptAt
      ]);
      const row = result.rows[0];
      if (!row) throw new Error("record_kms_retryable_failure returned no row");
      const status = requireString(row, "status");
      if (status !== "RETRY_SCHEDULED" && status !== "DEAD_LETTERED") {
        throw new Error("Invalid retryable failure status");
      }
      return {
        status,
        attemptCount: requireInteger(row, "attempt_count"),
        maxAttempts: requireInteger(row, "max_attempts"),
        nextAttemptAt: mapNullableTimestamp(row.next_attempt_at)
      };
    });
  }

  async markReconciliationPending(requestId: string, errorCode: string): Promise<void> {
    await withMaintenanceClient(this.#pool, async (client) => {
      await client.query(STATE_SQL.markReconciliationPending, [requestId, errorCode]);
    });
  }

  async completePendingOperation(
    requestId: string,
    finalStatus: "COMPLETED" | "DEAD_LETTERED",
    errorCode: string | null
  ): Promise<void> {
    await withMaintenanceClient(this.#pool, async (client) => {
      await client.query(STATE_SQL.completePending, [requestId, finalStatus, errorCode]);
    });
  }

  async listDuePendingOperations(
    now: string,
    staleBefore: string,
    limit: number
  ): Promise<readonly DuePendingOperationRecord[]> {
    return withMaintenanceClient(this.#pool, async (client) => {
      const result = await client.query(STATE_SQL.listDue, [now, staleBefore, limit]);
      return result.rows.map((row) => {
        const pending = mapPendingRow(row);
        const dueReason = requireString(row, "due_reason");
        if (
          dueReason !== "RETRY_DUE" &&
          dueReason !== "RECONCILIATION_PENDING" &&
          dueReason !== "REQUEST_TIMEOUT"
        ) {
          throw new Error("Maintenance state row invalid due_reason");
        }
        return { ...pending, dueReason };
      });
    });
  }

  async claimPendingRetry(
    requestId: string,
    newRequestId: string
  ): Promise<PendingOperationRecord | null> {
    return withMaintenanceClient(this.#pool, async (client) => {
      const result = await client.query(STATE_SQL.claimRetry, [requestId, newRequestId]);
      const row = result.rows[0];
      return row ? mapPendingRow(row) : null;
    });
  }

  async claimPendingReconciliation(args: {
    requestId: string;
    newRequestId: string;
    operationType: KmsOperationType;
    now: string;
    staleBefore: string;
  }): Promise<PendingOperationRecord | null> {
    return withMaintenanceClient(this.#pool, async (client) => {
      const result = await client.query(STATE_SQL.claimReconciliation, [
        args.requestId,
        args.newRequestId,
        args.operationType,
        args.now,
        args.staleBefore
      ]);
      const row = result.rows[0];
      return row ? mapPendingRow(row) : null;
    });
  }

  async getDispositionState(
    schoolId: string,
    pepperVersion: number
  ): Promise<KmsDispositionState | null> {
    return withMaintenanceClient(this.#pool, async (client) => {
      const result = await client.query(STATE_SQL.getDispositionState, [
        schoolId,
        pepperVersion
      ]);
      const row = result.rows[0];
      if (!row) return null;
      const effective = row.kms_deletion_effective_at;
      return {
        dispositionState: requireString(row, "disposition_state"),
        legalHoldCancellationRequired: row.legal_hold_cancellation_required === true,
        kmsDeletionEffectiveAt: mapNullableTimestamp(effective),
        dispositionOperationId: requireNullableString(row, "disposition_operation_id"),
        kmsKeyArn: requireNullableString(row, "kms_key_arn")
      };
    });
  }
}

export type { PoolClient };
