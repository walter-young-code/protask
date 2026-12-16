/**
 * ProTask REST API 客户端。
 * 负责登录取 token、自动重登重试、统一解包 Result<T> 响应；
 * 另提供 multipart 文件上传与鉴权二进制下载，供附件工具使用。
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

export interface ApiResult<T> {
  code: number
  message: string
  data: T
}

/** 附件下载落盘结果 */
export interface DownloadResult {
  /** 本地文件绝对路径 */
  path: string
  /** 实际写入字节数 */
  size: number
  /** 后端返回的 Content-Type（可能为空） */
  contentType: string | null
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: number,
    message: string,
  ) {
    super(message)
  }
}

/** 凭证失效（HTTP 401 或业务 code=401）：Harness 据此清除 token 并提示重新登录 */
export class AuthExpiredError extends ApiError {
  constructor(status = 401, code = 401, message = '登录已失效，请重新登录 ProTask') {
    super(status, code, message)
  }
}

/** token 模式鉴权配置：token 由外部（Electron safeStorage）提供，失效时回调通知 */
export interface TokenAuthOptions {
  token: string | (() => string | null | undefined)
  onAuthExpired?: () => void
}

/** 项目卡片属性模板中的单个选项 */
export interface PropertyOption {
  id: string
  value: string
  color?: string
}

/** 项目卡片属性模板中的单个属性定义 */
export interface CardPropertyDef {
  id: string
  name: string
  type: 'text' | 'select' | 'multiSelect' | 'date' | 'number' | 'checkbox' | 'member'
  options?: PropertyOption[]
}

export interface ProjectMemberVO {
  userId: number
  username?: string
  nickname?: string
  fullName?: string
  role?: string
}

export class ProTaskClient {
  private token: string | null = null
  private loginPromise: Promise<void> | null = null
  private tokenMode = false
  private username = ''
  private password = ''
  private tokenSource?: string | (() => string | null | undefined)
  private onAuthExpired?: () => void

  /** 密码模式（stdio MCP 服务沿用）：内部登录、失效自动重登一次 */
  constructor(baseUrl: string, username: string, password: string)
  /** token 模式（Harness）：不保存密码，失效抛 AuthExpiredError 并回调 */
  constructor(baseUrl: string, auth: TokenAuthOptions)
  constructor(
    private readonly baseUrl: string,
    auth: string | TokenAuthOptions,
    password?: string,
  ) {
    if (typeof auth === 'string') {
      this.username = auth
      this.password = password ?? ''
    } else {
      this.tokenMode = true
      this.tokenSource = auth.token
      this.onAuthExpired = auth.onAuthExpired
    }
  }

  private async login(): Promise<void> {
    // 并发调用时共享同一次登录，避免重复登录触发限流
    if (!this.loginPromise) {
      this.loginPromise = (async () => {
        const res = await fetch(`${this.baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept-Language': 'zh-CN' },
          body: JSON.stringify({ username: this.username, password: this.password }),
        })
        const body = (await res.json()) as ApiResult<{ token: string }>
        if (!res.ok || body.code !== 200 || !body.data?.token) {
          throw new ApiError(res.status, body.code, `登录失败: ${body.message || res.statusText}`)
        }
        this.token = body.data.token
      })().finally(() => {
        this.loginPromise = null
      })
    }
    return this.loginPromise
  }

  /** 凭证失效：清空 token、通知外部并抛出 AuthExpiredError */
  private expire(message: string): never {
    this.token = null
    try {
      this.onAuthExpired?.()
    } catch {
      // 外部回调异常不应掩盖凭证失效本身
    }
    throw new AuthExpiredError(401, 401, message)
  }

  private resolveToken(): string | null {
    if (!this.tokenMode) return this.token
    const token = typeof this.tokenSource === 'function' ? this.tokenSource() : this.tokenSource
    return token || null
  }

  /**
   * 统一鉴权请求：注入语言与 token；密码模式尚未登录时先登录。
   * 401 重登重试由 withRelogin 统一处理。
   */
  private async fetchWithAuth(path: string, init: RequestInit = {}): Promise<Response> {
    let token: string | null
    if (this.tokenMode) {
      token = this.resolveToken()
      if (!token) this.expire('未登录或登录已失效，请重新登录 ProTask')
    } else {
      if (!this.token) await this.login()
      token = this.token
      if (!token) throw new ApiError(401, 401, '登录失败：未获取到 token')
    }
    const headers = new Headers(init.headers)
    headers.set('Accept-Language', 'zh-CN')
    headers.set('Authorization', `Bearer ${token}`)
    return fetch(`${this.baseUrl}${path}`, { ...init, headers })
  }

  /**
   * 带失效处理的请求：read 负责解析响应并标记凭证是否失效。
   * - token 模式：失效即清 token、回调并抛 AuthExpiredError，不做密码重登；
   * - 密码模式：清 token 重新登录后重发一次（只重试一次，避免错误凭证无限循环）。
   * JSON、multipart、二进制下载共用这一条链路。
   */
  private async withRelogin<T>(
    path: string,
    init: RequestInit,
    read: (res: Response) => Promise<{ value: T; authFailed: boolean }>,
  ): Promise<T> {
    let res = await this.fetchWithAuth(path, init)
    let outcome = await read(res)
    if (outcome.authFailed) {
      if (this.tokenMode) {
        this.expire('登录已失效，请重新登录 ProTask')
      }
      this.token = null
      await this.login()
      res = await this.fetchWithAuth(path, init)
      outcome = await read(res)
      if (outcome.authFailed) {
        this.expire('重新登录后凭证仍被拒绝，请检查账号状态或密码')
      }
    }
    return outcome.value
  }

  /**
   * 凭证失效判定：HTTP 401，或业务 code=401。
   * 后端 GlobalExceptionHandler 把未登录/凭证失效包成 HTTP 200 + code=401
   * （如用户改密后旧 token 因 pwdVersion 不匹配被 DisabledUserInterceptor 拒绝），两种都要识别。
   */
  private static isUnauthorized(res: Response, code: number | undefined): boolean {
    return res.status === 401 || code === 401
  }

  /** 解析 JSON 响应体；非 JSON（网关错误页等）返回 null */
  private static async parseJson(res: Response): Promise<Partial<ApiResult<unknown>> | null> {
    try {
      return (await res.json()) as Partial<ApiResult<unknown>>
    } catch {
      return null
    }
  }

  /** 由响应与已解析的错误体构造 ApiError；非 JSON 错误体退化为状态码文本 */
  private static toApiError(res: Response, body: Partial<ApiResult<unknown>> | null): ApiError {
    const code = typeof body?.code === 'number' ? body.code : res.status
    const message = body?.message || res.statusText || `HTTP ${res.status}`
    return new ApiError(res.status, code, message)
  }

  /**
   * 解析 Result<T> 信封：成功返回 data；凭证失效标记 authFailed 交给 withRelogin 重登；
   * 其余错误抛 ApiError（兼容业务 Result 与网关默认 JSON）。
   */
  private static async readEnvelope<T>(res: Response): Promise<{ value: T; authFailed: boolean }> {
    const body = await ProTaskClient.parseJson(res)
    if (res.ok && body?.code === 200) return { value: body.data as T, authFailed: false }
    if (ProTaskClient.isUnauthorized(res, body?.code)) return { value: undefined as T, authFailed: true }
    throw ProTaskClient.toApiError(res, body)
  }

  /** 通用 JSON 请求：凭证失效时自动重新登录并重试一次 */
  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    return this.withRelogin<T>(
      path,
      {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      (res) => ProTaskClient.readEnvelope<T>(res),
    )
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path)
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, body)
  }

  put<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('PUT', path, body)
  }

  patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body)
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', path)
  }

  /**
   * 上传本地文件（multipart/form-data）。
   *
   * 注意：绝不手动设置 Content-Type —— boundary 由 fetch 依据 FormData 生成，
   * 手写头会丢失 boundary，导致后端 MultipartFile 解析失败。
   */
  async uploadFile<T>(path: string, filePath: string, filename?: string): Promise<T> {
    const data = await readFile(filePath)
    const originalName = filename || basename(filePath)
    const form = new FormData()
    form.append('file', new Blob([data], { type: guessContentType(originalName) }), originalName)

    return this.withRelogin<T>(path, { method: 'POST', body: form }, (res) =>
      ProTaskClient.readEnvelope<T>(res),
    )
  }

  /**
   * 下载鉴权附件并写入本地文件（自动创建父目录，同名文件覆盖）。
   * 二进制不进入 MCP 文本通道，只返回落盘路径与元信息。
   */
  async downloadToFile(path: string, destPath: string): Promise<DownloadResult> {
    const res = await this.withRelogin(
      path,
      {},
      async (res) => {
        // 成功且为文件流（附件白名单不含 json，正常下载不会是 JSON）
        if (res.ok && !(res.headers.get('content-type') ?? '').includes('application/json')) {
          return { value: res, authFailed: false }
        }
        // 其余情况按 Result 信封解析：识别 code=401，或抛出带文案的 ApiError
        const body = await ProTaskClient.parseJson(res)
        if (ProTaskClient.isUnauthorized(res, body?.code)) return { value: res, authFailed: true }
        throw ProTaskClient.toApiError(res, body)
      },
    )

    const content = Buffer.from(await res.arrayBuffer())
    await mkdir(dirname(destPath), { recursive: true })
    await writeFile(destPath, content)
    return {
      path: destPath,
      size: content.byteLength,
      contentType: res.headers.get('content-type'),
    }
  }

  /** 解析项目的 cardProperties JSON 字符串为属性模板数组 */
  static parseCardProperties(raw: unknown): CardPropertyDef[] {
    if (!raw) return []
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
      return Array.isArray(parsed) ? (parsed as CardPropertyDef[]) : []
    } catch {
      return []
    }
  }
}

/** 扩展名到 MIME 的映射（与后端附件白名单一致，供上传时标注 Blob 类型） */
const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
}

/** 按扩展名推断 MIME；未知类型退化为二进制流 */
export function guessContentType(filename: string): string {
  const dot = filename.lastIndexOf('.')
  const ext = dot < 0 ? '' : filename.slice(dot + 1).toLowerCase()
  return MIME_BY_EXTENSION[ext] ?? 'application/octet-stream'
}
