/**
 * 渲染进程唯一状态源：凭据状态、会话事件流、审批、工具目录与本地记录。
 * 视图组件只读取与调用动作，不各自持有状态。
 */

import { computed, nextTick, reactive, ref, watch } from 'vue'
import type {
  AgentStatus,
  AppInfo,
  ApprovalRequest,
  AuditLogRecord,
  AuthStatus,
  ByokApi,
  ByokStatus,
  ConnectionCheckResult,
  HarnessEvent,
  SessionIndexRecord,
  ToolInfo,
  WindowState,
} from '../../shared/ipc'
import { parseToolResult, type ResultView, type Tone } from '../lib/toolResult'
import type { SettingsSection } from '../lib/settings'

export type { SettingsSection }
export type ViewKey = 'chat' | 'records' | 'settings'
export type Tier = 'read' | 'write' | 'destructive'
export type Theme = 'dark' | 'light'

export interface ToolMeta {
  name: string
  label: string
  tier: Tier
}

interface BaseItem {
  id: number
  at: number
}

export type ChatItem = BaseItem &
  (
    | { kind: 'user'; text: string }
    | {
        kind: 'assistant'
        text: string
        thinking: string
        streaming: boolean
        usage: string
      }
    | {
        kind: 'tool'
        toolCallId: string
        toolName: string
        label: string
        tier: Tier
        args: Record<string, unknown>
        resultText: string
        view: ResultView
        done: boolean
        isError: boolean
        blocked: boolean
        durationMs?: number
      }
    | {
        kind: 'approval'
        requestId: string
        toolCallId: string
        toolName: string
        label: string
        title: string
        input: Record<string, unknown>
        risk: 'write' | 'destructive'
        state: 'pending' | 'approved' | 'denied' | 'cancelled'
        confirm: boolean
        reason: string
      }
    | { kind: 'notice'; text: string; tone: 'info' | 'error' | 'ok' | 'warn' }
  )

export interface Toast {
  id: number
  text: string
  tone: Tone
}

export const SUGGESTIONS: Array<{ icon: string; chip: string; title: string; text: string }> = [
  {
    icon: 'folder',
    chip: '我的项目全景',
    title: '我的项目全景',
    text: '列出我参与的所有项目，说明我在每个项目里的角色，并指出哪些启用了 WBS 排期。',
  },
  {
    icon: 'gauge',
    chip: '今日风险盘点',
    title: '今日风险盘点',
    text: '读一下仪表盘，告诉我有多少逾期任务和 P0 紧急任务，并列出最需要先处理的 5 个。',
  },
  {
    icon: 'search',
    chip: '跨项目找任务',
    title: '跨项目找任务',
    text: '搜索关键词「发布」相关的任务，按项目归类并给出当前状态。',
  },
  {
    icon: 'link',
    chip: '排期依赖体检',
    title: '排期依赖体检',
    text: '挑一个启用了 WBS 的项目，列出它的任务依赖关系，指出可能存在的关键路径。',
  },
]

export const API_OPTIONS: Array<{ value: ByokApi; label: string }> = [
  { value: 'openai-completions', label: 'OpenAI 兼容 · Chat Completions' },
  { value: 'openai-responses', label: 'OpenAI · Responses' },
  { value: 'anthropic-messages', label: 'Anthropic · Messages' },
  { value: 'google-generative-ai', label: 'Google · Generative AI' },
]

export const PROVIDER_PRESETS: Array<{
  key: string
  name: string
  baseUrl: string
  api: ByokApi
  modelId: string
}> = [
  {
    key: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    api: 'openai-completions',
    modelId: 'deepseek-chat',
  },
  {
    key: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    api: 'openai-completions',
    modelId: 'gpt-4.1',
  },
  {
    key: 'anthropic',
    name: 'Anthropic',
    baseUrl: 'https://api.anthropic.com',
    api: 'anthropic-messages',
    modelId: 'claude-sonnet-4-5',
  },
  {
    key: 'google',
    name: 'Google',
    baseUrl: 'https://generativelanguage.googleapis.com',
    api: 'google-generative-ai',
    modelId: 'gemini-2.5-pro',
  },
  {
    key: 'moonshot',
    name: 'Moonshot',
    baseUrl: 'https://api.moonshot.cn/v1',
    api: 'openai-completions',
    modelId: 'kimi-k2-0905-preview',
  },
  {
    key: 'custom',
    name: '自定义端点',
    baseUrl: '',
    api: 'openai-completions',
    modelId: '',
  },
]

function errorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '')
}

function tierOf(name: string, info?: ToolInfo): Tier {
  if (info) return info.destructive ? 'destructive' : info.readOnly ? 'read' : 'write'
  if (name.startsWith('delete_')) return 'destructive'
  if (/^(list_|get_|search_)/.test(name)) return 'read'
  return 'write'
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 隐私模式下忽略持久化失败
  }
}

function createStore() {
  const view = ref<ViewKey>('chat')
  const theme = ref<Theme>('light')
  const inspectorOpen = ref(typeof window === 'undefined' ? true : window.innerWidth >= 1280)
  const sidebarOpen = ref(
    typeof window === 'undefined' ? true : readStored('harness-sidebar') !== 'closed' && window.innerWidth >= 1000,
  )
  const dialog = ref<'shortcuts' | 'about' | null>(null)
  const appInfo = ref<AppInfo | null>(null)
  const win = ref<WindowState>({ maximized: false, fullscreen: false, zoom: 0 })
  const searchTick = ref(0)
  const composerTick = ref(0)
  const composerClearTick = ref(0)
  const recordsTab = ref<'audit' | 'sessions'>('audit')
  const recordsFocus = ref<string | null>(null)
  const settingsSection = ref<SettingsSection>('general')
  const settingsSearchTick = ref(0)
  const toolsKeyword = ref('')

  const auth = ref<AuthStatus>({ loggedIn: false })
  const model = ref<ByokStatus>({
    configured: false,
    baseUrl: '',
    api: 'openai-completions',
    modelId: '',
    contextWindow: 128000,
    maxTokens: 16384,
    hasKey: false,
  })
  const agent = ref<AgentStatus>({ busy: false, activeTools: [] })
  const tools = ref<ToolInfo[]>([])
  const audit = ref<AuditLogRecord[]>([])
  const sessions = ref<SessionIndexRecord[]>([])

  const items = ref<ChatItem[]>([])
  const busy = ref(false)
  const chatError = ref('')
  const authError = ref('')
  const authBusy = ref(false)
  const modelBusy = ref(false)
  const modelMessage = ref('')
  const modelError = ref('')
  const checkResult = ref<ConnectionCheckResult | null>(null)
  const recordsBusy = ref(false)
  const resetting = ref(false)
  const startedAt = ref<number | null>(null)
  const elapsed = ref(0)
  const queue = ref<{ steering: string[]; followUp: string[] }>({ steering: [], followUp: [] })
  const usage = reactive({ input: 0, output: 0, total: 0, turns: 0, toolCalls: 0 })
  const toasts = ref<Toast[]>([])

  let nextId = 1
  let currentAssistant: Extract<ChatItem, { kind: 'assistant' }> | null = null
  let elapsedTimer: ReturnType<typeof setInterval> | null = null
  const blockedCalls = new Set<string>()
  const toastTimers = new Map<number, ReturnType<typeof setTimeout>>()

  const toolMap = computed(() => new Map(tools.value.map((t) => [t.name, t])))

  function metaOf(name: string): ToolMeta {
    const info = toolMap.value.get(name)
    return { name, label: info?.label ?? name, tier: tierOf(name, info) }
  }

  const ready = computed(() => auth.value.loggedIn && model.value.configured && model.value.hasKey)
  const pendingApprovals = computed(() =>
    items.value.filter(
      (item): item is Extract<ChatItem, { kind: 'approval' }> =>
        item.kind === 'approval' && item.state === 'pending',
    ),
  )
  const sessionTitle = computed(() => {
    const first = items.value.find((item) => item.kind === 'user')
    if (!first || first.kind !== 'user') return '新会话'
    return first.text.length > 28 ? `${first.text.slice(0, 28)}…` : first.text
  })
  const toolTimeline = computed(() =>
    items.value.filter((item): item is Extract<ChatItem, { kind: 'tool' }> => item.kind === 'tool'),
  )
  const setupSteps = computed(() => [
    { key: 'auth', label: '登录 ProTask 账号', done: auth.value.loggedIn },
    { key: 'model', label: '配置模型端点与模型 ID', done: model.value.configured },
    { key: 'key', label: '填入并保存模型 API Key', done: model.value.hasKey },
  ])

  /* 视图历史：标题栏前进/后退与侧栏导航共用一条栈 */
  const navStack = ref<ViewKey[]>(['chat'])
  const navIndex = ref(0)
  let historyJump = false
  watch(
    view,
    (next) => {
      if (historyJump) return
      if (navStack.value[navIndex.value] === next) return
      navStack.value = [...navStack.value.slice(0, navIndex.value + 1), next]
      navIndex.value = navStack.value.length - 1
    },
    { flush: 'sync' },
  )
  const canBack = computed(() => navIndex.value > 0)
  const canForward = computed(() => navIndex.value < navStack.value.length - 1)

  function navigate(next: ViewKey): void {
    view.value = next
  }

  function openSettings(section: SettingsSection = settingsSection.value): void {
    settingsSection.value = section
    view.value = 'settings'
  }

  function closeSettings(): void {
    if (view.value !== 'settings') return
    if (canBack.value) goBack()
    if (view.value === 'settings') view.value = 'chat'
  }

  function openSetup(): void {
    openSettings(auth.value.loggedIn ? 'model' : 'account')
  }

  function goBack(): void {
    if (!canBack.value) return
    historyJump = true
    navIndex.value -= 1
    view.value = navStack.value[navIndex.value]
    historyJump = false
  }

  function goForward(): void {
    if (!canForward.value) return
    historyJump = true
    navIndex.value += 1
    view.value = navStack.value[navIndex.value]
    historyJump = false
  }

  function toggleSidebar(): void {
    sidebarOpen.value = !sidebarOpen.value
    writeStored('harness-sidebar', sidebarOpen.value ? 'open' : 'closed')
  }

  function focusSearch(): void {
    if (view.value === 'settings') {
      void nextTick(() => {
        settingsSearchTick.value += 1
      })
      return
    }
    if (view.value !== 'records') view.value = 'records'
    void nextTick(() => {
      searchTick.value += 1
    })
  }

  function focusComposer(): void {
    view.value = 'chat'
    void nextTick(() => {
      composerTick.value += 1
    })
  }

  function clearComposer(): void {
    composerClearTick.value += 1
  }

  function openSessionRecord(id: string): void {
    recordsTab.value = 'sessions'
    recordsFocus.value = id
    navigate('records')
  }

  async function zoomWindow(action: 'in' | 'out' | 'reset'): Promise<void> {
    try {
      win.value = await window.harness.window.zoom(action)
    } catch {
      // 缩放失败不影响主流程
    }
  }

  const zoomPercent = computed(() => Math.round(100 * 1.2 ** win.value.zoom))

  function toast(text: string, tone: Tone = 'brand'): void {
    const id = nextId++
    toasts.value.push({ id, text, tone })
    const timer = setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== id)
      toastTimers.delete(id)
    }, 3600)
    toastTimers.set(id, timer)
  }

  function pushNotice(text: string, tone: 'info' | 'error' | 'ok' | 'warn' = 'info'): void {
    items.value.push({ id: nextId++, at: Date.now(), kind: 'notice', text, tone })
  }

  function ensureAssistant(): Extract<ChatItem, { kind: 'assistant' }> {
    if (!currentAssistant) {
      const item: ChatItem = {
        id: nextId++,
        at: Date.now(),
        kind: 'assistant',
        text: '',
        thinking: '',
        streaming: true,
        usage: '',
      }
      items.value.push(item)
      currentAssistant = items.value[items.value.length - 1] as Extract<
        ChatItem,
        { kind: 'assistant' }
      >
    }
    return currentAssistant
  }

  function finishAssistant(): void {
    if (currentAssistant) {
      currentAssistant.streaming = false
      currentAssistant = null
    }
  }

  function startClock(): void {
    startedAt.value = Date.now()
    elapsed.value = 0
    stopClock()
    elapsedTimer = setInterval(() => {
      if (startedAt.value) elapsed.value = Date.now() - startedAt.value
    }, 200)
  }

  function stopClock(): void {
    if (elapsedTimer) {
      clearInterval(elapsedTimer)
      elapsedTimer = null
    }
  }

  function cancelPendingApprovals(): void {
    for (const item of items.value) {
      if (item.kind === 'approval' && item.state === 'pending') {
        item.state = 'cancelled'
        blockedCalls.add(item.toolCallId)
      }
    }
  }

  async function refreshAgent(): Promise<void> {
    try {
      agent.value = await window.harness.agent.status()
    } catch {
      // 状态刷新失败不打断界面
    }
  }

  async function loadTools(): Promise<void> {
    try {
      tools.value = await window.harness.agent.tools()
    } catch {
      tools.value = []
    }
  }

  async function loadRecords(): Promise<void> {
    recordsBusy.value = true
    try {
      const [auditRows, sessionRows] = await Promise.all([
        window.harness.records.audit(120),
        window.harness.records.sessions(40),
      ])
      audit.value = auditRows
      sessions.value = sessionRows
    } catch (err) {
      toast(errorText(err), 'danger')
    } finally {
      recordsBusy.value = false
    }
  }

  function handleEvent(event: HarnessEvent): void {
    switch (event.type) {
      case 'agent_start':
        busy.value = true
        chatError.value = ''
        currentAssistant = null
        startClock()
        void refreshAgent()
        break
      case 'text_delta': {
        const item = ensureAssistant()
        item.text += event.delta
        item.streaming = true
        break
      }
      case 'thinking_start':
        ensureAssistant()
        break
      case 'thinking_delta':
        ensureAssistant().thinking += event.delta
        break
      case 'thinking_end': {
        const item = ensureAssistant()
        if (!item.thinking && event.content) item.thinking = event.content
        break
      }
      case 'tool_start': {
        finishAssistant()
        const meta = metaOf(event.toolName)
        items.value.push({
          id: nextId++,
          at: Date.now(),
          kind: 'tool',
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          label: meta.label,
          tier: meta.tier,
          args: event.args ?? {},
          resultText: '',
          view: { kind: 'empty' },
          done: false,
          isError: false,
          blocked: false,
        })
        break
      }
      case 'tool_end': {
        const item = items.value.find(
          (entry): entry is Extract<ChatItem, { kind: 'tool' }> =>
            entry.kind === 'tool' && entry.toolCallId === event.toolCallId,
        )
        usage.toolCalls += 1
        if (item) {
          item.done = true
          item.isError = event.isError
          item.blocked = blockedCalls.has(event.toolCallId)
          item.durationMs = event.durationMs
          item.view = parseToolResult(event.toolName, event.result)
          const payload = event.result as { content?: Array<{ text?: string }> } | undefined
          const text = Array.isArray(payload?.content)
            ? payload.content.map((p) => p?.text ?? '').filter(Boolean).join('\n')
            : ''
          item.resultText = text || (event.isError ? '工具执行失败' : '（无返回内容）')
        }
        break
      }
      case 'message_end':
        if (event.role === 'assistant' && event.usage) {
          usage.input += event.usage.input
          usage.output += event.usage.output
          usage.total += event.usage.total
          usage.turns += 1
          if (currentAssistant) {
            currentAssistant.usage = `输入 ${event.usage.input} · 输出 ${event.usage.output} · 合计 ${event.usage.total} tokens`
          }
        }
        if (event.stopReason === 'error' && event.errorMessage) {
          pushNotice(`模型调用失败：${event.errorMessage}`, 'error')
        }
        break
      case 'auto_retry_start':
        pushNotice(
          `模型请求失败，正在重试（${event.attempt}/${event.maxAttempts}）：${event.errorMessage}`,
          'warn',
        )
        break
      case 'auto_retry_end':
        if (event.success) pushNotice(`第 ${event.attempt} 次重试成功`, 'ok')
        else pushNotice(`模型重试失败：${event.finalError ?? '未知错误'}`, 'error')
        break
      case 'compaction_start':
        pushNotice('上下文接近上限，正在压缩历史…', 'info')
        break
      case 'compaction_end':
        if (event.errorMessage) pushNotice(`上下文压缩失败：${event.errorMessage}`, 'error')
        else pushNotice('上下文压缩完成', 'ok')
        break
      case 'queue_update':
        queue.value = { steering: [...event.steering], followUp: [...event.followUp] }
        break
      case 'agent_settled':
        busy.value = false
        finishAssistant()
        stopClock()
        startedAt.value = null
        queue.value = { steering: [], followUp: [] }
        if (event.aborted) {
          cancelPendingApprovals()
          pushNotice('本轮已停止', 'warn')
        }
        void refreshAgent()
        break
      case 'error':
        busy.value = false
        finishAssistant()
        stopClock()
        startedAt.value = null
        chatError.value = event.message
        break
      default:
        break
    }
  }

  function handleApproval(request: ApprovalRequest): void {
    const meta = metaOf(request.toolName)
    items.value.push({
      id: nextId++,
      at: Date.now(),
      kind: 'approval',
      requestId: request.requestId,
      toolCallId: request.toolCallId,
      toolName: request.toolName,
      label: meta.label,
      title: request.title || meta.label,
      input: request.input ?? {},
      risk: request.risk,
      state: 'pending',
      confirm: false,
      reason: '',
    })
  }

  async function login(input: { baseUrl: string; username: string; password: string }): Promise<boolean> {
    authError.value = ''
    authBusy.value = true
    try {
      auth.value = await window.harness.auth.login(input)
      await refreshAgent()
      toast(`已登录 ${auth.value.username ?? ''}`, 'ok')
      return true
    } catch (err) {
      authError.value = errorText(err)
      return false
    } finally {
      authBusy.value = false
    }
  }

  async function logout(): Promise<void> {
    authError.value = ''
    try {
      auth.value = await window.harness.auth.logout()
      await refreshAgent()
      toast('已退出 ProTask 登录', 'warn')
    } catch (err) {
      authError.value = errorText(err)
    }
  }

  async function saveModel(input: {
    baseUrl: string
    api: ByokApi
    modelId: string
    contextWindow: number
    maxTokens: number
    apiKey?: string
  }): Promise<boolean> {
    modelError.value = ''
    modelMessage.value = ''
    checkResult.value = null
    modelBusy.value = true
    try {
      model.value = await window.harness.models.save({
        config: {
          baseUrl: input.baseUrl,
          api: input.api,
          modelId: input.modelId,
          contextWindow: input.contextWindow,
          maxTokens: input.maxTokens,
        },
        ...(input.apiKey?.trim() ? { apiKey: input.apiKey.trim() } : {}),
      })
      modelMessage.value = '模型设置已保存，下次提问即生效'
      await refreshAgent()
      toast('模型设置已保存', 'ok')
      return true
    } catch (err) {
      modelError.value = errorText(err)
      return false
    } finally {
      modelBusy.value = false
    }
  }

  async function clearModelKey(): Promise<void> {
    modelError.value = ''
    modelMessage.value = ''
    modelBusy.value = true
    try {
      model.value = await window.harness.models.clearKey()
      modelMessage.value = '已清除保存的 API Key'
      toast('API Key 已清除', 'warn')
    } catch (err) {
      modelError.value = errorText(err)
    } finally {
      modelBusy.value = false
    }
  }

  async function checkModel(): Promise<void> {
    modelError.value = ''
    modelMessage.value = ''
    checkResult.value = null
    modelBusy.value = true
    try {
      checkResult.value = await window.harness.models.check()
    } catch (err) {
      modelError.value = errorText(err)
    } finally {
      modelBusy.value = false
    }
  }

  async function send(text: string, behavior?: 'steer' | 'followUp'): Promise<void> {
    const trimmed = text.trim()
    if (!trimmed) return
    if (!ready.value) {
      openSetup()
      toast('请先完成登录与模型配置', 'warn')
      return
    }
    if (busy.value && !behavior) return
    chatError.value = ''
    items.value.push({ id: nextId++, at: Date.now(), kind: 'user', text: trimmed })
    currentAssistant = null
    busy.value = true
    if (!startedAt.value) startClock()
    try {
      await window.harness.agent.prompt({ text: trimmed, ...(behavior ? { behavior } : {}) })
    } catch (err) {
      if (!chatError.value) chatError.value = errorText(err)
    } finally {
      busy.value = false
      finishAssistant()
      stopClock()
      startedAt.value = null
      await refreshAgent()
    }
  }

  async function abort(): Promise<void> {
    try {
      await window.harness.agent.abort()
      cancelPendingApprovals()
    } catch (err) {
      chatError.value = errorText(err)
    }
  }

  async function newSession(): Promise<void> {
    if (resetting.value) return
    resetting.value = true
    try {
      await window.harness.agent.reset()
      items.value = []
      currentAssistant = null
      blockedCalls.clear()
      chatError.value = ''
      queue.value = { steering: [], followUp: [] }
      usage.input = 0
      usage.output = 0
      usage.total = 0
      usage.turns = 0
      usage.toolCalls = 0
      busy.value = false
      stopClock()
      startedAt.value = null
      await refreshAgent()
      toast('已开启新会话', 'ok')
    } catch (err) {
      chatError.value = errorText(err)
    } finally {
      resetting.value = false
    }
  }

  async function respondApproval(
    item: Extract<ChatItem, { kind: 'approval' }>,
    approved: boolean,
  ): Promise<void> {
    if (item.state !== 'pending') return
    if (approved && item.risk === 'destructive' && !item.confirm) return
    const reason = item.reason.trim()
    try {
      const ok = await window.harness.agent.respondApproval({
        requestId: item.requestId,
        approved,
        ...(reason ? { reason } : {}),
      })
      if (!ok) {
        item.state = 'cancelled'
        toast('该审批已失效（会话可能已中止）', 'warn')
        return
      }
      item.state = approved ? 'approved' : 'denied'
      if (!approved) blockedCalls.add(item.toolCallId)
    } catch (err) {
      chatError.value = errorText(err)
    }
  }

  function setTheme(next: Theme): void {
    theme.value = next
    document.documentElement.dataset.theme = next
    writeStored('harness-theme', next)
  }

  function toggleTheme(): void {
    setTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  function transcriptMarkdown(): string {
    const lines: string[] = [
      `# ProTask Harness 会话记录`,
      '',
      `- 会话：${sessionTitle.value}`,
      `- 模型：${model.value.modelId || '未配置'}`,
      `- 导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}`,
      `- 用量：输入 ${usage.input} / 输出 ${usage.output} / 合计 ${usage.total} tokens`,
      '',
      '---',
      '',
    ]
    for (const item of items.value) {
      if (item.kind === 'user') {
        lines.push(`## 用户`, '', item.text, '')
      } else if (item.kind === 'assistant') {
        lines.push(`## 助手`, '')
        if (item.thinking) lines.push('> 思考：', item.thinking.split('\n').map((l) => `> ${l}`).join('\n'), '')
        lines.push(item.text || '（空回复）', '')
        if (item.usage) lines.push(`_${item.usage}_`, '')
      } else if (item.kind === 'tool') {
        const state = item.blocked ? '已拦截' : item.isError ? '失败' : item.done ? '完成' : '执行中'
        lines.push(
          `### 工具 · ${item.label}（${item.toolName}）`,
          '',
          `- 状态：${state}${item.durationMs !== undefined ? ` · ${item.durationMs}ms` : ''}`,
          '',
          '参数：',
          '```json',
          JSON.stringify(item.args, null, 2),
          '```',
          '',
        )
        if (item.done) lines.push('结果：', '```json', item.resultText, '```', '')
      } else if (item.kind === 'approval') {
        lines.push(
          `### 审批 · ${item.title}`,
          '',
          `- 风险：${item.risk === 'destructive' ? '危险操作' : '写入操作'}`,
          `- 决策：${item.state}`,
          ...(item.reason ? [`- 理由：${item.reason}`] : []),
          '',
        )
      } else {
        lines.push(`> ${item.text}`, '')
      }
    }
    return lines.join('\n')
  }

  function exportTranscript(): void {
    if (items.value.length === 0) {
      toast('当前没有可导出的对话', 'warn')
      return
    }
    const blob = new Blob([transcriptMarkdown()], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `protask-harness-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.md`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
    toast('会话记录已导出为 Markdown', 'ok')
  }

  async function copyTranscript(): Promise<void> {
    try {
      await navigator.clipboard.writeText(transcriptMarkdown())
      toast('会话记录已复制到剪贴板', 'ok')
    } catch {
      toast('复制失败，请改用导出', 'danger')
    }
  }

  async function copyText(text: string, label = '内容'): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      toast(`${label}已复制`, 'ok')
    } catch {
      toast('复制失败', 'danger')
    }
  }

  let offEvent: (() => void) | undefined
  let offApproval: (() => void) | undefined
  let offExpired: (() => void) | undefined
  let offWindow: (() => void) | undefined

  async function init(): Promise<void> {
    setTheme(readStored('harness-theme') === 'dark' ? 'dark' : 'light')

    offEvent = window.harness.agent.onEvent(handleEvent)
    offApproval = window.harness.agent.onApprovalRequest(handleApproval)
    offWindow = window.harness.window.onState((state) => {
      win.value = state
    })
    offExpired = window.harness.auth.onExpired(() => {
      auth.value = {
        loggedIn: false,
        ...(auth.value.baseUrl ? { baseUrl: auth.value.baseUrl } : {}),
        ...(auth.value.username ? { username: auth.value.username } : {}),
      }
      authError.value = 'ProTask 登录已失效，请重新登录'
      busy.value = false
      finishAssistant()
      cancelPendingApprovals()
      openSettings('account')
    })

    try {
      const status = await window.harness.auth.status()
      auth.value = status
      model.value = await window.harness.models.status()
      await Promise.all([refreshAgent(), loadTools()])
    } catch (err) {
      authError.value = errorText(err)
    }

    try {
      win.value = await window.harness.window.state()
      appInfo.value = await window.harness.app.info()
    } catch {
      // 窗口与应用信息缺失不影响对话
    }
    void loadRecords()
  }

  function dispose(): void {
    offEvent?.()
    offApproval?.()
    offExpired?.()
    offWindow?.()
    stopClock()
    for (const timer of toastTimers.values()) clearTimeout(timer)
    toastTimers.clear()
  }

  return {
    view,
    theme,
    inspectorOpen,
    sidebarOpen,
    dialog,
    appInfo,
    win,
    zoomPercent,
    searchTick,
    composerTick,
    composerClearTick,
    recordsTab,
    recordsFocus,
    settingsSection,
    settingsSearchTick,
    toolsKeyword,
    auth,
    model,
    agent,
    tools,
    audit,
    sessions,
    items,
    busy,
    chatError,
    authError,
    authBusy,
    modelBusy,
    modelMessage,
    modelError,
    checkResult,
    recordsBusy,
    resetting,
    elapsed,
    queue,
    usage,
    toasts,
    ready,
    pendingApprovals,
    sessionTitle,
    toolTimeline,
    setupSteps,
    canBack,
    canForward,
    navigate,
    openSettings,
    closeSettings,
    openSetup,
    goBack,
    goForward,
    toggleSidebar,
    focusSearch,
    focusComposer,
    clearComposer,
    openSessionRecord,
    zoomWindow,
    metaOf,
    toast,
    pushNotice,
    refreshAgent,
    loadTools,
    loadRecords,
    login,
    logout,
    saveModel,
    clearModelKey,
    checkModel,
    send,
    abort,
    newSession,
    respondApproval,
    setTheme,
    toggleTheme,
    exportTranscript,
    copyTranscript,
    copyText,
    init,
    dispose,
  }
}

export const harness = createStore()
export type HarnessStore = ReturnType<typeof createStore>