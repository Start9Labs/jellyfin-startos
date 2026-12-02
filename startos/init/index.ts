import { sdk } from '../sdk'
import { dependencies } from '../dependencies'
import { setInterfaces } from '../interfaces'
import { versionGraph } from '../versions'
import { actions } from '../actions'
import { restoreInit } from '../backups'
import { initConfig } from './initConfig'
import { setupAdmin } from './setupAdmin'
import { shareApiKey } from './shareApiKey'
import { taskSelectMediaSources } from './taskSelectMediaSources'

export const init = sdk.setupInit(
  restoreInit,
  versionGraph,
  setInterfaces,
  actions,
  dependencies,
  initConfig,
  shareApiKey,
  setupAdmin,
  taskSelectMediaSources,
)

export const uninit = sdk.setupUninit(versionGraph)
