// BullMQ processor for signed maintenance KMS requests.
// Security order: schema/signature/freshness -> atomic replay claim -> KMS op
// -> signed success/failure envelope -> kms-results queue. Malformed/unauthorized
// requests are dead-lettered without KMS calls or signed failure responses.
import type { Job } from "bullmq";
import type { KmsProviderAdapter, KmsAdapterError } from "@platform/kms-adapter";
import type { KmsRequestPayload, KmsFailureErrorCode } from "@platform/jcs-vectors/envelope";
import { verifyKmsRequest } from "./request-verifier.ts";
import type { PublicKeySource } from "./request-verifier.ts";
import { claimRequestReplay, type ReplayRedisClient } from "./replay-cache.ts";
import { signSuccessEvidence, signFailureResponse } from "./envelope-signer.ts";
import type { ObservedKeyState } from "@platform/jcs-vectors/envelope";

const LOCAL_ARN_PATTERN = /^arn:local-kms:local-dev-only:key\/([A-Za-z0-9._:-]{1,128})$/;
const FAILURE_CODES = new Set([
  "KMS_THROTTLED",
  "KMS_KEY_ALREADY_DELETED",
  "KMS_ACCESS_DENIED",
  "KMS_INVALID_REQUEST",
  "KMS_INVALID_KEY_STATE",
  "KMS_KEY_NOT_FOUND",
  "KMS_UNAVAILABLE",
  "KMS_INTERNAL_ERROR"
]);

export interface KmsResultProducer {
  addResult(result: { envelope: string; outcome: "SUCCESS" | "FAILURE"; requestId: string }): Promise<void>;
}

export interface KmsWorkerProcessorDeps {
  readonly adapter: KmsProviderAdapter;
  readonly evidenceSigningKeyId: string;
  readonly requestTtlSeconds: number;
  readonly publicKeys: PublicKeySource;
  readonly replayRedis: ReplayRedisClient;
  readonly results: KmsResultProducer;
  readonly now?: () => number;
  readonly logger?: { info(event: string, fields?: Record<string, unknown>): void; warn(event: string, fields?: Record<string, unknown>): void };
}

export type KmsJobOutcome =
  | { outcome: "DEAD_LETTERED"; reason: string }
  | { outcome: "FAIL_CLOSED_REPLAY"; reason: string }
  | { outcome: "DUPLICATE_REJECTED"; requestId: string }
  | { outcome: "SUCCESS"; requestId: string }
  | { outcome: "FAILURE"; requestId: string; errorCode: KmsFailureErrorCode };

function extractEnvelope(job: Job): unknown {
  const data = job.data as unknown;
  if (typeof data === "string") return data;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const record = data as Record<string, unknown>;
    if (Object.keys(record).length === 1 && typeof record.envelope === "string") return record.envelope;
  }
  return null;
}

function keyIdFromArn(arn: string): string {
  const match = LOCAL_ARN_PATTERN.exec(arn);
  const keyId = match?.[1];
  if (!keyId) throw new Error("Invalid local KMS key ARN");
  return keyId;
}

function toFailureCode(error: unknown): KmsFailureErrorCode {
  const code = (error as Partial<KmsAdapterError> | null)?.code;
  if (typeof code === "string" && FAILURE_CODES.has(code)) return code as KmsFailureErrorCode;
  if (code === "KMS_TRANSPORT_ERROR") return "KMS_UNAVAILABLE";
  if (code === "KMS_RESPONSE_INVALID") return "KMS_INTERNAL_ERROR";
  return "KMS_INTERNAL_ERROR";
}

function assertEvidenceSigningResponse(signed: Awaited<ReturnType<typeof signSuccessEvidence>>, predicate: (p: Record<string, unknown>) => boolean): void {
  if (!predicate(signed.payload as unknown as Record<string, unknown>)) {
    throw new Error("Generated evidence payload failed contract validation");
  }
}

async function executeOperation(args: {
  adapter: KmsProviderAdapter;
  payload: KmsRequestPayload;
  nowIso: string;
}): Promise<{ awsRequestId: string; effectiveAt?: string; observedKeyState?: ObservedKeyState }> {
  const keyId = keyIdFromArn(args.payload.kmsKeyArn);
  switch (args.payload.operationType) {
    case "SCHEDULE_KEY_DELETION": {
      // Omit scheduledAt and client delay override: kms-local uses its own UTC
      // clock and approved default deletion delay (604800s unless configured).
      const result = await args.adapter.scheduleKeyDeletion({ keyId });
      return { awsRequestId: result.awsRequestId, effectiveAt: result.deletionEffectiveAt };
    }
    case "CANCEL_KEY_DELETION": {
      const result = await args.adapter.cancelKeyDeletion({ keyId });
      return { awsRequestId: result.awsRequestId };
    }
    case "CONFIRM_KEY_DESTROYED":
    case "CANCEL_FAILED_KEY_DESTROYED": {
      const result = await args.adapter.describeKey({ keyId });
      if (typeof result.awsRequestId !== "string" || result.awsRequestId.length === 0) {
        // Fail closed: never synthesize provenance fields missing from KMS.
        throw Object.assign(new Error("DescribeKey response missing awsRequestId"), {
          code: "KMS_RESPONSE_INVALID"
        });
      }
      if (result.state !== "DESTROYED") {
        throw Object.assign(new Error("Target key is not yet destroyed"), { code: "KMS_INVALID_KEY_STATE" });
      }
      return { awsRequestId: result.awsRequestId, observedKeyState: "Deleted" as ObservedKeyState };
    }
    default:
      throw new Error("Unsupported operationType");
  }
}

export async function processKmsJob(job: Job, deps: KmsWorkerProcessorDeps): Promise<KmsJobOutcome> {
  const envelope = extractEnvelope(job);
  if (typeof envelope !== "string") {
    return { outcome: "DEAD_LETTERED", reason: "INVALID_JOB_PAYLOAD" };
  }
  let verified;
  try {
    verified = await verifyKmsRequest({
      envelope,
      publicKeys: deps.publicKeys,
      nowMs: deps.now?.() ?? Date.now()
    });
  } catch {
    return { outcome: "DEAD_LETTERED", reason: "REQUEST_VERIFICATION_FAILED" };
  }

  let claim;
  try {
    claim = await claimRequestReplay(deps.replayRedis, verified.payload.requestId, deps.requestTtlSeconds);
  } catch {
    deps.logger?.warn("kms_replay_claim_failed_closed", { requestId: verified.payload.requestId, operationType: verified.payload.operationType });
    return { outcome: "FAIL_CLOSED_REPLAY", reason: "REDIS_REPLAY_CLAIM_UNAVAILABLE" };
  }
  if (!claim.claimed) {
    return { outcome: "DUPLICATE_REJECTED", requestId: verified.payload.requestId };
  }

  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  let signedResult:
    | { outcome: "SUCCESS"; envelope: string; requestId: string }
    | { outcome: "FAILURE"; envelope: string; requestId: string; errorCode: KmsFailureErrorCode; retryable: boolean };

  try {
    const result = await executeOperation({ adapter: deps.adapter, payload: verified.payload, nowIso });
    const signed = await signSuccessEvidence({
      adapter: deps.adapter,
      evidenceSigningKeyId: deps.evidenceSigningKeyId,
      input: {
        requestId: verified.payload.requestId,
        dispositionOperationId: verified.payload.dispositionOperationId,
        operationType: verified.payload.operationType,
        schoolId: verified.payload.schoolId,
        pepperVersion: verified.payload.pepperVersion,
        kmsKeyArn: verified.payload.kmsKeyArn,
        awsRequestId: result.awsRequestId,
        issuedAt: nowIso,
        ...(result.effectiveAt ? { effectiveAt: result.effectiveAt } : {}),
        ...(result.observedKeyState ? { observedKeyState: result.observedKeyState } : {})
      }
    });
    assertEvidenceSigningResponse(
      signed,
      (p) => p.responseStatus === "SUCCEEDED" && !("errorCode" in p) && !("retryable" in p)
    );
    signedResult = {
      outcome: "SUCCESS",
      envelope: signed.envelope,
      requestId: verified.payload.requestId
    };
  } catch (error) {
    const errorCode = toFailureCode(error);
    const retryable = errorCode === "KMS_THROTTLED" || errorCode === "KMS_UNAVAILABLE";
    const signedFailure = await signFailureResponse({
      adapter: deps.adapter,
      evidenceSigningKeyId: deps.evidenceSigningKeyId,
      input: {
        requestId: verified.payload.requestId,
        dispositionOperationId: verified.payload.dispositionOperationId,
        operationType: verified.payload.operationType,
        errorCode,
        retryable,
        issuedAt: nowIso
      }
    });
    signedResult = {
      outcome: "FAILURE",
      envelope: signedFailure.envelope,
      requestId: verified.payload.requestId,
      errorCode,
      retryable
    };
  }

  // Result delivery failures must surface as job failures, never be
  // misclassified as KMS operation failures or trigger a signed failure envelope.
  await deps.results.addResult({
    envelope: signedResult.envelope,
    outcome: signedResult.outcome,
    requestId: signedResult.requestId
  });

  if (signedResult.outcome === "SUCCESS") {
    deps.logger?.info("kms_request_succeeded", {
      requestId: verified.payload.requestId,
      operationType: verified.payload.operationType,
      keyId: keyIdFromArn(verified.payload.kmsKeyArn)
    });
    return { outcome: "SUCCESS", requestId: verified.payload.requestId };
  }

  deps.logger?.warn("kms_request_failed", {
    requestId: verified.payload.requestId,
    operationType: verified.payload.operationType,
    errorCode: signedResult.errorCode,
    retryable: signedResult.retryable
  });
  return {
    outcome: "FAILURE",
    requestId: verified.payload.requestId,
    errorCode: signedResult.errorCode
  };
}
