// Strict provider-neutral KMS adapter contracts (CR-KMS-001/004/005/006).
// The local-only GetPublicKey helper is explicitly not a production provider op.

export type KmsKeyState = "ENABLED" | "PENDING_DELETION" | "DESTROYED";
export type KeyPurpose =
  | "maintenance-request-signing"
  | "kms-evidence-signing"
  | "tenant-closure-target";

export interface KmsErrorCodeMap {
  readonly KMS_ACCESS_DENIED: true;
}

export interface SignRequest {
  readonly keyId: string;
  readonly messageBase64: string;
  readonly messageType: "RAW";
}

export interface SignResult {
  readonly keyId: string;
  readonly keyArn: string;
  readonly kid: string;
  readonly algorithm: "Ed25519";
  readonly signatureBase64: string;
  readonly signedAt: string;
  readonly awsRequestId?: string;
}

export interface DescribeKeyRequest {
  readonly keyId: string;
}

export interface DescribeKeyResult {
  readonly keyId: string;
  readonly keyArn: string;
  readonly kid: string;
  readonly keyPurpose: KeyPurpose;
  readonly algorithm: "Ed25519";
  readonly state: KmsKeyState;
  readonly keyUsage: "SIGN_VERIFY" | "SIMULATED_LIFECYCLE_ONLY";
  readonly createdAt: string;
  readonly deletionScheduledAt: string | null;
  readonly deletionEffectiveAt: string | null;
  readonly awsRequestId?: string;
}

export interface ScheduleKeyDeletionRequest {
  readonly keyId: string;
  // Deletion timing is server-authoritative; client scheduledAt is not part of
  // the approved contract and is rejected by kms-local.
  readonly deletionDelaySeconds?: number;
}

export interface ScheduleKeyDeletionResult {
  readonly keyId: string;
  readonly keyArn: string;
  readonly state: "PENDING_DELETION";
  readonly deletionScheduledAt: string;
  readonly deletionEffectiveAt: string;
  readonly awsRequestId: string;
}

export interface CancelKeyDeletionRequest {
  readonly keyId: string;
  readonly cancelledAt?: string;
}

export interface CancelKeyDeletionResult {
  readonly keyId: string;
  readonly keyArn: string;
  readonly state: "ENABLED";
  readonly deletionScheduledAt: null;
  readonly deletionEffectiveAt: null;
  readonly awsRequestId: string;
}

/** Local-dev-only helper (CR-KMS-004 Option F1). Never part of production provider ops. */
export interface GetPublicKeyRequest {
  readonly keyId: string;
}

export interface GetPublicKeyResult {
  readonly keyId: string;
  readonly kid: string;
  readonly algorithm: "Ed25519";
  readonly publicKeyBase64: string;
  readonly publicKeyPem: string;
  readonly state: KmsKeyState;
}

export interface KmsProviderAdapter {
  sign(request: SignRequest): Promise<SignResult>;
  describeKey(request: DescribeKeyRequest): Promise<DescribeKeyResult>;
  scheduleKeyDeletion(request: ScheduleKeyDeletionRequest): Promise<ScheduleKeyDeletionResult>;
  cancelKeyDeletion(request: CancelKeyDeletionRequest): Promise<CancelKeyDeletionResult>;
}

export interface LocalKmsDevAdapter extends KmsProviderAdapter {
  /** Local-dev-only authenticated public-key bootstrap; never production. */
  getPublicKey(request: GetPublicKeyRequest): Promise<GetPublicKeyResult>;
}

export interface LocalHttpAdapterOptions {
  readonly baseUrl: string;
  readonly bearerToken?: string;
  readonly bearerTokenFile?: string;
  readonly timeoutMs?: number;
  readonly maxResponseBytes?: number;
}

export interface KmsTransportErrorOptions {
  readonly retryable?: boolean;
  readonly httpStatus?: number;
  readonly requestId?: string;
}

export type FailureEnvelopeField = "requestId" | "errorCode" | "retryable";
export type DbEvidenceField = "schoolId" | "pepperVersion" | "kmsKeyArn" | "awsRequestId";
