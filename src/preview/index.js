// @ts-check
// preview：不打开 Codex，用预设场景回放消息处理函数，再经渲染器输出画廊。
import { SNAPSHOT_KEY, createHandler, themeUri } from "../protocol.js";
import { renderUiTree } from "../render/index.js";
import { THEMES } from "../themes/index.js";
import { SCENARIOS, SCENARIO_EPOCH_MS } from "./scenarios.js";

/**
 * @typedef {import("../../types/statusline.js").UiTree} UiTree
 * @typedef {import("../themes/index.js").Theme} Theme
 * @typedef {import("./scenarios.js").Scenario} Scenario
 */

/** Codex 在 Statusline 左侧缩进的列数：Statusline 实际可用宽度 = 终端宽度 − 2 */
const CODEX_STATUSLINE_INSET = 2;

/**
 * 用假时钟把场景的 Snapshot 序列依次喂给消息处理函数，返回最后一帧的 UI Tree。
 * 每次回放使用新的处理函数，场景之间不共享会话历史。
 * @param {Theme} theme @param {Scenario} scenario
 * @returns {UiTree}
 */
export function replayScenario(theme, scenario) {
  let clock = SCENARIO_EPOCH_MS;
  const handle = createHandler({ now: () => clock, themes: [theme], git: () => scenario.git ?? null });
  /** @type {UiTree} */
  let tree = null;
  scenario.frames.forEach(({ at, snapshot }, i) => {
    clock = SCENARIO_EPOCH_MS + at * 1000;
    const reply = /** @type {any} */ (
      handle({
        jsonrpc: "2.0",
        id: i + 1,
        method: "resources/read",
        params: { uri: themeUri(theme), _meta: { [SNAPSHOT_KEY]: snapshot } },
      })
    );
    tree = JSON.parse(reply.result.contents[0].text);
  });
  return tree;
}

/**
 * 渲染一个场景的最后一帧。columns 是终端宽度，Statusline 按 columns − 2 列渲染（Codex 在 Statusline 左侧缩进 2 列）。
 * @param {Theme} theme @param {Scenario} scenario
 * @param {{ columns: number, color?: boolean }} options
 * @returns {string}
 */
export function renderScenario(theme, scenario, { columns, color = true }) {
  return renderUiTree(replayScenario(theme, scenario), { width: columns - CODEX_STATUSLINE_INSET, color });
}

const DEFAULT_COLUMNS = 100;

function usage() {
  return `Usage: codex-statusline-themes preview [options]

Render every theme in every preset scenario without opening Codex.

Options:
  --theme <id>       Show only this theme (${THEMES.map((t) => t.id).join(", ")})
  --scenario <id>    Show only this scenario (${SCENARIOS.map((s) => s.id).join(", ")})
  --width <N>        Terminal width in columns (default: the current terminal, or ${DEFAULT_COLUMNS}).
                     The statusline is rendered at N - 2 columns, because Codex
                     indents the statusline by 2 columns.
  --no-color         Print plain text without escape sequences
  -h, --help         Show this help
`;
}

class UsageError extends Error {}

/**
 * @typedef {{ help: boolean, theme: string | null, scenario: string | null, width: string | null, color: boolean }} PreviewArgs
 * @param {readonly string[]} args
 * @returns {PreviewArgs}
 */
function parseArgs(args) {
  /** @type {PreviewArgs} */
  const parsed = { help: false, theme: null, scenario: null, width: null, color: true };
  for (let i = 0; i < args.length; i++) {
    const [flag, inline] = args[i].startsWith("--") && args[i].includes("=") ? args[i].split(/=(.*)/s) : [args[i], null];
    /** 取选项的值：支持 `--flag value` 和 `--flag=value` 两种写法 */
    const value = () => {
      const v = inline ?? args[++i];
      if (v === undefined) throw new UsageError(`missing value for ${flag}`);
      return v;
    };
    if (flag === "-h" || flag === "--help") parsed.help = true;
    else if (flag === "--no-color") parsed.color = false;
    else if (flag === "--theme") parsed.theme = value();
    else if (flag === "--scenario") parsed.scenario = value();
    else if (flag === "--width") parsed.width = value();
    else throw new UsageError(`unknown option: ${args[i]}`);
  }
  return parsed;
}

/**
 * preview 命令。返回退出码和输出文本：code 为 0 时输出写到 stdout，否则写到 stderr。
 * @param {readonly string[]} args `preview` 之后的参数
 * @param {{ columns?: number }} [env] columns：当前终端宽度，缺省时用 100
 * @returns {{ code: number, output: string }}
 */
export function runPreview(args, env = {}) {
  try {
    const opts = parseArgs(args);
    if (opts.help) return { code: 0, output: usage() };
    return { code: 0, output: gallery(opts, env.columns ?? DEFAULT_COLUMNS) };
  } catch (err) {
    if (err instanceof UsageError) return { code: 2, output: `codex-statusline-themes preview: ${err.message}\n\n${usage()}` };
    throw err;
  }
}

/**
 * @param {PreviewArgs} opts @param {number} defaultColumns
 * @returns {string}
 */
function gallery(opts, defaultColumns) {
  const themes = THEMES.filter((t) => opts.theme === null || t.id === opts.theme);
  if (themes.length === 0) throw new UsageError(`unknown theme: ${opts.theme}`);
  const scenarios = SCENARIOS.filter((s) => opts.scenario === null || s.id === opts.scenario);
  if (scenarios.length === 0) throw new UsageError(`unknown scenario: ${opts.scenario}`);
  let columns = defaultColumns;
  if (opts.width !== null) {
    columns = /^\d+$/.test(opts.width) ? Number(opts.width) : NaN;
    if (!(columns > CODEX_STATUSLINE_INSET)) throw new UsageError(`--width must be an integer greater than ${CODEX_STATUSLINE_INSET}: ${opts.width}`);
  }

  const indent = " ".repeat(CODEX_STATUSLINE_INSET);
  const blocks = [];
  for (const theme of themes) {
    for (const scenario of scenarios) {
      const body = renderScenario(theme, scenario, { columns, color: opts.color });
      blocks.push(
        `── ${theme.title} (${theme.id}) · ${scenario.title} (${scenario.id}) ──\n` +
          body.split("\n").map((line) => indent + line).join("\n"),
      );
    }
  }
  return blocks.join("\n\n") + "\n";
}
