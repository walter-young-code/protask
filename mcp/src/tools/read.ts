/**
 * 只读工具（中立定义）：stdio MCP 与 Harness(Pi) 共用同一份实现。
 */

import { Type } from 'typebox'
import { ProTaskClient } from '../client.js'
import { formatBytes } from '../guard.js'
import {
  compactTask,
  failResult,
  isWbsProject,
  json,
  loadProjectContext,
  type AttachmentVO,
  type DependencyVO,
  type NeutralTool,
  type PageResultVO,
  type ProjectVO,
  type TaskVO,
} from '../tooling.js'

export const readTools: NeutralTool<any>[] = [
  {
    name: 'list_projects',
    label: '查询我的项目列表',
    description: '列出当前用户参与的所有项目（含角色、分类与 wbsEnabled）。只读。',
    parameters: Type.Object({}),
    readOnly: true,
    async handler(_args, { client }) {
      try {
        const projects = await client.get<ProjectVO[]>('/api/v1/projects')
        const result = projects.map((p) => ({
          id: p.id,
          name: p.name,
          type: p.type,
          icon: p.icon ?? '',
          categoryName: p.categoryName ?? null,
          myRole: p.myRole,
          description: p.description ?? '',
          wbsEnabled: isWbsProject(ProTaskClient.parseCardProperties(p.cardProperties)),
        }))
        return json(result, { total: result.length, projects: result })
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'get_project',
    label: '查询项目详情',
    description:
      '获取项目详情，包含已解析的 cardProperties 属性模板（id/type/options）、成员列表（userId/角色）与 wbsEnabled（是否支持层级/排期/依赖）。写入任务属性前必须先调用本工具。只读。',
    parameters: Type.Object({
      projectId: Type.Integer({ minimum: 1, description: '项目 ID' }),
    }),
    readOnly: true,
    async handler({ projectId }, { client }) {
      try {
        const { project, template, members } = await loadProjectContext(client, projectId)
        return json(
          {
            id: project.id,
            name: project.name,
            description: project.description ?? '',
            type: project.type,
            icon: project.icon ?? '',
            categoryName: project.categoryName ?? null,
            myRole: project.myRole,
            wbsEnabled: isWbsProject(template),
            cardProperties: template,
            members: members.map((m) => ({
              userId: m.userId,
              nickname: m.nickname ?? m.username,
              fullName: m.fullName ?? null,
              role: m.role,
            })),
          },
          { projectId: project.id },
        )
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'list_tasks',
    label: '查询项目任务列表',
    description:
      '列出指定项目下的全部任务（含动态属性 properties；WBS 项目额外返回 parentTaskId/wbs/childCount/milestone/scheduleMode/durationDays）。只读。',
    parameters: Type.Object({
      projectId: Type.Integer({ minimum: 1, description: '项目 ID' }),
    }),
    readOnly: true,
    async handler({ projectId }, { client }) {
      try {
        const tasks = await client.get<TaskVO[]>(`/api/v1/projects/${projectId}/tasks`)
        const compacted = tasks.map(compactTask)
        return json({ total: compacted.length, tasks: compacted }, { total: compacted.length })
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'search_tasks',
    label: '全局搜索任务',
    description: '按关键词搜索当前用户可见项目内的任务。只读。',
    parameters: Type.Object({
      keyword: Type.String({ maxLength: 100, description: '搜索关键词' }),
    }),
    readOnly: true,
    async handler({ keyword }, { client }) {
      try {
        const tasks = await client.get<TaskVO[]>(
          `/api/v1/tasks/search?keyword=${encodeURIComponent(keyword)}`,
        )
        const compacted = tasks.map(compactTask)
        return json({ total: compacted.length, tasks: compacted }, { total: compacted.length })
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'get_dashboard',
    label: '查询仪表盘',
    description: '跨项目任务统计：状态分布、P0 任务、临近截止任务等。只读。',
    parameters: Type.Object({}),
    readOnly: true,
    async handler(_args, { client }) {
      try {
        return json(await client.get<unknown>('/api/v1/dashboard'))
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'list_dependencies',
    label: '查询任务依赖关系',
    description:
      '列出 WBS 项目的全部任务依赖（FS/SS/FF/SF + 延迟天数），附带前后置任务标题便于定位。非 WBS 项目返回空列表。只读。',
    parameters: Type.Object({
      projectId: Type.Integer({ minimum: 1, description: '项目 ID' }),
    }),
    readOnly: true,
    async handler({ projectId }, { client }) {
      try {
        const [dependencies, tasks] = await Promise.all([
          client.get<DependencyVO[]>(`/api/v1/projects/${projectId}/dependencies`),
          client.get<TaskVO[]>(`/api/v1/projects/${projectId}/tasks`),
        ])
        const titleOf = (id: number) => tasks.find((t) => t.id === id)?.title ?? null
        const mapped = dependencies.map((d) => ({
          id: d.id,
          predecessorId: d.predecessorId,
          predecessorTitle: titleOf(d.predecessorId),
          successorId: d.successorId,
          successorTitle: titleOf(d.successorId),
          type: d.type,
          lag: d.lag,
        }))
        return json({ total: mapped.length, dependencies: mapped }, { total: mapped.length })
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'list_attachments',
    label: '查询任务附件列表',
    description:
      '分页列出任务附件（默认第 1 页、每页 20 条，单页最多 100 条）。图片附件的 url 为公开静态地址，非图片需调用 download_attachment 下载。只读。',
    parameters: Type.Object({
      taskId: Type.Integer({ minimum: 1, description: '任务 ID' }),
      page: Type.Optional(Type.Integer({ minimum: 1, description: '页码，从 1 开始，默认 1' })),
      size: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, description: '每页条数，默认 20，最大 100' })),
    }),
    readOnly: true,
    async handler({ taskId, page, size }, { client }) {
      try {
        const params = new URLSearchParams()
        if (page !== undefined) params.set('page', String(page))
        if (size !== undefined) params.set('size', String(size))
        const query = params.toString()
        const result = await client.get<PageResultVO<AttachmentVO>>(
          `/api/v1/tasks/${taskId}/attachments${query ? `?${query}` : ''}`,
        )
        const attachments = result.records.map((a) => ({
          id: a.id,
          originalName: a.originalName,
          contentType: a.contentType ?? null,
          size: a.size ?? 0,
          sizeReadable: formatBytes(a.size ?? 0),
          url: a.url,
          createdByName: a.createdByName ?? null,
          createdAt: a.createdAt ?? null,
        }))
        return json(
          { total: result.total, page: page ?? 1, size: size ?? 20, attachments },
          { total: result.total },
        )
      } catch (err) {
        return failResult(err)
      }
    },
  },
]
