// Bearer authentication + strict per-workload authorization matrix (CR-KMS-004 F1).
import crypto from "node:crypto";
import { KmsError } from "./errors.mjs";

const WORKLOADS = Object.freeze({
  "maintenance-worker": Object.freeze({
    operations: Object.freeze(["Sign", "GetPublicKey"]),
    signPurposes: Object.freeze(["maintenance-request-signing"]),
    publicKeyPurposes: Object.freeze(["kms-evidence-signing"]),
    describePurposes: Object.freeze([]),
    lifecyclePurposes: Object.freeze([])
  }),
  "kms-worker": Object.freeze({
    operations: Object.freeze(["Sign", "GetPublicKey", "DescribeKey", "ScheduleKeyDeletion", "CancelKeyDeletion"]),
    signPurposes: Object.freeze(["kms-evidence-signing"]),
    // CR-KMS-004 F1 + CR-KMS-003 provisioning bootstrap: kms-worker may read
    // maintenance request-verification keys and its own evidence public key.
    publicKeyPurposes: Object.freeze(["maintenance-request-signing", "kms-evidence-signing"]),
    describePurposes: Object.freeze(["tenant-closure-target", "kms-evidence-signing"]),
    lifecyclePurposes: Object.freeze(["tenant-closure-target"])
  })
});

function digest(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function authenticate(authorizationHeader, tokens) {
  if (typeof authorizationHeader !== "string" || !authorizationHeader.startsWith("Bearer ")) {
    throw new KmsError("KMS_ACCESS_DENIED", "Missing or malformed bearer token", { httpStatus: 401 });
  }
  const presented = authorizationHeader.slice("Bearer ".length);
  if (!presented || /\s/.test(presented)) {
    throw new KmsError("KMS_ACCESS_DENIED", "Missing or malformed bearer token", { httpStatus: 401 });
  }
  const presentedDigest = digest(presented);
  let matched = null;
  for (const [workload, token] of Object.entries(tokens)) {
    const expectedDigest = digest(token);
    if (crypto.timingSafeEqual(presentedDigest, expectedDigest)) {
      matched = workload;
    }
  }
  if (!matched) {
    throw new KmsError("KMS_ACCESS_DENIED", "Invalid bearer token", { httpStatus: 401 });
  }
  return matched;
}

export function authorizeOperation(workload, operation, keyPurpose) {
  const policy = WORKLOADS[workload];
  if (!policy) {
    throw new KmsError("KMS_ACCESS_DENIED", "Unknown workload", { httpStatus: 401 });
  }
  if (!policy.operations.includes(operation)) {
    throw new KmsError("KMS_ACCESS_DENIED", "KMS access denied", { httpStatus: 403 });
  }
  if (keyPurpose === undefined) return; // operation is permitted for this workload; key lookup follows

  let allowed = [];
  if (operation === "Sign") allowed = policy.signPurposes;
  else if (operation === "GetPublicKey") allowed = policy.publicKeyPurposes;
  else if (operation === "DescribeKey") allowed = policy.describePurposes;
  else if (operation === "ScheduleKeyDeletion" || operation === "CancelKeyDeletion") allowed = policy.lifecyclePurposes;

  if (!allowed.includes(keyPurpose)) {
    throw new KmsError("KMS_ACCESS_DENIED", "KMS access denied", { httpStatus: 403 });
  }
}

export function allowedPurposes(workload, operation) {
  const policy = WORKLOADS[workload];
  if (!policy) return [];
  if (operation === "Sign") return [...policy.signPurposes];
  if (operation === "GetPublicKey") return [...policy.publicKeyPurposes];
  if (operation === "DescribeKey") return [...policy.describePurposes];
  if (operation === "ScheduleKeyDeletion" || operation === "CancelKeyDeletion") return [...policy.lifecyclePurposes];
  return [];
}

export { WORKLOADS };
