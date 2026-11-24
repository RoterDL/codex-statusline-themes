// @ts-check
// JSON-RPC 消息处理函数：输入一条请求对象，输出一条响应对象；通知返回 null。
import { readFileSync } from "node:fs";
import { THEMES } from "./themes/index.js";
import { normalizeGit, normalizeSnapshot, snapshotCwd } from "./snapshot.js";
import { createGitProbe } from "./git.js";
import { createHistory } from "./history.js";
import { isPlainObject, validateUiTree } from "./validate.js";

/**
 * @typedef {import("./themes/index.js").Theme} Theme
 * @typedef {import("./themes/index.js").RenderInput} RenderInput
 * @typedef {import("./git.js").GitProbe} GitProbe
 */

export const SERVER_NAME = "codex-statusline-themes";
/** resources/read 的 params._meta 里携带 Snapshot 的键 */
export const SNAPSHOT_KEY = "com.openai/codex-statusline-state";
const PROTOCOL_VERSION = "2025-06-18";
const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

/**
 * @typedef {{ jsonrpc: "2.0", id: string | number | null, result?: unknown, error?: { code: number, message: string } }} Response
 */

class RpcError extends Error {
  /** @param {number} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** @param {Theme} theme */
export function themeUri(theme) {
  return `ui://${SERVER_NAME}/${theme.id}`;
}

/**
 * @param {{ now?: () => number, themes?: readonly Theme[], git?: GitProbe }} [options]
 *   now：毫秒时钟，默认系统时钟；themes：Theme 列表，默认注册表；
 *   git：git 探测，默认用真实 git 并按 cwd 缓存（过期用 now 判断）
 * @returns {(request: unknown) => Response | null}
 */
export function createHandler(options = {}) {
  const now = options.now ?? Date.now;
  const themes = options.themes ?? THEMES;
  const history = createHistory();
  const probeGit = options.git ?? createGitProbe({ now });

  /** @param {unknown} snapshot 探测出错时视为"无" */
  function gitFor(snapshot) {
    const cwd = snapshotCwd(snapshot);
    if (cwd === null) return null;
    try {
      return probeGit(cwd);
    } catch {
      return null;
    }
  }

  /** @param {unknown} params tools/call 的参数，按 name 找 Theme @returns {Theme} */
  function themeByName(params) {
    const name = isPlainObject(params) ? params.name : undefined;
    const theme = themes.find((t) => t.id === name);
    if (!theme) throw new RpcError(-32602, "Unknown tool name");
    return theme;
  }

  /** @param {unknown} params resources/read 的参数，按 uri 找 Theme @returns {Theme} */
  function themeByUri(params) {
    const uri = isPlainObject(params) ? params.uri : undefined;
    const theme = themes.find((t) => themeUri(t) === uri);
    if (!theme) throw new RpcError(-32602, "Unknown resource URI");
    return theme;
  }

  /** @param {string} method @param {unknown} params */
  function respond(method, params) {
    switch (method) {
      case "initialize":
        return {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: SERVER_NAME, version: VERSION },
        };
      case "ping":
        return {};
      case "tools/list":
        return {
          tools: themes.map((t) => ({
            name: t.id,
            title: t.title,
            description: t.description,
            inputSchema: { type: "object", properties: {} },
            _meta: { "openai/ui": { entrypoints: [{ type: "statusline", resourceUri: themeUri(t) }] } },
          })),
        };
      case "tools/call": {
        const theme = themeByName(params);
        return { content: [{ type: "text", text: `The ${theme.title} statusline resource is ${themeUri(theme)}.` }] };
      }
      case "resources/list":
        return {
          resources: themes.map((t) => ({
            name: t.id,
            title: t.title,
            description: t.description,
            uri: themeUri(t),
            mimeType: "application/json",
          })),
        };
      case "resources/templates/list":
        return { resourceTemplates: [] };
      case "resources/read": {
        const theme = themeByUri(params);
        const snapshot = /** @type {any} */ (params)._meta?.[SNAPSHOT_KEY];
        const nowMs = now();
        const git = gitFor(snapshot);
        const view = normalizeSnapshot(snapshot, nowMs, git);
        const input = { view, history: history.record(view, nowMs), git: normalizeGit(git) };
        return { contents: [{ uri: themeUri(theme), mimeType: "application/json", text: renderSafely(theme, input) }] };
      }
      default:
        throw new RpcError(-32601, "Method not found");
    }
  }

  return (request) => {
    if (!isPlainObject(request) || typeof request.method !== "string" || !isValidId(request.id)) {
      return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } };
    }
    if (!("id" in request)) return null;
    const id = /** @type {string | number | null} */ (request.id);
    try {
      return { jsonrpc: "2.0", id, result: respond(request.method, request.params ?? {}) };
    } catch (err) {
      if (err instanceof RpcError) return { jsonrpc: "2.0", id, error: { code: err.code, message: err.message } };
      return { jsonrpc: "2.0", id, error: { code: -32603, message: "Internal error" } };
    }
  };
}

/**
 * 渲染并校验；渲染抛异常或结果不合法时返回兜底 UI Tree，保证 Codex 不会停止轮询。
 * 兜底 UI Tree 只有一个短叶子：模型名已清洗并截断到 120 字符，所以总是合法，不需要再校验。
 * @param {Theme} theme @param {RenderInput} input @returns {string} UI Tree 的 JSON
 */
function renderSafely(theme, input) {
  try {
    const result = validateUiTree(theme.render(input));
    if (result.ok) return result.json;
  } catch {
    // 落到兜底 UI Tree
  }
  return JSON.stringify({
    type: "text",
    props: { color: "status-model" },
    children: [`${input.view.model ?? "Codex"} · ${theme.title}`],
  });
}

/** @param {unknown} id 缺省（通知）、字符串、数字或 null 都合法 */
function isValidId(id) {
  return id === undefined || id === null || typeof id === "string" || typeof id === "number";
}
