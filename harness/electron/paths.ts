import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'

export interface HarnessPaths {
  userData: string
  authFile: string
  byokFile: string
  agentDir: string
  modelsFile: string
  piAuthFile: string
  sessionsDir: string
  workspaceDir: string
  dbFile: string
}

export function getHarnessPaths(): HarnessPaths {
  const userData = app.getPath('userData')
  const agentDir = join(userData, 'agent')
  const sessionsDir = join(userData, 'sessions')
  const workspaceDir = join(userData, 'workspace')
  for (const dir of [agentDir, sessionsDir, workspaceDir]) {
    mkdirSync(dir, { recursive: true })
  }
  return {
    userData,
    authFile: join(userData, 'protask-auth.json'),
    byokFile: join(userData, 'byok.json'),
    agentDir,
    modelsFile: join(agentDir, 'models.json'),
    piAuthFile: join(agentDir, 'auth.json'),
    sessionsDir,
    workspaceDir,
    dbFile: join(userData, 'harness.db'),
  }
}
