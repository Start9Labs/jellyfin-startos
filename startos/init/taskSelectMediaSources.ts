import { mediaSources } from '../actions/mediaSources'
import { store } from '../fileModels/store.json'
import { sdk } from '../sdk'
import { i18n } from '../i18n'
import { hasMediaSources } from '../utils'

export const taskSelectMediaSources = sdk.setupOnInit(async (effects) => {
  const volumes = await sdk.getSharedVolumes(effects).const()
  const sources = await store.read((s) => s.mediaSources).const(effects)
  if (hasMediaSources(sources, volumes)) {
    await sdk.action.clearTask(effects, `${sdk.manifest.id}:${mediaSources.id}`)
  } else {
    await sdk.action.createOwnTask(effects, mediaSources, 'critical', {
      reason: i18n(
        'Select where Jellyfin media are stored, or give Jellyfin access to a shared volume',
      ),
    })
  }
})
