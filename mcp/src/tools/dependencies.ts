/**
 * 任务依赖工具（中立定义）：WBS 项目的前后置依赖维护。
 */

import { Type } from 'typebox'
import { ValidationError } from '../guard.js'
import { failResult, json, type DependencyVO, type NeutralTool } from '../tooling.js'

const DEPENDENCY_TYPE_SCHEMA = Type.Union(
  [Type.Literal('FS'), Type.Literal('SS'), Type.Literal('FF'), Type.Literal('SF')],
  { description: '依赖类型：FS 完成-开始 / SS 开始-开始 / FF 完成-完成 / SF 开始-完成，默认 FS' },
)

const LAG_SCHEMA = Type.Integer({
  minimum: -365,
  maximum: 365,
  description: '延迟天数 [-365, 365]，默认 0，负数=提前量',
})

export const dependencyTools: NeutralTool<any>[] = [
  {
    name: 'create_dependency',
    label: '创建任务依赖',
    description:
      '在 WBS 项目的两个任务之间建立依赖（需卡片管理权限）。predecessorId 为前置任务、successorId 为后置任务，类型默认 FS（完成-开始）；lag 为延迟天数，负数表示提前量。自依赖、重复依赖与循环依赖会被拒绝。写入。',
    parameters: Type.Object({
      projectId: Type.Integer({ minimum: 1, description: '项目 ID' }),
      predecessorId: Type.Integer({ minimum: 1, description: '前置任务 ID' }),
      successorId: Type.Integer({ minimum: 1, description: '后置任务 ID' }),
      type: Type.Optional(DEPENDENCY_TYPE_SCHEMA),
      lag: Type.Optional(LAG_SCHEMA),
    }),
    readOnly: false,
    async handler(args, { client }) {
      try {
        if (args.predecessorId === args.successorId) {
          throw new ValidationError('前置任务与后置任务不能相同')
        }
        const body = {
          predecessorId: args.predecessorId,
          successorId: args.successorId,
          ...(args.type !== undefined ? { type: args.type } : {}),
          ...(args.lag !== undefined ? { lag: args.lag } : {}),
        }
        return json(await client.post<DependencyVO>(`/api/v1/projects/${args.projectId}/dependencies`, body))
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'update_dependency',
    label: '修改任务依赖',
    description: '修改依赖的类型与延迟天数（字段缺省表示不修改，需卡片管理权限）。依赖 ID 来自 list_dependencies。写入。',
    parameters: Type.Object({
      dependencyId: Type.Integer({ minimum: 1, description: '依赖 ID' }),
      type: Type.Optional(
        Type.Union([Type.Literal('FS'), Type.Literal('SS'), Type.Literal('FF'), Type.Literal('SF')], {
          description: '依赖类型：FS / SS / FF / SF',
        }),
      ),
      lag: Type.Optional(LAG_SCHEMA),
    }),
    readOnly: false,
    async handler(args, { client }) {
      try {
        if (args.type === undefined && args.lag === undefined) {
          throw new ValidationError('type 与 lag 至少传入一个（缺省字段表示不修改）')
        }
        const body = {
          ...(args.type !== undefined ? { type: args.type } : {}),
          ...(args.lag !== undefined ? { lag: args.lag } : {}),
        }
        return json(await client.patch<DependencyVO>(`/api/v1/dependencies/${args.dependencyId}`, body))
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'delete_dependency',
    label: '删除任务依赖',
    description:
      '删除一条任务依赖（需卡片管理权限）。危险操作：必须显式传入 confirm=true，且仅在用户明确要求时调用。依赖 ID 来自 list_dependencies。写入。',
    parameters: Type.Object({
      dependencyId: Type.Integer({ minimum: 1, description: '依赖 ID' }),
      confirm: Type.Literal(true, { description: '必须显式传 true 才会执行删除' }),
    }),
    readOnly: false,
    destructive: true,
    async handler(args, { client }) {
      try {
        await client.delete<void>(`/api/v1/dependencies/${args.dependencyId}`)
        return json({ deleted: true, dependencyId: args.dependencyId })
      } catch (err) {
        return failResult(err)
      }
    },
  },
]
