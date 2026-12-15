const CAP = 12;

/** 40ms between items, capped at 12: later items share the last delay. */
export function useStagger() {
  return (index) => ({ '--i': Math.min(index, CAP - 1) });
}
