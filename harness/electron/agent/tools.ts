/**
 * 中立工具 → Pi ToolDefinition 适配，以及审批策略元数据。
 */

import type { ToolDefinition } from '@earendil-works/pi-coding-agent'
import type { NeutralTool, ToolContext, ToolResult } from '../../../mcp/src/tooling.js'
import { allTools } from '../../../mcp/src/tools/index.js'

export interface ToolPolicy {
  name: string
  label: string
  description: string
  readOnly: boolean
  destructive: boolean
}

export const toolPolicies: ReadonlyMap<string, ToolPolicy> = new Map(
  allTools.map((t) => [
    t.name,
    {
      name: t.name,
      label: t.label,
      description: t.description,
      readOnly: t.readOnly,
      destructive: !!t.destructive,
    },
  ]),
)

/** 未迁入中立注册表的工具按命名兜底：未知工具一律视为需审批，delete_* 视为危险操作 */
export function getToolPolicy(name: string): ToolPolicy {
  const known = toolPolicies.get(name)
  if (known) return known
  return {
    name,
    label: name,
    description: '',
    readOnly: false,
    destructive: name.startsWith('delete_'),
  }
}

export function toPiTool(tool: NeutralTool<any>, ctx: ToolContext): ToolDefinition {
  return {
    name: tool.name,
    label: tool.label,
    description: tool.description,
    promptSnippet: `${tool.name}: ${tool.description}`,
    parameters: tool.parameters,
    annotations: {
      readOnlyHint: tool.readOnly,
      ...(tool.destructive ? { destructiveHint: true } : {}),
    },
    async execute(_toolCallId, params, _signal, _onUpdate, _ctx) {
      const result: ToolResult = await tool.handler(params, ctx)
      return {
        content: result.content,
        details: result.structuredContent ?? {},
        ...(result.structuredContent !== undefined
          ? { structuredContent: result.structuredContent as any }
          : {}),
        ...(result.isError ? { isError: true } : {}),
      }
    },
  }
}

export function buildProTaskPiTools(ctx: ToolContext): ToolDefinition[] {
  return allTools.map((tool) => toPiTool(tool, ctx))
}
