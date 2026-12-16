/**
 * 写入工具（中立定义）：项目、任务、评论、排序与复制。
 * 所有写入仍经过 guard.ts 的格式规范化与模板校验。
 */

import { Type } from 'typebox'
import { ValidationError, sanitizeIcon, sanitizeMarkdown, sanitizeTitle, validateMentionIds, validateProperties } from '../guard.js'
import {
  failResult,
  fetchTaskVO,
  json,
  loadProjectContext,
  requireWbs,
  type NeutralTool,
  type ProjectVO,
  type TaskVO,
} from '../tooling.js'

export const writeTools: NeutralTool<any>[] = [
  {
    name: 'create_project',
    label: '创建项目',
    description:
      '创建新项目，当前用户自动成为负责人。写入规范：name 单行 ≤100 字符；description 为纯 Markdown ≤500 字符；type 仅 public/private，默认 private。写入。',
    parameters: Type.Object({
      name: Type.String({ description: '项目名称（单行，≤100 字符）' }),
      description: Type.Optional(Type.String({ description: '项目描述（纯 Markdown，≤500 字符）' })),
      type: Type.Optional(
        Type.Union([Type.Literal('public'), Type.Literal('private')], {
          description: '项目可见性，默认 private',
        }),
      ),
      icon: Type.Optional(Type.String({ description: '项目图标（emoji）' })),
    }),
    readOnly: false,
    async handler(args, { client }) {
      try {
        const body = {
          name: sanitizeTitle(args.name, 100, 'name'),
          description: sanitizeMarkdown(args.description, 500),
          type: args.type === 'public' ? 'O' : 'P',
          icon: sanitizeIcon(args.icon),
        }
        return json(await client.post<ProjectVO>('/api/v1/projects', body))
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'update_project',
    label: '更新项目',
    description:
      '更新项目基础信息（读取当前值后合并，只覆盖传入的字段）。写入规范同 create_project；需要负责人权限。写入。',
    parameters: Type.Object({
      projectId: Type.Integer({ minimum: 1, description: '项目 ID' }),
      name: Type.Optional(Type.String({ description: '项目名称（单行，≤100 字符）' })),
      description: Type.Optional(Type.String({ description: '项目描述（纯 Markdown，≤500 字符，传空串清除）' })),
      type: Type.Optional(
        Type.Union([Type.Literal('public'), Type.Literal('private')], { description: '项目可见性' }),
      ),
      icon: Type.Optional(Type.String({ description: '项目图标（emoji，传空串移除）' })),
    }),
    readOnly: false,
    async handler(args, { client }) {
      try {
        const current = await client.get<ProjectVO>(`/api/v1/projects/${args.projectId}`)
        const body = {
          name: args.name !== undefined ? sanitizeTitle(args.name, 100, 'name') : current.name,
          description:
            args.description !== undefined ? sanitizeMarkdown(args.description, 500) : current.description,
          type: args.type === undefined ? current.type : args.type === 'public' ? 'O' : 'P',
          icon: args.icon !== undefined ? sanitizeIcon(args.icon) : current.icon,
        }
        return json(await client.put<ProjectVO>(`/api/v1/projects/${args.projectId}`, body))
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'create_task',
    label: '创建任务',
    description:
      '在项目下创建任务。写入规范：title 单行 ≤200 字符；description 为纯 Markdown；properties 必须严格匹配项目 cardProperties 模板（先用 get_project 查看），select 用选项 id、日期用 YYYY-MM-DD、成员用 userId。同名任务已存在时会被拒绝（防重复污染），除非显式 allowDuplicate=true。' +
      'WBS 项目（wbsEnabled=true）额外支持：parentTaskId 挂到指定父任务下（缺省为根任务）、milestone=true（需 startDate/dueDate 同日）、scheduleMode/durationDays（计划模式与显式工期）。写入。',
    parameters: Type.Object({
      projectId: Type.Integer({ minimum: 1, description: '项目 ID' }),
      title: Type.String({ description: '任务标题（单行，≤200 字符）' }),
      description: Type.Optional(Type.String({ description: '任务描述（纯 Markdown）' })),
      icon: Type.Optional(Type.String({ description: '任务图标（emoji）' })),
      properties: Type.Optional(
        Type.Record(Type.String(), Type.Unknown(), {
          description: '动态属性键值对，键必须是项目模板中的属性 id',
        }),
      ),
      allowDuplicate: Type.Optional(Type.Boolean({ description: '允许创建同名任务，默认 false' })),
      parentTaskId: Type.Optional(
        Type.Integer({ minimum: 1, description: '父任务 ID（仅 WBS 项目），缺省为根任务' }),
      ),
      milestone: Type.Optional(
        Type.Boolean({ description: '是否里程碑（仅 WBS 项目；true 需 startDate 与 dueDate 同日）' }),
      ),
      scheduleMode: Type.Optional(
        Type.Union([Type.Literal('manual'), Type.Literal('auto')], {
          description: '计划模式（仅 WBS 项目）：manual 手动 / auto 由前置依赖驱动',
        }),
      ),
      durationDays: Type.Optional(
        Type.Integer({ minimum: 1, maximum: 3650, description: '显式工期（自然日含首日，仅 WBS 项目；里程碑忽略）' }),
      ),
    }),
    readOnly: false,
    async handler(args, { client }) {
      try {
        const title = sanitizeTitle(args.title, 200)
        const description = sanitizeMarkdown(args.description, 20000)
        const icon = sanitizeIcon(args.icon)

        const { template, members } = await loadProjectContext(client, args.projectId)
        requireWbs(template, [
          ...(args.parentTaskId !== undefined ? ['parentTaskId'] : []),
          ...(args.milestone !== undefined ? ['milestone'] : []),
          ...(args.scheduleMode !== undefined ? ['scheduleMode'] : []),
          ...(args.durationDays !== undefined ? ['durationDays'] : []),
        ])

        // 防重复创建：同名任务已存在时拒绝，引导改用 update_task
        const existing = await client.get<TaskVO[]>(`/api/v1/projects/${args.projectId}/tasks`)
        const dup = existing.find((t) => t.title === title)
        if (dup && !args.allowDuplicate) {
          throw new ValidationError(
            `项目中已存在同名任务「${title}」(id=${dup.id})，禁止重复创建。` +
              `如需修改请调用 update_task；确需重复请显式传入 allowDuplicate=true。`,
          )
        }

        const properties = args.properties ? validateProperties(template, args.properties, members) : undefined
        const body = {
          title,
          description,
          icon,
          properties,
          ...(args.parentTaskId !== undefined ? { parentTaskId: args.parentTaskId } : {}),
        }
        let created = await client.post<TaskVO>(`/api/v1/projects/${args.projectId}/tasks`, body)

        // 创建接口不消费里程碑/计划模式/工期（仅更新接口处理），创建后立即补一次更新
        const schedule = {
          ...(args.milestone !== undefined ? { milestone: args.milestone } : {}),
          ...(args.scheduleMode !== undefined ? { scheduleMode: args.scheduleMode } : {}),
          ...(args.durationDays !== undefined ? { durationDays: args.durationDays } : {}),
        }
        if (Object.keys(schedule).length > 0) {
          created = await client.put<TaskVO>(`/api/v1/tasks/${created.id}`, { ...body, ...schedule })
        }
        // 回读完整 VO（含 WBS 层级字段与排程后的日期）
        created = (await fetchTaskVO(client, args.projectId, created.id)) ?? created
        return json(created)
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'update_task',
    label: '更新任务',
    description:
      '更新任务（只覆盖传入的字段）。properties 默认与现有属性合并（只改传入的键），传 replaceAllProperties=true 才整体替换。写入规范同 create_task。' +
      'WBS 项目（wbsEnabled=true）额外支持：parentTaskId 改变层级（0=设为根任务，其余=指定父任务）、milestone（需起止同日）、scheduleMode、durationDays（手动任务会同步截止=开始+工期-1）、clearConstraint=true 清除自动任务的开始约束。写入。',
    parameters: Type.Object({
      projectId: Type.Integer({ minimum: 1, description: '任务所属项目 ID' }),
      taskId: Type.Integer({ minimum: 1, description: '任务 ID' }),
      title: Type.Optional(Type.String({ description: '任务标题（单行，≤200 字符）' })),
      description: Type.Optional(Type.String({ description: '任务描述（纯 Markdown，传空串清除）' })),
      icon: Type.Optional(Type.String({ description: '任务图标（emoji，传空串移除）' })),
      properties: Type.Optional(
        Type.Record(Type.String(), Type.Unknown(), {
          description: '要更新的属性键值对（与现有属性合并）；值为 null 表示清空该属性',
        }),
      ),
      replaceAllProperties: Type.Optional(Type.Boolean({ description: '整体替换所有属性，默认 false（合并）' })),
      parentTaskId: Type.Optional(
        Type.Integer({ minimum: 0, description: '父任务 ID（仅 WBS 项目）：0=设为根任务，其余=指定父任务' }),
      ),
      milestone: Type.Optional(
        Type.Boolean({ description: '是否里程碑（仅 WBS 项目；true 需 startDate 与 dueDate 同日）' }),
      ),
      scheduleMode: Type.Optional(
        Type.Union([Type.Literal('manual'), Type.Literal('auto')], { description: '计划模式（仅 WBS 项目）' }),
      ),
      durationDays: Type.Optional(
        Type.Integer({ minimum: 1, maximum: 3650, description: '显式工期（自然日含首日，仅 WBS 项目；里程碑忽略）' }),
      ),
      clearConstraint: Type.Optional(
        Type.Boolean({ description: '清除自动计划任务的开始约束，恢复纯前置驱动（仅 WBS 项目），默认 false' }),
      ),
    }),
    readOnly: false,
    async handler(args, { client }) {
      try {
        const { template, members } = await loadProjectContext(client, args.projectId)
        const schedule = {
          ...(args.parentTaskId !== undefined ? { parentTaskId: args.parentTaskId } : {}),
          ...(args.milestone !== undefined ? { milestone: args.milestone } : {}),
          ...(args.scheduleMode !== undefined ? { scheduleMode: args.scheduleMode } : {}),
          ...(args.durationDays !== undefined ? { durationDays: args.durationDays } : {}),
          ...(args.clearConstraint ? { clearConstraint: true } : {}),
        }
        requireWbs(template, Object.keys(schedule))

        const tasks = await client.get<TaskVO[]>(`/api/v1/projects/${args.projectId}/tasks`)
        const current = tasks.find((t) => t.id === args.taskId)
        if (!current) throw new ValidationError(`任务 ${args.taskId} 不存在于项目 ${args.projectId} 中`)

        const title = args.title !== undefined ? sanitizeTitle(args.title, 200) : current.title
        const description =
          args.description !== undefined ? sanitizeMarkdown(args.description, 20000) : current.description
        const icon = args.icon !== undefined ? sanitizeIcon(args.icon) : (current.icon ?? undefined)

        let properties: Record<string, unknown> | undefined
        if (args.properties) {
          const cleaned = validateProperties(template, args.properties, members)
          properties = args.replaceAllProperties ? cleaned : { ...(current.properties ?? {}), ...cleaned }
        } else {
          properties = current.properties
        }

        const body = { title, description, icon, properties, ...schedule }
        const updated = await client.put<TaskVO>(`/api/v1/tasks/${args.taskId}`, body)
        return json((await fetchTaskVO(client, args.projectId, args.taskId)) ?? updated)
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'add_comment',
    label: '添加任务评论',
    description:
      '给任务添加评论（Markdown）。写入规范：content ≤5000 字符纯 Markdown；mentionUserIds 必须是项目成员 userId（先用 get_project 查看成员）。写入。',
    parameters: Type.Object({
      projectId: Type.Integer({ minimum: 1, description: '任务所属项目 ID' }),
      taskId: Type.Integer({ minimum: 1, description: '任务 ID' }),
      content: Type.String({ description: '评论内容（纯 Markdown，≤5000 字符）' }),
      mentionUserIds: Type.Optional(
        Type.Array(Type.Integer({ minimum: 1 }), { description: '@提及的成员 userId 列表' }),
      ),
    }),
    readOnly: false,
    async handler(args, { client }) {
      try {
        const content = sanitizeMarkdown(args.content, 5000, 'content')
        if (!content) throw new ValidationError('content 不能为空（净化后无有效内容）')

        const { members } = await loadProjectContext(client, args.projectId)
        const mentionUserIds = args.mentionUserIds ? validateMentionIds(args.mentionUserIds, members) : undefined

        const body = {
          type: 'comment',
          parentId: args.taskId,
          title: content,
          mentionUserIds,
        }
        return json(await client.post<unknown>(`/api/v1/projects/${args.projectId}/blocks`, body))
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'move_task',
    label: '移动任务顺序',
    description:
      '在同一父任务下上移/下移任务（仅 WBS 项目，WBS 编码随之重编号，需卡片管理权限）。若需改变层级请用 update_task 的 parentTaskId。写入。',
    parameters: Type.Object({
      taskId: Type.Integer({ minimum: 1, description: '任务 ID' }),
      direction: Type.Union([Type.Literal('up'), Type.Literal('down')], {
        description: '移动方向：up 上移 / down 下移',
      }),
    }),
    readOnly: false,
    async handler(args, { client }) {
      try {
        await client.post<void>(`/api/v1/tasks/${args.taskId}/move`, { direction: args.direction })
        return json({ moved: true, taskId: args.taskId, direction: args.direction })
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'copy_task',
    label: '复制任务',
    description:
      '在同一项目内复制任务（标题自动追加副本后缀），复制图标、描述、属性、里程碑与计划模式；不复制评论、附件与依赖。WBS 项目副本挂在源任务的同级末尾。需卡片管理权限。写入。',
    parameters: Type.Object({
      taskId: Type.Integer({ minimum: 1, description: '源任务 ID' }),
    }),
    readOnly: false,
    async handler(args, { client }) {
      try {
        const copy = await client.post<TaskVO>(`/api/v1/tasks/${args.taskId}/copy`)
        return json((await fetchTaskVO(client, copy.projectId, copy.id)) ?? copy)
      } catch (err) {
        return failResult(err)
      }
    },
  },
]
