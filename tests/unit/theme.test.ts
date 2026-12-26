import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio, fromHsl, mix, parseHex, toHex, toHsl } from "@/lib/theme/color";
import {
  ACCENT_PRESETS,
  CSS_NAMES,
  CURSOR_COLORS,
  DARK,
  LIGHT,
  DEFAULT_ACCENT,
  accentStyleSheet,
  checkContrast,
  deriveAccent,
  deriveTokens,
  resolveAccent,
  type Mode,
  type ThemeTokens,
} from "@/lib/theme/theme";

describe("colour maths", () => {
  it("round-trips hex", () => {
    expect(toHex(parseHex("#163260"))).toBe("#163260");
  });

  it("computes WCAG contrast", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    // a known pair: #777777 on white is ~4.48:1
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });

  it("mixes as a solid colour", () => {
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mix(LIGHT.ink, LIGHT.bg, 1)).toBe(LIGHT.ink);
  });

  it("round-trips HSL", () => {
    for (const hex of ["#0006BF", "#163260", "#DC2626", "#FBF9F4", "#808080"]) {
      expect(fromHsl(toHsl(hex))).toBe(hex);
    }
  });
});

describe("tokens", () => {
  const modes: Mode[] = ["light", "dark"];

  it("uses the logo's light surfaces, ink and blue as the default accent (D123)", () => {
    const light = deriveTokens("light");
    expect([light.canvas, light.panel, light.alt, light.rule, light.ink, light.inkMuted]).toEqual([
      "#FFFFFF",
      "#FFFFFF",
      "#F5F7FA",
      "#E3E6EA",
      "#15191C",
      "#5A6470",
    ]);
    expect(light.accent).toBe(DEFAULT_ACCENT);
    expect(DEFAULT_ACCENT).toBe("#2560EB");
    expect(light.accentTint).toBe("#EBF1FD");
  });

  it("gives dark mode the logo's near-black face, never navy, with the light blue pair (D123)", () => {
    const dark = deriveTokens("dark");
    expect([dark.canvas, dark.panel, dark.alt, dark.rule, dark.ink, dark.inkMuted]).toEqual([
      DARK.bg,
      DARK.panel,
      DARK.alt,
      DARK.rule,
      DARK.ink,
      DARK.muted,
    ]);
    expect(dark.canvas).toBe("#15191C");
    // a near-black, not a navy: its channels barely differ (navy #163260 spreads 74 of 255;
    // HSL saturation isn't used because it inflates for colours this dark)
    const channels = [1, 3, 5].map((i) => parseInt(dark.canvas.slice(i, i + 2), 16));
    expect(Math.max(...channels) - Math.min(...channels)).toBeLessThan(13);
    expect([dark.accent, dark.accentTint]).toEqual(["#7DA2FF", "#2A3449"]);
  });

  it("uses the fixed meaning, priority and cursor colours (D119)", () => {
    const light = deriveTokens("light");
    expect([light.good, light.warn, light.bad, light.risk]).toEqual(["#1F7A4D", "#C2410C", "#DC2626", "#FF922B"]);
    // three priorities (D124): high is the red, medium yellow, low blue
    expect([light.prioHigh, light.prioMedium, light.prioLow]).toEqual(["#DC2626", "#CA8A04", "#2563EB"]);
    const dark = deriveTokens("dark");
    expect([dark.good, dark.warn, dark.bad, dark.risk]).toEqual(["#4CC38A", "#FFA94D", "#FF6B6B", "#FFA94D"]);
    expect([light.cursor1, light.cursor2, light.cursor3, light.cursor4, light.cursor5, light.cursor6]).toEqual([...CURSOR_COLORS.light]);
    expect([dark.cursor1, dark.cursor6]).toEqual([CURSOR_COLORS.dark[0], CURSOR_COLORS.dark[5]]);
  });

  it.each(modes)("passes every contrast check in %s mode", (mode) => {
    for (const c of checkContrast(deriveTokens(mode))) {
      expect(c.ratio, `${mode}: ${c.pair} (${c.foreground} on ${c.background})`).toBeGreaterThanOrEqual(c.min);
    }
  });

  it.each(modes)("passes in %s mode with every preset and with awkward custom accents", (mode) => {
    const choices = [...ACCENT_PRESETS.map((p) => p.value), "#FFFF00", "#00FF00", "#FFFFFF", "#000000", "#808080", "#FF00FF"];
    for (const choice of choices) {
      for (const c of checkContrast(deriveTokens(mode, choice))) {
        expect(c.ratio, `${mode} ${choice}: ${c.pair}`).toBeGreaterThanOrEqual(c.min);
      }
    }
  });

  it("keeps the sidebar on the alt surface whatever the accent, with the accent's tint on the current item (D119)", () => {
    for (const mode of modes) {
      for (const choice of [DEFAULT_ACCENT, "#0F7B6C", "#FFFF00"]) {
        const t = deriveTokens(mode, choice);
        expect(t.rail).toBe(t.alt);
        expect(t.railActive).toBe(t.accentTint);
        expect(contrastRatio(t.railInk, t.rail)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.accent, t.railActive)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("only changes an accent's lightness, never its hue", () => {
    const yellow = deriveAccent("#FFD000", "light").accent;
    expect(contrastRatio(yellow, LIGHT.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(yellow, LIGHT.alt)).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(toHsl(yellow).h - toHsl("#FFD000").h)).toBeLessThan(2);
  });

  it("never lets an org or person theme status or priority colours", () => {
    const a = deriveTokens("light", "#7C3AED");
    const b = deriveTokens("light");
    for (const key of ["good", "goodInk", "warn", "bad", "onBad", "risk", "onRisk", "prioHigh", "prioMedium", "prioLow", "cursor1", "cursor6"] as const) {
      expect(a[key]).toBe(b[key]);
    }
    expect(accentStyleSheet("#7C3AED")).not.toMatch(/--(good|warn|bad|risk|on-bad|on-risk|prio|cursor)/);
  });
});

describe("accent resolution", () => {
  it("prefers personal, then org, then the default", () => {
    expect(resolveAccent({ accent: "#0F766E", allowPersonalAccent: true }, "#be185d")).toBe("#BE185D");
    expect(resolveAccent({ accent: "#0F766E", allowPersonalAccent: false }, "#BE185D")).toBe("#0F766E");
    expect(resolveAccent({ accent: null, allowPersonalAccent: true }, null)).toBe(DEFAULT_ACCENT);
    expect(resolveAccent({ accent: "not a colour", allowPersonalAccent: true }, "nope")).toBe(DEFAULT_ACCENT);
  });

  it("emits no style sheet for the default accent and both modes for another", () => {
    expect(accentStyleSheet(DEFAULT_ACCENT)).toBe("");
    const css = accentStyleSheet("#0F766E");
    expect(css).toContain(`--accent:${deriveTokens("light", "#0F766E").accent};`);
    expect(css).toContain(`:root[data-theme="dark"]{--accent:${deriveTokens("dark", "#0F766E").accent};`);
    expect(css).toContain("prefers-color-scheme: dark");
    expect(css).toContain(`--rail:${deriveTokens("light", "#0F766E").rail};`);
    expect(css).toContain(`--rail:${deriveTokens("dark", "#0F766E").rail};`);
  });
});

describe("app/globals.css", () => {
  const css = readFileSync("app/globals.css", "utf8");
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    expect(start, selector).toBeGreaterThan(-1);
    const body = css.slice(start, css.indexOf("}", start));
    return new Map([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim().toUpperCase()]));
  };

  it.each([
    [":root", "light"],
    [':root[data-theme="dark"]', "dark"],
    [':root:not([data-theme="light"])', "dark"],
  ] as const)("%s matches the %s tokens", (selector, mode) => {
    const vars = block(selector);
    const tokens = deriveTokens(mode);
    for (const [token, name] of Object.entries(CSS_NAMES)) {
      expect(vars.get(name), `${selector} --${name}`).toBe(tokens[token as keyof ThemeTokens]);
    }
  });

  it("exposes every token as a Tailwind colour", () => {
    for (const name of Object.values(CSS_NAMES)) expect(css).toContain(`--color-${name}: var(--${name});`);
  });
});
