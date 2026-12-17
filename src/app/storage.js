// Small wrapper around localStorage. Everything keeps working when the browser blocks it.
export const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  /** Returns false when storage is full or blocked. */
  set(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } },
  getJSON(key) { try { return JSON.parse(this.get(key)); } catch { return null; } },
  setJSON(key, value) { return this.set(key, JSON.stringify(value)); },
};
