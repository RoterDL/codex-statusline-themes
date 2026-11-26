# codex-statusline-themes

English | [简体中文](README.zh-CN.md)

Six switchable statusline Themes for the [Codex CLI](https://github.com/openai/codex). The package is one stdio MCP server with no runtime dependencies. Each Theme is a separate Provider in Codex's `/statusline` picker: Capsule (recommended), Zen, Aurora, Mission Control, Vitals and Quest.

Terms used below:

- **Statusline**: the line (or lines) at the bottom of the Codex TUI that shows session state.
- **Theme**: a named visual style. It picks the colors, symbols and Segments.
- **Segment**: one piece of information in the Statusline, for example the model or the context usage.
- **Provider**: one entry in the Codex `/statusline` picker. Each Theme is one Provider.
- **Snapshot**: the session state that Codex sends with every read.
- **UI Tree**: the node tree that a Provider returns to Codex.
- **Alert Level**: how serious a usage value is: normal, warning or danger.
- **Busy**: the agent is `thinking` or `working`.

## Requirements

- Codex CLI 0.171.0 or later. Starting with 0.171.0, `/experimental` lists "Custom status line" (feature `tui_extensions_statusline`).
- Node.js 18 or later.
- No Nerd Font. The Themes use only single-width Unicode symbols and no emoji.

## Install and choose a Theme

1. Install the package from GitHub and register the MCP server. The package is not on npm yet.

   ```sh
   npm install -g github:RoterDL/codex-statusline-themes
   codex mcp add codex-statusline-themes -- codex-statusline-themes
   ```

   Register it in your user-level config (`~/.codex/config.toml`), which is what `codex mcp add` writes. Codex ignores statusline Providers from project-level config.

   To upgrade later, run the `npm install -g` command again and restart Codex.

2. Turn on the experimental feature. Use one of these:
   - In Codex, open `/experimental` and turn on "Custom status line".
   - Run `codex features enable tui_extensions_statusline`. This sets `tui_extensions_statusline = true` under `[features]` in `config.toml`.

3. Restart the Codex TUI.

4. Open `/statusline`, choose "Choose a status line provider", and select one of the 6 Providers.

Registering the server does not select a Theme. Until you choose a Provider in step 4, Codex keeps its built-in Statusline. Capsule is only the recommended Theme; it is not selected for you.

Codex saves your choice in `config.toml` as `status_line_provider = { server = "codex-statusline-themes", tool = "<theme id>" }` under `[tui]`. The Theme ids are stable, so the choice stays valid after you upgrade the package.

## Themes

| Theme | Picker label | Lines | Style |
|---|---|---|---|
| `capsule` (recommended) | Capsule | 1 | Each Segment is a capsule with a soft background color and rounded half-block ends. The capsule background changes at warning and danger. |
| `zen` | Zen | 1 | Uses only Codex semantic colors and ANSI base colors, so it follows your Codex color theme. Warning is `yellow`, danger is `red`. |
| `aurora` | Aurora | 1 | Truecolor gradients on the model name and the context bar. The reasoning level follows the model name. The bar goes from teal to amber to magenta as usage grows. Shows the 5h reset countdown. |
| `mission` | Mission Control | 2 | Telemetry style in amber and phosphor green: T+ session clock, state marker, `CTX`/`5H`/`WK` gauges, and a `BURN` sparkline with the token rate. |
| `vitals` | Vitals | 2 | Patient monitor: `HR` is output tokens per second, `SpO₂` is context left, `BP` is 5h/weekly usage. Line 2 shows `BED` (project and branch) and T+. When any value reaches danger, line 2 adds `ALARM` and turns red. |
| `quest` | Quest | 1 | Retro RPG: level from total output tokens, class from reasoning level with the reasoning level in parentheses, the model name, `HP` hearts for context left, `MP` diamonds for 5h quota left (weekly quota left when there is no 5h window), and the repo as the current location. |

All Themes show the git branch, with `*` when there are uncommitted changes, or a short commit hash on a detached HEAD. Outside a git repository the branch Segment is left out.

### Examples

These examples are plain-text output of the `preview` command, without colors. Every Theme in the "Thinking" scenario:

```text
── Capsule (capsule) · Thinking (thinking) ──
  ▐⠋ gpt-5.5 · high▌ ▐acme-app ⎇ master*▌ ▐▰▰▰▰▰▰▱▱▱▱ 55%▌ ▐5h 37% · wk 52%▌

── Zen (zen) · Thinking (thinking) ──
  ○ gpt-5.5 high · acme-app ⎇ master* · ctx 55% · 5h 37% · wk 52%

── Aurora (aurora) · Thinking (thinking) ──
  ✦ gpt-5.5 high  acme-app ⎇ master*  ▰▰▰▰▰▰▱▱▱▱ 55%  5h 37% ⟳ 2h14m

── Mission Control (mission) · Thinking (thinking) ──
  T+00:01:00  ○ THINKING  gpt-5.5/high  /w/acme-app ⎇ master*
  CTX ▕███░░▏ 55%  5H ▕██░░░▏ 37% ⟳2h14m  WK ▕███░░▏ 52%  BURN ▁▁▁▁█▆ 800/min

── Vitals (vitals) · Thinking (thinking) ──
  ♥ HR 13  ⠄⠂⠄⠄⡀⠁⡀⠄⠄⠂  SpO₂ 45%  BP 37/52  gpt-5.5·high
  BED acme-app ⎇ master*  T+00:01:00

── Quest (quest) · Thinking (thinking) ──
  ⚔ Lv.5 Mage (high)  gpt-5.5  HP ♥♥♥♥♥♡♡♡♡♡  MP ◆◆◆◆◆◆◇◇◇◇  ⚑ acme-app@master*  ✧ thinking.  
```

Vitals when the context is nearly full (danger):

```text
── Vitals (vitals) · Working, context nearly full (context-danger) ──
  ♥ HR 47  ⠄⠂⠄⠄⡀⠁⡀⠄⠄⠂  SpO₂ 7%  BP 61/48  gpt-5.5·high
  BED acme-app ⎇ master*  T+00:01:00  ▲ ALARM ctx 93%
```

To regenerate these examples from a clone of this repository, run:

```sh
node bin/codex-statusline-themes.js preview --no-color --width 100 --scenario thinking
node bin/codex-statusline-themes.js preview --no-color --width 100 --theme vitals --scenario context-danger
```

### Preview in your terminal

The `preview` command renders the Themes without opening Codex. By default it shows every Theme in every preset scenario, in color.

```sh
codex-statusline-themes preview
codex-statusline-themes preview --theme capsule --scenario context-danger --width 80
```

Options:

| Option | Meaning |
|---|---|
| `--theme <id>` | Show only this Theme: `capsule`, `zen`, `aurora`, `mission`, `vitals`, `quest`. |
| `--scenario <id>` | Show only this scenario: `starting`, `idle`, `thinking`, `context-danger`, `limit-exceeded`, `minimal`. |
| `--width <N>` | Terminal width in columns. The default is the current terminal width, or 100. The Statusline is rendered at N − 2 columns, because Codex indents the Statusline by 2 columns. |
| `--no-color` | Print plain text without escape sequences. |
| `-h`, `--help` | Show help. |

The layout uses the same wrapping and truncation rules as Codex 0.172.0. The colors are an approximation; real Codex colors depend on your Codex theme and terminal.

## Alert Levels

All Themes use the same thresholds. They cannot be configured.

| Value | warning | danger |
|---|---|---|
| Context usage | ≥ 70% | ≥ 90% |
| 5h and weekly limit usage | ≥ 80% | ≥ 95% |

A value above 100% is shown as it is (for example `112%`) and counts as danger.

## Animation

- Themes animate only while the agent is Busy (`thinking` or `working`). The animation advances one frame per second.
- When the agent is not Busy, only the animation frames stop. Timer values still update with the clock: the T+ session clock and the reset countdowns.
- The token rate (`BURN` in Mission Control, `HR` in Vitals) is measured per turn: the output tokens of a turn divided by the length of that turn. Codex updates token usage only when a model request finishes, which is often near the end of the turn, so the value usually changes when a turn ends and stays the same until the next turn ends. Each bar of the `BURN` sparkline is one turn.
- The T+ clock starts when the Provider first sees the session. Codex does not send a session start time, so the clock restarts at zero when the Provider process restarts.

## Troubleshooting

**The Statusline shows "Status line timed out · /statusline", "Status line unavailable · /statusline" or "Status line failed · /statusline".**
Codex stops reading a Provider after one error or timeout. Open `/statusline` and select the Provider again; this restarts the reads. Press F2 to see the attempt that failed.

**The Statusline times out in a repository on a network filesystem.**
Each read runs git synchronously, within a 300 ms budget, and git is killed when the budget runs out. On a network filesystem (for example NFS or SMB), git can hang in uninterruptible IO and cannot be killed at once, so a read can still exceed the 1 s limit of Codex. Select the Provider again in `/statusline` to restart the reads.

**You changed the code of the Provider.**
Codex keeps using the running Provider process. Restart the Provider process (for example, restart Codex) to load the changes.

**The Statusline is misaligned.**
Symbols such as `♥`, `◆` and `●` are East Asian Ambiguous width. Codex counts them as one column. If your terminal shows ambiguous-width characters as two columns (some CJK locales and terminal settings do this), the Statusline can be misaligned. Set your terminal to treat ambiguous-width characters as single width.

**Nothing changed after `codex mcp add`.**
Registering does not select a Theme. Check that "Custom status line" is on, restart the TUI, and choose a Provider in `/statusline`.

## Uninstall

1. Go back to the built-in Statusline. Either open `/statusline` → "Choose a status line provider" and select "Default status line", or delete the `status_line_provider` line under `[tui]` in `~/.codex/config.toml`. Do this first: if the selected Provider's server is gone, Codex shows "Status line unavailable · /statusline".
2. Remove the MCP server and the package:

   ```sh
   codex mcp remove codex-statusline-themes
   npm uninstall -g codex-statusline-themes
   ```

3. Optional: turn off "Custom status line" in `/experimental`, or run `codex features disable tui_extensions_statusline`.

## Development

```sh
npm test
npx tsc --noEmit
```

The code is plain JavaScript (ES modules) with `// @ts-check`; there is no build step. To register a local checkout before publishing, use `node` and the absolute path of the bin file:

```sh
codex mcp add codex-statusline-themes -- node /absolute/path/to/bin/codex-statusline-themes.js
```

To add a Theme, write a render function in `src/themes/` and add it to `THEMES` in `src/themes/index.js`. A Theme id is the MCP tool name that Codex saves in the user's config, so a published id must not be renamed or removed (see `docs/adr/0001-each-theme-is-an-mcp-tool.md`).

`.scratch/` holds the maintainer's specs and tickets. Finished work moves to `.scratch/archive/` and stays there as a design record. To report a bug or request a feature, open a GitHub issue.

## Third-party sources

- `types/statusline.d.ts` is a verbatim copy from [openai/codex](https://github.com/openai/codex) (tag `rust-v0.172.0`, path `codex-rs/skills/src/assets/samples/create-statusline/references/statusline.d.ts`), licensed under Apache-2.0. See `types/NOTICE`. It is used only for type checking and is not part of the npm package.
- The UI Tree layout code in `src/render/` (`index.js`, `text.js`) is ported from Codex 0.172.0 `codex-rs/tui/src/ui_tree/render.rs`, `render/prepare.rs` and `render/text.rs` (Apache-2.0). The character width rules come from ratatui-core 0.1.2 and unicode-width 0.2.1 (MIT OR Apache-2.0). The line break table is generated from unicode-linebreak 0.1.5 (Apache-2.0). Table data comes from the Unicode Character Database (Unicode License v3). Each file names its source in the header comment.

## License

MIT. See [LICENSE](LICENSE).
