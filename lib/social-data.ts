type RecordValue = Record<string, unknown>;
export function metric(record: RecordValue, field: string): number {
  const value = record[field];
  return typeof value === "number" ||
    (typeof value === "string" && value.trim() !== "")
    ? Number(value)
    : NaN;
}

// Compare current active posts with the same metric for 30 completed UTC days.
// Interactions, views and newly created posts are different quantities.
export function socialMetrics(
  current: RecordValue,
  history: RecordValue[],
  nowSeconds: number,
) {
  const today = Math.floor(nowSeconds / 86400) * 86400;
  const days = new Map<number, number>();
  for (const row of history) {
    const time = metric(row, "time");
    if (
      !Number.isFinite(time) ||
      time % 86400 !== 0 ||
      time >= today ||
      time < today - 30 * 86400
    )
      continue;
    if (days.has(time)) throw new Error("Duplicate social history");
    const posts = metric(row, "posts_active");
    if (!Number.isFinite(posts) || posts < 0)
      throw new Error("Invalid social history");
    days.set(time, posts);
  }
  if (days.size !== 30)
    throw new Error("A complete 30-day baseline is required");
  const mentions24h = metric(current, "num_posts");
  const sentimentScore = metric(current, "sentiment");
  const baselineMentions =
    [...days.values()].reduce((sum, n) => sum + n, 0) / 30;
  if (
    !Number.isFinite(mentions24h) ||
    mentions24h < 0 ||
    !Number.isFinite(sentimentScore) ||
    sentimentScore < 0 ||
    sentimentScore > 100 ||
    baselineMentions <= 0
  )
    throw new Error("Required social metrics are unavailable");
  return {
    mentions24h,
    sentimentScore,
    baselineMentions,
    activityRatio: mentions24h / baselineMentions,
  };
}
