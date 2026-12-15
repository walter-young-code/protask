# ProTask Harness 开发方案

- 版本：v2.0
- 日期：2026-12-15
- 状态：P0 已验证通过（go），待启动 P1
- 适用范围：本地运行的 ProTask Agent Harness 桌面客户端

---

## 0. v2.0 变更摘要

v1.0 基于 Qoder Agent SDK，v2.0 改为**开源 Harness（Pi）+ 客户端自带模型 Key（BYOK）**。P0 已跑通并给出 go 结论。

| 项 | v1.0（Qoder SDK） | v2.0（Pi + BYOK） |
| --- | --- | --- |
| Harness 内核 | Qoder Agent SDK（闭源，依赖 `qoderclicn`） | `@earendil-works/pi-coding-agent` 1.10.0（MIT），进程内嵌入 |
| 模型身份 | Service Account + 后端换 SAT | **客户端 BYOK**：用户填自己的模型 Key |
| 后端新增接口 | `POST /api/v1/harness/sat`（P0 必需） | **无**（后端不参与模型鉴权与记账） |
| 工具接入 | `createSdkMcpServer` 进程内 MCP | `customTools`（Pi `ToolDefinition`） |
| 工具暴露面 | `tools: ['mcp__protask__*']` 白名单 | `noTools: 'builtin'` + 只注册 ProTask 工具 |
| 审批 | `canUseTool` 回调 | 内联扩展 `pi.on('tool_call')` 返回 `{ block, reason }` |
| 本机隔离 | `settingSources: []` + `strictMcpConfig` | `DefaultResourceLoader` 隔离选项 + 自带 systemPrompt |
| 会话存储 | `sessionStore` 镜像到 SQLite | `SessionManager`（JSONL）+ 本地 SQLite 索引 |
| 状态 | 待启动 P0 | P0 通过，见 §2.3 |

---

## 1. 目标与范围

做一个**本地运行的桌面客户端**，用开源 Agent Harness（Pi）驱动一个 Agent，进程内挂载 ProTask 工具。用户用 ProTask 账号登录、用自己的模型 Key 接入大模型后，即可用自然语言管理在线 ProTask（查项目、建任务、改排期、读仪表盘、传附件等）。

范围内：

- 独立开发的客户端界面，具备完整 Harness 能力（会话、流式对话、工具审批、任务进度、中断、错误处理）。
- 登录复用 ProTask 账号体系；模型凭据由用户自带（BYOK）。
- Agent 通过进程内工具调用在线 ProTask 后端 REST API。

范围外（二期再议）：

- 通用助手能力（本地文件、终端、其他 MCP、Skills）——架构上预留，开放前需先定沙箱与路径保护。
- AI 员工定时巡检与 `agent-reports`（后端尚不存在该接口）。
- 移动端、Web 版 Harness。

---

## 2. 现状调研结论

### 2.1 ProTask 侧

| 事实 | 证据 |
| --- | --- |
| 已有 MCP 服务：Node + TS、**stdio 传输**、21 个工具、带写入守卫，版本 1.2.0 | `mcp/src/index.ts:233`、`mcp/src/index.ts:918`、`mcp/README.md:9` |
| 凭证只有"用户名 + 密码"，MCP 自行登录后端 | `mcp/src/index.ts:36`、`mcp/src/client.ts:69` |
| 鉴权：Sa-Token JWT，`Authorization: Bearer`，有效期 30 天，**无刷新端点** | `server/src/main/resources/application.yml` |
| 401 判定需同时识别 HTTP 401 与业务 `code=401` | `mcp/src/client.ts:128` |
| 无 API Key / 个人令牌 / OAuth | 全仓检索无匹配 |
| 权限：项目角色 viewer / commenter / editor / admin + 系统管理员 | `server/src/main/java/com/protask/permission/` |
| 已有 Windows 安装器经验（install.ps1 + Inno Setup） | `mcp/installer/` |
| `mcp/dist` 为 1.3.0（含 HTTP 模式与 `submit_report`），与 `mcp/src` 1.2.0 不一致；`server/.../agent/` 为空目录 | `mcp/dist/index.js:146`、`mcp/dist/index.js:450` |
| `mcp/creds.json` 的 admin 密码已与 `.env` 的 `PROTASK_ADMIN_PASSWORD` 不一致，2026-12-15 实测登录被后端拒绝 | P0 Phase B 预检 |

**结论**：MCP 能力基本齐备，Harness 的主要工作量在客户端本身；`mcp/dist` 视为可丢弃产物，开发基线为 `mcp/src` 1.2.0。

### 2.2 Pi 侧（已核对 1.10.0 类型与包内文档）

| 事实 | 影响 |
| --- | --- |
| MIT 许可，Node ≥ 22.19；Electron 45.6.2 内置 **Node 24.23.0** | 版本要求满足（P0 实测），无 `legacy-node20` 回退需求 |
| `createAgentSession()` 进程内创建会话，纯逻辑 agent loop，无子进程、无 CLI 依赖 | 可直接跑在 Electron 主进程 |
| **没有内置权限弹窗**（官方明确 "No permission popups"） | 审批必须自建：内联扩展 `pi.on('tool_call')` 返回 `{ block, reason, terminate }` |
| `noTools: 'builtin' \| 'all'` + `customTools` 决定暴露面；`tools: string[]` 为白名单（空数组连 MCP 工具一起禁） | 天然禁掉 read/bash/edit/write |
| 资源隔离靠 `DefaultResourceLoader`（`noSkills` / `noPromptTemplates` / `noThemes` / `noContextFiles` + 自带 `systemPrompt`），也可传完全自定义的 `ResourceLoader` | 不加载本机扩展、技能、AGENTS.md |
| 会话默认持久化为 JSONL；`SessionManager.inMemory()` / `open(path)` / `create(cwd, sessionDir)` | 会话可直接落本地文件，SQLite 只做索引 |
| BYOK：`ModelRuntime.create({ authPath, modelsPath })` + `setRuntimeApiKey(provider, key)`（运行时内存，优先级最高）；`models.json` 支持 `baseUrl` + `api` | Key 不必落盘，`models.json` 里不写 key |
| 凭据优先级：运行时 key > `auth.json` > `models.json` 的 `apiKey` > 环境变量 | 客户端注入优先，可随时替换 |
| 无 subagent / plan mode / 内置 todo；扩展能力靠 inline extension factory | 需要的能力自己写扩展 |
| 工具参数 schema 用 **TypeBox**（`parameters: TSchema`），结果是 `AgentToolResult { content, details, structuredContent?, isError? }` | 与 MCP 的 zod raw shape 不同，需要绑定层 |
| 事件：`message_update.assistantMessageEvent`（`text_delta` / `thinking_delta` / `toolcall_delta`）、`tool_execution_start/update/end`、`agent_settled`、`auto_retry_*`、`compaction_*` | 足够驱动完整对话 UI |

### 2.3 P0 验证结果（2026-12-14 ~ 12-15）

脚本位于 `testtmp/p0-pi/`（已被 gitignore，可随时重跑）。

| 验证 | 方式 | 结果 |
| --- | --- | --- |
| 进程内会话 + BYOK + 只读工具 | `p0.ts`：本地 mock OpenAI 兼容端点 + mock ProTask REST，走真实 `mcp/src/client.ts` | **12/12 通过** |
| 工具/资源/提示词隔离 | `session.getActiveToolNames()`、loader 断言 | 仅 4 个 ProTask 工具；skills=0、AGENTS.md=0；系统提示词为 ProTask 自带 |
| 进程内审批 | `tool_call` 钩子里 await 异步决策（等价 IPC 往返） | 拒绝时工具 `execute` 未执行、理由回传模型；放行时正常执行 |
| Electron 主进程 | `electron-smoke.js`：Electron 45.6.2 内 ESM 导入 Pi 并跑一轮 | `node=24.23.0`，agent 循环、工具调用、流式输出均正常 |
| **真实闭环** | `p1.ts`：真实后端 + DeepSeek `deepseek-chat`，只挂 3 个只读工具 | **6/6 通过**：登录取到 13 个项目，模型发起 1 次 `list_projects`（22ms），整轮 2.4s，回答命中 13/13 个真实项目名 |

**go/no-go 结论：go**（验收标准"用自然语言查到自己的项目列表"已达成）。

P0 暴露的问题与未验证项：

- 模型自述数字不可靠：13 个项目先被说成 14 个，随后自行更正。对策见 §11 风险 4。
- 未验证：electron-builder / asar 打包后 Pi 的 ESM 与依赖能否加载；会话持久化与续聊；真实写入工具的审批体验；多轮、中断、重试；token 用量展示。

---

## 3. 决策记录

| 项 | 决策 | 理由 |
| --- | --- | --- |
| Harness 内核 | **Pi `@earendil-works/pi-coding-agent`，锁定 1.10.0** | MIT、纯逻辑 agent loop、进程内嵌入；P0 已跑通真实闭环 |
| 模型身份与计费 | **客户端 BYOK**：Key 存 Electron `safeStorage`，运行时 `setRuntimeApiKey` 注入 | 后端零改动；不做服务端记账与限流；Key 不出用户机器 |
| 工具接入形态 | **进程内 `customTools`**，复用 `mcp/src` 的工具定义与 `client.ts` / `guard.ts` | 无子进程、无密码落盘；token 只走内存 |
| 能力边界 | **通用助手（后续可扩展）**：P1–P3 只开放 ProTask 工具，二期再评估文件/终端/其他 MCP | 边界清晰，先把 ProTask 场景做扎实 |
| 客户端技术栈 | **Electron + Vue 3 + Vite + Element Plus** | 与 `webapp` 同栈；主进程天然是 Node，可直接运行 Pi |
| MCP 基线 | 以 `mcp/src` 1.2.0 为准，`mcp/dist` 丢弃；stdio 版继续可用 | dist 为未跟踪产物，源码不在工作区 |
| 审批实现 | 内联扩展 `tool_call` 钩子 + IPC 往返；`delete_*` 二次确认 | Pi 无权限 UI，必须自建；P0 已验证可 await 异步决策 |
| 会话存储 | Pi `SessionManager` JSONL 为主存储，本地 SQLite 做索引与审计 | 不重复实现 transcript 存储 |

---

## 4. 架构

```
┌──────────── ProTask Harness（本地桌面客户端）─────────────┐
│ 渲染进程 Vue 3：登录 / 模型设置 / 会话列表 / 流式对话 / 审批卡片 │
│                          ↕ IPC                              │
│ 主进程 Node（Electron 45.x，内置 Node 24）                   │
│  ├─ ProTask 凭据：token 存 safeStorage（不存密码）            │
│  ├─ 模型凭据：BYOK Key 存 safeStorage → setRuntimeApiKey     │
│  ├─ Pi createAgentSession                                   │
│  │    ├─ ModelRuntime + models.json（baseUrl / api / modelId）│
│  │    ├─ customTools：ProTask 工具（复用 mcp/src 实现）       │
│  │    ├─ 内联扩展：tool_call 钩子 → IPC 审批                  │
│  │    └─ SessionManager（JSONL 会话文件）                    │
│  └─ 本地 SQLite：会话索引 / 审计日志                          │
└───────────────┬───────────────────────────┬─────────────────┘
                │ HTTPS REST + Bearer        │ HTTPS（用户自选端点）
       在线 ProTask 后端 /api/v1      DeepSeek / OpenAI / Anthropic …
```

分层职责：

- **渲染进程**：只做展示与交互，不接触任何凭据。
- **主进程**：凭据管理、Pi 会话、工具执行、审批仲裁、持久化。
- **ProTask 后端**：业务鉴权与授权（**不再参与模型鉴权与记账**）。
- **模型端点**：用户自带 Key 直连，任务内容会外发到该端点。

---

## 5. 认证链路

### 5.1 业务身份（ProTask 账号）

1. Harness 登录页输入后端地址 + 用户名 + 密码。
2. 主进程调 `POST /api/v1/auth/login`，取回 token。
3. token 用 Electron `safeStorage` 加密后落盘；**不保存密码**。
4. 每次 REST 请求带 `Authorization: Bearer <token>`。
5. 识别到 HTTP 401 或业务 `code=401` 时，清 token 并提示重新登录。

### 5.2 模型身份（BYOK）

1. 设置页选择供应商，填 `baseUrl` + 模型 ID + API Key。
2. 主进程把 `baseUrl` / `api` / 模型 ID 写入 `agentDir/models.json`（**不含 Key**）。
3. API Key 用 `safeStorage` 加密落盘；会话启动时 `await modelRuntime.setRuntimeApiKey(providerId, key)`，Key 只在内存。
4. 凭据优先级：运行时 Key > `auth.json` > `models.json` 的 `apiKey` > 环境变量；客户端注入的运行时 Key 优先级最高。
5. 换模型 / 换 Key：重建会话或 `await session.setModel(model)`；设置页提供"清除 Key"。

支持的 `api` 取值（`models.json`）：`openai-completions`、`openai-responses`、`anthropic-messages`、`google-generative-ai`。默认 `contextWindow` 128000、`maxTokens` 16384。

### 5.3 数据外发

- 任务内容与工具结果会发送到**用户自己选择的模型端点**；登录页与设置页需明示端点与外发范围。
- ProTask 后端不再经手模型流量（与 v1.0 的差异），后端侧无模型用量数据。

---

## 6. 现有代码改造（`mcp/`）

目标：保持 stdio 版继续可用（供 IDE / CLI 用户），同时让同一套工具定义能以进程内方式挂到 Harness。

### 6.1 抽出中立工具注册表

把 `mcp/src/index.ts:256` 起的 21 个 `registerTool` 拆成 `mcp/src/tools/*.ts`，每个工具是中立定义：

```
{ name, label, description, parameters, annotations, handler(args) }
```

两套薄绑定：

- stdio：`McpServer.registerTool`（现有产品行为不变）。
- Harness：Pi `ToolDefinition`，`execute(toolCallId, params, signal, onUpdate, ctx)` 返回 `{ content, details }`。

要点：

- **schema 类型不同**：Pi 要 TypeBox（`parameters: TSchema`），MCP 1.12 的 `registerTool` 接受 `ZodRawShapeCompat | AnySchema`。建议中立定义统一用 TypeBox（其产物本身是 JSON Schema 对象），stdio 侧直接传入；P1 需实测，不行则在 stdio 绑定层做 zod ↔ TypeBox 转换。
- 工具的 `guard.ts` 校验、`client.ts` 请求逻辑全部复用，不复制实现。
- 工具描述里写清"只读 / 写入"，供审批策略与 UI 使用（Pi 的 `annotations` 仅为元信息，**不是权限开关**）。

### 6.2 client 支持 token 注入

- 保留密码登录模式（stdio 版继续使用）。
- 新增 token 模式：token 失效时**不再用密码重登**，而是抛 `AuthExpiredError`，由 Harness 弹登录。
- 现有 `withRelogin` 重试链路（`mcp/src/client.ts:107`）在 token 模式下改为"失效即上报"，避免依赖密码。

### 6.3 写入规范搬进 systemPrompt

Pi 的 `DefaultResourceLoader` 支持直接给 `systemPrompt`（覆盖默认编程提示词）。现有 server instructions（`mcp/src/index.ts:236`）抽成独立模块（如 `mcp/src/instructions.ts`）：

- stdio 版：仍作为 MCP server instructions。
- Harness：注入 `systemPrompt`；单个工具的补充说明用 `promptSnippet` / `promptGuidelines`。

### 6.4 危险操作硬拦

`delete_task` / `delete_dependency` / `delete_project` 不能依赖 annotation。Harness 侧在内联扩展的 `tool_call` 钩子中拦截并要求 UI 二次确认，返回 `{ block: true, reason, terminate: true }`：

- 被 block 的调用**不执行**、不发 `tool_result`，但仍会发 `tool_execution_end`（`isError: true`）。
- `terminate` 只是"本批工具结果全部置 true 时提前停止"的提示，不等于强制中断；需要硬停时用 `session.abort()`。

---

## 7. Harness 工程结构

```
harness/
  package.json                 electron + vite + vue3 + better-sqlite3 + @earendil-works/pi-coding-agent（锁定 1.10.0）
  electron/
    main.ts                    窗口 / IPC / 生命周期
    auth/protask.ts            登录、token 存取（safeStorage）
    models/byok.ts             models.json 生成、setRuntimeApiKey、模型列表与连通性自检
    agent/session.ts           createAgentSession 封装、事件流 → IPC（Pi 类型的唯一适配层）
    agent/approval.ts          内联扩展：tool_call → IPC 审批
    agent/tools.ts             ProTask 工具 → Pi ToolDefinition
    store/db.ts                better-sqlite3：会话索引 / 审计日志
  src/                         Vue 3 UI
```

### 7.1 Pi 关键配置

```ts
const modelRuntime = await ModelRuntime.create({ authPath, modelsPath })
await modelRuntime.setRuntimeApiKey(providerId, apiKey)   // BYOK，Key 只在内存

const resourceLoader = new DefaultResourceLoader({
  cwd,
  agentDir,
  systemPrompt: protaskSystemPrompt,   // 覆盖 Pi 默认编程提示词
  appendSystemPrompt: [],
  noSkills: true,
  noPromptTemplates: true,
  noThemes: true,
  noContextFiles: true,                // 不加载本机 AGENTS.md
  extensionFactories: [approvalExtension],
})
await resourceLoader.reload()

const { session } = await createAgentSession({
  cwd,
  agentDir,
  model: modelRuntime.getModel(providerId, modelId)!,
  thinkingLevel: 'off',
  modelRuntime,
  resourceLoader,
  noTools: 'builtin',                  // 禁掉 read/bash/edit/write，保留 customTools
  customTools: protaskTools,
  sessionManager: SessionManager.open(sessionFile),
  settingsManager: SettingsManager.inMemory({ /* compaction / retry */ }),
})

const unsubscribe = session.subscribe((event) => { /* → IPC */ })
await session.prompt(text, { streamingBehavior: 'followUp' })
```

要点：

- `noTools: 'builtin'` 禁内置工具但保留扩展/自定义工具；`noTools: 'all'` 会连自定义工具一起禁（本项目不用）。需要更细的白名单时用 `tools: [...]`（空数组同时禁掉 MCP 工具）。
- 启动后用 `session.getActiveToolNames()` 自检暴露面（P0 已验证只含 ProTask 工具）。
- `prompt()` 在整轮结束后 resolve；`agent_settled` 表示 Pi 不会自动继续。
- 流式期间插话：`steer()`（打断）或 `followUp()`（排队）；`prompt` 的 `streamingBehavior` 在流式中必填其一。
- 停止用 `await session.abort()`；换模型用 `await session.setModel(model)`。
- 会话文件：默认 JSONL 持久化，`SessionManager.open(path)` 续聊，`inMemory()` 用于临时会话。
- 审批钩子是 async，可在钩子里 await IPC 往返（P0 已验证）；会话销毁时需清理悬挂的审批 Promise。

### 7.2 UI 事件映射

| Pi 事件 | UI 表现 |
| --- | --- |
| `message_update` / `assistantMessageEvent.type = 'text_delta'` | 回复正文打字机 |
| `message_update` / `thinking_start` `thinking_delta` `thinking_end` | 思考过程折叠区 |
| `message_update` / `toolcall_start` `toolcall_delta` `toolcall_end` | 工具入参流式预览 |
| `tool_execution_start`（`toolCallId` / `toolName` / `args`） | 工具调用卡片 |
| `tool_execution_update`（`partialResult`） | 工具执行进度 |
| `tool_execution_end`（`result` / `isError` / `durationMs`） | 工具结果、错误态、耗时 |
| `message_end` | 单条消息落库 |
| `agent_end`（`messages` / `willRetry`）、`agent_settled`（`aborted`） | 收尾与停止态 |
| `auto_retry_start` / `auto_retry_end` | 重试提示 |
| `compaction_start` / `compaction_end` | 上下文压缩提示 |
| `queue_update`（`steering` / `followUp`） | 排队消息展示 |
| `session.abort()` | 停止按钮 |

---

## 8. 后端配合项

| 接口 | 目的 | 优先级 |
| --- | --- | --- |
| token 刷新端点 | 当前 30 天无刷新，Harness 失效体验差 | P2 建议 |
| `agent-reports` | AI 员工巡检报告（当前后端不存在） | 二期 |

> v1.0 的 `POST /api/v1/harness/sat` **已取消**：BYOK 之后后端不参与模型鉴权与记账，P0 无后端依赖。

---

## 9. 功能范围

**必须**

- 登录与身份：ProTask 登录、token 加密存储、失效重登、退出。
- 模型设置（BYOK）：供应商 / 端点 / 模型 / Key、连通性自检、Key 加密存储与一键清除、多模型切换。
- 会话：新建 / 列表 / 重命名 / 删除 / 恢复（Pi JSONL + SQLite 索引）。
- 对话：流式文本、思考过程、工具调用卡片与结果、任务进度、中断、错误与重试、用量展示。
- 工具治理：只暴露 ProTask 工具；只读工具预授权；写入工具审批弹窗；`delete_*` 二次确认。
- ProTask 集成：选项目作为上下文、任务预览、附件上传/下载（Electron 文件对话框）、复用 `guard.ts` 写入规范。
- 安全：禁内置工具、资源隔离、数据外发提示、审计日志。

**二期**

- 通用助手能力（本地文件 / 终端 / 其他 MCP / Skills），开放前先定沙箱与路径白名单。
- AI 员工巡检报告。

---

## 10. 分期计划

| 阶段 | 周期 | 交付 | 验收标准 |
| --- | --- | --- | --- |
| **P0 可行性** | 已完成 | `testtmp/p0-pi/` 三个脚本：mock 全链路、Electron 主进程、真实后端 + 真实模型 | ✅ 用自然语言查到自己的项目列表（go） |
| **P1 骨架** | 1 周 | `harness/` 工程、登录与凭据、BYOK 设置、只读工具进程内挂载、单轮流式对话、最小打包验证 | 登录后提问能看到流式回复与工具调用 |
| **P2 Harness 核心** | 2 周 | 多轮会话、会话管理、审批 UI、工具可视化、中断、错误与重试 | 可日常使用，工具调用全程可见可控 |
| **P3 ProTask 深度** | 2 周 | 项目上下文、附件上传下载、读写分级与危险操作二次确认、提示词与 guard 复用 | 覆盖 21 个工具的主要场景 |
| **P4 打磨分发** | 1–2 周 | 打包（Windows / macOS）、自动更新、安装器、日志诊断、文档 | 别人能下载安装并登录使用 |

合计约 6–7 周（单人）。P4 可复用 `mcp/installer` 的 Inno Setup / install.ps1 经验。

---

## 11. 风险与对策

| # | 风险 | 对策 |
| --- | --- | --- |
| 1 | 打包后 Pi 的 ESM 与依赖在 asar 内加载失败 | P1 先做最小打包验证；必要时 `asarUnpack` 或把 Pi 放到 asar 外 |
| 2 | Pi 版本漂移（1.10.0 之后 API 变化） | 锁定版本 + 薄适配层（`agent/session.ts`、`agent/tools.ts` 隔离 Pi 类型）；升级前重跑 P0 三个脚本 |
| 3 | 无内置权限 UI，审批要自建 | `tool_call` 钩子 + IPC（P0 已验证）；处理会话销毁时的悬挂审批 Promise |
| 4 | 模型自述数字不可靠（P0 实测把 13 个项目说成 14 个） | 工具结果带 `total` 与 `structuredContent`；列表由 UI 直接渲染工具结果，模型只负责解释 |
| 5 | 21 个工具全量暴露占上下文、降低准确率 | P3 按场景分组裁剪 `customTools` / `tools` 白名单 |
| 6 | BYOK Key 安全 | `safeStorage` 加密、不写 `models.json`、不进日志；设置页可一键清除 |
| 7 | token 30 天无刷新 | P1 先做明确失效重登提示，P2 推动后端补刷新端点 |
| 8 | 用户模型端点不可用 / 限流 / 工具调用不稳 | 设置页连通性自检 + 明确错误提示；不做服务端兜底 |
| 9 | 二期开放文件/终端引入风险 | 先定沙箱与路径白名单，再开放能力 |

---

## 12. 前置依赖与待办

- [ ] 确认 Harness 首发目标用户（内部自用 / 分发给客户），影响 P4 范围与 BYOK 首批支持的供应商。
- [ ] 定 BYOK 首批供应商与默认模型（建议 OpenAI 兼容优先，Anthropic 次之）。
- [ ] 更新 `mcp/creds.json`（当前密码与 `.env` 不一致，MCP 登录会失败）。
- [ ] P1 开工先做一次最小打包验证（asar + Pi ESM）。
- [ ] 决定会话存储：Pi JSONL 是否作为唯一 transcript 存储，SQLite 仅做索引与审计。

---

## 附录 A：Pi SDK API 速查（已核对 1.10.0 `d.ts`）

```ts
// 会话
createAgentSession(options?: CreateAgentSessionOptions): Promise<{
  session: AgentSession; extensionsResult: LoadExtensionsResult; modelFallbackMessage?: string;
}>

interface CreateAgentSessionOptions {
  cwd?; agentDir?; modelRuntime?; model?; thinkingLevel?;
  scopedModels?; noTools?: 'all' | 'builtin'; tools?: string[]; excludeTools?: string[];
  customTools?: ToolDefinition[]; resourceLoader?; sessionManager?; settingsManager?; sessionStartEvent?;
}

// AgentSession
subscribe(listener: (event: AgentSessionEvent) => void): () => void
prompt(text: string, options?: PromptOptions): Promise<void>
//   PromptOptions: images? / streamingBehavior?: 'steer' | 'followUp' / expandPromptTemplates? / source?
steer(text, images?, options?); followUp(text, images?, options?)
abort(): Promise<void>; waitForIdle(): Promise<void>; dispose(): void
setModel(model, options?): Promise<void>; compact(customInstructions?): Promise<CompactionResult>
get systemPrompt(): string; get model(); get messages(): AgentMessage[]
getActiveToolNames(): string[]; getLastAssistantText(): string | undefined

// 工具
interface ToolDefinition<TParams extends TSchema, TDetails, TState> {
  name: string; label: string; description: string;
  promptSnippet?: string; promptGuidelines?: string[];
  parameters: TParams;                       // TypeBox
  outputSchema?: TSchema; annotations?; defaultActive?; namespace?; exposure?;
  executionMode?: 'sequential' | 'parallel';
  execute(toolCallId, params, signal, onUpdate, ctx): Promise<AgentToolResult<TDetails>>;
}
interface AgentToolResult<T> {
  content: (TextContent | ImageContent)[];    // 回给模型
  details: T;                                 // 给 UI / 日志
  structuredContent?: JsonValue;              // 机器可读，不发给模型
  usage?; isError?;
}

// 审批（内联扩展）
extensionFactories: [(pi) => { pi.on('tool_call', async (event, ctx) => ToolCallEventResult | void) }]
interface ToolCallEventResult { block?: boolean; reason?: string; terminate?: boolean }
// 钩子顺序：tool_execution_start → tool_call → tool_execution_update → tool_result → tool_execution_end
// 被 block 的调用不执行、不发 tool_result，但仍发 tool_execution_end（isError: true）

// 模型与凭据
ModelRuntime.create({ authPath?, modelsPath? }): Promise<ModelRuntime>
modelRuntime.setRuntimeApiKey(providerId, apiKey): Promise<void>
modelRuntime.getModel(providerId, modelId): Model | undefined
// models.json: providers.<id>.{ baseUrl, api, apiKey?, models: [{ id }] }
//   api: 'openai-completions' | 'openai-responses' | 'anthropic-messages' | 'google-generative-ai'
//   默认 contextWindow 128000 / maxTokens 16384

// 会话存储
SessionManager.inMemory(cwd?) / create(cwd, sessionDir?) / open(path, sessionDir?, cwdOverride?)
SessionManager.forkFrom(sourcePath, targetCwd, sessionDir?) / list(cwd, sessionDir?)

// 资源隔离
new DefaultResourceLoader({
  cwd, agentDir, systemPrompt, appendSystemPrompt, extensionFactories,
  noExtensions?, disabledBuiltinExtensions?, noSkills?, noPromptTemplates?, noThemes?, noContextFiles?,
  extensionsOverride?, skillsOverride?, promptsOverride?, themesOverride?, agentsFilesOverride?,
})
```

---

## 附录 B：来源与验证脚本

Pi 侧依据（`@earendil-works/pi-coding-agent@1.10.0` 包内）：

- 文档：`docs/sdk.md`、`docs/extensions.md`、`docs/models.md`、`docs/models-configuration.md`、`docs/security.md`
- 示例：`examples/sdk/*`、`examples/extensions/*`
- 类型：`dist/core/sdk.d.ts`、`agent-session.d.ts`、`model-runtime.d.ts`、`resource-loader.d.ts`、`session-manager.d.ts`、`extensions/types.d.ts`；`@earendil-works/pi-agent-core/dist/types.d.ts`；`@earendil-works/pi-ai/dist/types.d.ts`

P0 验证脚本（`testtmp/p0-pi/`，已 gitignore）：

| 脚本 | 内容 | 运行 |
| --- | --- | --- |
| `p0.ts` | mock 模型端点 + mock ProTask REST：隔离、只读链路、审批拒绝/放行（12 项断言） | `node --experimental-transform-types p0.ts` |
| `electron-smoke.js` | Electron 主进程内导入 Pi 并跑一轮 | `node_modules/electron/dist/electron.exe electron-smoke.js` |
| `p1.ts` | 真实后端 + 真实模型（BYOK），只挂只读工具（6 项断言） | `P0_BASE_URL=… P0_MODEL=… P0_API_KEY=… node --experimental-transform-types p1.ts` |

> 说明：签名与行为以 Pi 1.10.0 为准；升级 Pi 或改动 `mcp/src` 后请重跑上述脚本。ProTask 代码行号引用同样可能随时间变化，实施前复核。
