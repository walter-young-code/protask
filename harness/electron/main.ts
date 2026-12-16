import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, ipcMain } from 'electron'
import {
  IPC,
  type AppInfo,
  type ByokSaveInput,
  type LoginInput,
  type SendInput,
  type ApprovalResponseInput,
  type WindowState,
  type ZoomAction,
} from '../shared/ipc.js'
import { AgentController } from './agent/session.js'
import { toolPolicies } from './agent/tools.js'
import { AuthManager } from './auth/protask.js'
import { ByokManager } from './models/byok.js'
import { getHarnessPaths } from './paths.js'
import { HarnessDb } from './store/db.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

const PI_VERSION = '1.10.0'

// 仅开发调试：允许外部通过 CDP 端口检查窗口（不改变正常启动行为）
const remoteDebugPort = process.env.HARNESS_REMOTE_DEBUG_PORT?.trim()
if (remoteDebugPort && /^\d+$/.test(remoteDebugPort)) {
  app.commandLine.appendSwitch('remote-debugging-port', remoteDebugPort)
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) {
  app.quit()
}

let mainWindow: BrowserWindow | null = null
let db: HarnessDb | null = null
let controller: AgentController | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 880,
    minHeight: 620,
    frame: false,
    backgroundColor: '#ffffff',
    title: 'ProTask Harness',
    icon: join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  const pushState = (): void => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC.windowStateChanged, windowState())
    }
  }
  mainWindow.on('maximize', pushState)
  mainWindow.on('unmaximize', pushState)
  mainWindow.on('enter-full-screen', pushState)
  mainWindow.on('leave-full-screen', pushState)

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && devUrl) {
    void mainWindow.loadURL(devUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function windowState(): WindowState {
  return {
    maximized: mainWindow?.isMaximized() ?? false,
    fullscreen: mainWindow?.isFullScreen() ?? false,
    zoom: mainWindow?.webContents.getZoomLevel() ?? 0,
  }
}

function applyZoom(action: ZoomAction): WindowState {
  const contents = mainWindow?.webContents
  if (contents) {
    const current = contents.getZoomLevel()
    const next =
      action === 'reset' ? 0 : Math.min(3, Math.max(-2, current + (action === 'in' ? 0.5 : -0.5)))
    contents.setZoomLevel(next)
  }
  return windowState()
}

function registerIpc(ctx: {
  auth: AuthManager
  byok: ByokManager
  agent: AgentController
  db: HarnessDb
  paths: ReturnType<typeof getHarnessPaths>
}): void {
  ipcMain.handle(IPC.authStatus, () => ctx.auth.status())
  ipcMain.handle(IPC.authLogin, async (_event, input: LoginInput) => {
    const status = await ctx.auth.login(input)
    ctx.agent.invalidate()
    return status
  })
  ipcMain.handle(IPC.authLogout, () => {
    const status = ctx.auth.logout()
    ctx.agent.invalidate()
    return status
  })

  ipcMain.handle(IPC.modelsStatus, () => ctx.byok.status())
  ipcMain.handle(IPC.modelsSave, (_event, input: ByokSaveInput) => {
    const status = ctx.byok.save(input)
    ctx.agent.invalidate()
    return status
  })
  ipcMain.handle(IPC.modelsClearKey, () => {
    const status = ctx.byok.clearKey()
    ctx.agent.invalidate()
    return status
  })
  ipcMain.handle(IPC.modelsCheck, () => ctx.byok.checkConnection())

  ipcMain.handle(IPC.agentStatus, () => ctx.agent.status())
  ipcMain.handle(IPC.agentTools, () => Array.from(toolPolicies.values()))
  ipcMain.handle(IPC.agentReset, () => ctx.agent.reset())
  ipcMain.handle(IPC.agentPrompt, (_event, input: SendInput) => ctx.agent.prompt(input))
  ipcMain.handle(IPC.agentAbort, () => ctx.agent.abort())
  ipcMain.handle(IPC.agentApprovalRespond, (_event, input: ApprovalResponseInput) =>
    ctx.agent.respondApproval(input),
  )

  ipcMain.handle(IPC.recordsAudit, (_event, limit?: number) => ctx.db.listAudit(limit ?? 100))
  ipcMain.handle(IPC.recordsSessions, (_event, limit?: number) => ctx.db.listSessions(limit ?? 50))

  ipcMain.handle(IPC.windowMinimize, () => mainWindow?.minimize())
  ipcMain.handle(IPC.windowToggleMaximize, () => {
    if (!mainWindow) return windowState()
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
    return windowState()
  })
  ipcMain.handle(IPC.windowClose, () => mainWindow?.close())
  ipcMain.handle(IPC.windowZoom, (_event, action: ZoomAction) => applyZoom(action))
  ipcMain.handle(IPC.windowState, () => windowState())

  ipcMain.handle(
    IPC.appInfo,
    (): AppInfo => ({
      version: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      platform: `${process.platform} ${process.arch}`,
      piVersion: PI_VERSION,
      userData: ctx.paths.userData,
      sessionsDir: ctx.paths.sessionsDir,
      dbFile: ctx.paths.dbFile,
    }),
  )
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return

  const paths = getHarnessPaths()
  const store = new HarnessDb(paths.dbFile)
  db = store

  const sendToRenderer = (channel: string, payload: unknown): void => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(channel, payload)
    }
  }

  const auth = new AuthManager(paths.authFile, () => {
    controller?.invalidate()
    sendToRenderer(IPC.authExpired, null)
  })
  const byok = new ByokManager({
    byokFile: paths.byokFile,
    agentDir: paths.agentDir,
    modelsFile: paths.modelsFile,
    piAuthFile: paths.piAuthFile,
  })
  const agent = new AgentController({
    auth,
    byok,
    store,
    paths,
    emitEvent: (event) => sendToRenderer(IPC.agentEvent, event),
    emitApprovalRequest: (request) => sendToRenderer(IPC.agentApprovalRequest, request),
  })
  controller = agent

  registerIpc({ auth, byok, agent, db: store, paths })
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  try {
    controller?.dispose()
  } finally {
    controller = null
  }
  try {
    db?.close()
  } catch {
    // 忽略关闭异常
  }
  db = null
})
