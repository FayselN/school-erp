// Structured non-secret logging. Never log tokens, authorization headers,
// private keys/seeds, request bodies, or full configuration dumps.

const SENSITIVE_KEY_PATTERN = /(authorization|token|private|seed|secret|password|cookie|body|messageBase64)/i;

function redact(value, depth = 0) {
  if (depth > 4) return "[truncated]";
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  if (value && typeof value === "object") {
    const output = {};
    for (const [key, raw] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] = "[REDACTED]";
      } else {
        output[key] = redact(raw, depth + 1);
      }
    }
    return output;
  }
  if (typeof value === "string" && value.length > 512) return "[truncated]";
  return value;
}

export function createLogger({ stream = process.stderr } = {}) {
  function write(level, event, fields = {}) {
    const record = {
      ts: new Date().toISOString(),
      level,
      service: "kms-local",
      event,
      ...redact(fields)
    };
    stream.write(`${JSON.stringify(record)}\n`);
  }
  return {
    info(event, fields) { write("info", event, fields); },
    warn(event, fields) { write("warn", event, fields); },
    error(event, fields) { write("error", event, fields); }
  };
}

export { redact };
