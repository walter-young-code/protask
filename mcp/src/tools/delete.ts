/**
 * 危险删除工具（中立定义）：均要求显式 confirm=true，并标记 destructive 供审批层二次确认。
 */

import { Type } from 'typebox'
import { failResult, json, type NeutralTool } from '../tooling.js'

export const deleteTools: NeutralTool<any>[] = [
  {
    name: 'delete_task',
    label: '删除任务',
    description: '删除任务（不可恢复）。危险操作：必须显式传入 confirm=true，且仅在用户明确要求时调用。写入（不可恢复）。',
    parameters: Type.Object({
      taskId: Type.Integer({ minimum: 1, description: '任务 ID' }),
      confirm: Type.Literal(true, { description: '必须显式传 true 才会执行删除' }),
    }),
    readOnly: false,
    destructive: true,
    async handler(args, { client }) {
      try {
        await client.delete<void>(`/api/v1/tasks/${args.taskId}`)
        return json({ deleted: true, taskId: args.taskId })
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'delete_project',
    label: '删除项目',
    description:
      '删除项目（软删除，含项目下全部任务）。危险操作：必须显式传入 confirm=true，且仅在用户明确要求时调用。写入（不可恢复）。',
    parameters: Type.Object({
      projectId: Type.Integer({ minimum: 1, description: '项目 ID' }),
      confirm: Type.Literal(true, { description: '必须显式传 true 才会执行删除' }),
    }),
    readOnly: false,
    destructive: true,
    async handler(args, { client }) {
      try {
        await client.delete<void>(`/api/v1/projects/${args.projectId}`)
        return json({ deleted: true, projectId: args.projectId })
      } catch (err) {
        return failResult(err)
      }
    },
  },
]
