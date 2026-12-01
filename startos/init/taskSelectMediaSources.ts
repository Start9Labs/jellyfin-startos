import { mediaSources } from '../actions/mediaSources'
import { store } from '../fileModels/store.json'
import { sdk } from '../sdk'
import { i18n } from '../i18n'

export const taskSelectMediaSources = sdk.setupOnInit(async (effects) => {
  // A granted shared volume is a place to read media from, so the task is only
  // for a Jellyfin that has neither.
  const volumes = await sdk.getSharedVolumes(effects).const()
  if (volumes.length) {
    await sdk.action.clearTask(effects, `${sdk.manifest.id}:${mediaSources.id}`)
  } else if (
    !(await store.read((s) => s.mediaSources).const(effects))?.length
  ) {
    await sdk.action.createOwnTask(effects, mediaSources, 'critical', {
      reason: i18n(
        'Select where Jellyfin media are stored, or give Jellyfin access to a shared volume',
      ),
    })
  }
})
