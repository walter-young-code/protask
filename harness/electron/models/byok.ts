/**
 * 客户端 BYOK（自带模型密钥）管理：
 * - 配置（baseUrl/api/modelId/上下文参数）落盘到 byok.json；
 * - API Key 仅经 safeStorage 加密保存，Pi 运行时通过 setRuntimeApiKey 注入内存；
 * - models.json 永远不写 apiKey。
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { ModelRuntime } from '@earendil-works/pi-coding-agent'
import { safeStorage } from 'electron'
import type {
  ByokApi,
  ByokConfigInput,
  ByokSaveInput,
  ByokStatus,
  ConnectionCheckResult,
} from '../../shared/ipc.js'

export const BYOK_PROVIDER_ID = 'byok'
export const DEFAULT_CONTEXT_WINDOW = 128000
export const DEFAULT_MAX_TOKENS = 16384

const ALLOWED_APIS: ByokApi[] = [
  'openai-completions',
  'openai-responses',
  'anthropic-messages',
  'google-generative-ai',
]

export type HarnessModel = NonNullable<ReturnType<ModelRuntime['getModel']>>

interface StoredByok {
  baseUrl?: string
  api?: ByokApi
  modelId?: string
  contextWindow?: number
  maxTokens?: number
  apiKeyEnc?: string
}

interface ResolvedByokConfig {
  baseUrl: string
  api: ByokApi
  modelId: string
  contextWindow: number
  maxTokens: number
}

export interface ByokManagerFiles {
  byokFile: string
  agentDir: string
  modelsFile: string
  piAuthFile: string
}

function normalizeConfig(input: ByokConfigInput): ResolvedByokConfig {
  const baseUrl = input.baseUrl.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(baseUrl)) {
    throw new Error('模型接口地址必须以 http:// 或 https:// 开头')
  }
  if (!ALLOWED_APIS.includes(input.api)) {
    throw new Error(`不支持的接口类型：${String(input.api)}`)
  }
  const modelId = input.modelId.trim()
  if (!modelId) throw new Error('请填写模型 ID')
  const contextWindow = input.contextWindow ?? DEFAULT_CONTEXT_WINDOW
  const maxTokens = input.maxTokens ?? DEFAULT_MAX_TOKENS
  if (!Number.isInteger(contextWindow) || contextWindow < 1024) {
    throw new Error('上下文窗口必须是不小于 1024 的整数')
  }
  if (!Number.isInteger(maxTokens) || maxTokens < 1) {
    throw new Error('最大输出 Token 必须是正整数')
  }
  return { baseUrl, api: input.api, modelId, contextWindow, maxTokens }
}

export class ByokManager {
  private stored: StoredByok = {}
  private apiKey: string | null = null

  constructor(private readonly files: ByokManagerFiles) {
    mkdirSync(files.agentDir, { recursive: true })
    this.load()
  }

  private load(): void {
    try {
      if (existsSync(this.files.byokFile)) {
        const parsed = JSON.parse(readFileSync(this.files.byokFile, 'utf8')) as StoredByok
        this.stored = parsed && typeof parsed === 'object' ? parsed : {}
      }
    } catch {
      this.stored = {}
    }
    this.apiKey = null
    if (this.stored.apiKeyEnc && safeStorage.isEncryptionAvailable()) {
      try {
        this.apiKey = safeStorage.decryptString(Buffer.from(this.stored.apiKeyEnc, 'base64'))
      } catch {
        this.apiKey = null
      }
    }
  }

  private persist(): void {
    const keys: Array<keyof StoredByok> = [
      'baseUrl',
      'api',
      'modelId',
      'contextWindow',
      'maxTokens',
      'apiKeyEnc',
    ]
    const data: Record<string, unknown> = {}
    for (const key of keys) {
      if (this.stored[key] !== undefined) data[key] = this.stored[key]
    }
    writeFileSync(this.files.byokFile, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 })
  }

  private currentConfig(): ResolvedByokConfig | null {
    const { baseUrl, api, modelId } = this.stored
    if (!baseUrl || !api || !modelId) return null
    return {
      baseUrl,
      api,
      modelId,
      contextWindow: this.stored.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
      maxTokens: this.stored.maxTokens ?? DEFAULT_MAX_TOKENS,
    }
  }

  status(): ByokStatus {
    const config = this.currentConfig()
    return {
      configured: !!config,
      baseUrl: config?.baseUrl ?? '',
      api: config?.api ?? 'openai-completions',
      modelId: config?.modelId ?? '',
      contextWindow: config?.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
      maxTokens: config?.maxTokens ?? DEFAULT_MAX_TOKENS,
      hasKey: !!this.apiKey,
    }
  }

  save(input: ByokSaveInput): ByokStatus {
    const config = normalizeConfig(input.config)
    let apiKeyEnc = this.stored.apiKeyEnc
    let apiKey = this.apiKey

    const providedKey = input.apiKey?.trim()
    if (providedKey) {
      if (!safeStorage.isEncryptionAvailable()) {
        throw new Error('系统安全存储不可用，无法安全保存 API Key')
      }
      apiKey = providedKey
      apiKeyEnc = safeStorage.encryptString(providedKey).toString('base64')
    } else if (!apiKey) {
      throw new Error('请填写模型 API Key')
    }

    this.stored = { ...config, ...(apiKeyEnc ? { apiKeyEnc } : {}) }
    this.apiKey = apiKey
    this.persist()
    this.writeModelsJson(config)
    return this.status()
  }

  clearKey(): ByokStatus {
    const { apiKeyEnc: _removed, ...rest } = this.stored
    this.stored = rest
    this.apiKey = null
    this.persist()
    return this.status()
  }

  /** models.json 仅描述端点与模型，绝不包含密钥 */
  private writeModelsJson(config: ResolvedByokConfig): void {
    const payload = {
      providers: {
        [BYOK_PROVIDER_ID]: {
          name: 'BYOK',
          baseUrl: config.baseUrl,
          api: config.api,
          models: [
            {
              id: config.modelId,
              contextWindow: config.contextWindow,
              maxTokens: config.maxTokens,
            },
          ],
        },
      },
    }
    mkdirSync(dirname(this.files.modelsFile), { recursive: true })
    writeFileSync(this.files.modelsFile, JSON.stringify(payload, null, 2), 'utf8')
  }

  /** 构建带运行时密钥的 ModelRuntime 与目标模型（密钥只进内存，不写 models.json） */
  async createModelRuntime(): Promise<{ modelRuntime: ModelRuntime; model: HarnessModel }> {
    const config = this.currentConfig()
    if (!config) throw new Error('尚未配置模型服务（BYOK），请先填写并保存模型设置')
    if (!this.apiKey) throw new Error('尚未配置模型 API Key，请先填写并保存模型设置')

    this.writeModelsJson(config)
    const modelRuntime = await ModelRuntime.create({
      authPath: this.files.piAuthFile,
      modelsPath: this.files.modelsFile,
    })
    await modelRuntime.setRuntimeApiKey(BYOK_PROVIDER_ID, this.apiKey)
    const model = modelRuntime.getModel(BYOK_PROVIDER_ID, config.modelId)
    if (!model) {
      throw new Error(`无法解析模型「${config.modelId}」，请检查模型 ID 与接口类型`)
    }
    return { modelRuntime, model }
  }

  async checkConnection(): Promise<ConnectionCheckResult> {
    const started = Date.now()
    try {
      const { modelRuntime, model } = await this.createModelRuntime()
      const abort = new AbortController()
      const timer = setTimeout(() => abort.abort(), 15000)
      try {
        const message = await modelRuntime.completeSimple(
          model,
          { messages: [{ role: 'user', content: 'ping', timestamp: Date.now() }] } as any,
          { maxTokens: 8, signal: abort.signal },
        )
        if (message.stopReason === 'error' || message.stopReason === 'aborted') {
          const detail =
            message.errorMessage ||
            (message.stopReason === 'aborted' ? '请求超时或已取消' : '模型返回错误')
          return { ok: false, message: detail, latencyMs: Date.now() - started }
        }
        return { ok: true, message: `连接成功（${model.id}）`, latencyMs: Date.now() - started }
      } finally {
        clearTimeout(timer)
      }
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : String(err),
        latencyMs: Date.now() - started,
      }
    }
  }
}
