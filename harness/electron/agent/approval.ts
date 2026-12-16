/**
 * 写操作审批：Pi tool_call 钩子拦截所有非只读工具，经 IPC 请求 UI 确认。
 * 危险操作（删除类）被拒绝时 terminate=true，要求 Agent 立即停止。
 */

import { randomUUID } from 'node:crypto'
import type { InlineExtension } from '@earendil-works/pi-coding-agent'
import type {
  ApprovalOutcome,
  ApprovalRequest,
  ApprovalResponseInput,
  ApprovalRisk,
} from '../../shared/ipc.js'
import { getToolPolicy } from './tools.js'

export interface ApprovalBrokerHooks {
  sendRequest: (request: ApprovalRequest) => void
  onResolved?: (request: ApprovalRequest, outcome: ApprovalOutcome) => void
}

interface PendingApproval {
  request: ApprovalRequest
  resolve: (outcome: ApprovalOutcome) => void
}

export class ApprovalBroker {
  sessionId?: string
  private pending = new Map<string, PendingApproval>()

  constructor(private readonly hooks: ApprovalBrokerHooks) {}

  request(input: {
    toolCallId: string
    toolName: string
    title: string
    input: Record<string, unknown>
    risk: ApprovalRisk
  }): Promise<ApprovalOutcome> {
    const request: ApprovalRequest = {
      requestId: randomUUID(),
      ...(this.sessionId ? { sessionId: this.sessionId } : {}),
      ...input,
    }
    return new Promise<ApprovalOutcome>((resolve) => {
      this.pending.set(request.requestId, { request, resolve })
      try {
        this.hooks.sendRequest(request)
      } catch {
        this.pending.delete(request.requestId)
        const outcome: ApprovalOutcome = {
          approved: false,
          reason: '无法将审批请求发送到界面，已拒绝该操作',
          cancelled: true,
        }
        this.hooks.onResolved?.(request, outcome)
        resolve(outcome)
      }
    })
  }

  respond(input: ApprovalResponseInput): boolean {
    const entry = this.pending.get(input.requestId)
    if (!entry) return false
    this.pending.delete(input.requestId)
    const outcome: ApprovalOutcome = {
      approved: input.approved,
      ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
    }
    this.hooks.onResolved?.(entry.request, outcome)
    entry.resolve(outcome)
    return true
  }

  cancelAll(reason = '会话已中止或关闭，待审批操作已取消'): void {
    for (const entry of [...this.pending.values()]) {
      this.pending.delete(entry.request.requestId)
      const outcome: ApprovalOutcome = { approved: false, reason, cancelled: true }
      this.hooks.onResolved?.(entry.request, outcome)
      entry.resolve(outcome)
    }
  }

  get pendingCount(): number {
    return this.pending.size
  }
}

export function createApprovalExtension(broker: ApprovalBroker): InlineExtension {
  return (pi) => {
    pi.on('tool_call', async (event: any) => {
      const policy = getToolPolicy(event.toolName)
      if (policy.readOnly) return undefined

      const risk: ApprovalRisk = policy.destructive ? 'destructive' : 'write'
      const outcome = await broker.request({
        toolCallId: event.toolCallId,
        toolName: event.toolName,
        title: policy.label,
        input: (event.input ?? {}) as Record<string, unknown>,
        risk,
      })
      if (outcome.approved) return undefined

      return {
        block: true,
        reason: outcome.reason ?? '用户拒绝了该操作，请停止并说明原因。',
        ...(risk === 'destructive' ? { terminate: true } : {}),
      }
    })
  }
}
