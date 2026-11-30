# dsh-toolview-kit

给 DeepSeek Harness（DSH）补上**可读的工具卡片**：`ops_bash` 的命令、`dsh-ops` 的文件读写、JumpServer MCP 的远程执行，不再是展开的 JSON。

```
┌──────────────────────────────────────────────────────────────┐
│ ● Bash   $ npm run test           10.0.0.1, 10.0.0.2  exit 0 ›│
├──────────────────────────────────────────────────────────────┤
│ Status: Done   Tool: ops_bash   CWD: E:/demo                 │
│ Command                                            [ Copy ]  │
│ $ npm run test                                               │
│ Output                                             [ Copy ]  │
│ # tests 13                                                    │
│ # pass 13                                                     │
└──────────────────────────────────────────────────────────────┘
```

## 它解决什么

DSH 的对话界面按**工具名**挑选卡片视图：`bash`、`read`、`grep` 等有专属样式，其它名字一律落到通用 JSON 渲染器。`dsh-ops` 发布的是 `ops_*`，JumpServer MCP 发布的是 `mcp__*`，两者都不在名单里，于是命令和文件操作都以原始 JSON 出现。

本插件用 `tool.call.toolview` 的 keyed 座位，为这些名字注册可读卡片：

| 卡片族 | 覆盖工具 |
| --- | --- |
| shell | `ops_bash` |
| shell（远程） | `mcp__jumpserver__execute_command`、`mcp__jumpserver-prod__execute_command`、`mcp__jumpserver__submit_command`、`mcp__jumpserver-prod__submit_command` |
| file-read | `ops_inspect_local_file`、`ops_grep`、`ops_glob`、`ops_stat`、`ops_diff`、`ops_read_files`、`ops_read_table`、`ops_read_docx`、`ops_read_pdf` |
| file-write | `ops_replace`、`ops_write_file`、`ops_edit_file`、`ops_copy`、`ops_move`、`ops_remove` |

共 20 个工具名，全部来自工具映射表，**新增工具只改 `config/tools.json` 再构建**，不需要写组件。

## 卡片长什么样

- **折叠行**：状态点（运行中 / 成功 / 失败 / 取消）、卡片标题、命令首行或目标路径、MCP 的目标资产、非零退出码胶囊。
- **展开后**：命令块（等宽字体、软换行、一键复制）、输出块（限高滚动、一键复制）、路径 / 查询条件 / 写入内容、CWD 与状态。
- 退出码取自结果尾部的 `[exit code: N]` 标记，展示时从正文里剥离；`interrupted` 结果单独标注为取消。
- **JumpServer 回执会先拆成文本**：MCP 返回的是 `{ok, state, job_id, out, results[]}` 这类作业回执，直接渲染就是一段 JSON。卡片会取出 `results[].ip` / `out`、`state`、`job_id`，把 `host | CHANGED | rc=0 >>` 这类 Ansible 包头换成小标题并折成 `exit N`，多台资产各占一段。
- **颜色全部走宿主主题令牌**（`--dsw-*`），不写死浅色，见下节。

## 主题与皮肤

卡片不自己定义配色，只读 DSH 的主题令牌：`--dsw-alias-bg-layer-2`（卡片面）、`--dsw-alias-markdown-code-block(-banner)`（代码区）、`--dsw-alias-label-primary/secondary/tertiary/caption`、`--dsw-alias-border-l1/l2/l4`、`--dsw-alias-state-success/error/warn/business-primary`、`--ds-font-family-code`。

宿主在 `body`（浅色）与 `body[data-ds-dark-theme]`（深色）上分别给出这些值，皮肤插件（例如 `dsh-bloom-theme`）覆盖的也是**同一批名字**（它同时通过 `ctx.theme.overrideTokens` 把它们写成 `body` 行内变量）。所以装上/切换皮肤后，卡片会自动跟着变色，无需任何插件间联动。

兜底值刻意选 `inherit` / `transparent` 而不是固定色：即便宿主一个令牌都没定义，卡片也只会继承周围文字与底色，不会在深色会话里刷出一块白板。

- **`ops_edit_file` 的 Diff**：它不是 DSH 内置的 `edit`，不会自动进入官方 diff 视图。插件会读取 `edits[].oldText` / `newText`（并兼容 `old_string` / `new_string`）绘制逐行 Diff，同时展示 `expectedRevision`。
- **时间戳注意**：Windows 下 `ops_edit_file` 可能保留目标文件原来的 `mtime`，内容已变但时间不变属于 dsh-ops 宿主侧行为；编辑后需显式 `touch` 再依赖 mtime 做增量扫描或 Git 状态判断。

## 安装

### 方式一：从本地路径安装（开发中）

```bash
dsh plugin --profile desktop add file:///path/to/dsh-toolview-kit
```

或用 profile 的 `package.json` 手工登记（`dependencies` 与 `dsh.profile.bundles` 两处都要有）：

```json
{
  "dependencies": { "dsh-toolview-kit": "file:///path/to/dsh-toolview-kit" },
  "dsh": { "profile": { "bundles": ["dsh-toolview-kit"] } }
}
```

然后重开 DSH Desktop。若你像本机一样用 junction 指向源码目录，注意 `profiles/desktop/node_modules/dsh-toolview-kit` 必须指向**本仓库**，而不是旧的原型目录。

### 方式二：从 npm 安装（发布后）

```bash
dsh plugin --profile desktop add dsh-toolview-kit
```

## 配置

`config/tools.json` 是唯一的数据源：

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
| key | DSH 线上工具名，必须精确匹配；不支持通配 |
| `kind` | `shell`、`mcp-shell`、`file-read`、`file-write`、`mcp` |
| `label` | 折叠行标题；`mcp__*` 会自动加 `MCP · ` 前缀，省略时由工具名推导 |
| `commandKeys` | 依次尝试的参数名，命中第一个非空值作为命令 |
| `pathKeys` | 文件类工具的目标路径参数名，支持数组值（如 `files`） |
| `queryKeys` | 搜索 / 匹配条件参数名 |
| `targetKeys` | 目标资产参数名（JumpServer 的 `ips`） |

改完执行 `npm run build`，`lib/client.js` 会把映射表内联进客户端产物；DSH 只加载单文件 bundle，所以不能用运行时读取 JSON 的方式。

## 开发

```bash
npm run build     # src/client-template.js + config/tools.json → lib/client.js
npm test          # 构建 + 13 个用例：映射覆盖、loader 形状、20 个 key 注册、渲染、Diff、回执拆解、主题令牌
npm run verify    # 检查本机 desktop profile 的依赖、bundle 和 junction
```

测试不需要 DSH 运行时：用 `node:vm` 模拟 `window.__ModuleLoader__`，用一个极小的 React stub 渲染并断言卡片文本。

## 已知边界

- **只能按精确工具名注册**。DSH 的 `tool.call.toolview` 是 keyed 座位，没有前缀或通配匹配，所以“通用”依靠映射表覆盖。
- **卡片只在浏览器侧生效**，不改变任何工具的执行、权限或输出；宿主半（`lib/index.js`）是空实现，只为让 bundle 能正常加载。
- 若同名的 key 已被其它插件注册（例如把 `bash` 交给别的插件），同时加载会冲突；本插件刻意不接管 DSH 内置的 `bash` / `pwsh`。
- DSH 升级到高于 `0.2.3-alpha.3` 的契约版本时，建议先跑 `npm test` 再重装。

## 与 `app.asar` 补丁的关系

本仓库是**可升级**的方案。若你之前直接改过 DSH 安装目录里的 `app.asar`（把 `bash` 的名字判断放宽到 `ops_bash`），二者可以共存：补丁让官方终端卡片接住 `ops_bash`，本插件再覆盖官方没有的文件工具与 MCP 命令。要回到纯净安装，把 `app.asar` 从备份恢复即可，插件不受影响。

## License

MIT
