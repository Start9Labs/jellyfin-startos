import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

const shape = z.looseObject({
  apiKey: z
    .string()
    .regex(/^[0-9a-f]{32}$/)
    .optional()
    .catch(undefined),
  mediaSources: z
    .array(z.enum(['nextexplorer', 'filebrowser', 'nextcloud']))
    .catch([]),
  // Last reconciled name per grant, even when its source is offline.
  sharedVolumeNames: z.record(z.string(), z.string()).catch({}),
  // Former names still referenced by libraries. Replace both maps whole.
  sharedVolumeFormerNames: z.record(z.string(), z.array(z.string())).catch({}),
})

export const store = FileHelper.json(
  {
    base: sdk.volumes.startos,
    subpath: '/store.json',
  },
  shape,
)

export type StoreType = z.infer<typeof shape>
