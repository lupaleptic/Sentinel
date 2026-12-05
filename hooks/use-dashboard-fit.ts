"use client";
import { useLayoutEffect, useRef } from "react";
import { viewportScale } from "../lib/viewport-fit";

export function useDashboardFit() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const viewport = viewportRef.current,
      content = contentRef.current;
    if (!viewport || !content) return;
    const desktop = window.matchMedia("(min-width: 1081px)");
    let frame = 0,
      disposed = false,
      lastGeometry = "";
    const panels = Array.from(
      content.querySelectorAll<HTMLElement>(
        ".market-column, .quote-block, .state-summary, .intelligence",
      ),
    );
    const geometry = () =>
      [
        viewport.clientWidth,
        viewport.clientHeight,
        content.offsetWidth,
        content.offsetHeight,
        ...panels.flatMap((panel) => [panel.offsetWidth, panel.offsetHeight]),
      ].join(":");
    const fit = () => {
      frame = 0;
      if (disposed) return;
      // Other workspace tabs keep this panel mounted to preserve the live feed.
      if (!viewport.clientWidth || !viewport.clientHeight) {
        lastGeometry = geometry();
        return;
      }
      viewport.style.removeProperty("--dashboard-height");
      viewport.style.removeProperty("--dashboard-scale");
      delete viewport.dataset.density;
      if (!desktop.matches) {
        viewport.style.removeProperty("--dashboard-scale");
        lastGeometry = geometry();
        return;
      }
      // First recover space from panel padding, gaps and chart height, keeping
      // typography unchanged. Scale only if even the most compact layout fails.
      const available = viewport.clientHeight - 2;
      for (const density of ["comfortable", "compact", "tight"]) {
        viewport.dataset.density = density;
        if (content.offsetHeight <= available) break;
      }
      const scale = viewportScale(viewport.clientHeight, (candidate) => {
        viewport.style.setProperty("--dashboard-scale", String(candidate));
        return content.getBoundingClientRect().height;
      });
      viewport.style.setProperty("--dashboard-scale", String(scale));
      viewport.style.setProperty(
        "--dashboard-height",
        `${Math.max(1, available) / scale}px`,
      );
      lastGeometry = geometry();
    };
    const schedule = () => {
      if (!disposed && !frame) frame = requestAnimationFrame(fit);
    };
    const observer = new ResizeObserver(() => {
      // Ignore the resize caused by our own final fit, while responding to new
      // prices, longer state explanations, fonts and changing window dimensions.
      if (geometry() !== lastGeometry) schedule();
    });
    observer.observe(viewport);
    observer.observe(content);
    panels.forEach((panel) => observer.observe(panel));
    window.addEventListener("resize", schedule);
    desktop.addEventListener("change", schedule);
    void document.fonts.ready.then(schedule);
    fit();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      desktop.removeEventListener("change", schedule);
      viewport.style.removeProperty("--dashboard-scale");
      viewport.style.removeProperty("--dashboard-height");
      delete viewport.dataset.density;
    };
  }, []);
  return { viewportRef, contentRef };
}
