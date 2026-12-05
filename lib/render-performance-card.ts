import type { Timeframe } from "./config";
import type { PerformanceSnapshot } from "./performance-share";
import { asset } from "./edition";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The card artwork could not load."));
    image.src = src;
  });
}

/** Render one immutable snapshot. The preview and every image action use this same PNG. */
export async function renderPerformanceCard(snapshot: PerformanceSnapshot, username = "Username"): Promise<Blob> {
  const negative = snapshot.tone === "negative";
  const template = negative ? "negative" : "positive";
  const logoTicker = snapshot.symbol.replace(/USDT$/, "");
  const [background, logo] = await Promise.all([
    loadImage(asset(`/share/${snapshot.tone}.svg`)),
    loadImage(asset(logoTicker === "DOGS" ? `/share/dogs-${template}.png` : `/project-logos/${logoTicker.toLowerCase()}.png`)).catch(() => null),
    document.fonts.load('400 32px "Mozilla Text Card"'),
    document.fonts.load('300 22.68px "Mozilla Text"'),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1482;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image creation is unavailable in this browser.");
  ctx.scale(canvas.width / 962.67, canvas.height / 1320.28);
  ctx.drawImage(background, 0, 0, 962.67, 1320.28);
  const text = (value: string, x: number, y: number, size: number, maxWidth: number,
    color = "#ffffff", light = false) => {
    const font = (s: number) => `${light ? 300 : 400} ${s}px "${light ? "Mozilla Text" : "Mozilla Text Card"}", sans-serif`;
    ctx.font = font(size);
    const measured = ctx.measureText(value).width;
    if (measured > maxWidth) ctx.font = font(size * maxWidth / measured);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  // Positions, sizes and colors come directly from the two supplied SVGs.
  // Red.svg deliberately has an orange accent and a lower elapsed line.
  const accent = negative ? "#ff7900" : snapshot.tone === "neutral" ? "#bdbdbd" : "#35d87a";
  text(username, 60.92, 93.98, 36.79, 835);
  const date = new Date(snapshot.capturedAt);
  text(date.toLocaleString("en-US", { month: "short" }).toUpperCase(), 64.08, 127.02, 23.79, 54);
  text(String(date.getDate()).padStart(2, "0"), 116.25, 127.02, 23.79, 36);
  text(".", 154.88, 121.57, 23.79, 12);
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map((value) => String(value).padStart(2, "0")).join(":");
  text(time, 168.51, 127.02, 23.79, 170);
  if (logo) {
    const aspect = logo.naturalWidth / logo.naturalHeight;
    const width = aspect >= 1 ? 131.67 : 131.67 * aspect;
    const height = aspect >= 1 ? 131.67 / aspect : 131.67;
    ctx.drawImage(logo, 48.61 + (131.67 - width) / 2, 247.59 + (131.67 - height) / 2, width, height);
  }
  text(snapshot.ticker, 210.15, 312.53, 44.95, 690);
  for (const [value, offset] of [["/", 0], [" US", 9.23], ["D", 47.19], ["T", 63.22]] as const) text(value, 214.47 + offset, 345.64, 23.79, 200);
  // Market-type badge. Sentinel tracks USDT perpetual futures only.
  text("PERP", 90.28, 472.64, 23.79, 95);
  const headlineX = negative ? 85.1 : 87.24;
  if (snapshot.timeframe === "1h") {
    // Keep the custom spacing in the original hourly headline.
    const runs: [string, number][] = [["HOUR", 0], ["L", 89.45], ["Y", 104.8], [" PR", 124.64], ["I", 173.8], ["CE PER", 185.31], ["F", 296.28], ["ORMANCE", 314.6]];
    for (const [value, offset] of runs) text(value, headlineX + offset, 583.02, 32.26, 700);
  } else {
    const labels: Record<Timeframe, string> = { "3m": "3-MINUTE", "5m": "5-MINUTE", "15m": "15-MINUTE", "30m": "30-MINUTE", "1h": "HOURLY", "4h": "4-HOUR", "8h": "8-HOUR", "1d": "DAILY", "3d": "3-DAY" };
    text(labels[snapshot.timeframe], headlineX, 583.02, 32.26, 805);
    const advance = ctx.measureText(labels[snapshot.timeframe]).width - 124.64;
    const suffix: [string, number][] = [[" PR", 124.64], ["I", 173.8], ["CE PER", 185.31], ["F", 296.28], ["ORMANCE", 314.6]];
    for (const [value, offset] of suffix) text(value, headlineX + advance + offset, 583.02, 32.26, 700);
  }
  text(snapshot.percentage, negative ? 72.76 : 74.89, 730.27, 122.26, 830, accent);
  const seconds = Math.max(0, Math.floor((snapshot.capturedAt - snapshot.referenceTime) / 1000));
  const elapsed = seconds >= 3600 ? `${Math.floor(seconds / 3600)}H` : seconds >= 60 ? `${Math.floor(seconds / 60)}M` : `${seconds}S`;
  const elapsedX = negative ? 87.38 : 89.52;
  const elapsedY = negative ? 982.92 : 845.34;
  const elapsedRuns: [string, number][] = [["Since co", 0], ["n", 98.62], ["firm", 112.55], ["a", 162.2], [`tion · ${elapsed}`, 175.49]];
  for (const [value, offset] of elapsedRuns) text(value, elapsedX + offset, elapsedY, 23.79, 630);
  if (snapshot.direct) text("Recovered reading · Shared history unavailable", elapsedX, elapsedY + 36, 20, 780, "#bdbdbd", true);
  text("Perpetual futures · USDT", 89.52, 1150.3596, 20, 560, "#bdbdbd", true);
  text("Powered by", negative ? 716.3877 : 716.3875, 1150.3596, 22.68, 195, "#ffffff", true);
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(new Error("The card could not be saved as an image.")), "image/png",
  ));
}
