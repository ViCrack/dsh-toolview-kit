# 开发说明

## 结构

```
dsh-toolview-kit/
├── config/tools.json        # 唯一数据源：工具名 → 卡片族
├── src/client-template.js   # 手写模板，含 __TOOL_MAP_JSON__ 占位符
├── scripts/build.mjs        # 校验映射 + 内联 + 产出 lib/client.js + 语法检查
├── lib/index.js             # 宿主半：空实现
├── lib/client.js            # 构建产物（勿手改）
├── test/plugin.test.mjs     # 19 个用例
└── docs/                    # 安装、卡片说明
```

## 为什么是手写模板

DSH 的浏览器插件必须是**单文件 CJS handoff**：包入口调用 `window.__ModuleLoader__.load({ id, factory })`，`id` 必须等于包名，`factory(require)` 返回插件对象。仓库里没有 `esbuild`/`typescript` 依赖，也不引入打包器：模板本身就是合法 JS，构建只做一次字符串替换 + `node --check`。

`require` 只允许解析 DSH 内部包（`react`、`react/jsx-runtime`、`@deepseek-ai/dsh-client-ui-primitives`）。本插件只用 `react`，因此构建产物在宿主版本间最稳。

## 注册方式

```js
function register(ctx, key) {
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({ name: 'tool.call.toolview', key }, ToolCard));
}
```

- 座位是 `kind: 'keyed', scope: 'session'`，`key` 必须等于线上工具名，没有通配。
- `inject` 的回调在座位声明后执行，返回值是注销函数；每个 key 单独注册一次。
- 同一 key 同优先级重复注册会抛错，所以本插件不碰官方已占用的名字。

## 测试策略

`test/plugin.test.mjs` 不依赖 DSH：

1. **映射覆盖**：断言 15 个 `ops_*` 文件工具、`ops_bash`、4 个 JumpServer 命令、6 个回执查询与文件传输工具、6 个列表与状态工具都在表里，且写操作归到 `file-write`。
2. **loader 形状**：`vm` 里跑 `lib/client.js`，断言调用 `load`、`id` 等于包名、`require('react')` 可解析。
3. **注册**：用假 `ctx.slots` 收集注册，断言 32 个 key 与映射表一一对应。
4. **渲染**：极小 React stub（`createElement` + `useState`）直接调用视图，把元素树拍平成文本，断言命令、脚本路径、输出、退出码、路径、目标资产、取消态、file-write Diff、列表行与状态字段。

新增交互（例如折叠记忆）时，优先给 stub 加能力，而不是把组件改成不可测的副作用代码。

## 发布清单

- [ ] `npm test` 全绿
- [ ] `CHANGELOG.md` 写清变更
- [ ] `version` 与 `package.json` 的 `dsh.version` 同步
- [ ] `repository` 指向真实仓库
- [ ] `git tag vX.Y.Z` 并推送
- [ ] npm 公开发布前确认包名可用（`npm view dsh-toolview-kit`）
