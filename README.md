# dsh-toolview-kit

给 DSH 的工具调用换上可读卡片。

[![npm](https://img.shields.io/npm/v/dsh-toolview-kit.svg)](https://www.npmjs.com/package/dsh-toolview-kit)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D22.19-3c873a.svg)](package.json)
[![dsh](https://img.shields.io/badge/DSH-%3E%3D0.1.0--rc.5-4b5563.svg)](package.json)

DSH 的对话界面按工具名挑卡片视图：`bash`、`read`、`grep` 有专属样式，其它名字落到通用 JSON 渲染器。`dsh-ops` 发布的是 `ops_*`，JumpServer MCP 发布的是 `mcp__*`，两边都不在名单里，于是命令、文件读写和远程执行都以原始 JSON 出现。

这个插件给这些名字注册卡片：命令显示成终端块，文件操作显示路径和逐行 Diff，JumpServer 回执按资产拆成文本，资产、作业与状态列表按行铺开。

## 界面

实机截图，Bash 命令卡片把命令、输出和退出码放在同一张卡里。

![Bash 命令卡片](assets/dsh-toolview-kit-shell.png)

`ops_edit_file` 的 Diff 卡片直接给出逐行改动和 `expectedRevision`。

![Edit 与 Diff 卡片](assets/dsh-toolview-kit-diff.png)

## 安装

```bash
dsh plugin --profile desktop add dsh-toolview-kit
```

装完重开 DSH Desktop。客户端 bundle 在启动时加载，热装不会立刻出现卡片。

从源码装，或改完代码想本地验证：

```bash
git clone https://github.com/ViCrack/dsh-toolview-kit.git
cd dsh-toolview-kit
npm test
dsh plugin --profile desktop add file://$PWD
```

`npm test` 会先构建再跑 23 个用例，覆盖工具映射、loader 形状、注册数量、结果状态判定、卡片渲染、Diff、JumpServer 回执（执行、回执查询、文件传输）和列表/状态字段。测试不需要 DSH 运行时：用 `node:vm` 模拟 `window.__ModuleLoader__`，配一个极小的 React stub 渲染并断言文本。

手工登记、junction 接入、回滚和排障写在 [docs/installation.md](docs/installation.md)。

## 覆盖范围

| 卡片族 | 工具 |
| --- | --- |
| shell | `ops_bash` |
| shell（远程） | `mcp__jumpserver__execute_command`、`mcp__jumpserver-prod__execute_command`、`mcp__jumpserver__submit_command`、`mcp__jumpserver-prod__submit_command` |
| shell（回执查询） | `mcp__jumpserver__get_command_result`、`mcp__jumpserver-prod__get_command_result` |
| shell（文件传输） | `mcp__jumpserver__upload_file`、`mcp__jumpserver-prod__upload_file`、`mcp__jumpserver__download_file`、`mcp__jumpserver-prod__download_file` |
| data（列表与状态） | `mcp__jumpserver__list_jobs`、`mcp__jumpserver-prod__list_jobs`、`mcp__jumpserver__list_assets`、`mcp__jumpserver-prod__list_assets`、`mcp__jumpserver__get_status`、`mcp__jumpserver-prod__get_status` |
| file-read | `ops_inspect_local_file`、`ops_grep`、`ops_glob`、`ops_stat`、`ops_diff`、`ops_read_files`、`ops_read_table`、`ops_read_docx`、`ops_read_pdf` |
| file-write | `ops_replace`、`ops_write_file`、`ops_edit_file`、`ops_copy`、`ops_move`、`ops_remove` |

共 32 个工具名，全部来自 `config/tools.json`。要加新工具，改映射表再构建，不用写组件。

## 卡片内容

折叠行给出状态点（运行中、成功、失败、取消）、标题、命令首行或目标路径、MCP 的目标资产、非零退出码。展开后是命令块、输出块、路径与查询条件、CWD 和状态，每块都能一键复制。

几处取数细节：

- 退出码优先取 `meta.opsShell.exitCode`，再退回结果尾部的 `[exit code: N]`，展示时从正文剥离；`interrupted` 单独标成取消。输出过大被 spill 到文件时正文没有尾部标记，仍能拿到真实退出码。
- 失败状态除 `isError` 和非零退出码外，也识别 `meta.opsOutcome`（如 `status: error/rejected/partial` 带 `failed > 0`）与 `meta.stopped: true`，避免 dsh-ops 以正常返回收口的失败结果被标成 Done。
- `ops_bash` 除了 `command`，也能收到 `script_path` 去执行脚本文件；折叠行显示脚本路径，展开区是 `Script` 块，不会只剩一个 `Tool call` 空卡片。
- JumpServer 返回的是 `{ok, state, job_id, out, results[]}` 这种作业回执。卡片会取出 `results[].ip` 和 `out`、`state`、`job_id`，把 `host | CHANGED | rc=0 >>` 这类 Ansible 包头换成小标题并折成 `exit N`，多台资产各占一段。
- `get_command_result` 是同一个回执形状的异步查询：折叠行直接用 `job_id` 当摘要，展开后照旧按资产分段，不再甩一坨 JSON。
- `upload_file` / `download_file` 复用这套解包：折叠行给出本地路径与目标资产，展开后按资产列出落地结果。
- `list_jobs`、`list_assets`、`get_status` 返回普通 JSON 数据，不是作业回执。`mcp-data` 卡片把顶层标量做成标签字段，把数组按行铺开（资产行是 `ip  hostname  …`），折叠行只给条目数。
- `ops_edit_file` 不是 DSH 内置的 `edit`，拿不到官方 diff 视图。插件读 `edits[].oldText` / `newText`（兼容 `old_string` / `new_string`）画逐行 Diff，并显示 `expectedRevision`。

## 主题

卡片不定义配色，只读 DSH 的主题令牌：`--dsw-alias-bg-layer-2`（卡片面）、`--dsw-alias-markdown-code-block(-banner)`（代码区）、`--dsw-alias-label-primary/secondary/tertiary/caption`、`--dsw-alias-border-l1/l2/l4`、`--dsw-alias-state-success/error/warn/business-primary`、`--ds-font-family-code`。

宿主在 `body`（浅色）与 `body[data-ds-dark-theme]`（深色）上分别给出这些值。皮肤插件覆盖的也是同一批名字，比如 `dsh-bloom-theme` 通过 `ctx.theme.overrideTokens` 把它们写成 `body` 行内变量。所以切换皮肤后卡片自动跟着变色，不需要插件之间互相感知。

兜底值选 `inherit` 和 `transparent`，不写死颜色。就算宿主一个令牌都没定义，卡片也只是继承周围的文字和底色，不会在深色会话里闪出白块。

## 配置

`config/tools.json` 是唯一数据源：

```json
{
  "ops_bash": {
    "kind": "shell",
    "label": "Bash",
    "commandKeys": ["command", "cmd", "script"],
    "targetKeys": ["ips", "hosts", "targets"]
  }
}
```

| 字段 | 说明 |
| --- | --- |
| key | DSH 线上工具名，必须精确匹配，不支持通配 |
| `kind` | `shell`、`mcp-shell`、`mcp-receipt`、`mcp-data`、`file-read`、`file-write`、`mcp` |
| `label` | 折叠行标题；`mcp__*` 自动加 `MCP · ` 前缀，省略时由工具名推导 |
| `commandKeys` | 依次尝试的参数名，取第一个非空值当命令 |
| `scriptKeys` | 脚本文件参数名（`ops_bash` 的 `script_path`），折叠行显示路径、展开区给 `Script` 块 |
| `pathKeys` | 文件类工具的目标路径参数名，支持数组值（如 `files`） |
| `queryKeys` | 搜索或匹配条件的参数名 |
| `targetKeys` | 目标资产参数名（JumpServer 的 `ips`） |
| `jobKeys` | 作业号参数名，回执类工具在折叠行显示 `job <id>` |

改完跑 `npm run build`。DSH 只加载单文件 bundle，映射表会被内联进 `lib/client.js`，不能在运行时读 JSON。

## 开发

```bash
npm run build     # src/client-template.js + config/tools.json → lib/client.js
npm test          # 构建 + 23 个用例
npm run verify    # 检查本机 desktop profile 的依赖、bundle 和 junction
```

`src/client-template.js` 是真正的源码，`lib/client.js` 是构建产物，不要手改。实现细节和调试方法见 [docs/development.md](docs/development.md)，卡片字段与渲染逻辑见 [docs/cards.md](docs/cards.md)。

## 已知限制

- 只能按精确工具名注册。`tool.call.toolview` 是 keyed 座位，没有前缀或通配匹配，所谓“通用”靠映射表覆盖。
- 卡片只在浏览器侧生效，不改变工具的执行、权限或输出。宿主半边 `lib/index.js` 是空实现，只为让 bundle 能正常加载。
- 不接管 DSH 内置的 `bash` 和 `pwsh`。若另一个插件已占用同名 key，同时加载会冲突。
- Windows 下 `ops_edit_file` 可能保留目标文件原来的 `mtime`，内容变了时间没变，这是 dsh-ops 宿主侧行为。编辑后要靠 mtime 做增量扫描或判断 Git 状态时，先 `touch` 文件。
- DSH 升到高于 `0.2.3-alpha.3` 的契约版本时，先跑 `npm test` 再重装。

## 常见问题

**卡片还是 JSON。** 先确认 `dsh.profile.bundles` 里有 `dsh-toolview-kit`，再比对 `config/tools.json` 的 key 和线上工具名。已存在的会话保留原来的视图绑定，新会话里最先可见。

**只有部分工具变了。** 没列在映射表里的工具继续走默认渲染。加一行、构建、重开。

**卡片颜色不跟随皮肤。** 重开 DSH Desktop；仍不对就检查皮肤是否覆盖宿主 `--dsw-*` 令牌。

## License

MIT
