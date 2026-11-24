// @ts-check
// git 探测：输入 cwd，输出仓库根目录、分支名（detached HEAD 时为短哈希）和是否有未提交改动；不在仓库里时输出 null。
// 整次探测共用一个墙钟预算，超时或出错都视为 null。结果按 cwd 缓存，过期用注入的时钟判断。
import { spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";

/**
 * @typedef {{ root: string, branch: string, dirty: boolean }} GitInfo
 * @typedef {(cwd: string) => GitInfo | null} GitProbe
 */

const BUDGET_MS = 300;
const CACHE_TTL_MS = 5_000;
const CACHE_MAX_ENTRIES = 32;
const SHORT_HASH_LENGTH = 7;

/**
 * 不带缓存的探测：最多两次 git 调用，共用 budgetMs 的预算。
 * @param {string} cwd @param {number} [budgetMs]
 * @returns {GitInfo | null}
 */
export function probeGit(cwd, budgetMs = BUDGET_MS) {
  const deadline = performance.now() + budgetMs;
  const root = git(cwd, deadline, ["rev-parse", "--show-toplevel"]);
  if (root === null) return null;
  const status = git(cwd, deadline, ["status", "--porcelain=v2", "--branch"]);
  if (status === null) return null;

  let head = null;
  let oid = null;
  let dirty = false;
  for (const line of status.split("\n")) {
    if (line.startsWith("# branch.head ")) head = line.slice("# branch.head ".length);
    else if (line.startsWith("# branch.oid ")) oid = line.slice("# branch.oid ".length);
    else if (line !== "" && !line.startsWith("#")) dirty = true;
  }
  const branch = head === "(detached)" ? oid?.slice(0, SHORT_HASH_LENGTH) : head;
  if (!branch) return null;
  return { root: root.replace(/\n$/, ""), branch, dirty };
}

/**
 * 带缓存的探测。缓存同时记住"不在仓库里"和超时的结果，避免慢 git 每次读取都消耗预算。
 * @param {{ now?: () => number, probe?: GitProbe }} [options] now：毫秒时钟；probe：不带缓存的探测
 * @returns {GitProbe}
 */
export function createGitProbe(options = {}) {
  const now = options.now ?? Date.now;
  const probe = options.probe ?? ((cwd) => probeGit(cwd));
  /** @type {Map<string, { at: number, info: GitInfo | null }>} */
  const cache = new Map();
  return (cwd) => {
    const t = now();
    const hit = cache.get(cwd);
    if (hit && t - hit.at < CACHE_TTL_MS) return hit.info;
    const info = probe(cwd);
    cache.delete(cwd);
    cache.set(cwd, { at: t, info });
    // Map 按插入顺序迭代，第一个键就是最久没有刷新的 cwd
    if (cache.size > CACHE_MAX_ENTRIES) cache.delete(/** @type {string} */ (cache.keys().next().value));
    return info;
  };
}

/**
 * 在剩余预算内运行一次 git；超时、出错或退出码非 0 都返回 null。
 * @param {string} cwd @param {number} deadline performance.now() 的截止读数 @param {string[]} args
 * @returns {string | null} stdout
 */
function git(cwd, deadline, args) {
  const timeout = Math.floor(deadline - performance.now());
  if (timeout <= 0) return null;
  try {
    const result = spawnSync("git", args, {
      cwd,
      encoding: "utf8",
      timeout,
      killSignal: "SIGKILL",
      stdio: ["ignore", "pipe", "ignore"],
      // 不抢 index.lock，避免和用户自己的 git 命令冲突；不弹出凭据提示
      env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
    });
    return result.status === 0 && !result.error ? result.stdout : null;
  } catch {
    return null;
  }
}
