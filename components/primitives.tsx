"use client";
import { useEffect, useRef, useId, type ReactNode } from "react";
import { asset } from "../lib/edition";
export function Icon({
  name,
}: {
  name:
    | "menu"
    | "settings"
    | "close"
    | "search"
    | "chevron"
    | "check"
    | "info"
    | "arrow"
    | "lock"
    | "user"
    | "refresh"
    | "grid"
    | "clock"
    | "history"
    | "share"
    | "download"
    | "copy"
    | "telegram"
    | "x"
    | "trend-up"
    | "trend-down"
    | "minus";
}) {
  const paths: Record<string, ReactNode> = {
    history: <><path d="M18.7572 18.6206V22H3.1417V2H18.7572V8.05" /><path d="M9.2608 9.912H20.8583M9.2608 12.3171H20.8583M9.2608 14.7222H20.8583M9.2608 17.1262H15.324" /></>,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" /></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></>,
    copy: <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M16 8V3H4v13h4" /></>,
    telegram: <path d="m21 3-7 18-4-7-7-4 18-7ZM10 14 21 3" />,
    x: <path d="M4 3h4l12 18h-4L4 3Zm16 0L4 21" />,
    grid: (
      <>
        <rect x="4" y="4" width="6" height="6" rx="1" />
        <rect x="14" y="4" width="6" height="6" rx="1" />
        <rect x="4" y="14" width="6" height="6" rx="1" />
        <rect x="14" y="14" width="6" height="6" rx="1" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    "trend-up": <path d="m4 17 6-6 4 3 6-9m-6 0h6v6" />,
    "trend-down": <path d="m4 7 6 6 4-3 6 9m-6 0h6v-6" />,
    minus: <path d="M5 12h14" />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3Z" />
      </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),
    chevron: <path d="m7 10 5 5 5-5" />,
    check: <path d="m5 12 4 4 10-10" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7h.01" />
      </>
    ),
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    lock: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M6 7a7 7 0 0 1 12-2l2 3M4 16l2 3a7 7 0 0 0 12-2" />
      </>
    ),
  };
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
export function Dialog({
  open,
  onClose,
  title,
  kicker,
  children,
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  kicker?: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (open && !el?.open) el?.showModal();
    else if (!open && el?.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`sheet ${className}`}
      aria-labelledby={id}
      onCancel={onClose}
      onClose={() => {
        if (open) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <header className="sheet-header">
        <div>
          {kicker && <p className="eyebrow">{kicker}</p>}
          <h2 id={id}>{title}</h2>
        </div>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label={`Close ${title.toLowerCase()}`}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
export function Brand() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static logo, already sized
    <img
      className="brand"
      src={asset("/sentinel-logo.png")}
      width="1463"
      height="345"
      alt="Sentinel"
    />
  );
}
