/**
 * 中立工具层：stdio MCP 绑定与 Harness(Pi) 绑定共享的类型与辅助函数。
 * 本文件不依赖 MCP SDK / zod，避免 Harness 主进程被迫引入无关依赖。
 */

import type { TSchema } from 'typebox'
import { ApiError, ProTaskClient, type CardPropertyDef, type ProjectMemberVO } from './client.js'
import { ValidationError } from './guard.js'

/* ------------------------- 工具返回与绑定类型 ------------------------- */

export interface ToolResult {
  /** 兼容 MCP SDK CallToolResult 的索引签名 */
  [key: string]: unknown
  content: Array<{ type: 'text'; text: string }>
  isError?: boolean
  /** 结构化结果（始终为 JSON 对象），便于客户端取事实字段 */
  structuredContent?: Record<string, unknown>
}

export interface ToolContext {
  client: ProTaskClient
  /** 单文件附件大小上限；缺省使用环境变量推导值 */
  maxAttachmentBytes?: number
}

/**
 * 中立工具定义：一份实现，两套薄绑定（MCP stdio / Pi ToolDefinition）。
 * readOnly / destructive 是审批策略的元数据，不是权限开关。
 */
export interface NeutralTool<TArgs = Record<string, unknown>> {
  name: string
  label: string
  description: string
  parameters: TSchema
  readOnly: boolean
  destructive?: boolean
  handler: (args: TArgs, ctx: ToolContext) => Promise<ToolResult>
}

/* ------------------------- 后端 VO 类型 ------------------------- */

export interface TaskVO {
  id: number
  projectId: number
  projectName?: string
  title: string
  icon?: string | null
  description?: string | null
  creatorName?: string
  createdAt?: string
  updatedAt?: string
  properties?: Record<string, unknown>
  /** 附件数量 */
  attachmentCount?: number
  /** 父任务 ID（仅 WBS 项目返回，根任务为 null） */
  parentTaskId?: number | null
  /** WBS 编码（仅 WBS 项目按树序自动编号，只读） */
  wbs?: string | null
  /** 直接子任务数（仅 WBS 项目返回） */
  childCount?: number
  /** 里程碑标记 */
  milestone?: boolean
  /** 计划模式 manual/auto（仅 WBS 项目有意义） */
  scheduleMode?: string
  /** 显式工期（自然日含首日），null=按起止日期推导 */
  durationDays?: number | null
  /** 自动计划开始约束（不得早于），null=纯前置驱动 */
  startConstraint?: string | null
}

export interface DependencyVO {
  id: number
  projectId: number
  predecessorId: number
  successorId: number
  /** 依赖类型 FS/SS/FF/SF */
  type: string
  /** 延迟天数，负数=提前量 */
  lag: number
}

export interface ProjectVO {
  id: number
  name: string
  description?: string | null
  type?: string
  icon?: string | null
  categoryId?: number | null
  categoryName?: string | null
  cardProperties?: string | null
  ownerId?: number
  ownerName?: string
  myRole?: string
  status?: string
  isTemplate?: boolean
}

export interface AttachmentVO {
  id: number
  taskId: number
  originalName: string
  url: string
  contentType?: string | null
  size?: number
  createdBy?: number
  createdByName?: string | null
  createdAt?: string
}

export interface PageResultVO<T> {
  total: number
  records: T[]
}

/* ------------------------- 输出裁剪与写入守卫辅助 ------------------------- */

/** 列表输出裁剪：描述截断，避免超大响应挤爆 Agent 上下文 */
export function compactTask(t: TaskVO): Record<string, unknown> {
  return {
    id: t.id,
    projectId: t.projectId,
    ...(t.projectName ? { projectName: t.projectName } : {}),
    title: t.title,
    ...(t.icon ? { icon: t.icon } : {}),
    ...(t.description
      ? { description: t.description.length > 200 ? t.description.slice(0, 200) + '…' : t.description }
      : {}),
    ...(t.creatorName ? { creatorName: t.creatorName } : {}),
    ...(t.updatedAt ? { updatedAt: t.updatedAt } : {}),
    ...(t.attachmentCount ? { attachmentCount: t.attachmentCount } : {}),
    // WBS 项目：层级与排期字段（非 WBS 项目后端不返回，自动省略）
    ...(t.parentTaskId != null ? { parentTaskId: t.parentTaskId } : {}),
    ...(t.wbs ? { wbs: t.wbs } : {}),
    ...(t.childCount ? { childCount: t.childCount } : {}),
    ...(t.milestone ? { milestone: true } : {}),
    ...(t.scheduleMode ? { scheduleMode: t.scheduleMode } : {}),
    ...(t.durationDays != null ? { durationDays: t.durationDays } : {}),
    ...(t.startConstraint ? { startConstraint: t.startConstraint } : {}),
    properties: t.properties ?? {},
  }
}

/** 项目是否启用 WBS（属性模板含内置 wbs 属性时才支持层级/排期/依赖） */
export function isWbsProject(template: CardPropertyDef[]): boolean {
  return template.some((p) => p.id === 'wbs')
}

/** WBS 专属参数在非 WBS 项目被调用时拒绝，避免后端静默忽略让 Agent 误以为已生效 */
export function requireWbs(template: CardPropertyDef[], fields: string[]): void {
  if (fields.length === 0) return
  if (!isWbsProject(template)) {
    throw new ValidationError(
      `项目未启用 WBS（属性模板中无 wbs 属性），不支持 ${fields.join('/')}；` +
        `后端会静默忽略这些参数，请去掉后重试。`,
    )
  }
}

export function json(data: unknown, structuredContent?: Record<string, unknown>): ToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    ...(structuredContent !== undefined ? { structuredContent } : {}),
  }
}

export function failResult(err: unknown): ToolResult {
  let text: string
  if (err instanceof ValidationError) {
    text = `[写入被拒绝] ${err.message}\n请按上述指引修正参数后重试，不要绕过校验。`
  } else if (err instanceof ApiError) {
    text = `[后端错误 ${err.status}/${err.code}] ${err.message}`
  } else if (err instanceof Error) {
    text = `[错误] ${err.message}`
  } else {
    text = `[错误] ${String(err)}`
  }
  return { content: [{ type: 'text', text }], isError: true }
}

/** 获取项目详情 + 属性模板 + 成员（写入工具的统一前置步骤） */
export async function loadProjectContext(client: ProTaskClient, projectId: number) {
  const project = await client.get<ProjectVO>(`/api/v1/projects/${projectId}`)
  const template = ProTaskClient.parseCardProperties(project.cardProperties)
  const members = await client.get<ProjectMemberVO[]>(`/api/v1/projects/${projectId}/members`)
  return { project, template, members }
}

/**
 * 从任务列表回读单个任务的完整 VO。
 * 创建/更新/复制接口的返回体不含 parentTaskId/wbs/childCount（仅列表接口填充），
 * 回读一次保证 Agent 拿到层级与排期的最终状态（自动排程也可能改写日期）。
 */
export async function fetchTaskVO(client: ProTaskClient, projectId: number, taskId: number): Promise<TaskVO | undefined> {
  const tasks = await client.get<TaskVO[]>(`/api/v1/projects/${projectId}/tasks`)
  return tasks.find((t) => t.id === taskId)
}

/* ------------------------- 附件限制 ------------------------- */

/**
 * 解析单文件大小上限（与后端 PROTASK_MAX_FILE_SIZE 同源）：
 * 支持 20MB / 1024KB / 纯字节数；无法识别时回退 20MB（与后端默认一致）。
 */
export function parseMaxFileSize(raw: string | undefined): number {
  const DEFAULT_BYTES = 20 * 1024 * 1024
  if (!raw) return DEFAULT_BYTES
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)?$/i)
  if (!match) return DEFAULT_BYTES
  const factors: Record<string, number> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 }
  const factor = factors[(match[2] || 'B').toUpperCase()] ?? 1
  return Math.floor(Number(match[1]) * factor)
}

export const MAX_ATTACHMENT_BYTES = parseMaxFileSize(process.env.PROTASK_MAX_FILE_SIZE)
