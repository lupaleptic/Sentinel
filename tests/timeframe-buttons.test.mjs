import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Exercise the real buttons with controlled independent feeds, without a browser
// or external quotes. Selected-chart data must take precedence over extra feeds.
const root = new URL("../", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if(specifier.endsWith('/runtime-provider'))return {url:"data:text/javascript,export function useRuntime(){return globalThis.timeframeCatalog} export function marketAllowed(c,s,t){return c.access.timeframes.includes(t)}",shortCircuit:true};
    if (specifier.endsWith("/hooks/use-market-feed")) {
      return {
        url: "data:text/javascript,export function useMarketFeed(...args) { return globalThis.timeframeTestFeed(...args); }",
        shortCircuit: true,
      };
    }
    if (specifier.startsWith(".") && context.parentURL?.startsWith(root)) {
      const url = new URL(specifier, context.parentURL);
      for (const suffix of [".ts", ".tsx"]) {
        const filename = fileURLToPath(url) + suffix;
        if (existsSync(filename))
          return nextResolve(pathToFileURL(filename).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(root) && /\.tsx?$/.test(url)) {
      return {
        format: "module",
        shortCircuit: true,
        source: ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX,
          },
          fileName: fileURLToPath(url),
        }).outputText,
      };
    }
    return nextLoad(url, context);
  },
});
const { TimeframeButtons } = await import(
  "../components/timeframe-buttons.tsx"
);
const { EMPTY_SNAPSHOT } = await import("../lib/signals.ts");
const { TF_LABEL } = await import("../lib/config.ts");
function snapshot(direction) {
  return { ...EMPTY_SNAPSHOT, ready: true, emaValue: 100 + direction, basisValue: 100, macdValue: direction, macdLine: [direction] };
}
const props = {
  symbol: "DOGSUSDT",
  selected: "1h",
  selectedState: "DOWNTREND",
  loading: false,
  tier: "Starter",
  onSelect() {},
  onLocked() {},
};

test("all eight timeframes show independent trends; the selected chart shares its existing feed", () => {
  globalThis.timeframeCatalog={access:{timeframes:["1m","5m","15m","30m","1h","4h","12h","1d"]}};
  const calls = [];
  globalThis.timeframeTestFeed = (symbol, timeframe, options) => {
    calls.push({ symbol, timeframe, options });
    return {
      snapshot: snapshot(timeframe === "4h" ? 1 : timeframe === "12h" ? -1 : 0),
      state: timeframe === "30m" ? "UNAVAILABLE" : timeframe === "4h" ? "UPTREND" : timeframe === "12h" ? "DOWNTREND" : "NO CONFIRMED TREND",
      stale: timeframe === "30m",
      loading: false,
    };
  };
  const html = renderToStaticMarkup(createElement(TimeframeButtons, props));
  assert.equal((html.match(/<button /g) ?? []).length, 8);
  assert.deepEqual(
    [...html.matchAll(/<span>([0-9]+[MHD])<\/span>/g)].map((match) => match[1]),
    ["1M", "5M", "15M", "30M", "1H", "4H", "12H", "1D"],
  );
  assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 1);
  for (const label of Object.values(TF_LABEL))
    assert.match(html, new RegExp(`>${label}</span>`));
  assert.match(html, /1H: Downtrend/);
  assert.match(html, /4H: Uptrend/);
  assert.match(html, /12H: Downtrend/);
  assert.match(html, /1D: No confirmed trend/);
  assert.match(html, /30M: Data unavailable or delayed/);
  for (const tone of ["up", "down", "undecided", "unavailable"])
    assert.match(html, new RegExp(`timeframe-dot ${tone}`));
  assert.match(html, /timeframe-divider/);
  assert.equal(calls.length, 7);
  assert.equal(new Set(calls.map((call) => call.timeframe)).size, 7);
  assert.ok(
    calls.every(
      (call) =>
        call.symbol === "DOGSUSDT" &&
        call.options.recordLive === false &&
        call.timeframe !== "1h",
    ),
  );
});

test("included buttons select a timeframe; locked paid buttons open membership without changing selection", () => {
  let picked = null,
    upgrades = 0;
  const make = (tier) => {
    globalThis.timeframeCatalog={access:{timeframes:tier==="Starter"?["1h","4h","12h","1d"]:["1m","5m","15m","30m","1h","4h","12h","1d"]}};
    return TimeframeButtons({
      ...props,
      tier,
      onSelect: (tf) => {
        picked = tf;
      },
      onLocked: () => {
        upgrades++;
      },
    });
  };
  function buttons(tree) {
    return tree.props.children
      .filter((child) => child?.type === "div")
      .flatMap((group) => group.props.children);
  }
  const starter = buttons(make("Starter"));
  starter.find((button) => button.props.timeframe === "4h").props.onClick();
  assert.equal(picked, "4h");
  starter.find((button) => button.props.timeframe === "1m").props.onClick();
  assert.equal(picked, "4h");
  assert.equal(upgrades, 1);
  for (const tier of ["Plus", "Pro"]) {
    const paid = buttons(make(tier));
    assert.ok(paid.every((button) => !button.props.locked));
    paid.find((button) => button.props.timeframe === "1m").props.onClick();
    assert.equal(picked, "1m");
  }
});
