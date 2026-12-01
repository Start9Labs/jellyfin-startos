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
  // Shared volume id to the name it was last mounted under, which is how a
  // rename is told from a new grant. Replaced whole, never merged.
  sharedVolumeNames: z.record(z.string(), z.string()).catch({}),
  // Shared volume id to the names it used to have and a library still points
  // at. Each is mounted beside the current name. Replaced whole, never merged.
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
