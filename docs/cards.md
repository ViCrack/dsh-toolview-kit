# 卡片与数据来源

## 卡片族

| kind | 折叠行主信息 | 展开区 |
| --- | --- | --- |
| `shell` | `$ command` 或脚本路径首行 | 命令块或脚本块、输出块、CWD、退出码 |
| `mcp-shell` | 命令首行 + 目标资产 | 同上，另加 `MCP · <label>` 标题 |
| `mcp-receipt` | `job <id>` 或目标路径 | 作业状态、按资产分段的输出 |
| `mcp-data` | 条目数（`n items`）或前两个字段 | 标签字段、每项一行 |
| `file-read` | 目标路径或查询条件 | 路径、查询条件、输出 |
| `file-write` | 目标路径 | 路径、写入内容、输出 |
| `mcp` | 工具名 | 参数 JSON 与输出 |

## 数据从哪来

DSH 把一次工具调用分成三个阶段交给视图组件：`preparing` → `start` → `result`。

| 阶段 | 可取字段 | 本插件的用法 |
| --- | --- | --- |
| `preparing` | 无参数 | 显示 `Queued` 与工具名 |
| `start` | `block.argsRaw` | 解析出命令 / 路径 / 目标 |
| `result` | `block.call.argsRaw`、`block.content`、`block.error`、`block.isError` | 解析参数与输出，判定成功 / 失败 / 取消 |

要点：

- `block.args` 是惰性对象，不能直接 `JSON.parse`；一律读 `argsRaw`。
- `result` 阶段的 `block.call` 可能为 `null`，此时只显示输出。
- 输出既可能是 `{ type: 'text', text }` 数组，也可能是纯字符串或对象；解析器逐层取 `text` / `output` / `content` / `result` / `json`。
- JumpServer MCP 的对象回执会识别 `ok`、`state`、`job_id`、`out` 和 `results[]`：输出只展示每个资产的 `out`，保留资产 IP、作业号和状态；`host | CHANGED | rc=N >>` / `host | FAILED | rc=N >>` 包头会被移除，`rc` 转成退出码。`mcp-receipt`（`get_command_result`、`upload_file`、`download_file`）走同一套解包，折叠行用 `job_id` 或目标路径当摘要。
- `list_jobs`、`list_assets`、`get_status` 返回普通 JSON：`mcp-data` 把顶层标量做成 `label: value` 字段，把数组按 `ip`、`hostname`、`job_id`、`state` 等字段铺成每项一行，剩下的长文本（如 `out`）压成行尾摘要；解析不出对象时仍退回输出块。
- 退出码优先取结构化字段 `exitCode` 与 `meta.opsShell.exitCode`（输出落盘 spill 时正文不再带退出码标记，以元数据为准），其次取 JumpServer 每个结果的 `rc`，最后从正文尾部的 `[exit code: N]` 提取，并在展示前剥离该标记。

## 文件写入 Diff

对 `ops_edit_file`、`ops_replace`、`ops_write_file` 等 `file-write` 工具，卡片会优先展示自绘 Diff：删除行用危险色、增加行用成功色、`@@ edit N @@` 用次要文字色，并展示 `expectedRevision` 供 CAS 排障。它不替代执行器的原子校验，也不修改请求参数。

Windows 下 `ops_edit_file` 由 dsh-ops 宿主执行时可能保留目标文件原 `mtime`。这属于执行层行为，toolview 无法修复；编辑后若依赖时间戳或 Git stat，需显式 `touch` 目标文件。

## 主题令牌

卡片使用宿主 `dsh-client-ui-theme` 的 `--dsw-alias-*` 令牌，而不是插件自造的 `--dsh-*` 变量：

- 文本：`--dsw-alias-label-primary/secondary/tertiary/caption`
- 面与边框：`--dsw-alias-bg-layer-2`（卡片面）、`--dsw-alias-markdown-code-block(-banner)`、`--dsw-alias-border-l1/l2/l4`
- 状态：`--dsw-alias-state-success-primary`、`--dsw-alias-state-error-primary`、`--dsw-alias-state-warn-label`、`--dsw-alias-state-business-primary`

这些值由宿主按浅色 / 深色写到 `body`，皮肤插件也覆盖同一层令牌，因此卡片会随皮肤变化。旧宿主没有令牌时只继承周围颜色，不使用固定白色背景。

## 状态判定

| 条件 | 展示 |
| --- | --- |
| `preparing` | Queued（黄） |
| `start` 且无结果 | Running（蓝） |
| `error.code === 'interrupted'` | Cancelled（黄） |
| `isError`、`error` 存在，或退出码（含 `meta.opsShell.exitCode`）非 0 | Failed（红） |
| `meta.stopped === true` | Failed（红） |
| `meta.opsOutcome.error` 存在，`status` 为 `error` / `rejected` / `failed` / `unknown` / `unavailable`，或 `failed > 0` | Failed（红） |
| 其余 `result`（包括 `status: partial` 但 `failed: 0` 的截断读取） | Done（绿） |

dsh-ops 的文件工具失败时正常 resolve（宿主的 `isError` 仍为 `false`），错误码和计数在 `meta.opsOutcome` 里（例如 `ops_edit_file` 的 `EDIT_CONFLICT`）；卡片读取该元数据判断状态，而不是只看 `isError`。

## 扩展一个新工具

1. 在 `config/tools.json` 的 `tools` 里加一项，key 必须是线上工具名。
2. 选 `kind`（`shell` / `mcp-shell` / `mcp-receipt` / `mcp-data` / `file-read` / `file-write`），补 `commandKeys` / `scriptKeys` / `pathKeys` / `queryKeys` / `targetKeys` / `jobKeys` 中适用的那组。
3. `npm run build && npm test`。
4. 重开 DSH Desktop；主题令牌在宿主启动时注入，旧会话不会热替换客户端 bundle。

若新工具的参数结构特殊（例如一次操作多个目标），优先通过 `pathKeys` 的数组值或 `targetKeys` 复用现有渲染，不必新增组件。

## 刻意不做的事

- 不接管 DSH 内置的 `bash`、`pwsh`、`read`、`write` 等名字，避免与官方卡片或其它插件抢同一个 key。
- 不在运行时探测工具名单：DSH 只加载单文件 bundle，运行时读 `node_modules` 里的 JSON 不可靠，映射表在构建期内联。
- 不改变执行语义：卡片只做展示，不重试、不改参、不代理权限。
