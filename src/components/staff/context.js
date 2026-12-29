import { createContext, useContext, useEffect, useState } from "react";

export const StaffCtx = createContext(null);
export const useStaff = () => useContext(StaffCtx);

/** Pantalla de computadora o tablet acostada: el panel usa el menú lateral y el calendario. */
const WIDE = "(min-width: 1024px)";
export function useWide() {
  const get = () => typeof window !== "undefined" && window.matchMedia?.(WIDE).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia?.(WIDE);
    if (!mq) return undefined;
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}
