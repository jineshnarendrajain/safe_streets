import { useEffect, useState } from "react";
import { useStore } from "../store.js";

const MOTION_OK =
  typeof window !== "undefined" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const FADE_MS = 400;

export default function FirstRunHint() {
  const selectedId = useStore((s) => s.selectedId);
  const [mounted, setMounted] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fade = setTimeout(() => setFading(true), 5000);
    const unmount = setTimeout(() => setMounted(false), 5000 + (MOTION_OK ? FADE_MS : 0));
    return () => {
      clearTimeout(fade);
      clearTimeout(unmount);
    };
  }, []);

  if (!mounted || selectedId) return null;

  return (
    <div className={"first-hint" + (fading ? " fade-out" : "")}>
      Click a pin to see its fixes
    </div>
  );
}
