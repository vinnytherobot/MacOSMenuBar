import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DARK_BACKGROUND,
  DARK_TEXT,
  DEFAULT_BACKGROUND,
  LIGHT_BACKGROUND,
  LIGHT_TEXT,
  normalizeHexColor,
  panelInlineStyle,
  panelStyleMarker,
  parseHexColor,
  relativeLuminance,
  resolvePanelAppearance,
} from "../src/lib/appearance.js";

test("parseHexColor accepts 3 and 6 digit hex colors", () => {
  assert.deepEqual(parseHexColor("#abc"), [170, 187, 204]);
  assert.deepEqual(parseHexColor("1C1C1E"), [28, 28, 30]);
  assert.deepEqual(parseHexColor("  #ff00aa  "), [255, 0, 170]);
});

test("parseHexColor rejects malformed values", () => {
  assert.equal(parseHexColor("#12"), null);
  assert.equal(parseHexColor("#zzzzzz"), null);
  assert.equal(parseHexColor(""), null);
  assert.equal(parseHexColor("#1234"), null);
});

test("normalizeHexColor returns lowercase six digit hex with fallback", () => {
  assert.equal(normalizeHexColor("#ABC"), "#aabbcc");
  assert.equal(normalizeHexColor("not-a-color"), DEFAULT_BACKGROUND);
  assert.equal(normalizeHexColor("not-a-color", "#123456"), "#123456");
  assert.equal(normalizeHexColor("nope", "also-bad"), "#1c1c1e");
});

test("relativeLuminance spans black to white", () => {
  assert.equal(relativeLuminance(0, 0, 0), 0);
  assert.equal(relativeLuminance(255, 255, 255), 1);
  assert.ok(relativeLuminance(28, 28, 30) < 0.05);
});

test("custom theme derives scheme and text color from background luminance", () => {
  const dark = resolvePanelAppearance({
    theme: "custom",
    systemColorScheme: "light",
    backgroundColor: "#1c1c1e",
    opacityPercent: 80,
  });
  assert.equal(dark.scheme, "dark");
  assert.equal(dark.backgroundColor, "#1c1c1e");
  assert.equal(dark.textColor, LIGHT_TEXT);
  assert.equal(dark.opacity, 0.8);

  const light = resolvePanelAppearance({
    theme: "custom",
    systemColorScheme: "dark",
    backgroundColor: "#f5f5f7",
    opacityPercent: 100,
  });
  assert.equal(light.scheme, "light");
  assert.equal(light.textColor, DARK_TEXT);
  assert.equal(light.opacity, 1);
});

test("auto theme follows the GNOME color scheme", () => {
  const dark = resolvePanelAppearance({
    theme: "auto",
    systemColorScheme: "dark",
    backgroundColor: "#ffffff",
    opacityPercent: 50,
  });
  assert.equal(dark.scheme, "dark");
  assert.equal(dark.backgroundColor, DARK_BACKGROUND);

  const light = resolvePanelAppearance({
    theme: "auto",
    systemColorScheme: "light",
    backgroundColor: "#000000",
    opacityPercent: 50,
  });
  assert.equal(light.scheme, "light");
  assert.equal(light.backgroundColor, LIGHT_BACKGROUND);
});

test("forced themes override custom color and system scheme", () => {
  const light = resolvePanelAppearance({
    theme: "light",
    systemColorScheme: "dark",
    backgroundColor: "#000000",
    opacityPercent: 75,
  });
  assert.equal(light.scheme, "light");
  assert.equal(light.backgroundColor, LIGHT_BACKGROUND);
  assert.equal(light.textColor, DARK_TEXT);

  const dark = resolvePanelAppearance({
    theme: "dark",
    systemColorScheme: "light",
    backgroundColor: "#ffffff",
    opacityPercent: 75,
  });
  assert.equal(dark.scheme, "dark");
  assert.equal(dark.backgroundColor, DARK_BACKGROUND);
  assert.equal(dark.textColor, LIGHT_TEXT);
});

test("opacity is clamped between 0 and 1 and style contains marker", () => {
  const base = {
    theme: "custom" as const,
    systemColorScheme: "dark" as const,
    backgroundColor: "#123456",
  };
  assert.equal(resolvePanelAppearance({ ...base, opacityPercent: -20 }).opacity, 0);
  assert.equal(resolvePanelAppearance({ ...base, opacityPercent: 250 }).opacity, 1);

  const appearance = resolvePanelAppearance({ ...base, opacityPercent: 80 });
  const style = panelInlineStyle(appearance);
  const marker = panelStyleMarker(appearance);
  assert.ok(style.includes(marker));
  assert.ok(style.includes("!important"));
  assert.ok(style.includes(appearance.textColor));
});
