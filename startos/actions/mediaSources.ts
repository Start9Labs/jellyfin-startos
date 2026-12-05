import { store } from '../fileModels/store.json'
import { sdk } from '../sdk'
import { i18n } from '../i18n'
import { hasMediaSources } from '../utils'

const { InputSpec, Value } = sdk

export const inputSpec = InputSpec.of({
  mediaSources: Value.multiselect({
    name: i18n('Media Sources'),
    description: i18n(
      "- NextExplorer: mounted at /mnt/nextexplorer, one folder per drive, such as /mnt/nextexplorer/Files\n- FileBrowser Quantum: mounted at /mnt/filebrowser\n- Nextcloud: each user's files are in /mnt/nextcloud/data/{username}/files",
    ),
    values: {
      nextexplorer: i18n('NextExplorer'),
      filebrowser: i18n('FileBrowser Quantum'),
      nextcloud: i18n('Nextcloud'),
    },
    default: ['nextexplorer'],
    minLength: null,
  }),
})

export const mediaSources = sdk.Action.withInput(
  // id
  'media-sources',

  // metadata
  async ({ effects }) => ({
    name: i18n('Select Media Sources'),
    description: i18n(
      'Choose which services Jellyfin reads media from. Each one is mounted read-only, and changing the selection restarts Jellyfin. Shared volumes are not chosen here: give Jellyfin access to one in StartOS and it appears under /mnt/volumes.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),

  // form input specification
  inputSpec,

  // optionally pre-fill the input form
  async ({ effects }) => ({
    mediaSources:
      (await store.read((s) => s.mediaSources).const(effects)) || [],
  }),

  // the execution function
  async ({ effects, input }) => {
    const grants = await sdk.getSharedVolumes(effects).once()
    if (!hasMediaSources(input.mediaSources, grants)) {
      throw new Error(
        i18n(
          'Select where Jellyfin media are stored, or give Jellyfin access to a shared volume',
        ),
      )
    }
    await store.merge(effects, { mediaSources: input.mediaSources })
  },
)
