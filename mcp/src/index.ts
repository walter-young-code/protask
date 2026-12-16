#!/usr/bin/env node
/**
 * ProTask MCP 服务入口。
 *
 * 通过 stdio 暴露 ProTask 的读写能力给 AI Agent，所有写入操作
 * 均经过 guard.ts 的格式规范化与模板校验，防止产生污染数据。
 *
 * 环境变量：
 * - PROTASK_BASE_URL    后端地址，默认 http://localhost:8000
 * - PROTASK_USERNAME    登录用户名（与 PROTASK_CREDS_FILE 二选一）
 * - PROTASK_PASSWORD    登录密码
 * - PROTASK_CREDS_FILE  凭证 JSON 文件路径（{username,password,baseUrl?}），
 *                       优先级高于环境变量，避免在 MCP 配置中明文写密码
 */

import { readFileSync } from 'node:fs'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { ProTaskClient } from './client.js'
import { PROTASK_SERVER_INSTRUCTIONS } from './instructions.js'
import { MAX_ATTACHMENT_BYTES } from './tooling.js'
import { allTools } from './tools/index.js'
import { registerNeutralTools } from './bindings/mcp.js'

function loadCreds(): { baseUrl: string; username: string; password: string } {
  let file: { username?: string; password?: string; baseUrl?: string } = {}
  if (process.env.PROTASK_CREDS_FILE) {
    try {
      file = JSON.parse(readFileSync(process.env.PROTASK_CREDS_FILE, 'utf8'))
    } catch (err) {
      console.error(`[protask-mcp] 凭证文件读取失败: ${(err as Error).message}`)
      process.exit(1)
    }
  }
  const baseUrl = file.baseUrl || process.env.PROTASK_BASE_URL || 'http://localhost:8000'
  const username = file.username || process.env.PROTASK_USERNAME
  const password = file.password || process.env.PROTASK_PASSWORD
  if (!username || !password) {
    console.error('[protask-mcp] 缺少凭证：请配置 PROTASK_USERNAME/PROTASK_PASSWORD 或 PROTASK_CREDS_FILE')
    process.exit(1)
  }
  return { baseUrl, username, password }
}

const { baseUrl: BASE_URL, username: USERNAME, password: PASSWORD } = loadCreds()

const client = new ProTaskClient(BASE_URL, USERNAME, PASSWORD)

/* ------------------------- 服务定义 ------------------------- */

const server = new McpServer(
  { name: 'protask', version: '1.2.0' },
  { instructions: PROTASK_SERVER_INSTRUCTIONS },
)

/* ------------------------- 中立工具（stdio 绑定） ------------------------- */

registerNeutralTools(server, allTools, { client, maxAttachmentBytes: MAX_ATTACHMENT_BYTES })

/* ------------------------- 启动 ------------------------- */

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error(`[protask-mcp] 已启动，后端: ${BASE_URL}，用户: ${USERNAME}`)
}

main().catch((err) => {
  console.error('[protask-mcp] 启动失败:', err)
  process.exit(1)
})
