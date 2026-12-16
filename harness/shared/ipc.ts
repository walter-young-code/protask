/**
 * 主进程 ↔ 渲染进程 IPC 契约（preload / main / renderer 共用）。
 */

export const IPC = {
  authStatus: 'auth:status',
  authLogin: 'auth:login',
  authLogout: 'auth:logout',
  authExpired: 'auth:expired',
  modelsStatus: 'models:status',
  modelsSave: 'models:save',
  modelsClearKey: 'models:clear-key',
  modelsCheck: 'models:check',
  agentStatus: 'agent:status',
  agentTools: 'agent:tools',
  agentReset: 'agent:reset',
  agentPrompt: 'agent:prompt',
  agentAbort: 'agent:abort',
  agentApprovalRespond: 'agent:approval-respond',
  agentEvent: 'agent:event',
  agentApprovalRequest: 'agent:approval-request',
  recordsAudit: 'records:audit',
  recordsSessions: 'records:sessions',
  windowMinimize: 'window:minimize',
  windowToggleMaximize: 'window:toggle-maximize',
  windowClose: 'window:close',
  windowZoom: 'window:zoom',
  windowState: 'window:state',
  windowStateChanged: 'window:state-changed',
  appInfo: 'app:info',
} as const

export interface WindowState {
  maximized: boolean
  fullscreen: boolean
  zoom: number
}

export type ZoomAction = 'in' | 'out' | 'reset'

export interface AppInfo {
  version: string
  electron: string
  chrome: string
  node: string
  platform: string
  piVersion: string
  userData: string
  sessionsDir: string
  dbFile: string
}

export type ByokApi =
  | 'openai-completions'
  | 'openai-responses'
  | 'anthropic-messages'
  | 'google-generative-ai'

export interface AuthStatus {
  loggedIn: boolean
  baseUrl?: string
  username?: string
}

export interface LoginInput {
  baseUrl: string
  username: string
  password: string
}

export interface ByokConfigInput {
  baseUrl: string
  api: ByokApi
  modelId: string
  contextWindow?: number
  maxTokens?: number
}

export interface ByokSaveInput {
  config: ByokConfigInput
  /** 缺省表示沿用已保存的密钥 */
  apiKey?: string
}

export interface ByokStatus {
  configured: boolean
  baseUrl: string
  api: ByokApi
  modelId: string
  contextWindow: number
  maxTokens: number
  hasKey: boolean
}

export interface ConnectionCheckResult {
  ok: boolean
  message: string
  latencyMs: number
}

export interface AgentStatus {
  sessionId?: string
  sessionFile?: string
  busy: boolean
  model?: { provider: string; id: string; name?: string }
  activeTools: string[]
}

export interface SendInput {
  text: string
  /** 流式中追加消息时的排队策略（steer=插队，followUp=本轮结束后） */
  behavior?: 'steer' | 'followUp'
}

export type ApprovalRisk = 'write' | 'destructive'

export interface ApprovalRequest {
  requestId: string
  sessionId?: string
  toolCallId: string
  toolName: string
  title: string
  input: Record<string, unknown>
  risk: ApprovalRisk
}

export interface ApprovalResponseInput {
  requestId: string
  approved: boolean
  reason?: string
}

export interface ApprovalOutcome {
  approved: boolean
  reason?: string
  cancelled?: boolean
}

export interface UsageSummary {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  total: number
}

export interface ToolCallSummary {
  id: string
  name: string
  arguments: unknown
}

export type HarnessEvent = { sessionId?: string } & (
  | { type: 'agent_start' }
  | { type: 'agent_end'; messageCount: number; willRetry: boolean }
  | { type: 'agent_settled'; aborted: boolean }
  | { type: 'text_delta'; contentIndex: number; delta: string }
  | { type: 'thinking_start'; contentIndex: number }
  | { type: 'thinking_delta'; contentIndex: number; delta: string }
  | { type: 'thinking_end'; contentIndex: number; content: string }
  | { type: 'toolcall_start'; contentIndex: number }
  | { type: 'toolcall_delta'; contentIndex: number; delta: string }
  | { type: 'toolcall_end'; contentIndex: number; toolCall: ToolCallSummary }
  | { type: 'tool_start'; toolCallId: string; toolName: string; args: Record<string, unknown> }
  | { type: 'tool_update'; toolCallId: string; toolName: string; partial?: unknown }
  | {
      type: 'tool_end'
      toolCallId: string
      toolName: string
      isError: boolean
      durationMs?: number
      result?: unknown
    }
  | {
      type: 'message_end'
      role: string
      stopReason?: string
      errorMessage?: string
      usage?: UsageSummary
    }
  | {
      type: 'auto_retry_start'
      attempt: number
      maxAttempts: number
      delayMs: number
      errorMessage: string
    }
  | { type: 'auto_retry_end'; success: boolean; attempt: number; finalError?: string }
  | { type: 'compaction_start'; reason: string }
  | {
      type: 'compaction_end'
      reason: string
      aborted: boolean
      willRetry: boolean
      errorMessage?: string
    }
  | { type: 'queue_update'; steering: string[]; followUp: string[] }
  | { type: 'error'; message: string }
)

export type AgentEventPayload = HarnessEvent extends infer T
  ? T extends { sessionId?: string }
    ? Omit<T, 'sessionId'>
    : never
  : never

export interface ToolInfo {
  name: string
  label: string
  description: string
  readOnly: boolean
  destructive: boolean
}

export interface SessionIndexRecord {
  id: string
  filePath: string
  title: string
  modelProvider: string
  modelId: string
  createdAt: string
  updatedAt: string
}

export interface AuditLogRecord {
  id: number
  createdAt: string
  sessionId: string | null
  toolCallId: string
  toolName: string
  input: unknown
  risk: string
  decision: string
  reason: string | null
}

export interface HarnessApi {
  auth: {
    status(): Promise<AuthStatus>
    login(input: LoginInput): Promise<AuthStatus>
    logout(): Promise<AuthStatus>
    onExpired(callback: () => void): () => void
  }
  models: {
    status(): Promise<ByokStatus>
    save(input: ByokSaveInput): Promise<ByokStatus>
    clearKey(): Promise<ByokStatus>
    check(): Promise<ConnectionCheckResult>
  }
  agent: {
    status(): Promise<AgentStatus>
    tools(): Promise<ToolInfo[]>
    reset(): Promise<void>
    prompt(input: SendInput): Promise<void>
    abort(): Promise<void>
    respondApproval(input: ApprovalResponseInput): Promise<boolean>
    onEvent(callback: (event: HarnessEvent) => void): () => void
    onApprovalRequest(callback: (request: ApprovalRequest) => void): () => void
  }
  records: {
    audit(limit?: number): Promise<AuditLogRecord[]>
    sessions(limit?: number): Promise<SessionIndexRecord[]>
  }
  window: {
    minimize(): Promise<void>
    toggleMaximize(): Promise<WindowState>
    close(): Promise<void>
    zoom(action: ZoomAction): Promise<WindowState>
    state(): Promise<WindowState>
    onState(callback: (state: WindowState) => void): () => void
  }
  app: {
    info(): Promise<AppInfo>
  }
}
