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
  /** Stores a value as JSON. Returns false when the browser refuses the write (full storage, private mode): the value
   * is not kept and what was stored under the key before stays as it was. */
  set(k: string, v: unknown): boolean {
    try {
      localStorage.setItem(PREFIX + k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
};
