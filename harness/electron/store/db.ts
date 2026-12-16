/**
 * Harness 本地 SQLite 索引与审批审计（使用 Electron 内置 node:sqlite，避免原生模块重编译）。
 * 会话正文由 Pi SessionManager 以 JSONL 落盘，这里只存索引与审计记录。
 */

import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export interface SessionRecord {
  id: string
  filePath: string
  title: string
  modelProvider: string
  modelId: string
  createdAt: string
  updatedAt: string
}

export interface AuditRecordInput {
  sessionId?: string | null
  toolCallId: string
  toolName: string
  input: unknown
  risk: string
  decision: 'approved' | 'denied' | 'cancelled'
  reason?: string | null
}

export interface AuditRecord {
  id: number
  createdAt: string
  sessionId: string | null
  toolCallId: string
  toolName: string
  input: unknown
  risk: string
  decision: string
  reason: string | null
}

export class HarnessDb {
  private readonly db: DatabaseSync

  constructor(dbPath: string) {
    mkdirSync(dirname(dbPath), { recursive: true })
    this.db = new DatabaseSync(dbPath)
    this.db.exec('PRAGMA journal_mode = WAL')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        file_path TEXT NOT NULL,
        title TEXT NOT NULL,
        model_provider TEXT NOT NULL,
        model_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        session_id TEXT,
        tool_call_id TEXT NOT NULL,
        tool_name TEXT NOT NULL,
        input_json TEXT NOT NULL,
        risk TEXT NOT NULL,
        decision TEXT NOT NULL,
        reason TEXT
      );
    `)
  }

  upsertSession(record: SessionRecord): void {
    this.db
      .prepare(
        `INSERT INTO sessions (id, file_path, title, model_provider, model_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           file_path = excluded.file_path,
           title = excluded.title,
           model_provider = excluded.model_provider,
           model_id = excluded.model_id,
           updated_at = excluded.updated_at`,
      )
      .run(
        record.id,
        record.filePath,
        record.title,
        record.modelProvider,
        record.modelId,
        record.createdAt,
        record.updatedAt,
      )
  }

  recordAudit(record: AuditRecordInput): void {
    this.db
      .prepare(
        `INSERT INTO audit_log (created_at, session_id, tool_call_id, tool_name, input_json, risk, decision, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        new Date().toISOString(),
        record.sessionId ?? null,
        record.toolCallId,
        record.toolName,
        JSON.stringify(record.input ?? {}),
        record.risk,
        record.decision,
        record.reason ?? null,
      )
  }

  listSessions(limit = 50): SessionRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, file_path, title, model_provider, model_id, created_at, updated_at
         FROM sessions ORDER BY updated_at DESC LIMIT ?`,
      )
      .all(limit) as Array<Record<string, unknown>>
    return rows.map((r) => ({
      id: String(r.id),
      filePath: String(r.file_path ?? ''),
      title: String(r.title ?? ''),
      modelProvider: String(r.model_provider ?? ''),
      modelId: String(r.model_id ?? ''),
      createdAt: String(r.created_at ?? ''),
      updatedAt: String(r.updated_at ?? ''),
    }))
  }

  listAudit(limit = 100): AuditRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, created_at, session_id, tool_call_id, tool_name, input_json, risk, decision, reason
         FROM audit_log ORDER BY id DESC LIMIT ?`,
      )
      .all(limit) as Array<Record<string, unknown>>
    return rows.map((r) => {
      let input: unknown = {}
      try {
        input = JSON.parse(String(r.input_json ?? '{}'))
      } catch {
        input = {}
      }
      return {
        id: Number(r.id),
        createdAt: String(r.created_at ?? ''),
        sessionId: r.session_id == null ? null : String(r.session_id),
        toolCallId: String(r.tool_call_id ?? ''),
        toolName: String(r.tool_name ?? ''),
        input,
        risk: String(r.risk ?? ''),
        decision: String(r.decision ?? ''),
        reason: r.reason == null ? null : String(r.reason),
      }
    })
  }

  close(): void {
    this.db.close()
  }
}
