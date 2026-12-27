// Stable local KMS error envelope and mapping (proposal §9.1).
// Never include stack traces, tokens, key material, or full request payloads.

export const ERROR_DEFINITIONS = Object.freeze({
  KMS_ACCESS_DENIED: Object.freeze({ status: 401, retryable: false }),
  KMS_INVALID_REQUEST: Object.freeze({ status: 400, retryable: false }),
  KMS_KEY_NOT_FOUND: Object.freeze({ status: 404, retryable: false }),
  KMS_INVALID_KEY_STATE: Object.freeze({ status: 409, retryable: false }),
  KMS_KEY_ALREADY_DELETED: Object.freeze({ status: 410, retryable: false }),
  KMS_THROTTLED: Object.freeze({ status: 429, retryable: true }),
  KMS_UNAVAILABLE: Object.freeze({ status: 503, retryable: true }),
  KMS_INTERNAL_ERROR: Object.freeze({ status: 500, retryable: false })
});

export class KmsError extends Error {
  constructor(errorCode, message, options = {}) {
    super(message);
    this.name = "KmsError";
    this.errorCode = errorCode;
    const def = ERROR_DEFINITIONS[errorCode] ?? ERROR_DEFINITIONS.KMS_INTERNAL_ERROR;
    this.httpStatus = options.httpStatus ?? def.status;
    this.retryable = options.retryable ?? def.retryable;
    this.requestId = options.requestId;
  }
}

export function errorEnvelope(error, requestId) {
  const kmsError = error instanceof KmsError
    ? error
    : new KmsError("KMS_INTERNAL_ERROR", "Unexpected internal KMS error");
  const envelope = {
    errorCode: kmsError.errorCode,
    message: kmsError.message,
    retryable: kmsError.retryable
  };
  if (requestId || kmsError.requestId) envelope.requestId = requestId || kmsError.requestId;
  return envelope;
}

export function invalidRequest(message) {
  return new KmsError("KMS_INVALID_REQUEST", message);
}

export function accessDenied(message = "KMS access denied", status = 403) {
  return new KmsError("KMS_ACCESS_DENIED", message, { httpStatus: status });
}

export function keyNotFound() {
  return new KmsError("KMS_KEY_NOT_FOUND", "KMS key not found");
}

export function invalidKeyState(message = "Invalid KMS key state transition") {
  return new KmsError("KMS_INVALID_KEY_STATE", message);
}

export function keyAlreadyDeleted() {
  return new KmsError("KMS_KEY_ALREADY_DELETED", "KMS key has already been destroyed");
}

export function throttled() {
  return new KmsError("KMS_THROTTLED", "Simulated local KMS throttling");
}

export function unavailable() {
  return new KmsError("KMS_UNAVAILABLE", "Simulated local KMS unavailability");
}
