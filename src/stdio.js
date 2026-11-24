// @ts-check
// stdio 传输：逐行读取请求，每条带 id 的请求写出一行响应；通知不输出任何内容。
import { createInterface } from "node:readline";

/**
 * 从 process.stdin 读请求，向 process.stdout 写响应。
 * @param {(request: unknown) => unknown} handle 消息处理函数
 * @returns {Promise<void>} 输入结束时完成
 */
export function serveStdio(handle) {
  const output = process.stdout;
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });

  lines.on("line", (/** @type {string} */ line) => {
    if (line.trim() === "") return;
    let request;
    try {
      request = JSON.parse(line);
    } catch {
      output.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }) + "\n");
      return;
    }
    const reply = handle(request);
    // 管道上的 stdout 在 Linux/macOS 是同步写，write 返回时已经交给内核
    if (reply !== null) output.write(JSON.stringify(reply) + "\n");
  });

  return new Promise((resolve) => lines.on("close", () => resolve()));
}
