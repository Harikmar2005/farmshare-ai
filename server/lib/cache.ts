/**
 * Bounded Least-Recently-Used (LRU) in-memory cache with per-entry TTL expiration.
 */
export class LruTtlCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;

  constructor(maxEntries = 100, defaultTtlMs = 60_000) {
    this.maxEntries = maxEntries;
    this.defaultTtlMs = defaultTtlMs;
  }

  /**
   * Retrieves a non-expired value and refreshes its recency position.
   */
  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  /**
   * Stores or refreshes a cache entry, evicting the least-recently-used key when full.
   */
  set(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  /**
   * Removes all cached entries.
   */
  clear(): void {
    this.store.clear();
  }

  /**
   * Current number of stored entries (including not-yet-swept entries).
   */
  get size(): number {
    return this.store.size;
  }
}

export const categoriesCache = new LruTtlCache<unknown[]>(8, 60_000);
export const equipmentListCache = new LruTtlCache<unknown>(100, 60_000);

/**
 * Invalidates all category and equipment list caches after catalog, review, or moderation writes.
 */
export function invalidateEquipmentCaches(): void {
  categoriesCache.clear();
  equipmentListCache.clear();
}
