"use client";
import type { CSSProperties } from "react";
import type { SocialData } from "../hooks/use-social-feed";
import { Icon } from "./primitives";
export function SocialPulse({
  data,
  loading,
}: {
  data: SocialData | null;
  loading: boolean;
}) {
  const score = data?.sentimentScore ?? 0;
  return (
    <section className="social-pulse" aria-label="Social Pulse">
      <header>
        <h2>Social Pulse</h2>
      </header>
      <div className="social-grid">
        <article className="social-card activity-card">
          <h3>Activity</h3>
          <p>Conversation volume against the 30-day average.</p>
          {data ? (
            <div className="activity-result">
              <div className="activity-value">
                <strong>{data.activityRatio.toFixed(1)}×</strong>
                <span>{data.activityLevel.toUpperCase()}</span>
              </div>
              <small>
                {new Intl.NumberFormat("en", {
                  notation: "compact",
                  maximumFractionDigits: 1,
                }).format(data.mentions24h)}{" "}
                MENTIONS
              </small>
            </div>
          ) : (
            <div className="social-unavailable">
              <Icon name={loading ? "refresh" : "lock"} />
              <span>{loading ? "Connecting…" : "Waiting for data"}</span>
            </div>
          )}
        </article>
        <article className="social-card sentiment-card">
          <h3>Sentiment</h3>
          <p>The tone of the conversation.</p>
          {data ? (
            <div className="sentiment-lockup">
              <div
                className="sentiment-scale"
                role="meter"
                aria-label="Social sentiment"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={score}
                aria-valuetext={`${score} out of 100, ${data.sentiment}`}
                style={{ "--score": `${score}%` } as CSSProperties}
              >
                <div className="sentiment-lit" />
                <output
                  style={{ left: `${Math.max(4, Math.min(96, score))}%` }}
                >
                  {Math.round(score)}
                </output>
              </div>
              <span>{data.sentiment.toUpperCase()}</span>
            </div>
          ) : (
            <div className="social-unavailable">
              <Icon name={loading ? "refresh" : "lock"} />
              <span>{loading ? "Connecting…" : "Waiting for data"}</span>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
