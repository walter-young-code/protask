/**
 * ProTask 登录与凭证管理：仅持久化 safeStorage 加密后的 token，绝不保存密码。
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { safeStorage } from 'electron'
import type { AuthStatus, LoginInput } from '../../shared/ipc.js'

interface StoredAuth {
  baseUrl?: string
  username?: string
  tokenEnc?: string
}

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '')
}

export class AuthManager {
  private stored: StoredAuth = {}
  private token: string | null = null

  constructor(
    private readonly authFile: string,
    private readonly onExpired?: () => void,
  ) {
    this.load()
  }

  private load(): void {
    try {
      if (existsSync(this.authFile)) {
        const parsed = JSON.parse(readFileSync(this.authFile, 'utf8')) as StoredAuth
        this.stored = parsed && typeof parsed === 'object' ? parsed : {}
      }
    } catch {
      this.stored = {}
    }
    this.token = null
    if (this.stored.tokenEnc && safeStorage.isEncryptionAvailable()) {
      try {
        this.token = safeStorage.decryptString(Buffer.from(this.stored.tokenEnc, 'base64'))
      } catch {
        this.token = null
      }
    }
  }

  private persist(): void {
    const data: StoredAuth = {
      ...(this.stored.baseUrl ? { baseUrl: this.stored.baseUrl } : {}),
      ...(this.stored.username ? { username: this.stored.username } : {}),
      ...(this.stored.tokenEnc ? { tokenEnc: this.stored.tokenEnc } : {}),
    }
    writeFileSync(this.authFile, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 })
  }

  status(): AuthStatus {
    return {
      loggedIn: !!this.token,
      ...(this.stored.baseUrl ? { baseUrl: this.stored.baseUrl } : {}),
      ...(this.stored.username ? { username: this.stored.username } : {}),
    }
  }

  async login(input: LoginInput): Promise<AuthStatus> {
    const baseUrl = normalizeBaseUrl(input.baseUrl)
    const username = input.username.trim()
    if (!/^https?:\/\//i.test(baseUrl)) {
      throw new Error('后端地址必须以 http:// 或 https:// 开头')
    }
    if (!username) throw new Error('请输入 ProTask 用户名')
    if (!input.password) throw new Error('请输入 ProTask 密码')
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('系统安全存储不可用，无法安全保存登录凭证')
    }

    let res: Response
    try {
      res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept-Language': 'zh-CN' },
        body: JSON.stringify({ username, password: input.password }),
      })
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err)
      throw new Error(`无法连接 ProTask 后端 ${baseUrl}，请确认服务已启动、地址与端口正确（${cause}）`)
    }
    let body: { code?: number; message?: string; data?: { token?: string } } | null = null
    try {
      body = (await res.json()) as { code?: number; message?: string; data?: { token?: string } }
    } catch {
      body = null
    }
    const token = body?.data?.token
    if (!res.ok || body?.code !== 200 || !token) {
      throw new Error(`登录失败：${body?.message || res.statusText || `HTTP ${res.status}`}`)
    }

    this.token = token
    this.stored = {
      baseUrl,
      username,
      tokenEnc: safeStorage.encryptString(token).toString('base64'),
    }
    this.persist()
    return this.status()
  }

  logout(): AuthStatus {
    this.token = null
    this.stored = {
      ...(this.stored.baseUrl ? { baseUrl: this.stored.baseUrl } : {}),
      ...(this.stored.username ? { username: this.stored.username } : {}),
    }
    this.persist()
    return this.status()
  }

  /** token 被后端拒绝时调用：清空凭证并通知上层（不自动重登） */
  expire(): void {
    const wasLoggedIn = !!this.token
    this.token = null
    this.stored = {
      ...(this.stored.baseUrl ? { baseUrl: this.stored.baseUrl } : {}),
      ...(this.stored.username ? { username: this.stored.username } : {}),
    }
    try {
      this.persist()
    } catch {
      // 持久化失败不阻断失效处理
    }
    if (wasLoggedIn) {
      try {
        this.onExpired?.()
      } catch {
        // 回调异常不向上抛
      }
    }
  }

  getToken(): string | null {
    return this.token
  }

  getCredentials(): { baseUrl: string; token: string } | null {
    if (!this.token || !this.stored.baseUrl) return null
    return { baseUrl: this.stored.baseUrl, token: this.token }
  }
}
