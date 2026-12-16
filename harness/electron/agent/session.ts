/**
 * 进程内 Pi 会话封装与 AgentController：
 * - 自定义 systemPrompt + 资源隔离（无技能/提示模板/主题/AGENTS 上下文文件）
 * - 仅挂载 ProTask 中立只读工具（noTools='builtin' 禁用全部内置工具）
 * - Pi 事件 → HarnessEvent → IPC 渲染进程
 */

import {
  createAgentSession,
  DefaultResourceLoader,
  SessionManager,
  SettingsManager,
  type AgentSession,
  type AgentSessionEvent,
  type ToolDefinition,
} from '@earendil-works/pi-coding-agent'
import type { ModelRuntime } from '@earendil-works/pi-coding-agent'
import { PROTASK_HARNESS_SYSTEM_PROMPT } from '../../../mcp/src/instructions.js'
import { ProTaskClient } from '../../../mcp/src/client.js'
import { MAX_ATTACHMENT_BYTES, type ToolContext } from '../../../mcp/src/tooling.js'
import type {
  AgentEventPayload,
  AgentStatus,
  ApprovalOutcome,
  ApprovalRequest,
  ApprovalResponseInput,
  HarnessEvent,
  SendInput,
  UsageSummary,
} from '../../shared/ipc.js'
import type { AuthManager } from '../auth/protask.js'
import type { ByokManager, HarnessModel } from '../models/byok.js'
import type { HarnessPaths } from '../paths.js'
import type { HarnessDb } from '../store/db.js'
import { ApprovalBroker, createApprovalExtension } from './approval.js'
import { buildProTaskPiTools } from './tools.js'

function summarizeUsage(usage: any): UsageSummary {
  const input = Number(usage?.input ?? 0)
  const output = Number(usage?.output ?? 0)
  const cacheRead = Number(usage?.cacheRead ?? 0)
  const cacheWrite = Number(usage?.cacheWrite ?? 0)
  const total = Number(usage?.totalTokens ?? input + output + cacheRead + cacheWrite)
  return { input, output, cacheRead, cacheWrite, total }
}

export interface HarnessSessionDeps {
  cwd: string
  agentDir: string
  sessionsDir: string
  modelRuntime: ModelRuntime
  model: HarnessModel
  toolContext: ToolContext
  emitEvent: (event: HarnessEvent) => void
  emitApprovalRequest: (request: ApprovalRequest) => void
  onApprovalResolved?: (request: ApprovalRequest, outcome: ApprovalOutcome) => void
}

export class HarnessSession {
  title = '新会话'
  readonly sessionId: string
  private unsubscribe: (() => void) | null = null

  private constructor(
    private readonly deps: HarnessSessionDeps,
    private readonly session: AgentSession,
    private readonly broker: ApprovalBroker,
  ) {
    this.sessionId = session.sessionId
    this.broker.sessionId = this.sessionId
    this.unsubscribe = session.subscribe((event) => this.handleEvent(event))
  }

  static async create(deps: HarnessSessionDeps): Promise<HarnessSession> {
    const tools = buildProTaskPiTools(deps.toolContext)
    const broker = new ApprovalBroker({
      sendRequest: deps.emitApprovalRequest,
      onResolved: deps.onApprovalResolved,
    })

    const resourceLoader = new DefaultResourceLoader({
      cwd: deps.cwd,
      agentDir: deps.agentDir,
      systemPrompt: PROTASK_HARNESS_SYSTEM_PROMPT,
      appendSystemPrompt: [],
      noSkills: true,
      noPromptTemplates: true,
      noThemes: true,
      noContextFiles: true,
      extensionFactories: [createApprovalExtension(broker)],
    })
    await resourceLoader.reload()

    const loadedSkills = ((resourceLoader.getSkills() as any)?.skills ?? []) as unknown[]
    const loadedAgentsFiles = ((resourceLoader.getAgentsFiles() as any)?.agentsFiles ?? []) as unknown[]
    if (loadedSkills.length > 0 || loadedAgentsFiles.length > 0) {
      throw new Error('资源隔离校验失败：检测到意外的技能或上下文配置文件')
    }

    const sessionManager = SessionManager.create(deps.cwd, deps.sessionsDir)
    const { session } = await createAgentSession({
      cwd: deps.cwd,
      agentDir: deps.agentDir,
      model: deps.model,
      thinkingLevel: 'off',
      modelRuntime: deps.modelRuntime,
      resourceLoader,
      noTools: 'builtin',
      customTools: tools as ToolDefinition[],
      sessionManager,
      settingsManager: SettingsManager.inMemory({}),
    })

    const activeTools = session.getActiveToolNames()
    const expected = new Set(tools.map((t) => t.name))
    const unexpected = activeTools.filter((name) => !expected.has(name))
    if (unexpected.length > 0) {
      session.dispose()
      throw new Error(`工具隔离校验失败：出现未授权工具 ${unexpected.join(', ')}`)
    }

    return new HarnessSession(deps, session, broker)
  }

  get model(): HarnessModel {
    return this.deps.model
  }

  get sessionFile(): string | undefined {
    return this.session.sessionFile
  }

  get isStreaming(): boolean {
    return this.session.isStreaming
  }

  get systemPrompt(): string {
    return this.session.systemPrompt
  }

  get activeTools(): string[] {
    return this.session.getActiveToolNames()
  }

  private emit(payload: AgentEventPayload): void {
    this.deps.emitEvent({ ...(payload as object), sessionId: this.sessionId } as HarnessEvent)
  }

  private handleEvent(event: AgentSessionEvent): void {
    const e = event as any
    switch (e.type) {
      case 'agent_start':
        this.emit({ type: 'agent_start' })
        break
      case 'agent_end':
        this.emit({
          type: 'agent_end',
          messageCount: Array.isArray(e.messages) ? e.messages.length : 0,
          willRetry: !!e.willRetry,
        })
        break
      case 'agent_settled':
        this.emit({ type: 'agent_settled', aborted: !!e.aborted })
        break
      case 'message_update': {
        const a = e.assistantMessageEvent
        if (!a) break
        const contentIndex = typeof a.contentIndex === 'number' ? a.contentIndex : 0
        switch (a.type) {
          case 'text_delta':
            this.emit({ type: 'text_delta', contentIndex, delta: String(a.delta ?? '') })
            break
          case 'thinking_start':
            this.emit({ type: 'thinking_start', contentIndex })
            break
          case 'thinking_delta':
            this.emit({ type: 'thinking_delta', contentIndex, delta: String(a.delta ?? '') })
            break
          case 'thinking_end':
            this.emit({
              type: 'thinking_end',
              contentIndex,
              content: typeof a.content === 'string' ? a.content : '',
            })
            break
          case 'toolcall_start':
            this.emit({ type: 'toolcall_start', contentIndex })
            break
          case 'toolcall_delta':
            this.emit({ type: 'toolcall_delta', contentIndex, delta: String(a.delta ?? '') })
            break
          case 'toolcall_end': {
            const tc = a.toolCall ?? a.partial?.content?.[contentIndex] ?? {}
            this.emit({
              type: 'toolcall_end',
              contentIndex,
              toolCall: {
                id: String(tc.id ?? ''),
                name: String(tc.name ?? ''),
                arguments: tc.arguments ?? tc.input ?? {},
              },
            })
            break
          }
        }
        break
      }
      case 'message_end': {
        const msg = e.message
        this.emit({
          type: 'message_end',
          role: String(msg?.role ?? 'unknown'),
          ...(msg?.stopReason ? { stopReason: String(msg.stopReason) } : {}),
          ...(msg?.errorMessage ? { errorMessage: String(msg.errorMessage) } : {}),
          ...(msg?.usage ? { usage: summarizeUsage(msg.usage) } : {}),
        })
        break
      }
      case 'tool_execution_start':
        this.emit({
          type: 'tool_start',
          toolCallId: String(e.toolCallId ?? ''),
          toolName: String(e.toolName ?? ''),
          args: (e.args ?? {}) as Record<string, unknown>,
        })
        break
      case 'tool_execution_update':
        this.emit({
          type: 'tool_update',
          toolCallId: String(e.toolCallId ?? ''),
          toolName: String(e.toolName ?? ''),
          partial: e.partialResult,
        })
        break
      case 'tool_execution_end':
        this.emit({
          type: 'tool_end',
          toolCallId: String(e.toolCallId ?? ''),
          toolName: String(e.toolName ?? ''),
          isError: !!e.isError,
          ...(typeof e.durationMs === 'number' ? { durationMs: e.durationMs } : {}),
          ...(e.result !== undefined ? { result: e.result } : {}),
        })
        break
      case 'queue_update':
        this.emit({
          type: 'queue_update',
          steering: Array.isArray(e.steering) ? [...e.steering] : [],
          followUp: Array.isArray(e.followUp) ? [...e.followUp] : [],
        })
        break
      case 'auto_retry_start':
        this.emit({
          type: 'auto_retry_start',
          attempt: Number(e.attempt ?? 0),
          maxAttempts: Number(e.maxAttempts ?? 0),
          delayMs: Number(e.delayMs ?? 0),
          errorMessage: String(e.errorMessage ?? ''),
        })
        break
      case 'auto_retry_end':
        this.emit({
          type: 'auto_retry_end',
          success: !!e.success,
          attempt: Number(e.attempt ?? 0),
          ...(e.finalError ? { finalError: String(e.finalError) } : {}),
        })
        break
      case 'compaction_start':
        this.emit({ type: 'compaction_start', reason: String(e.reason ?? 'manual') })
        break
      case 'compaction_end':
        this.emit({
          type: 'compaction_end',
          reason: String(e.reason ?? 'manual'),
          aborted: !!e.aborted,
          willRetry: !!e.willRetry,
          ...(e.errorMessage ? { errorMessage: String(e.errorMessage) } : {}),
        })
        break
    }
  }

  async prompt(text: string, behavior?: 'steer' | 'followUp'): Promise<void> {
    if (this.isStreaming && !behavior) {
      throw new Error('当前会话正在生成回复，请稍候或使用排队方式发送')
    }
    await this.session.prompt(text, behavior ? { streamingBehavior: behavior } : undefined)
  }

  async abort(): Promise<void> {
    this.broker.cancelAll()
    try {
      await this.session.abort()
    } catch {
      // 会话可能已结束
    }
  }

  respondApproval(input: ApprovalResponseInput): boolean {
    return this.broker.respond(input)
  }

  dispose(): void {
    this.broker.cancelAll('会话已关闭，待审批操作已取消')
    try {
      this.unsubscribe?.()
    } catch {
      // 忽略取消订阅异常
    }
    this.unsubscribe = null
    try {
      this.session.dispose()
    } catch {
      // 忽略释放异常
    }
  }
}

export interface AgentControllerDeps {
  auth: AuthManager
  byok: ByokManager
  store: HarnessDb
  paths: HarnessPaths
  emitEvent: (event: HarnessEvent) => void
  emitApprovalRequest: (request: ApprovalRequest) => void
}

export class AgentController {
  private session: HarnessSession | null = null
  private creating: Promise<HarnessSession> | null = null
  private invalidatePending = false

  constructor(private readonly deps: AgentControllerDeps) {}

  status(): AgentStatus {
    const s = this.session
    return {
      ...(s ? { sessionId: s.sessionId, ...(s.sessionFile ? { sessionFile: s.sessionFile } : {}) } : {}),
      busy: s?.isStreaming ?? false,
      ...(s
        ? {
            model: {
              provider: s.model.provider,
              id: s.model.id,
              ...(s.model.name ? { name: s.model.name } : {}),
            },
          }
        : {}),
      activeTools: s ? s.activeTools : [],
    }
  }

  private recordSession(session: HarnessSession): void {
    const now = new Date().toISOString()
    try {
      this.deps.store.upsertSession({
        id: session.sessionId,
        filePath: session.sessionFile ?? '',
        title: session.title,
        modelProvider: session.model.provider,
        modelId: session.model.id,
        createdAt: now,
        updatedAt: now,
      })
    } catch {
      // 索引写入失败不影响会话本身
    }
  }

  private async ensureSession(): Promise<HarnessSession> {
    if (this.session) return this.session
    if (this.creating) return this.creating

    const creating = (async () => {
      const creds = this.deps.auth.getCredentials()
      if (!creds) throw new Error('尚未登录 ProTask，请先完成登录')
      const { modelRuntime, model } = await this.deps.byok.createModelRuntime()
      const client = new ProTaskClient(creds.baseUrl, {
        token: () => this.deps.auth.getToken(),
        onAuthExpired: () => this.deps.auth.expire(),
      })
      const toolContext: ToolContext = { client, maxAttachmentBytes: MAX_ATTACHMENT_BYTES }
      const session = await HarnessSession.create({
        cwd: this.deps.paths.workspaceDir,
        agentDir: this.deps.paths.agentDir,
        sessionsDir: this.deps.paths.sessionsDir,
        modelRuntime,
        model,
        toolContext,
        emitEvent: this.deps.emitEvent,
        emitApprovalRequest: this.deps.emitApprovalRequest,
        onApprovalResolved: (request, outcome) => {
          try {
            this.deps.store.recordAudit({
              sessionId: request.sessionId ?? this.session?.sessionId ?? null,
              toolCallId: request.toolCallId,
              toolName: request.toolName,
              input: request.input,
              risk: request.risk,
              decision: outcome.cancelled ? 'cancelled' : outcome.approved ? 'approved' : 'denied',
              reason: outcome.reason ?? null,
            })
          } catch {
            // 审计写入失败不影响审批结果
          }
        },
      })
      this.session = session
      this.recordSession(session)
      return session
    })()

    this.creating = creating
    try {
      return await creating
    } finally {
      if (this.creating === creating) this.creating = null
    }
  }

  async prompt(input: SendInput): Promise<void> {
    const text = input.text?.trim()
    if (!text) throw new Error('请输入要发送的内容')
    try {
      const session = await this.ensureSession()
      if (session.title === '新会话') {
        session.title = text.length > 30 ? text.slice(0, 30) + '…' : text
        this.recordSession(session)
      }
      await session.prompt(text, input.behavior)
      this.recordSession(session)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.deps.emitEvent({ type: 'error', message })
      throw err instanceof Error ? err : new Error(message)
    } finally {
      if (this.invalidatePending) {
        this.invalidatePending = false
        this.disposeSession()
      }
    }
  }

  async abort(): Promise<void> {
    const s = this.session
    if (!s) return
    await s.abort()
  }

  /** 新建会话：中止进行中的一轮并释放当前会话，下次提问时重建 */
  async reset(): Promise<void> {
    this.invalidatePending = false
    const s = this.session
    if (!s) return
    if (s.isStreaming) {
      try {
        await s.abort()
      } catch {
        // 会话可能已结束
      }
    }
    this.disposeSession()
  }

  respondApproval(input: ApprovalResponseInput): boolean {
    return this.session?.respondApproval(input) ?? false
  }

  /** 登录态或模型配置变化：丢弃当前会话（流式中先中止，待本轮结束后释放） */
  invalidate(): void {
    if (this.creating) {
      this.invalidatePending = true
      return
    }
    const s = this.session
    if (!s) return
    if (s.isStreaming) {
      this.invalidatePending = true
      void s.abort().catch(() => {})
      return
    }
    this.disposeSession()
  }

  private disposeSession(): void {
    const s = this.session
    this.session = null
    try {
      s?.dispose()
    } catch {
      // 忽略释放异常
    }
  }

  dispose(): void {
    this.invalidatePending = false
    this.disposeSession()
  }
}
