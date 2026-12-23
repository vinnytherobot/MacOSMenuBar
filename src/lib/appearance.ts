export type MenuBarTheme = "custom" | "auto" | "light" | "dark";
export type ColorScheme = "light" | "dark";

export const DEFAULT_BACKGROUND = "#1c1c1e";
export const DARK_BACKGROUND = "#1c1c1e";
export const LIGHT_BACKGROUND = "#f5f5f7";
export const LIGHT_TEXT = "#f5f5f7";
export const DARK_TEXT = "#1d1d1f";

export const PANEL_STYLE_CLASS = "macos-menubar-panel";
export const PANEL_DARK_CLASS = "macos-menubar-dark";
export const PANEL_LIGHT_CLASS = "macos-menubar-light";
export const MENU_DARK_CLASS = "macos-menubar-menu-dark";
export const MENU_LIGHT_CLASS = "macos-menubar-menu-light";

export interface PanelAppearanceOptions {
  theme: MenuBarTheme;
  systemColorScheme: ColorScheme;
  backgroundColor: string;
  opacityPercent: number;
}

export interface PanelAppearance {
  scheme: ColorScheme;
  backgroundColor: string;
  rgb: [number, number, number];
  textColor: string;
  opacity: number;
}

export function isMenuBarTheme(value: string): value is MenuBarTheme {
  return value === "custom" || value === "auto" || value === "light" || value === "dark";
}

export function parseHexColor(value: string): [number, number, number] | null {
  const hex = value.trim().replace(/^#/, "");
  if (hex.length !== 3 && hex.length !== 6) return null;
  if (!/^[0-9a-fA-F]+$/.test(hex)) return null;

  if (hex.length === 3) {
    const r = Number.parseInt(hex[0] + hex[0], 16);
    const g = Number.parseInt(hex[1] + hex[1], 16);
    const b = Number.parseInt(hex[2] + hex[2], 16);
    return [r, g, b];
  }

  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  return [r, g, b];
}

export function isValidHexColor(value: string): boolean {
  return parseHexColor(value) !== null;
}

export function normalizeHexColor(value: string, fallback = DEFAULT_BACKGROUND): string {
  const rgb = parseHexColor(value) ?? parseHexColor(fallback) ?? [28, 28, 30];
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

export function relativeLuminance(r: number, g: number, b: number): number {
  const channel = (value: number): number => {
    const normalized = Math.min(255, Math.max(0, value)) / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function resolvePanelAppearance(options: PanelAppearanceOptions): PanelAppearance {
  let backgroundColor: string;
  let scheme: ColorScheme;

  if (options.theme === "auto") {
    scheme = options.systemColorScheme;
    backgroundColor = scheme === "light" ? LIGHT_BACKGROUND : DARK_BACKGROUND;
  } else if (options.theme === "light") {
    scheme = "light";
    backgroundColor = LIGHT_BACKGROUND;
  } else if (options.theme === "dark") {
    scheme = "dark";
    backgroundColor = DARK_BACKGROUND;
  } else {
    backgroundColor = normalizeHexColor(options.backgroundColor);
    const rgb = parseHexColor(backgroundColor) ?? [28, 28, 30];
    scheme = relativeLuminance(...rgb) > 0.5 ? "light" : "dark";
  }

  const rgb = parseHexColor(backgroundColor) ?? [28, 28, 30];
  const opacity = Math.min(100, Math.max(0, options.opacityPercent)) / 100;

  return {
    scheme,
    backgroundColor,
    rgb,
    textColor: scheme === "dark" ? LIGHT_TEXT : DARK_TEXT,
    opacity,
  };
}

export function panelInlineStyle(appearance: PanelAppearance): string {
  const [r, g, b] = appearance.rgb;
  return [
    `background-color: rgba(${r}, ${g}, ${b}, ${appearance.opacity.toFixed(2)}) !important;`,
    "background-image: none !important;",
    "box-shadow: none !important;",
    `color: ${appearance.textColor} !important;`,
  ].join(" ");
}

export function panelStyleMarker(appearance: PanelAppearance): string {
  const [r, g, b] = appearance.rgb;
  return `background-color: rgba(${r}, ${g}, ${b}, ${appearance.opacity.toFixed(2)})`;
}
