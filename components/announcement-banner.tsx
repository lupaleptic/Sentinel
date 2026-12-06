"use client";
// The announcement set in Admin -> Overview. Visitors can dismiss it; a new
// message shows again.
import { useEffect, useState } from "react";
import { useRuntime } from "./runtime-provider";

export function AnnouncementBanner() {
  const announcement = useRuntime().announcement;
  const key = announcement ? `sentinel-announcement-${announcement.updatedAt}` : "";
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    let dismissed = false;
    try { dismissed = !!key && localStorage.getItem(key) === "1"; } catch {}
    const frame = requestAnimationFrame(() => setHidden(dismissed));
    return () => cancelAnimationFrame(frame);
  }, [key]);
  if (!announcement || hidden) return null;
  return (
    <div className={`announcement-banner is-${announcement.tone}`} role="status">
      <p>{announcement.message}</p>
      <button type="button" aria-label="Dismiss announcement" onClick={() => { try { localStorage.setItem(key, "1"); } catch {} setHidden(true); }}>×</button>
    </div>
  );
}
