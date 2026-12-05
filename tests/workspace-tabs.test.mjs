import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const source = readFileSync(new URL("../components/workspace-tabs.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
});
const exports = {};
new Function("require", "exports", outputText)(createRequire(import.meta.url), exports);
const { WorkspaceTabs, workspaceTabFromHash } = exports;

test("workspace links and skip links restore the correct page", () => {
  for (const page of ["overview", "settings", "training", "about", "help"]) {
    assert.equal(workspaceTabFromHash(`#${page}`), page);
    assert.equal(workspaceTabFromHash(`#panel-${page}`), page);
  }
  assert.equal(workspaceTabFromHash(""), "overview");
  assert.equal(workspaceTabFromHash("#unknown"), "overview");
});

test("workspace tabs support clicks, keyboard wrapping, Home and End with one tab stop", () => {
  let selected, focused, prevented = false;
  const tree = WorkspaceTabs({ active: "settings", onSelect: (page) => { selected = page; } });
  const buttons = tree.props.children.props.children;
  assert.equal(buttons.filter((button) => button.props.tabIndex === 0).length, 1);
  assert.equal(buttons[1].props["aria-selected"], true);
  buttons[4].props.onClick();
  assert.equal(selected, "help");
  const targets = buttons.map((_, index) => ({ focus() { focused = index; } }));
  const event = (key) => ({ key, preventDefault() { prevented = true; }, currentTarget: { parentElement: { querySelectorAll: () => targets } } });
  for (const [from, key, page, index] of [[0, "ArrowLeft", "help", 4], [4, "ArrowRight", "overview", 0], [2, "Home", "overview", 0], [2, "End", "help", 4]]) {
    prevented = false;
    buttons[from].props.onKeyDown(event(key));
    assert.equal(selected, page);
    assert.equal(focused, index);
    assert.equal(prevented, true);
  }
});
