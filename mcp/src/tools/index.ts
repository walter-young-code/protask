/**
 * 中立工具注册表汇总：stdio MCP 与 Harness(Pi) 共用。
 */

import { readTools } from './read.js'
import { writeTools } from './write.js'
import { dependencyTools } from './dependencies.js'
import { attachmentTools } from './attachments.js'
import { deleteTools } from './delete.js'
import type { NeutralTool } from '../tooling.js'

export { readTools, writeTools, dependencyTools, attachmentTools, deleteTools }

export const allTools: NeutralTool<any>[] = [
  ...readTools,
  ...writeTools,
  ...dependencyTools,
  ...attachmentTools,
  ...deleteTools,
]
