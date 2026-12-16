import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC,
  type ApprovalRequest,
  type HarnessApi,
  type HarnessEvent,
  type WindowState,
} from '../shared/ipc.js'

function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: HarnessApi = {
  auth: {
    status: () => ipcRenderer.invoke(IPC.authStatus),
    login: (input) => ipcRenderer.invoke(IPC.authLogin, input),
    logout: () => ipcRenderer.invoke(IPC.authLogout),
    onExpired: (callback) => subscribe(IPC.authExpired, () => callback()),
  },
  models: {
    status: () => ipcRenderer.invoke(IPC.modelsStatus),
    save: (input) => ipcRenderer.invoke(IPC.modelsSave, input),
    clearKey: () => ipcRenderer.invoke(IPC.modelsClearKey),
    check: () => ipcRenderer.invoke(IPC.modelsCheck),
  },
  agent: {
    status: () => ipcRenderer.invoke(IPC.agentStatus),
    tools: () => ipcRenderer.invoke(IPC.agentTools),
    reset: () => ipcRenderer.invoke(IPC.agentReset),
    prompt: (input) => ipcRenderer.invoke(IPC.agentPrompt, input),
    abort: () => ipcRenderer.invoke(IPC.agentAbort),
    respondApproval: (input) => ipcRenderer.invoke(IPC.agentApprovalRespond, input),
    onEvent: (callback) => subscribe<HarnessEvent>(IPC.agentEvent, callback),
    onApprovalRequest: (callback) =>
      subscribe<ApprovalRequest>(IPC.agentApprovalRequest, callback),
  },
  records: {
    audit: (limit) => ipcRenderer.invoke(IPC.recordsAudit, limit),
    sessions: (limit) => ipcRenderer.invoke(IPC.recordsSessions, limit),
  },
  window: {
    minimize: () => ipcRenderer.invoke(IPC.windowMinimize),
    toggleMaximize: () => ipcRenderer.invoke(IPC.windowToggleMaximize),
    close: () => ipcRenderer.invoke(IPC.windowClose),
    zoom: (action) => ipcRenderer.invoke(IPC.windowZoom, action),
    state: () => ipcRenderer.invoke(IPC.windowState),
    onState: (callback) => subscribe<WindowState>(IPC.windowStateChanged, callback),
  },
  app: {
    info: () => ipcRenderer.invoke(IPC.appInfo),
  },
}

contextBridge.exposeInMainWorld('harness', api)
