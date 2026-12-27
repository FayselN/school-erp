// Local-dev-only explicit fault injection. Disabled by default; only accepted
// when KMS_ENV === 'local-dev-only' and mode is one of the documented values.
import { KmsError, throttled, unavailable, keyAlreadyDeleted } from "./errors.mjs";

export const FAULT_MODES = Object.freeze([
  "none",
  "throttled",
  "unavailable",
  "key_already_deleted"
]);

export function parseFaultMode(env) {
  const mode = env.KMS_LOCAL_FAULT_MODE ?? "none";
  if (env.KMS_ENV !== "local-dev-only") {
    throw new Error("Fault injection is only permitted when KMS_ENV=local-dev-only");
  }
  if (!FAULT_MODES.includes(mode)) {
    throw new Error(`Unsupported KMS_LOCAL_FAULT_MODE: ${mode}`);
  }
  return mode;
}

export function applyFault(mode, operation) {
  if (mode === "none") return;
  if (mode === "throttled") throw throttled();
  if (mode === "unavailable") throw unavailable();
  if (mode === "key_already_deleted") {
    if (operation === "Sign" || operation === "ScheduleKeyDeletion" || operation === "CancelKeyDeletion") {
      throw keyAlreadyDeleted();
    }
    return;
  }
  throw new KmsError("KMS_INTERNAL_ERROR", "Unknown local fault mode");
}
