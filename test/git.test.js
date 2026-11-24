// @ts-check
// git Segment：用真实的临时 git 仓库，通过消息处理函数观察 Zen 的分支显示和项目名。
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, join } from "node:path";
import { performance } from "node:perf_hooks";
import { fullSnapshot, leaves, plainText, reader } from "./helpers.js";

const TMP = mkdtempSync(join(tmpdir(), "statusline-git-"));
after(() => rmSync(TMP, { recursive: true, force: true }));

let seq = 0;
/**
 * 新建一个有一次提交的仓库，默认分支 main。
 * @param {string} [name] 仓库目录名
 */
function makeRepo(name = `repo-${++seq}`) {
  const dir = join(TMP, name);
  mkdirSync(dir);
  run(dir, "init", "-q", "-b", "main");
  writeFileSync(join(dir, "README"), "hi\n");
  run(dir, "add", "README");
  run(dir, "commit", "-q", "-m", "init");
  return dir;
}

/** @param {string} cwd @param {...string} args */
function run(cwd, ...args) {
  return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], {
    cwd,
    encoding: "utf8",
  }).trim();
}

/** @param {string} cwd */
function at(cwd) {
  const s = fullSnapshot();
  s.thread.workspace.cwd = cwd;
  return s;
}

/** Zen 的纯文本，去掉 ctx/5h/wk 之后的部分，只看前两个 Segment */
const head = (/** @type {import("../types/statusline.js").UiTree} */ tree) => plainText(tree).split(" · ctx")[0];

test("干净仓库：显示 ⎇ 分支，项目名取仓库根目录名", () => {
  const repo = makeRepo("acme");
  const sub = join(repo, "pkg", "web");
  mkdirSync(sub, { recursive: true });
  assert.equal(head(reader("zen")(at(sub))), "● gpt-5.5 high · acme ⎇ main");
});

test("有未提交改动（含未跟踪文件）：分支名后加 *", () => {
  const modified = makeRepo();
  writeFileSync(join(modified, "README"), "changed\n");
  const untracked = makeRepo();
  writeFileSync(join(untracked, "new.txt"), "x\n");
  const read = reader("zen");
  assert.equal(head(read(at(modified))), `● gpt-5.5 high · ${basename(modified)} ⎇ main*`);
  assert.equal(head(read(at(untracked))), `● gpt-5.5 high · ${basename(untracked)} ⎇ main*`);
});

test("detached HEAD：显示 7 位短 commit 哈希", () => {
  const repo = makeRepo();
  const sha = run(repo, "rev-parse", "HEAD");
  run(repo, "checkout", "-q", "--detach");
  assert.equal(head(reader("zen")(at(repo))), `● gpt-5.5 high · ${basename(repo)} ⎇ ${sha.slice(0, 7)}`);
});

test("按 cwd 缓存约 5 秒：5 秒内修改仓库结果不变，推进假时钟超过 5 秒后结果更新", () => {
  const repo = makeRepo();
  let clock = 1_000_000;
  const read = reader("zen", { now: () => clock });
  const clean = `● gpt-5.5 high · ${basename(repo)} ⎇ main`;
  assert.equal(head(read(at(repo))), clean);

  writeFileSync(join(repo, "README"), "changed\n");
  clock += 4_900;
  assert.equal(head(read(at(repo))), clean);
  clock += 200;
  assert.equal(head(read(at(repo))), clean + "*");
});

/**
 * 在 PATH 最前面放一个假 git，运行 fn 后恢复 PATH。
 * @param {string} script 假 git 的 sh 脚本正文 @param {() => void} fn
 */
function withFakeGit(script, fn) {
  const bin = mkdtempSync(join(TMP, "fake-bin-"));
  writeFileSync(join(bin, "git"), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  const saved = process.env.PATH;
  process.env.PATH = `${bin}${delimiter}${saved}`;
  try {
    fn();
  } finally {
    process.env.PATH = saved;
  }
}

/** 一次缓存未命中的读取：返回 Zen 的纯文本和耗时（毫秒） */
function timedRead(/** @type {string} */ cwd) {
  const start = performance.now();
  const text = plainText(reader("zen")(at(cwd)));
  return { text, ms: performance.now() - start };
}

test("慢 git：卡住的 git 不拖住读取，在预算内返回不带分支的合法 UI Tree", () => {
  const repo = makeRepo();
  withFakeGit("sleep 5", () => {
    const { text, ms } = timedRead(repo);
    assert.equal(text, `● gpt-5.5 high · ${basename(repo)} · ctx 42% · 5h 12% · wk 30%`);
    assert.ok(ms < 450, `读取用了 ${Math.round(ms)} ms`);
  });
});

test("慢 git：每次调用都不超时但加起来超过 300 ms 时，整次探测仍在预算内放弃", () => {
  const repo = makeRepo();
  const script = 'sleep 0.2\ncase "$1" in rev-parse) echo /x/fake-root ;; status) echo "# branch.head fake" ;; esac';
  withFakeGit(script, () => {
    const { text, ms } = timedRead(repo);
    assert.equal(text, `● gpt-5.5 high · ${basename(repo)} · ctx 42% · 5h 12% · wk 30%`);
    assert.ok(ms < 380, `读取用了 ${Math.round(ms)} ms`);
  });
});

test("注入的 git 探测：分支名和仓库根目录名经过清洗，不含控制字符", () => {
  const git = () => ({ root: "/x/my\u0007\nrepo", branch: "fe\u001b[31mat\tx\u0085", dirty: true });
  const tree = reader("zen", { git })(fullSnapshot());
  assert.equal(head(tree), "● gpt-5.5 high · myrepo ⎇ fe[31matx*");
  assert.doesNotMatch(JSON.stringify(tree), /\\[nt]|\\u00[01]/);
});

test("注入的 git 探测抛异常时视为不在仓库里，照常返回 UI Tree", () => {
  const git = () => {
    throw new Error("boom");
  };
  assert.equal(head(reader("zen", { git })(fullSnapshot())), "● gpt-5.5 high · myproj");
});

test("分支名里的 - 和 / 之后插入 U+2060，Codex 不会在那里断开 Segment", () => {
  const git = () => ({ root: "/x/acme", branch: "feat/git-seg", dirty: false });
  const branch = leaves(reader("zen", { git })(fullSnapshot())).find((l) => l.text.includes("⎇"));
  assert.deepEqual(branch, { text: "⎇\u00a0feat/\u2060git-\u2060seg", color: "status-branch" });
});

test("非 git 目录和不存在的目录：不显示分支，项目名取 cwd 的目录名，也不报错", () => {
  const plain = join(TMP, "plain-dir");
  mkdirSync(plain);
  const read = reader("zen");
  assert.equal(head(read(at(plain))), "● gpt-5.5 high · plain-dir");
  assert.equal(head(read(at(join(TMP, "gone", "away")))), "● gpt-5.5 high · away");
});
