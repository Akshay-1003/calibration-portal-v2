/** A retry reuses the same creation identity even if mapping failed after create. */
export function inwardCreationKey(inwardId: string, payload: unknown): string {
  const storageKey = `inward-create:${inwardId}`;
  const serialized = JSON.stringify(payload);
  try {
    const pending = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if (pending?.payload === serialized && typeof pending.key === 'string') return pending.key;
    const key = crypto.randomUUID();
    sessionStorage.setItem(storageKey, JSON.stringify({ payload: serialized, key }));
    return key;
  } catch {
    // Storage can be unavailable in private windows. The in-memory record still
    // protects retries in this tab, without storing customer data elsewhere.
    const existing = memory.get(storageKey);
    if (existing?.payload === serialized) return existing.key;
    const key = crypto.randomUUID(); memory.set(storageKey, { payload: serialized, key }); return key;
  }
}
const memory = new Map<string, { payload: string; key: string }>();

/** Clear only after both creation and inward mapping succeed. */
export function completeInwardCreation(inwardId: string): void {
  const key = `inward-create:${inwardId}`;
  try { sessionStorage.removeItem(key); } catch { /* Memory fallback below. */ }
  memory.delete(key);
}
