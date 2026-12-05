// Choose the largest size that keeps every panel visible, including when a
// narrower layout wraps text or timeframe controls onto another line.
export function viewportScale(
  availableHeight: number,
  measureHeight: (scale: number) => number,
) {
  if (availableHeight <= 0 || !Number.isFinite(availableHeight)) return 1;
  const limit = Math.max(1, availableHeight - 2);
  if (measureHeight(1) <= limit) return 1;
  let lower = 0,
    upper = 1;
  for (let i = 0; i < 10; i++) {
    const scale = (lower + upper) / 2;
    if (measureHeight(scale) <= limit) lower = scale;
    else upper = scale;
  }
  return Math.max(1 / 1024, lower);
}
