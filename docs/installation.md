# 安装与回滚

## 前置条件

| 项 | 要求 |
| --- | --- |
| DSH | `0.1.0-rc.5` 或更高（`tool.call.toolview` keyed 座位） |
| Node | `>=22.19.0`（构建与测试用） |
| OS | 任意；Windows 只是本插件的重点使用场景 |

## 安装方式

### 1. 插件命令（推荐）

```bash
dsh plugin --profile desktop add file:////path/to/dsh-toolview-kit
```

DSH 会同时写入 `dependencies` 与 `dsh.profile.bundles`，并执行一次安装。完成后重开 DSH Desktop。

在源码 checkout 中可用以下命令验证当前 `desktop` profile 的接入状态：

```bash
npm run verify
```

它会检查 profile 登记、`node_modules` junction 的真实目标、客户端 bundle、patch 文件和工具映射；不会删除或修改 profile。

### 2. 手工登记

编辑 `~/.dsh/profiles/<profile>/package.json`：

```json
{
  "dependencies": {
    "dsh-shell-terminal-card": "file:../../plugins/dsh-shell-terminal-card"
  },
  "dsh": {
    "profile": {
      "bundles": ["dsh-shell-terminal-card"]
    }
  }
}
```

两处都写才会生效：`dependencies` 让 Node 能解析包，`dsh.profile.bundles` 决定是否加载它的 `cordis.patch.yml`。

### 3. 源码目录 + junction（不跑包管理器时）

```cmd
mklink /J "%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-shell-terminal-card" "/path/to/dsh-toolview-kit"
```

junction 不需要管理员权限，也不会改动 lockfile。

## 生效条件

- 客户端 bundle 在 DSH 启动时加载；安装或更新后必须**重开 DSH Desktop**。
- 已存在的会话保留原有工具视图绑定；卡片在新会话中最先可见，必要时右键 Agent 刷新。
- 插件只为映射表里的名字注册 key；未列出的工具继续走 DSH 默认渲染，不会报错。

## 回滚

```bash
# 1. 从 bundles 与 dependencies 中删掉 dsh-shell-terminal-card
# 2. 删除 node_modules 里的入口
rm "%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-shell-terminal-card"
# 3. 重开 DSH Desktop
```

若是 junction，用 `rmdir`（不要用 `rmdir /s`，避免删到源码目录）：

```cmd
rmdir "%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-shell-terminal-card"
```

## 故障排查

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 卡片仍是 JSON | 包没被加载，或 key 与工具名不一致 | 确认 `dsh.profile.bundles` 有条目；比对 `config/tools.json` 的 key 与线上工具名 |
| 控制台出现 `failed to register` | 客户端 bundle 抛错 | 跑 `npm test`，再 `node --check lib/client.js` |
| 只有部分工具变卡片 | 该工具名不在映射表 | 在 `config/tools.json` 加一行，`npm run build`，重开 DSH |
| 卡片样式发灰 / 对比度低 | 宿主主题未提供对应 CSS 变量 | 变量缺失时回落到内置浅色值，属预期；可在主题里补 `--dsh-surface` 等变量 |

## 升级

1. `git pull`（或安装新版本）。
2. `npm ci --omit=dev || true`（本包无运行时依赖，可跳过）。
3. `npm run build && npm test`。
4. 重开 DSH Desktop。

DSH 大版本升级后，若 `tool.call.toolview` 的 props 契约变化，测试会首先失败——优先看 `test/plugin.test.mjs` 里的 loader 与渲染用例。
