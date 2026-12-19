// Generates stable idempotency keys for mutating requests (checkout, order
// placement). If `persistAs` is given, the key is also stored in
// sessionStorage under `idem:<persistAs>` so a retry after a page reload
// reuses the same key — the backend dedupes on it. Call resetKey() once the
// operation succeeds so the next attempt gets a fresh key.
import { useCallback, useRef } from "react";
// Backend requires keys matching this pattern (8-100 url-safe chars)
const KEY_REGEX = /^[A-Za-z0-9_-]{8,100}$/;
// crypto.randomUUID where available; falls back to 16 random bytes as hex
const createKey = () => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};
// Reads a previously persisted key, validating format before reuse
const readStored = (storageKey) => {
  try {
    const value = sessionStorage.getItem(storageKey);
    return value && KEY_REGEX.test(value) ? value : null;
  } catch {
    return null;
  }
};
// Persists the key so it survives a reload mid-checkout
const writeStored = (storageKey, key) => {
  try {
    sessionStorage.setItem(storageKey, key);
  } catch {
    // storage unavailable (private mode, quota) — key stays in memory only
  }
};

// Clears the persisted key after a successful operation
const removeStored = (storageKey) => {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // storage unavailable — nothing to clean up
  }
};
// Returns { getKey, resetKey }. getKey() is stable across renders and always
// returns the same key until resetKey() is called.
export function useIdempotencyKey(persistAs) {
  const keyRef = useRef(null);
  const getKey = useCallback(() => {
    if (keyRef.current) return keyRef.current;
    let key = persistAs ? readStored(`idem:${persistAs}`) : null;
    if (!key) {
      key = createKey();
      if (persistAs) writeStored(`idem:${persistAs}`, key);
    }
    keyRef.current = key;
    return key;
  }, [persistAs]);
  const resetKey = useCallback(() => {
    keyRef.current = null;
    if (persistAs) removeStored(`idem:${persistAs}`);
  }, [persistAs]);
  return { getKey, resetKey };
}