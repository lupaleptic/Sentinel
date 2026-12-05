import test from "node:test";
import assert from "node:assert/strict";
import { viewportScale } from "../lib/viewport-fit.ts";

test("a dashboard that already fits keeps its original text and control sizes", () => {
  assert.equal(viewportScale(900, scale => scale * 720), 1);
  assert.equal(viewportScale(0, () => 720), 1);
});

test("short desktop viewports fit every panel without increasing the content beyond the available height", () => {
  for (const available of [360, 540, 650, 768, 900]) {
    const measure = scale => 1040 * scale;
    const scale = viewportScale(available, measure);
    assert.ok(scale > 0 && scale <= 1);
    assert.ok(measure(scale) <= available - 2);
    assert.ok(available - 2 - measure(scale) < 2);
  }
});

test("fitting remeasures wrapping and finds the largest fitting layout", () => {
  const measure = scale => (scale >= 0.8 ? 900 : 700) * scale;
  const scale = viewportScale(650, measure);
  assert.ok(scale < 0.8 && scale > 0.798);
  assert.ok(measure(scale) < 650);
  assert.ok(measure(scale + 0.002) > 650);
  assert.equal(viewportScale(1100, measure), 1);
});
