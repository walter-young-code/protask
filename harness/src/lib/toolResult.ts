/**
 * 工具结果 → 视图模型。
 * 列表与统计由 UI 直接渲染结构化事实，模型只负责解释（避免模型自述数字不可靠）。
 */

import { dateOnly, formatBytes } from './format'

export type Tone = 'brand' | 'live' | 'ok' | 'warn' | 'danger' | 'think' | 'mute'

export interface ProjectRow {
  id: number
  name: string
  icon: string
  type: string
  categoryName: string
  myRole: string
  description: string
  wbsEnabled: boolean
}

export interface TaskRow {
  id: number
  title: string
  icon: string
  projectName: string
  wbs: string
  milestone: boolean
  childCount: number
  status: { label: string; tone: Tone } | null
  priority: { label: string; tone: Tone } | null
  dueDate: string
  extra: Array<{ key: string; value: string }>
}

export interface DependencyRow {
  id: number
  predecessorId: number
  predecessorTitle: string
  successorId: number
  successorTitle: string
  type: string
  lag: number
}

export interface AttachmentRow {
  id: number
  originalName: string
  contentType: string
  size: number
  sizeReadable: string
  url: string
  createdByName: string
  createdAt: string
  isImage: boolean
}

export interface DashboardTask {
  id: number
  title: string
  icon: string
  projectName: string
  dueDate: string
}

export interface DashboardView {
  stats: Array<{ key: string; label: string; value: number; tone: Tone }>
  lists: Array<{ key: string; label: string; tone: Tone; items: DashboardTask[] }>
}

export interface ProjectDetail {
  id: number
  name: string
  icon: string
  description: string
  type: string
  categoryName: string
  myRole: string
  wbsEnabled: boolean
  members: Array<{ name: string; role: string }>
  properties: Array<{ id: string; name: string; type: string }>
}

export interface RecordView {
  id: number | null
  title: string
  icon: string
  subtitle: string
  fields: Array<{ key: string; value: string }>
}

export type ResultView =
  | { kind: 'projects'; total: number; rows: ProjectRow[] }
  | { kind: 'tasks'; total: number; rows: TaskRow[] }
  | { kind: 'dependencies'; total: number; rows: DependencyRow[] }
  | { kind: 'attachments'; total: number; page: number; size: number; rows: AttachmentRow[] }
  | { kind: 'dashboard'; data: DashboardView }
  | { kind: 'project'; data: ProjectDetail }
  | { kind: 'record'; data: RecordView }
  | { kind: 'json'; value: unknown }
  | { kind: 'text'; text: string }
  | { kind: 'empty' }

const STATUS: Record<string, { label: string; tone: Tone }> = {
  todo: { label: '待开始', tone: 'mute' },
  in_progress: { label: '进行中', tone: 'brand' },
  done: { label: '已完成', tone: 'ok' },
}

const PRIORITY: Record<string, { label: string; tone: Tone }> = {
  p0: { label: 'P0', tone: 'danger' },
  p1: { label: 'P1', tone: 'warn' },
  p2: { label: 'P2', tone: 'live' },
  p3: { label: 'P3', tone: 'mute' },
}

const ROLE: Record<string, string> = {
  admin: '管理员',
  editor: '编辑者',
  commenter: '评论者',
  viewer: '只读',
}

export function roleLabel(role: string): string {
  return ROLE[role] ?? role
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function str(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return fallback
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** 从 Pi AgentToolResult 中取出文本与结构化事实 */
export function extractPayload(result: unknown): {
  text: string
  structured: Record<string, unknown> | null
  data: unknown
} {
  const r = asRecord(result)
  const text = arr(r?.content)
    .map((part) => str(asRecord(part)?.text))
    .filter(Boolean)
    .join('\n')

  const structured = asRecord(r?.structuredContent) ?? asRecord(r?.details)
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }
  return { text, structured, data }
}

function toTaskRow(value: unknown): TaskRow {
  const t = asRecord(value) ?? {}
  const props = asRecord(t.properties) ?? {}
  const statusKey = str(props.status)
  const priorityKey = str(props.priority)
  const extra: Array<{ key: string; value: string }> = []
  for (const [key, raw] of Object.entries(props)) {
    if (['status', 'priority', 'dueDate', 'startDate', 'wbs'].includes(key)) continue
    if (raw === null || raw === undefined || raw === '') continue
    if (typeof raw === 'object') continue
    extra.push({ key, value: str(raw) })
  }
  return {
    id: num(t.id),
    title: str(t.title, `任务 ${str(t.id)}`),
    icon: str(t.icon),
    projectName: str(t.projectName),
    wbs: str(t.wbs),
    milestone: t.milestone === true,
    childCount: num(t.childCount),
    status: STATUS[statusKey] ?? (statusKey ? { label: statusKey, tone: 'mute' } : null),
    priority: PRIORITY[priorityKey] ?? (priorityKey ? { label: priorityKey, tone: 'mute' } : null),
    dueDate: dateOnly(props.dueDate),
    extra: extra.slice(0, 4),
  }
}

function toProjectRow(value: unknown): ProjectRow {
  const p = asRecord(value) ?? {}
  return {
    id: num(p.id),
    name: str(p.name, `项目 ${str(p.id)}`),
    icon: str(p.icon),
    type: str(p.type),
    categoryName: str(p.categoryName),
    myRole: str(p.myRole),
    description: str(p.description),
    wbsEnabled: p.wbsEnabled === true,
  }
}

function toDashboard(value: unknown): DashboardView {
  const d = asRecord(value) ?? {}
  const statDefs: Array<{ key: string; label: string; tone: Tone }> = [
    { key: 'totalTasks', label: '任务总数', tone: 'brand' },
    { key: 'myTasks', label: '我负责', tone: 'live' },
    { key: 'urgentTasks', label: '紧急 P0', tone: 'danger' },
    { key: 'overdueTasks', label: '已逾期', tone: 'danger' },
    { key: 'dueSoonTasks', label: '7 天内到期', tone: 'warn' },
    { key: 'doneTasks', label: '已完成', tone: 'ok' },
  ]
  const listDefs: Array<{ key: string; label: string; tone: Tone }> = [
    { key: 'overdueList', label: '逾期任务', tone: 'danger' },
    { key: 'urgentList', label: '紧急任务', tone: 'warn' },
    { key: 'dueSoonList', label: '即将到期', tone: 'live' },
    { key: 'myTaskList', label: '我负责的任务', tone: 'brand' },
  ]
  const toItem = (value: unknown): DashboardTask => {
    const t = asRecord(value) ?? {}
    return {
      id: num(t.id),
      title: str(t.title, `任务 ${str(t.id)}`),
      icon: str(t.icon),
      projectName: str(t.projectName),
      dueDate: dateOnly(t.dueDate),
    }
  }
  return {
    stats: statDefs
      .filter((s) => d[s.key] !== undefined)
      .map((s) => ({ ...s, value: num(d[s.key]) })),
    lists: listDefs
      .map((l) => ({ ...l, items: arr(d[l.key]).map(toItem) }))
      .filter((l) => l.items.length > 0),
  }
}

function toRecord(value: unknown): RecordView | null {
  const t = asRecord(value)
  if (!t) return null
  const title = str(t.title) || str(t.name)
  if (!title && t.id === undefined) return null
  const props = asRecord(t.properties) ?? {}
  const fields: Array<{ key: string; value: string }> = []
  const push = (key: string, raw: unknown): void => {
    const value = str(raw)
    if (value) fields.push({ key, value })
  }
  push('ID', t.id)
  push('项目', t.projectName ?? t.projectId)
  push('状态', STATUS[str(props.status)]?.label ?? props.status)
  push('优先级', PRIORITY[str(props.priority)]?.label ?? props.priority)
  push('截止', dateOnly(props.dueDate))
  push('WBS', t.wbs)
  push('类型', t.type)
  push('角色', roleLabel(str(t.myRole)))
  push('方向', t.direction)
  return {
    id: t.id === undefined ? null : num(t.id),
    title: title || `记录 ${str(t.id)}`,
    icon: str(t.icon),
    subtitle: str(t.description).slice(0, 120),
    fields: fields.slice(0, 6),
  }
}

export function parseToolResult(toolName: string, result: unknown): ResultView {
  const { text, structured, data } = extractPayload(result)
  const obj = asRecord(data)

  switch (toolName) {
    case 'list_projects': {
      const rows = arr(structured?.projects ?? data).map(toProjectRow)
      return { kind: 'projects', total: num(structured?.total, rows.length), rows }
    }
    case 'list_tasks':
    case 'search_tasks': {
      const rows = arr(structured?.tasks ?? obj?.tasks ?? data).map(toTaskRow)
      return { kind: 'tasks', total: num(structured?.total, rows.length), rows }
    }
    case 'list_dependencies': {
      const rows = arr(structured?.dependencies ?? obj?.dependencies).map((value) => {
        const d = asRecord(value) ?? {}
        return {
          id: num(d.id),
          predecessorId: num(d.predecessorId),
          predecessorTitle: str(d.predecessorTitle, `#${str(d.predecessorId)}`),
          successorId: num(d.successorId),
          successorTitle: str(d.successorTitle, `#${str(d.successorId)}`),
          type: str(d.type, 'FS'),
          lag: num(d.lag),
        }
      })
      return { kind: 'dependencies', total: num(structured?.total, rows.length), rows }
    }
    case 'list_attachments': {
      const rows = arr(structured?.attachments ?? obj?.attachments).map((value) => {
        const a = asRecord(value) ?? {}
        const contentType = str(a.contentType)
        const size = num(a.size)
        return {
          id: num(a.id),
          originalName: str(a.originalName, `附件 ${str(a.id)}`),
          contentType,
          size,
          sizeReadable: str(a.sizeReadable) || formatBytes(size),
          url: str(a.url),
          createdByName: str(a.createdByName),
          createdAt: str(a.createdAt),
          isImage: contentType.startsWith('image/'),
        }
      })
      return {
        kind: 'attachments',
        total: num(structured?.total, rows.length),
        page: num(obj?.page, 1),
        size: num(obj?.size, 20),
        rows,
      }
    }
    case 'get_dashboard':
      return { kind: 'dashboard', data: toDashboard(data) }
    case 'get_project': {
      const p = asRecord(data)
      if (!p) break
      return {
        kind: 'project',
        data: {
          id: num(p.id),
          name: str(p.name),
          icon: str(p.icon),
          description: str(p.description),
          type: str(p.type),
          categoryName: str(p.categoryName),
          myRole: str(p.myRole),
          wbsEnabled: p.wbsEnabled === true,
          members: arr(p.members).map((m) => {
            const member = asRecord(m) ?? {}
            return {
              name: str(member.nickname) || str(member.fullName) || `用户 ${str(member.userId)}`,
              role: roleLabel(str(member.role)),
            }
          }),
          properties: arr(p.cardProperties).map((c) => {
            const card = asRecord(c) ?? {}
            return { id: str(card.id), name: str(card.name), type: str(card.type) }
          }),
        },
      }
    }
    default:
      break
  }

  const record = toRecord(data)
  if (record) return { kind: 'record', data: record }
  if (data !== null && data !== undefined) return { kind: 'json', value: data }
  if (text) return { kind: 'text', text }
  return { kind: 'empty' }
}

export function resultToJsonText(view: ResultView, fallback: string): string {
  if (view.kind === 'json') {
    try {
      return JSON.stringify(view.value, null, 2)
    } catch {
      return fallback
    }
  }
  return fallback
}