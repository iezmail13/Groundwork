import { contrastRatio, isHex, mix, normalizeHex, toHsl, withLightness } from "./color";

// Semantic colour tokens (D123, after D119, with D84 and D85). The palette
// follows the logo: white with the app icon's off-white "alt" surface and the
// logo's ink in light mode; the logo's near-black face (#15191C) in dark mode.
// The logo's blue is the brand and default accent (buttons, links, active
// states and focus), and an org's or person's chosen accent
// still replaces it. Meaning colours (ok, warn, bad, risk), priority colours
// and whiteboard cursor colours are fixed for everyone. Every token has a
// light and a dark value: app/globals.css holds them as custom properties,
// and a unit test keeps the two in step and checks contrast in both modes.

export const LIGHT = {
  bg: "#FFFFFF",
  panel: "#FFFFFF",
  alt: "#F5F7FA",
  rule: "#E3E6EA",
  ink: "#15191C",
  muted: "#5A6470",
  // the logo's #2F6BFF, a step deeper so it passes 4.5:1 on the alt surface too
  brand: "#2560EB",
  brandTint: "#EBF1FD",
} as const;
export const DARK = {
  bg: "#15191C",
  panel: "#1B2024",
  alt: "#1F2428",
  rule: "#30363C",
  ink: "#F2F4F6",
  muted: "#A3ABB3",
  // the logo's blue, lightened for the dark face
  brand: "#7DA2FF",
  brandTint: "#2A3449",
} as const;
export const WHITE = "#FFFFFF";
/** The navy and bone that project colours (lib/palette.ts) are still drawn from. */
export const NAVY_900 = "#163260";
export const BONE_50 = "#FBF9F4";
export const BONE_300 = "#DDD6C8";
/** The logo blue (D123). Its dark-mode pair is #7DA2FF on the #2A3449 tint. */
export const DEFAULT_ACCENT = LIGHT.brand;

/** One colour per editor on a whiteboard (D119), light and dark. */
export const CURSOR_COLORS: Record<Mode, readonly string[]> = {
  light: ["#2560EB", "#C2328F", "#0B7A7C", "#7048E8", "#8A5A2B", "#4B5563"],
  dark: ["#7DA2FF", "#E77BBF", "#3FC1C3", "#A98EF7", "#D29A63", "#A3AAB5"],
};

/** Text must reach 4.5:1; chart marks, dots and icons 3:1 (D85). */
export const MIN_CONTRAST = 4.5;
export const MIN_MARK_CONTRAST = 3;

export type Mode = "light" | "dark";

export type AccentTokens = {
  accent: string; // buttons, links, active states, focus
  onAccent: string; // text on a filled accent
  accentTint: string; // selected rows, active nav, accent badges
};

export type StatusTokens = {
  good: string; // ok: marks, outlines and text
  goodInk: string; // text
  goodTint: string; // quiet backgrounds
  warn: string;
  warnInk: string;
  warnTint: string;
  bad: string; // filled Overdue badges, row edges
  badInk: string;
  badTint: string;
  onBad: string; // text on a filled bad badge
  risk: string; // filled At risk badges, row edges
  riskInk: string; // risk as text
  onRisk: string; // text on a filled risk badge
};

export type PriorityTokens = {
  prioCritical: string;
  prioHigh: string;
  prioMedium: string;
  prioLow: string;
  /** The dark outline and label colour that always goes with prio-medium (yellow). */
  prioMediumInk: string;
};

export type CursorTokens = {
  cursor1: string;
  cursor2: string;
  cursor3: string;
  cursor4: string;
  cursor5: string;
  cursor6: string;
};

export type ThemeTokens = AccentTokens &
  StatusTokens &
  PriorityTokens &
  CursorTokens & {
    canvas: string; // main work area
    panel: string; // bordered panels
    alt: string; // the sidebar, the tab strip and quiet fills
    rule: string; // borders and rules
    ink: string; // body text
    inkMuted: string; // secondary text
    rail: string; // sidebar
    railInk: string;
    railInkMuted: string;
    railHover: string;
    railActive: string; // the current sidebar item: the brand tint
    railActiveInk: string;
    tint: string; // a quiet wash for drop targets and selected rows
    chart1: string; // neutral chart series: blue, from the accent
    chart2: string;
    chart3: string;
    chart4: string;
    chart5: string;
  };

/** Meaning and priority colours, never themeable (D84, D119). */
const FIXED: Record<Mode, StatusTokens & PriorityTokens> = {
  light: {
    good: "#1F7A4D",
    goodInk: "#1F7A4D",
    goodTint: mix("#1F7A4D", LIGHT.bg, 0.08),
    warn: "#C2410C",
    warnInk: "#C2410C",
    warnTint: mix("#C2410C", LIGHT.bg, 0.08),
    bad: "#DC2626",
    badInk: "#C81E1E",
    badTint: mix("#DC2626", LIGHT.bg, 0.08),
    onBad: WHITE,
    risk: "#FF922B",
    riskInk: "#C2410C",
    onRisk: LIGHT.ink,
    prioCritical: "#DC2626",
    prioHigh: "#EA580C",
    prioMedium: "#CA8A04",
    prioLow: "#2563EB",
    prioMediumInk: LIGHT.ink,
  },
  dark: {
    good: "#4CC38A",
    goodInk: "#4CC38A",
    goodTint: mix("#4CC38A", DARK.bg, 0.12),
    warn: "#FFA94D",
    warnInk: "#FFA94D",
    warnTint: mix("#FFA94D", DARK.bg, 0.12),
    bad: "#FF6B6B",
    badInk: "#FF6B6B",
    badTint: mix("#FF6B6B", DARK.bg, 0.12),
    onBad: DARK.bg,
    risk: "#FFA94D",
    riskInk: "#FFA94D",
    onRisk: DARK.bg,
    prioCritical: "#FF6B6B",
    prioHigh: "#FB923C",
    prioMedium: "#FACC15",
    prioLow: "#60A5FA",
    prioMediumInk: DARK.ink,
  },
};

function cursors(mode: Mode): CursorTokens {
  const [cursor1, cursor2, cursor3, cursor4, cursor5, cursor6] = CURSOR_COLORS[mode] as [string, string, string, string, string, string];
  return { cursor1, cursor2, cursor3, cursor4, cursor5, cursor6 };
}

/** Surfaces and text for each mode. */
function surfaces(mode: Mode) {
  const s = mode === "light" ? LIGHT : DARK;
  return {
    canvas: s.bg,
    panel: s.panel,
    alt: s.alt,
    rule: s.rule,
    ink: s.ink,
    inkMuted: s.muted,
    tint: mix(s.ink, s.bg, mode === "light" ? 0.035 : 0.06),
  };
}

/**
 * The accent for one mode (D85). The logo blue keeps its exact pairs; any
 * other choice is lightness-adjusted until it passes 4.5:1 as text on the
 * canvas, the alt surface and its tint, with 4.5:1 text on it. Light mode
 * darkens an accent that's too light; dark mode lightens it, starting no
 * darker than 71% lightness.
 */
export function deriveAccent(choice: string = DEFAULT_ACCENT, mode: Mode = "light"): AccentTokens {
  const base = isHex(choice) ? normalizeHex(choice) : DEFAULT_ACCENT;
  const { canvas, alt, ink } = surfaces(mode);
  if (base === DEFAULT_ACCENT) {
    const s = mode === "light" ? LIGHT : DARK;
    return { accent: s.brand, onAccent: pickOn(s.brand, mode), accentTint: s.brandTint };
  }
  const tintOf = (accent: string) => mix(accent, canvas, mode === "light" ? 0.09 : 0.2);
  const passes = (accent: string) => {
    const onAccent = pickOn(accent, mode);
    return (
      contrastRatio(accent, canvas) >= MIN_CONTRAST &&
      contrastRatio(accent, alt) >= MIN_CONTRAST &&
      contrastRatio(accent, tintOf(accent)) >= MIN_CONTRAST &&
      contrastRatio(onAccent, accent) >= MIN_CONTRAST
    );
  };
  let l = toHsl(base).l;
  if (mode === "dark") l = Math.max(l, 0.71);
  let accent = withLightness(base, l);
  for (let i = 0; i < 100 && !passes(accent); i++) {
    l += mode === "light" ? -0.01 : 0.01;
    accent = withLightness(base, l);
  }
  // a hue that can't pass at any lightness falls back to the text colour
  if (!passes(accent)) accent = ink;
  return { accent, onAccent: pickOn(accent, mode), accentTint: tintOf(accent) };
}

type RailTokens = Pick<ThemeTokens, "rail" | "railInk" | "railInkMuted" | "railHover" | "railActive" | "railActiveInk">;

/**
 * The sidebar (D119). It is the quiet alt surface in both modes, whatever the
 * accent; only the current item takes the accent's tint, with the accent's
 * filled icon on it.
 */
export function deriveRail(choice: string = DEFAULT_ACCENT, mode: Mode = "light"): RailTokens {
  const s = surfaces(mode);
  return {
    rail: s.alt,
    railInk: s.ink,
    railInkMuted: s.inkMuted,
    railHover: mix(s.ink, s.alt, mode === "light" ? 0.05 : 0.07),
    railActive: deriveAccent(choice, mode).accentTint,
    railActiveInk: s.ink,
  };
}

/** White on dark accents, the dark canvas on light ones: whichever reads better. */
function pickOn(accent: string, mode: Mode): string {
  const dark = mode === "light" ? LIGHT.ink : DARK.bg;
  const light = mode === "light" ? WHITE : DARK.ink;
  return contrastRatio(light, accent) >= contrastRatio(dark, accent) ? light : dark;
}

/** Five neutral chart series from the accent: full, two shades, two tints, all at 3:1 or more. */
function chartSeries(accent: string, mode: Mode): string[] {
  const { canvas, ink } = surfaces(mode);
  const raw = [accent, mix(accent, ink, 0.6), mix(accent, canvas, 0.7), mix(accent, ink, 0.3), mix(accent, canvas, 0.55)];
  return raw.map((c) => {
    let color = c;
    // keep each mark at 3:1 against the canvas
    for (let i = 0; i < 20 && contrastRatio(color, canvas) < MIN_MARK_CONTRAST; i++) color = mix(color, ink, 0.9);
    return color;
  });
}

/** Every token for one mode and accent choice. */
export function deriveTokens(mode: Mode = "light", accentChoice: string = DEFAULT_ACCENT): ThemeTokens {
  const accent = deriveAccent(accentChoice, mode);
  const [chart1, chart2, chart3, chart4, chart5] = chartSeries(accent.accent, mode) as [string, string, string, string, string];
  return {
    ...surfaces(mode),
    ...deriveRail(accentChoice, mode),
    ...accent,
    ...FIXED[mode],
    ...cursors(mode),
    chart1,
    chart2,
    chart3,
    chart4,
    chart5,
  };
}

/** The accent in force (D84): personal (if the org allows it) → org → cobalt. */
export function resolveAccent(org: { accent: string | null; allowPersonalAccent: boolean }, personal: string | null): string {
  if (org.allowPersonalAccent && personal && isHex(personal)) return normalizeHex(personal);
  if (org.accent && isHex(org.accent)) return normalizeHex(org.accent);
  return DEFAULT_ACCENT;
}

/** The accent presets offered in Settings → Branding and Profile. */
export const ACCENT_PRESETS: { value: string; name: string }[] = [
  { value: "#2560EB", name: "Groundwork blue" },
  { value: "#163260", name: "Navy" },
  { value: "#0F766E", name: "Teal" },
  { value: "#15803D", name: "Forest" },
  { value: "#7C3AED", name: "Violet" },
  { value: "#BE185D", name: "Raspberry" },
  { value: "#B45309", name: "Copper" },
  { value: "#334155", name: "Slate" },
];

export type ContrastCheck = { pair: string; foreground: string; background: string; ratio: number; min: number; passes: boolean };

type Key = keyof ThemeTokens;
const TEXT: { pair: string; fg: Key; bg: Key }[] = [
  { pair: "Text on the work area", fg: "ink", bg: "canvas" },
  { pair: "Text on panels", fg: "ink", bg: "panel" },
  { pair: "Secondary text on the work area", fg: "inkMuted", bg: "canvas" },
  { pair: "Secondary text on panels", fg: "inkMuted", bg: "panel" },
  { pair: "Sidebar text", fg: "railInk", bg: "rail" },
  { pair: "Secondary sidebar text", fg: "railInkMuted", bg: "rail" },
  { pair: "Sidebar text on hover", fg: "railInk", bg: "railHover" },
  { pair: "Current sidebar item", fg: "railActiveInk", bg: "railActive" },
  { pair: "Links on the work area", fg: "accent", bg: "canvas" },
  { pair: "Links on panels", fg: "accent", bg: "panel" },
  { pair: "Accent text on its tint", fg: "accent", bg: "accentTint" },
  { pair: "Filled button text", fg: "onAccent", bg: "accent" },
  { pair: "Good text", fg: "goodInk", bg: "canvas" },
  { pair: "Good text on its tint", fg: "goodInk", bg: "goodTint" },
  { pair: "Warning text", fg: "warnInk", bg: "canvas" },
  { pair: "Warning text on its tint", fg: "warnInk", bg: "warnTint" },
  { pair: "Bad text", fg: "badInk", bg: "canvas" },
  { pair: "Bad text on its tint", fg: "badInk", bg: "badTint" },
  { pair: "Overdue badge text", fg: "onBad", bg: "bad" },
  { pair: "At risk badge text", fg: "onRisk", bg: "risk" },
  { pair: "Risk text", fg: "riskInk", bg: "canvas" },
  { pair: "Text on the alt surface", fg: "ink", bg: "alt" },
  { pair: "Secondary text on the alt surface", fg: "inkMuted", bg: "alt" },
  { pair: "Links on the alt surface", fg: "accent", bg: "alt" },
  { pair: "Medium priority label", fg: "prioMediumInk", bg: "canvas" },
];
const MARKS: { pair: string; fg: Key; bg: Key }[] = [
  { pair: "Good mark", fg: "good", bg: "canvas" },
  { pair: "Warning mark", fg: "warn", bg: "canvas" },
  { pair: "Bad mark", fg: "bad", bg: "canvas" },
  { pair: "Critical priority flag", fg: "prioCritical", bg: "canvas" },
  { pair: "High priority flag", fg: "prioHigh", bg: "canvas" },
  // yellow always carries a dark outline, which is what has to stand out
  { pair: "Medium priority flag outline", fg: "prioMediumInk", bg: "canvas" },
  { pair: "Low priority flag", fg: "prioLow", bg: "canvas" },
  { pair: "Chart series 1", fg: "chart1", bg: "canvas" },
  { pair: "Chart series 2", fg: "chart2", bg: "canvas" },
  { pair: "Chart series 3", fg: "chart3", bg: "canvas" },
  { pair: "Chart series 4", fg: "chart4", bg: "canvas" },
  { pair: "Chart series 5", fg: "chart5", bg: "canvas" },
  { pair: "Focus ring", fg: "accent", bg: "canvas" },
  { pair: "Accent icon on the current sidebar item", fg: "accent", bg: "railActive" },
  { pair: "Cursor colour 1", fg: "cursor1", bg: "canvas" },
  { pair: "Cursor colour 2", fg: "cursor2", bg: "canvas" },
  { pair: "Cursor colour 3", fg: "cursor3", bg: "canvas" },
  { pair: "Cursor colour 4", fg: "cursor4", bg: "canvas" },
  { pair: "Cursor colour 5", fg: "cursor5", bg: "canvas" },
  { pair: "Cursor colour 6", fg: "cursor6", bg: "canvas" },
];

export function checkContrast(tokens: ThemeTokens): ContrastCheck[] {
  const run = (list: typeof TEXT, min: number) =>
    list.map(({ pair, fg, bg }) => {
      const ratio = contrastRatio(tokens[fg], tokens[bg]);
      return { pair, foreground: tokens[fg], background: tokens[bg], ratio, min, passes: ratio >= min };
    });
  return [...run(TEXT, MIN_CONTRAST), ...run(MARKS, MIN_MARK_CONTRAST)];
}

/** Custom-property names in app/globals.css, by token. */
export const CSS_NAMES: Record<Key, string> = {
  canvas: "canvas",
  panel: "panel",
  alt: "alt",
  rule: "rule",
  ink: "ink",
  inkMuted: "ink-muted",
  rail: "rail",
  railInk: "rail-ink",
  railInkMuted: "rail-ink-muted",
  railHover: "rail-hover",
  railActive: "rail-active",
  railActiveInk: "rail-active-ink",
  tint: "tint",
  accent: "accent",
  onAccent: "on-accent",
  accentTint: "accent-tint",
  good: "good",
  goodInk: "good-ink",
  goodTint: "good-tint",
  warn: "warn",
  warnInk: "warn-ink",
  warnTint: "warn-tint",
  bad: "bad",
  badInk: "bad-ink",
  badTint: "bad-tint",
  onBad: "on-bad",
  risk: "risk",
  riskInk: "risk-ink",
  onRisk: "on-risk",
  prioCritical: "prio-critical",
  prioHigh: "prio-high",
  prioMedium: "prio-medium",
  prioLow: "prio-low",
  prioMediumInk: "prio-medium-ink",
  chart1: "chart-1",
  chart2: "chart-2",
  chart3: "chart-3",
  chart4: "chart-4",
  chart5: "chart-5",
  cursor1: "cursor-1",
  cursor2: "cursor-2",
  cursor3: "cursor-3",
  cursor4: "cursor-4",
  cursor5: "cursor-5",
  cursor6: "cursor-6",
};

/** The accent-dependent declarations for one mode, e.g. for an org's or person's accent. */
export function accentDeclarations(choice: string, mode: Mode): string {
  const t = deriveTokens(mode, choice);
  const keys: Key[] = [
    "accent",
    "onAccent",
    "accentTint",
    "chart1",
    "chart2",
    "chart3",
    "chart4",
    "chart5",
    "rail",
    "railInk",
    "railInkMuted",
    "railHover",
    "railActive",
    "railActiveInk",
  ];
  return keys.map((k) => `--${CSS_NAMES[k]}:${t[k]};`).join("");
}

/**
 * A style sheet that applies an accent other than the default in both modes.
 * The input is validated hex, so the output is safe to inline.
 */
export function accentStyleSheet(choice: string): string {
  if (normalizeHex(choice) === DEFAULT_ACCENT) return "";
  const light = accentDeclarations(choice, "light");
  const dark = accentDeclarations(choice, "dark");
  return `:root{${light}}:root[data-theme="dark"]{${dark}}@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${dark}}}`;
}
