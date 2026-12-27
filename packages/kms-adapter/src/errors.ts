// Stable error-code mapping and retryability classification.
// Distinguishes worker-facing failure responses from PostgreSQL evidence types.

export type KmsErrorCode =
  | "KMS_ACCESS_DENIED"
  | "KMS_INVALID_REQUEST"
  | "KMS_KEY_NOT_FOUND"
  | "KMS_INVALID_KEY_STATE"
  | "KMS_KEY_ALREADY_DELETED"
  | "KMS_THROTTLED"
  | "KMS_UNAVAILABLE"
  | "KMS_INTERNAL_ERROR"
  | "KMS_TRANSPORT_ERROR"
  | "KMS_RESPONSE_INVALID";

export interface KmsErrorDefinition {
  readonly httpStatus: number;
  readonly retryable: boolean;
}

export const KMS_ERROR_DEFINITIONS: Readonly<Record<KmsErrorCode, KmsErrorDefinition>> = Object.freeze({
  KMS_ACCESS_DENIED: { httpStatus: 401, retryable: false },
  KMS_INVALID_REQUEST: { httpStatus: 400, retryable: false },
  KMS_KEY_NOT_FOUND: { httpStatus: 404, retryable: false },
  KMS_INVALID_KEY_STATE: { httpStatus: 409, retryable: false },
  KMS_KEY_ALREADY_DELETED: { httpStatus: 410, retryable: false },
  KMS_THROTTLED: { httpStatus: 429, retryable: true },
  KMS_UNAVAILABLE: { httpStatus: 503, retryable: true },
  KMS_INTERNAL_ERROR: { httpStatus: 500, retryable: false },
  KMS_TRANSPORT_ERROR: { httpStatus: 503, retryable: true },
  KMS_RESPONSE_INVALID: { httpStatus: 502, retryable: false }
});

export class KmsAdapterError extends Error {
  readonly code: KmsErrorCode;
  readonly retryable: boolean;
  readonly httpStatus: number | undefined;
  readonly requestId: string | undefined;

  constructor(code: KmsErrorCode, message: string, options: { retryable?: boolean; httpStatus?: number; requestId?: string } = {}) {
    super(message);
    this.name = "KmsAdapterError";
    this.code = code;
    const def = KMS_ERROR_DEFINITIONS[code];
    this.retryable = options.retryable ?? def.retryable;
    this.httpStatus = options.httpStatus ?? def.httpStatus;
    this.requestId = options.requestId;
  }
}

export interface DbVerifiableSuccessEvidence {
  readonly kind: "POSTGRESQL_SUCCESS_EVIDENCE";
  readonly envelope: string;
  readonly requestId: string;
  readonly responseStatus: "SUCCEEDED";
}

export interface WorkerFailureResponse {
  readonly kind: "WORKER_FAILURE_RESPONSE";
  readonly envelope: string;
  readonly requestId: string;
  readonly responseStatus: "FAILED";
  readonly errorCode: KmsErrorCode;
  readonly retryable: boolean;
}

export function isRetryableCode(code: KmsErrorCode): boolean {
  return (KMS_ERROR_DEFINITIONS as Record<string, KmsErrorDefinition>)[code]?.retryable ?? false;
}

export function asAdapterError(error: unknown): KmsAdapterError {
  if (error instanceof KmsAdapterError) return error;
  return new KmsAdapterError("KMS_TRANSPORT_ERROR", "KMS transport operation failed", { retryable: true });
}
