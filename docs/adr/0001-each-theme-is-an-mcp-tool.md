# 每个 Theme 是一个独立的 MCP tool，tool 名属于对外的稳定契约

Codex 允许一个 stdio MCP server 暴露多个 tool，每个 tool 在 `/statusline` 选择器里显示为一个独立的 Provider。我们让每个 Theme 对应一个 tool（例如 `capsule`、`zen`），这样用户可以直接用 Codex 原生选择器切换 Theme，不需要我们额外写切换命令。代价是：用户选择 Theme 后，Codex 会把 `{ server = "codex-statusline-themes", tool = "<theme>" }` 保存进用户 config，所以 tool 名一旦发布就不能改名或删除，否则用户已选的 Theme 会失效。

## Considered Options

- **单 tool + theme 参数（例如环境变量或启动参数）**：没有采用。原因是切换 Theme 时用户需要改 MCP 注册命令并重启 server，而且 Codex 选择器里只会看到一个选项。
