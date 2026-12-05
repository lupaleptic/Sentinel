"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Dialog, Icon } from "./primitives";
import {
  performanceShareText, SENTINEL_SHARE_URL, socialShareUrl, type PerformanceSnapshot,
} from "../lib/performance-share";
import { renderPerformanceCard } from "../lib/render-performance-card";
import { TF_LABEL } from "../lib/config";

export function PerformanceShareDialog({ snapshot, username, onClose }: {
  snapshot: PerformanceSnapshot;
  username: string;
  onClose: () => void;
}) {
  // The rendered card belongs to one (snapshot, username, attempt) request;
  // a result from an earlier request is ignored rather than cleared.
  type Card = { url: string; file: File; canShare: boolean };
  const [result, setResult] = useState<{
    snapshot: PerformanceSnapshot; username: string; attempt: number; asset: Card | null; error: string;
  } | null>(null);
  const [status, setStatus] = useState("");
  const [sharing, setSharing] = useState(false);
  const [manualCopy, setManualCopy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const current = result && result.snapshot === snapshot && result.username === username && result.attempt === attempt ? result : null;
  const asset = current?.asset ?? null;
  const error = current?.error ?? "";
  const text = performanceShareText(snapshot);
  const copyText = `${text}\n${SENTINEL_SHARE_URL}`;
  const xText = `${snapshot.ticker}/USDT · ${TF_LABEL[snapshot.timeframe]} · ${snapshot.percentage}\n` +
    `Price change since confirmation · ${snapshot.elapsed}\n` +
    `${snapshot.direct ? "Recovered reading; shared history unavailable.\n" : ""}` +
    `${new Date(snapshot.capturedAt).toISOString().slice(0, 19).replace("T", " ")} UTC\nPerpetual futures · Sentinel · Price movement, not a trade return.`;

  useEffect(() => {
    let disposed = false;
    let url: string | undefined;
    renderPerformanceCard(snapshot, username).then((blob) => {
      if (disposed) return;
      url = URL.createObjectURL(blob);
      const file = new File([blob], `sentinel-${snapshot.ticker.toLowerCase()}-${snapshot.timeframe}-${snapshot.capturedAt}.png`, { type: "image/png" });
      let canShare = false;
      try {
        canShare = typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
      } catch { /* Save remains available. */ }
      setResult({ snapshot, username, attempt, asset: { url, file, canShare }, error: "" });
    }).catch(() => {
      if (!disposed) setResult({ snapshot, username, attempt, asset: null, error: "The image could not load. Try again, or share the text below." });
    });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [snapshot, username, attempt]);

  async function shareImage() {
    if (!asset?.canShare || sharing) return;
    setSharing(true);
    setStatus("");
    try {
      // The PNG is prepared before the click so native sharing retains user activation.
      await navigator.share({ files: [asset.file], title: `${snapshot.ticker} price performance` });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        setStatus("Sharing is unavailable here. Save the image and attach it in your social app.");
      }
    } finally { setSharing(false); }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(copyText);
      setStatus("Performance text copied.");
      setManualCopy(false);
    } catch {
      setManualCopy(true);
      setStatus("Select and copy the text below.");
    }
  }

  return createPortal(
    <Dialog open onClose={onClose} title="Share performance" className="performance-share-dialog">
      <div className="share-card-preview" aria-busy={!asset && !error}>
        {/* eslint-disable-next-line @next/next/no-img-element -- blob: URL of a card rendered in the browser */}
        {asset ? <img src={asset.url} width="1080" height="1482"
          alt={`${username}. ${snapshot.ticker} / USDT, Perpetual futures. ${TF_LABEL[snapshot.timeframe]} price performance: ${snapshot.percentage}. Since confirmation: ${snapshot.elapsed}. Powered by Sentinel.`} /> :
          <div className="share-card-loading" role="status">
            {error || "Preparing your card…"}
            {error && <button className="secondary-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>}
          </div>}
      </div>
      {asset?.canShare && <button className="share-image-button" onClick={shareImage} disabled={sharing}>
        <Icon name="share" />{sharing ? "Opening share…" : "Share image"}
      </button>}
      <div className="share-actions" aria-label="Sharing options">
        {asset ? <a href={asset.url} download={asset.file.name} onClick={() => setStatus("Image download started.")}>
          <span><Icon name="download" /></span>Save image
        </a> : <button disabled><span><Icon name="download" /></span>Save image</button>}
        <button onClick={copy}><span><Icon name="copy" /></span>Copy text</button>
        <a href={socialShareUrl("telegram", text)} target="_blank" rel="noopener noreferrer" aria-label="Share text on Telegram (opens a new tab)">
          <span><Icon name="telegram" /></span>Telegram
        </a>
        <a href={socialShareUrl("x", xText)} target="_blank" rel="noopener noreferrer" aria-label="Share text on X (opens a new tab)">
          <span><Icon name="x" /></span>X
        </a>
      </div>
      {snapshot.direct && <p className="share-hint">Recovered reading. Shared history is reconnecting, so this result may differ from the shared record.</p>}
      <p className="share-hint">X and Telegram open with your performance text. Save the image to attach it.</p>
      <p className="share-feedback" role="status">{status}</p>
      {manualCopy && <textarea className="share-copy-text" aria-label="Performance text to copy" readOnly value={copyText} onFocus={(event) => event.currentTarget.select()} autoFocus />}
    </Dialog>, document.body,
  );
}
