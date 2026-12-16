/**
 * MCP stdio 薄绑定：把中立工具注册到 McpServer。
 * MCP SDK 1.x 只接受 zod schema，这里把工具声明的 TypeBox(JSON Schema) 递归转换为 zod。
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import type { NeutralTool, ToolContext } from '../tooling.js'

type JsonSchema = Record<string, unknown>

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** TypeBox/JSON Schema 子集 → zod；覆盖 ProTask 工具用到的全部关键字 */
export function typeboxToZod(raw: unknown): z.ZodTypeAny {
  if (!isObject(raw)) return z.unknown()
  const s: JsonSchema = raw
  let result: z.ZodTypeAny

  if ('const' in s) {
    result = z.literal(s.const as string | number | boolean | null)
  } else if (Array.isArray(s.anyOf)) {
    const variants = s.anyOf.map(typeboxToZod)
    result =
      variants.length === 0
        ? z.never()
        : variants.length === 1
          ? variants[0]
          : z.union(variants as any)
  } else if (Array.isArray(s.enum)) {
    const values = s.enum as Array<string | number | boolean | null>
    if (values.length === 0) {
      result = z.never()
    } else if (values.length === 1) {
      result = z.literal(values[0] as string | number | boolean | null)
    } else {
      const literals = values.map((v) => z.literal(v as string | number | boolean | null))
      result = z.union(literals as any)
    }
  } else {
    switch (s.type) {
      case 'object': {
        const properties = isObject(s.properties) ? s.properties : null
        if (properties && Object.keys(properties).length > 0) {
          const required = new Set<string>(Array.isArray(s.required) ? (s.required as string[]) : [])
          const shape: Record<string, z.ZodTypeAny> = {}
          for (const [key, prop] of Object.entries(properties)) {
            const converted = typeboxToZod(prop)
            shape[key] = required.has(key) ? converted : converted.optional()
          }
          result = z.object(shape)
        } else if (isObject(s.patternProperties)) {
          const valueSchema = Object.values(s.patternProperties)[0]
          result = z.record(z.string(), typeboxToZod(valueSchema))
        } else {
          result = z.object({})
        }
        break
      }
      case 'string': {
        let str = z.string()
        if (typeof s.minLength === 'number') str = str.min(s.minLength)
        if (typeof s.maxLength === 'number') str = str.max(s.maxLength)
        if (typeof s.pattern === 'string') str = str.regex(new RegExp(s.pattern))
        result = str
        break
      }
      case 'integer':
      case 'number': {
        let num = z.number()
        if (s.type === 'integer') num = num.int()
        if (typeof s.minimum === 'number') num = num.gte(s.minimum)
        if (typeof s.maximum === 'number') num = num.lte(s.maximum)
        if (typeof s.exclusiveMinimum === 'number') num = num.gt(s.exclusiveMinimum)
        if (typeof s.exclusiveMaximum === 'number') num = num.lt(s.exclusiveMaximum)
        if (typeof s.multipleOf === 'number') num = num.multipleOf(s.multipleOf)
        result = num
        break
      }
      case 'boolean':
        result = z.boolean()
        break
      case 'array': {
        let arr = z.array('items' in s ? typeboxToZod(s.items) : z.unknown())
        if (typeof s.minItems === 'number') arr = arr.min(s.minItems)
        if (typeof s.maxItems === 'number') arr = arr.max(s.maxItems)
        result = arr
        break
      }
      default:
        result = z.unknown()
    }
  }

  if (typeof s.description === 'string' && s.description) {
    result = result.describe(s.description)
  }
  return result
}

export function registerNeutralTools(
  server: McpServer,
  tools: Array<NeutralTool<any>>,
  ctx: ToolContext,
): void {
  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.label,
        description: tool.description,
        inputSchema: typeboxToZod(tool.parameters),
        annotations: {
          readOnlyHint: tool.readOnly,
          ...(tool.destructive ? { destructiveHint: true } : {}),
        },
      },
      async (args: unknown) => {
        const result = await tool.handler((args ?? {}) as Record<string, unknown>, ctx)
        return result as any
      },
    )
  }
}
