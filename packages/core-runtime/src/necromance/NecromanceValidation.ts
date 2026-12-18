import { NecromanceContractError, canonicalJson, sha256 } from '@necromance/cardinal-engine';
export function fail(code: string, path = '$', message = code): never {
  throw new NecromanceContractError({ code, severity: 'ERROR', path, ruleId: 'GOV-04', relatedIds: [], message,
    repairHint: 'Use the published headless execution contract and the last durable checkpoint.' });
}
export function exact(value: unknown, fields: string[], path = '$'): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== [...fields].sort().join(',')) fail('INVALID_SHAPE', path);
}
export function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < min || (value as number) > max) fail('INVALID_INTEGER');
}
export function identifier(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,96}$/.test(value) || ['__proto__', 'constructor', 'prototype'].includes(value)) fail('INVALID_ID');
}
export function member<T extends string>(value: unknown, allowed: readonly T[]): asserts value is T { if (!allowed.includes(value as T)) fail('UNKNOWN_VALUE'); }
export function strictJson(value: unknown) {
  let nodes = 0;
  const seen = new Set<object>();
  const visit = (v: unknown, depth: number) => {
    // At ~36 nodes / 850 bytes per command, 32 MiB holds ~1.42M nodes.
    if (++nodes > 2_000_000 || depth > 40) fail('JSON_BUDGET');
    if (v === null || typeof v === 'boolean') return;
    if (typeof v === 'string') { if (v.length * 3 > 8388608 && new TextEncoder().encode(v).length > 8388608) fail('JSON_BUDGET'); return; }
    if (typeof v === 'number' && Number.isSafeInteger(v)) return;
    if (!v || typeof v !== 'object' || seen.has(v) || ![Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(v))) fail('INVALID_JSON');
    seen.add(v);
    for (const [k, child] of Object.entries(v)) { if (['__proto__', 'constructor', 'prototype'].includes(k)) fail('INVALID_JSON_KEY'); visit(child, depth + 1); }
    seen.delete(v);
  };
  visit(value, 0);
  const json = canonicalJson(value);
  if (new TextEncoder().encode(json).length > 33554432) fail('SAVE_TOO_LARGE');
  return json;
}
export const digest = (value: unknown) => sha256(strictJson(value));
