/**
 * 附件工具（中立定义）：本地文件上传为任务附件、附件下载到本地。
 * filePath/destPath 均指运行环境所在机器的本地路径。
 */

import { stat } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { Type } from 'typebox'
import {
  ATTACHMENT_EXTENSION_HINT,
  ValidationError,
  formatBytes,
  sanitizeAttachmentFilename,
  validateAttachment,
} from '../guard.js'
import {
  MAX_ATTACHMENT_BYTES,
  failResult,
  json,
  type AttachmentVO,
  type NeutralTool,
} from '../tooling.js'

export const attachmentTools: NeutralTool<any>[] = [
  {
    name: 'upload_attachment',
    label: '上传任务附件',
    description:
      `把本地文件上传为任务附件（需项目卡片管理权限）。上传前本地预检：` +
      `扩展名必须在白名单内（${ATTACHMENT_EXTENSION_HINT}）；` +
      `单文件不超过 ${formatBytes(MAX_ATTACHMENT_BYTES)}（与后端 PROTASK_MAX_FILE_SIZE 同源）；` +
      `后端另有单任务 20 个的数量配额。图片返回的 url 可直接用于 Markdown 引用。写入（读取本地文件并上传）。`,
    parameters: Type.Object({
      taskId: Type.Integer({ minimum: 1, description: '任务 ID' }),
      filePath: Type.String({ minLength: 1, description: '本地文件绝对路径（运行 Harness/MCP 服务的机器）' }),
      filename: Type.Optional(Type.String({ description: '上传后的原始文件名，默认取 filePath 的文件名' })),
    }),
    readOnly: false,
    async handler({ taskId, filePath, filename }, ctx) {
      try {
        const absolutePath = resolve(filePath)
        const info = await stat(absolutePath).catch(() => null)
        if (!info) throw new ValidationError(`本地文件不存在或不可读: ${absolutePath}`)
        if (!info.isFile()) throw new ValidationError(`filePath 必须是文件而不是目录: ${absolutePath}`)

        const name = sanitizeAttachmentFilename(filename ?? basename(absolutePath))
        validateAttachment(name, info.size, ctx.maxAttachmentBytes ?? MAX_ATTACHMENT_BYTES)

        const attachment = await ctx.client.uploadFile<AttachmentVO>(
          `/api/v1/tasks/${taskId}/attachments`,
          absolutePath,
          name,
        )
        return json({
          ...attachment,
          hint: '图片附件可用返回的 url 在任务描述/评论中 Markdown 引用；非图片需通过 download_attachment 下载',
        })
      } catch (err) {
        return failResult(err)
      }
    },
  },
  {
    name: 'download_attachment',
    label: '下载任务附件到本地',
    description:
      '把附件下载到本地文件（自动创建父目录，同名文件会被覆盖）。返回本地路径、字节数与 Content-Type；只搬运文件，不解析文件内容。写入本地文件（覆盖已有同名文件），不修改 ProTask 数据。',
    parameters: Type.Object({
      taskId: Type.Integer({ minimum: 1, description: '任务 ID' }),
      attachmentId: Type.Integer({ minimum: 1, description: '附件 ID（来自 list_attachments）' }),
      destPath: Type.String({ minLength: 1, description: '本地保存路径（绝对路径，包含文件名）' }),
    }),
    readOnly: false,
    async handler({ taskId, attachmentId, destPath }, { client }) {
      try {
        const absolutePath = resolve(destPath)
        const existing = await stat(absolutePath).catch(() => null)
        if (existing?.isDirectory()) {
          throw new ValidationError(`destPath 必须是文件路径，不能是已存在的目录: ${absolutePath}`)
        }
        const result = await client.downloadToFile(
          `/api/v1/tasks/${taskId}/attachments/${attachmentId}/download`,
          absolutePath,
        )
        return json(result)
      } catch (err) {
        return failResult(err)
      }
    },
  },
]
