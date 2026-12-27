// RFC 8785 JSON Canonicalization Scheme (JCS) implementation.
// Uses ES2019 well-formed JSON string serialization and UTF-16 code-unit key
// sorting, which matches RFC 8785 §3.2.3 and the ECMAScript number grammar.

export class JcsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JcsError";
  }
}

function assertSupportedValue(value: unknown, seen: Set<unknown>): void {
  if (value === null) return;
  const kind = typeof value;
  if (kind === "boolean" || kind === "string") return;
  if (kind === "number") {
    if (!Number.isFinite(value as number)) {
      throw new JcsError("JCS does not permit NaN or Infinity");
    }
    return;
  }
  if (kind !== "object") {
    throw new JcsError(`JCS does not permit value of type ${kind}`);
  }
  const obj = value as object;
  if (seen.has(obj)) throw new JcsError("JCS does not permit cycles");
  seen.add(obj);
  if (Array.isArray(obj)) {
    for (const item of obj) {
      if (item === undefined) throw new JcsError("JCS does not permit undefined array elements");
      assertSupportedValue(item, seen);
    }
  } else {
    const proto = Object.getPrototypeOf(obj);
    if (proto !== Object.prototype && proto !== null) {
      throw new JcsError("JCS only supports plain JSON objects");
    }
    for (const key of Object.keys(obj as Record<string, unknown>)) {
      const item = (obj as Record<string, unknown>)[key];
      if (item === undefined) throw new JcsError("JCS does not permit undefined object properties");
      assertSupportedValue(item, seen);
    }
  }
  seen.delete(obj);
}

function serialize(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new JcsError("JCS does not permit NaN or Infinity");
    // JSON.stringify follows ECMAScript Number::toString, including -0 -> 0.
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => serialize(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  // RFC 8785 sorts object property names by UTF-16 code units.
  const keys = Object.keys(obj).sort((a, b) => {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  });
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${serialize(obj[key])}`)
    .join(",")}}`;
}

export function canonicalizeJcs(value: unknown): string {
  assertSupportedValue(value, new Set<unknown>());
  return serialize(value);
}

export function canonicalizeJcsUtf8(value: unknown): Buffer {
  return Buffer.from(canonicalizeJcs(value), "utf8");
}

export interface NumberSafeJsonOptions {
  readonly rejectUnsafeIntegers?: boolean;
}

export function assertSafeJsonNumbers(value: unknown, options: NumberSafeJsonOptions = {}): void {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new JcsError("Non-finite number");
    if (options.rejectUnsafeIntegers && Number.isInteger(value) && !Number.isSafeInteger(value)) {
      throw new JcsError("Unsafe integer is not permitted in signed envelopes");
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) assertSafeJsonNumbers(item, options);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) {
      assertSafeJsonNumbers(item, options);
    }
  }
}
