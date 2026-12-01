# dsh-toolview-kit

给 DSH 的工具调用换上可读卡片。

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D22.19-3c873a.svg)](package.json)
[![dsh](https://img.shields.io/badge/DSH-%3E%3D0.1.0--rc.5-4b5563.svg)](package.json)

DSH 的对话界面按工具名挑卡片视图：`bash`、`read`、`grep` 有专属样式，其它名字落到通用 JSON 渲染器。`dsh-ops` 发布的是 `ops_*`，JumpServer MCP 发布的是 `mcp__*`，两边都不在名单里，于是命令、文件读写和远程执行都以原始 JSON 出现。

这个插件给这些名字注册卡片：命令显示成终端块，文件操作显示路径和逐行 Diff，JumpServer 回执按资产拆成文本。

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

## 安装

目前从源码装：

```bash
git clone https://github.com/github.com/ViCrack/dsh-toolview-kit.git
cd dsh-toolview-kit
npm test
dsh plugin --profile desktop add file://$PWD
```

`npm test` 会先构建再跑 13 个用例，覆盖工具映射、loader 形状、注册数量、卡片渲染、Diff 和 JumpServer 回执。测试不需要 DSH 运行时：用 `node:vm` 模拟 `window.__ModuleLoader__`，配一个极小的 React stub 渲染并断言文本。

装完重开 DSH Desktop。客户端 bundle 在启动时加载，热装不会立刻出现卡片。

包已按 npm 发布的形式打包（`npm pack` 产出 11 个文件），但还没发布到 registry。等发布后可改用：

```bash
dsh plugin --profile desktop add dsh-toolview-kit
```

手工登记、junction 接入、回滚和排障写在 [docs/installation.md](docs/installation.md)。

## 覆盖范围

| 卡片族 | 工具 |
| --- | --- |
| shell | `ops_bash` |
| shell（远程） | `mcp__jumpserver__execute_command`、`mcp__jumpserver-prod__execute_command`、`mcp__jumpserver__submit_command`、`mcp__jumpserver-prod__submit_command` |
| file-read | `ops_inspect_local_file`、`ops_grep`、`ops_glob`、`ops_stat`、`ops_diff`、`ops_read_files`、`ops_read_table`、`ops_read_docx`、`ops_read_pdf` |
| file-write | `ops_replace`、`ops_write_file`、`ops_edit_file`、`ops_copy`、`ops_move`、`ops_remove` |

共 20 个工具名，全部来自 `config/tools.json`。要加新工具，改映射表再构建，不用写组件。

## 卡片内容

折叠行给出状态点（运行中、成功、失败、取消）、标题、命令首行或目标路径、MCP 的目标资产、非零退出码。展开后是命令块、输出块、路径与查询条件、CWD 和状态，每块都能一键复制。

几处取数细节：

- 退出码取结果尾部的 `[exit code: N]`，展示时从正文剥离；`interrupted` 单独标成取消。
- JumpServer 返回的是 `{ok, state, job_id, out, results[]}` 这种作业回执。卡片会取出 `results[].ip` 和 `out`、`state`、`job_id`，把 `host | CHANGED | rc=0 >>` 这类 Ansible 包头换成小标题并折成 `exit N`，多台资产各占一段。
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
| `kind` | `shell`、`mcp-shell`、`file-read`、`file-write`、`mcp` |
| `label` | 折叠行标题；`mcp__*` 自动加 `MCP · ` 前缀，省略时由工具名推导 |
| `commandKeys` | 依次尝试的参数名，取第一个非空值当命令 |
| `pathKeys` | 文件类工具的目标路径参数名，支持数组值（如 `files`） |
| `queryKeys` | 搜索或匹配条件的参数名 |
| `targetKeys` | 目标资产参数名（JumpServer 的 `ips`） |

改完跑 `npm run build`。DSH 只加载单文件 bundle，映射表会被内联进 `lib/client.js`，不能在运行时读 JSON。

## 开发

```bash
npm run build     # src/client-template.js + config/tools.json → lib/client.js
npm test          # 构建 + 13 个用例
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

**和改过的 `app.asar` 冲突吗。** 不冲突。本仓库是可升级方案；直接改 `app.asar` 是另一条路，补丁让官方终端卡片接住 `ops_bash`，插件再补官方没有的文件工具和 MCP 命令。要回到纯净安装，从备份恢复 `app.asar` 即可，插件不受影响。

## License

MIT
