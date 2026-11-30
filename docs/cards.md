# 卡片与数据来源

## 卡片族

| kind | 折叠行主信息 | 展开区 |
| --- | --- | --- |
| `shell` | `$ command` 首行 | 命令块、输出块、CWD、退出码 |
| `mcp-shell` | 命令首行 + 目标资产 | 同上，另加 `MCP · <label>` 标题 |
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
- 退出码优先取结构化字段 `exitCode`，否则从正文尾部的 `[exit code: N]` 提取，并在展示前剥离该标记。

## 状态判定

| 条件 | 展示 |
| --- | --- |
| `preparing` | Queued（黄） |
| `start` 且无结果 | Running（蓝） |
| `error.code === 'interrupted'` | Cancelled（黄） |
| `isError`、`error` 存在，或退出码非 0 | Failed（红） |
| 其余 `result` | Done（绿） |

## 扩展一个新工具

1. 在 `config/tools.json` 的 `tools` 里加一项，key 必须是线上工具名。
2. 选 `kind`，补 `commandKeys` / `pathKeys` / `queryKeys` / `targetKeys`。
3. `npm run build && npm test`。
4. 重开 DSH Desktop。

若新工具的参数结构特殊（例如一次操作多个目标），优先通过 `pathKeys` 的数组值或 `targetKeys` 复用现有渲染，不必新增组件。

## 刻意不做的事

- 不接管 DSH 内置的 `bash`、`pwsh`、`read`、`write` 等名字，避免与官方卡片或其它插件抢同一个 key。
- 不在运行时探测工具名单：DSH 只加载单文件 bundle，运行时读 `node_modules` 里的 JSON 不可靠，映射表在构建期内联。
- 不改变执行语义：卡片只做展示，不重试、不改参、不代理权限。
