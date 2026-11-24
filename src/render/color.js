// @ts-check
// 颜色和样式的 SGR 输出。解析规则参照 Codex 0.172.0：
//   codex-rs/tui/src/ui_tree/theme.rs（Color::resolve、terminal_color）
//   codex-rs/tui/src/terminal_palette.rs（best_color_for_color_level、XTERM_COLORS）
//   codex-rs/tui/src/color.rs（perceptual_distance，CIE76）
//   codex-rs/tui/src/bottom_pane/status_line_style.rs（status-* 的 ANSI 兜底色）
// 和 Codex 一致的部分：ANSI 名字在任何色深下都按名字输出（white 是 ANSI 7）；
// hex 在 truecolor 下原样输出，256 色时取 CIE76 最近的 xterm 16–255 号，16 色时丢掉（终端默认色）；
// 主题色在 16 色时丢掉，status-* 在 16 色时退回各自的 ANSI 色。
// 近似的部分：Codex 从当前语法主题取主题色和 status-* 的 RGB，这里固定用它深色背景下的默认主题
// catppuccin-mocha 的近似色值。颜色以真实 Codex 为准。
/** @typedef {"truecolor" | "256" | "16"} ColorLevel */
/** @typedef {import("./text.js").Paint} Paint */
/** @typedef {[number, number, number]} Rgb */

const ANSI = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];
const [GREEN, MAGENTA, CYAN] = [2, 5, 6];

/** 主题色的近似值；16 色时丢掉 @type {Record<string, Rgb>} */
const THEME_COLORS = {
  primary: [0xcd, 0xd6, 0xf4],
  surface: [0x1e, 0x1e, 0x2e],
  accent: [0xcb, 0xa6, 0xf7],
};

/** status-* 的近似值和 Codex 的 ANSI 兜底色 @type {Record<string, { rgb: Rgb, fallback: number }>} */
const STATUS_COLORS = {
  "status-model": { rgb: [0xf9, 0xe2, 0xaf], fallback: CYAN },
  "status-path": { rgb: [0xa6, 0xe3, 0xa1], fallback: GREEN },
  "status-branch": { rgb: [0x89, 0xb4, 0xfa], fallback: MAGENTA },
  "status-state": { rgb: [0xcb, 0xa6, 0xf7], fallback: CYAN },
  "status-usage": { rgb: [0xfa, 0xb3, 0x87], fallback: GREEN },
  "status-limit": { rgb: [0xfa, 0xb3, 0x87], fallback: MAGENTA },
  "status-metadata": { rgb: [0x93, 0x99, 0xb2], fallback: CYAN },
  "status-mode": { rgb: [0xcb, 0xa6, 0xf7], fallback: CYAN },
  "status-thread": { rgb: [0xf3, 0x8b, 0xa8], fallback: MAGENTA },
  "status-progress": { rgb: [0xa6, 0xe3, 0xa1], fallback: GREEN },
};

/**
 * 解析后的终端颜色：ANSI 0–7、xterm 索引、RGB，或 null（终端默认色）。
 * @typedef {{ ansi: number } | { index: number } | { rgb: Rgb } | null} TerminalColor
 */

/**
 * @param {string} color @param {ColorLevel} level
 * @returns {TerminalColor}
 */
function resolve(color, level) {
  const ansi = ANSI.indexOf(color);
  if (ansi >= 0) return { ansi };
  const theme = THEME_COLORS[color];
  if (theme) return level === "16" ? null : fit(theme, level);
  const status = STATUS_COLORS[color];
  if (status) return level === "16" ? { ansi: status.fallback } : fit(status.rgb, level);
  const rgb = parseHex(color);
  if (rgb === null || level === "16") return null;
  return fit(rgb, level);
}

/** @param {Rgb} rgb @param {ColorLevel} level @returns {TerminalColor} */
function fit(rgb, level) {
  return level === "256" ? { index: nearestXterm(rgb) } : { rgb };
}

/** @param {string} hex @returns {Rgb | null} */
function parseHex(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return null;
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

/** xterm 16–255 号：6×6×6 色立方加 24 级灰阶（和 Codex 的 XTERM_COLORS 表一致） @type {Rgb[]} */
const XTERM_FIXED = (() => {
  const levels = [0, 95, 135, 175, 215, 255];
  /** @type {Rgb[]} */
  const out = [];
  for (let i = 0; i < 216; i++) {
    out.push([/** @type {number} */ (levels[Math.floor(i / 36)]), /** @type {number} */ (levels[Math.floor(i / 6) % 6]), /** @type {number} */ (levels[i % 6])]);
  }
  for (let k = 0; k < 24; k++) out.push([8 + 10 * k, 8 + 10 * k, 8 + 10 * k]);
  return out;
})();
const XTERM_LAB = XTERM_FIXED.map(lab);

/** 距离相同时取靠前的索引（和 Rust Iterator::min_by 一致） @param {Rgb} rgb */
function nearestXterm(rgb) {
  const target = lab(rgb);
  let best = 0;
  let bestDistance = Infinity;
  XTERM_LAB.forEach((candidate, i) => {
    const d = Math.hypot(candidate[0] - target[0], candidate[1] - target[1], candidate[2] - target[2]);
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return best + 16;
}

/** sRGB → CIE Lab（D65），对应 Codex color.rs 的 perceptual_distance @param {Rgb} rgb @returns {Rgb} */
function lab([r, g, b]) {
  /** @param {number} c */
  const linear = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const x = (lr * 0.4124 + lg * 0.3576 + lb * 0.1805) / 0.95047;
  const y = lr * 0.2126 + lg * 0.7152 + lb * 0.0722;
  const z = (lr * 0.0193 + lg * 0.1192 + lb * 0.9505) / 1.08883;
  /** @param {number} t */
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** @param {TerminalColor} color @param {30 | 40} base @returns {string | null} */
function sgrColor(color, base) {
  if (color === null) return null;
  if ("ansi" in color) return String(base + color.ansi);
  if ("index" in color) return `${base + 8};5;${color.index}`;
  return `${base + 8};2;${color.rgb.join(";")}`;
}

/**
 * 给一段文字加上样式。没有任何样式时原样返回；有链接时外面再包一层 OSC 8 超链接。
 * @param {string} text @param {Paint} paint @param {ColorLevel} level
 */
export function styleRun(text, paint, level) {
  const codes = [];
  if (paint.bold) codes.push("1");
  if (paint.italic) codes.push("3");
  if (paint.underline) codes.push("4");
  const fg = paint.fg === null ? null : sgrColor(resolve(paint.fg, level), 30);
  const bg = paint.bg === null ? null : sgrColor(resolve(paint.bg, level), 40);
  if (fg !== null) codes.push(fg);
  if (bg !== null) codes.push(bg);
  const body = codes.length > 0 ? `\u001b[${codes.join(";")}m${text}\u001b[0m` : text;
  return paint.href === null ? body : `\u001b]8;;${paint.href}\u001b\\${body}\u001b]8;;\u001b\\`;
}
