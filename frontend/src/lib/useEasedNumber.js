// Eases a displayed number toward a new target instead of jump-cutting, for
// the budget pill's live counters. Respects prefers-reduced-motion by
// jumping straight to the target.
import { useEffect, useRef, useState } from "react";

const MOTION_OK = typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useEasedNumber(target, duration = 450) {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);
  const rafRef = useRef(null);

  useEffect(() => {
    if (!MOTION_OK) {
      fromRef.current = target;
      setValue(target);
      return;
    }
    const from = fromRef.current;
    if (from === target) return;
    const start = performance.now();
    cancelAnimationFrame(rafRef.current);

    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(from + (target - from) * eased);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return value;
}
