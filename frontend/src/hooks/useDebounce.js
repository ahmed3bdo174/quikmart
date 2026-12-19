// Delays updating `debounced` until `value` has been stable for `delay` ms.
// Used to avoid firing a search request on every keystroke.
import { useEffect, useState } from "react";
export function useDebounce(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}