"use client";

import type { KeyboardEvent } from "react";

export const WORKSPACE_TABS = [
  { id: "overview", label: "Market overview" },
  { id: "settings", label: "Settings" },
  { id: "training", label: "Training" },
  { id: "about", label: "About" },
  { id: "help", label: "Help" },
] as const;

export type WorkspaceTab = (typeof WORKSPACE_TABS)[number]["id"];

export function workspaceTabFromHash(hash: string): WorkspaceTab {
  const id = hash.replace(/^#(?:panel-)?/, "");
  return WORKSPACE_TABS.find((tab) => tab.id === id)?.id ?? "overview";
}

export function WorkspaceTabs({
  active,
  onSelect,
}: {
  active: WorkspaceTab;
  onSelect: (tab: WorkspaceTab) => void;
}) {
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowRight": next = (index + 1) % WORKSPACE_TABS.length; break;
      case "ArrowLeft": next = (index - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length; break;
      case "Home": next = 0; break;
      case "End": next = WORKSPACE_TABS.length - 1; break;
      default: return;
    }
    event.preventDefault();
    onSelect(WORKSPACE_TABS[next].id);
    const tabs = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[next].focus();
  }

  return (
    <nav className="main-nav" aria-label="Main navigation">
      <div className="workspace-tablist" role="tablist" aria-label="Workspace pages">
        {WORKSPACE_TABS.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-controls={`panel-${tab.id}`}
            aria-selected={active === tab.id}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(event) => navigate(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
