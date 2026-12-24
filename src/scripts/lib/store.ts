// The visitor's settings in localStorage: each key is kept as JSON under the "agio-web." prefix.
const PREFIX = "agio-web.";

export const store = {
  /** The stored value of a key, or `or` when there is none or it cannot be read. */
  get<T>(k: string, or: T): T {
    try {
      const raw = localStorage.getItem(PREFIX + k);
      if (raw === null) return or;
      return (JSON.parse(raw) as T | null) ?? or;
    } catch {
      return or;
    }
  },
  /** Stores a value as JSON. A browser that refuses storage (private mode) keeps nothing, without an error. */
  set(k: string, v: unknown): void {
    try {
      localStorage.setItem(PREFIX + k, JSON.stringify(v));
    } catch {
      // Private mode: the value is not kept.
    }
  },
};
