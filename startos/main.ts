import { manifest as filebrowserManifest } from 'filebrowser-quantum-startos/startos/manifest'
import { manifest as nextcloudManifest } from 'nextcloud-startos/startos/manifest'
import { manifest as nextexplorerManifest } from 'nextexplorer-startos/startos/manifest'
import { existsSync } from 'fs'
import { rename } from 'fs/promises'
import {
  libraryNames,
  libraryOptionsSubpath,
  libraryOptionsXml,
  libraryPaths,
} from './fileModels/libraryOptions.xml'
import { networkXml, networkXmlSubpath } from './fileModels/network.xml'
import { store } from './fileModels/store.json'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  apiKeyName,
  assertNoSymlink,
  formerVolumeNames,
  hasMediaSources,
  jellyfinWorkingDirectory,
  librarySharedVolumeNames,
  sharedVolumePath,
  stdoutLines,
} from './utils'

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting Jellyfin!'))

  const configRoot = sdk.volumes.config.path
  await assertNoSymlink(configRoot, networkXmlSubpath)
  await networkXml.merge(effects, {})
  for (const library of await libraryNames()) {
    await assertNoSymlink(configRoot, libraryOptionsSubpath(library))
    await libraryOptionsXml(library).merge(effects, {})
  }

  // Past the library.db migration, a leftover migrations.xml crash-loops Jellyfin: jellyfin/jellyfin#15388
  await assertNoSymlink(configRoot, 'config/migrations.xml')
  const migrationsXml = sdk.volumes.config.subpath('config/migrations.xml')
  if (
    existsSync(migrationsXml) &&
    !existsSync(sdk.volumes.config.subpath('data/library.db'))
  ) {
    await rename(migrationsXml, `${migrationsXml}.backup`)
  }

  let mounts = sdk.Mounts.of()
    .mountVolume({
      volume: sdk.volumes.config,
      subpath: null,
      mountpoint: '/config',
      readonly: false,
    })
    .mountVolume({
      volume: sdk.volumes.cache,
      subpath: null,
      mountpoint: '/cache',
      readonly: false,
    })
    .mountVolume({
      volume: sdk.volumes.startos,
      subpath: 'config.json',
      mountpoint: '/jellyfin/jellyfin-web/config.json',
      readonly: true,
      type: 'file',
    })

  const stored = await store
    .read((s) => ({ mediaSources: s.mediaSources, apiKey: s.apiKey }))
    .const(effects)
  const mediaSources = stored?.mediaSources
  const apiKey = stored?.apiKey

  // Granting, revoking, renaming or changing a shared volume re-runs main.
  const granted = await sdk.getSharedVolumes(effects).const()

  if (!hasMediaSources(mediaSources, granted)) {
    throw new Error(i18n('No media sources'))
  }

  if (mediaSources?.includes('nextexplorer')) {
    mounts = mounts.mountDependency<typeof nextexplorerManifest>({
      dependencyId: 'nextexplorer',
      volumeId: 'data',
      subpath: null,
      mountpoint: '/mnt/nextexplorer',
      readonly: true,
    })
  }

  if (mediaSources?.includes('filebrowser')) {
    mounts = mounts.mountDependency<typeof filebrowserManifest>({
      dependencyId: 'filebrowser',
      volumeId: 'data',
      subpath: null,
      mountpoint: '/mnt/filebrowser',
      readonly: true,
    })
  }

  if (mediaSources?.includes('nextcloud')) {
    mounts = mounts.mountDependency<typeof nextcloudManifest>({
      dependencyId: 'nextcloud',
      volumeId: 'nextcloud',
      subpath: 'data',
      mountpoint: '/mnt/nextcloud/data',
      readonly: true,
    })
  }

  const subcontainer = sdk.SubContainer.of(
    effects,
    { imageId: 'jellyfin' },
    mounts,
    'jellyfin-sub',
  )

  const libraryMountNames = librarySharedVolumeNames(await libraryPaths())
  // Watching alias history would restart main after its own writes.
  const names = await store
    .read((s) => ({
      known: s.sharedVolumeNames,
      former: s.sharedVolumeFormerNames,
    }))
    .once()
  const formerNames = formerVolumeNames(
    granted,
    names?.known ?? {},
    names?.former ?? {},
    libraryMountNames,
  )
  const available: string[] = []
  const unavailable: string[] = []
  for (const { id, name, readonly } of granted) {
    const mounted: string[] = []
    for (const mountName of [name, ...(formerNames[id] ?? [])]) {
      const outcome = await subcontainer.tryMountSharedVolume({
        id,
        mountpoint: sharedVolumePath(mountName),
        readonly,
      })
      if (outcome.kind === 'mounted') mounted.push(mountName)
      else unavailable.push(mountName)
    }
    const [first, ...others] = mounted
    if (first) {
      available.push(others.length ? `${first} (${others.join(', ')})` : first)
    }
  }
  const knownNames = Object.fromEntries(granted.map((v) => [v.id, v.name]))
  if (
    JSON.stringify(knownNames) !== JSON.stringify(names?.known ?? {}) ||
    JSON.stringify(formerNames) !== JSON.stringify(names?.former ?? {})
  ) {
    await store.update(effects, (s) =>
      s
        ? {
            ...s,
            sharedVolumeNames: knownNames,
            sharedVolumeFormerNames: formerNames,
          }
        : null,
    )
  }

  // Jellyfin scans can delete playlist metadata from an unavailable library.
  const waitingForLibraryMounts = unavailable.some((name) =>
    libraryMountNames.has(name),
  )
  let startupComplete = false

  const daemons = sdk.Daemons.of(effects)
    .addHealthCheck('shared-volumes', () =>
      granted.length
        ? {
            ready: {
              display: i18n('Shared Volumes'),
              gracePeriod: 0,
              trigger: sdk.trigger.onceTrigger,
              fn: () =>
                unavailable.length
                  ? {
                      result: 'failure' as const,
                      message: i18n('Not available: ${names}', {
                        names: unavailable.join(', '),
                      }),
                    }
                  : {
                      result: 'success' as const,
                      message: i18n('Available under /mnt/volumes: ${names}', {
                        names: available.join(', '),
                      }),
                    },
            },
            requires: [],
          }
        : null,
    )
    .addDaemon('primary', {
      subcontainer,
      exec: {
        // The SDK calls fn on every respawn, so a restarted Jellyfin is not ready until it logs startup again.
        fn: async () => {
          startupComplete = false
          return {
            command: sdk.useEntrypoint(),
            cwd: jellyfinWorkingDirectory,
            onStdout: stdoutLines((line) => {
              if (line.includes('Main: Startup complete'))
                startupComplete = true
            }),
          }
        },
      },
      // Jellyfin binds before startup completes; readiness follows the startup log.
      ready: {
        gracePeriod: 42000,
        display: i18n('Server and Web UI'),
        fn: () =>
          startupComplete
            ? {
                result: 'success',
                message: i18n('Server and web UI are ready'),
              }
            : {
                result: 'failure',
                message: i18n('Server or web UI unreachable'),
              },
      },
      requires: waitingForLibraryMounts ? ['shared-volumes'] : [],
    })

  if (!apiKey) return daemons

  // Jellyfin accepts a key added while it runs.
  return daemons.addOneshot('register-api-key', {
    subcontainer,
    exec: {
      command: [
        'sqlite3',
        '-cmd',
        '.timeout 30000',
        '/config/data/jellyfin.db',
        `INSERT INTO ApiKeys (DateCreated, DateLastActivity, Name, AccessToken) SELECT strftime('%Y-%m-%d %H:%M:%f', 'now'), strftime('%Y-%m-%d %H:%M:%f', 'now'), '${apiKeyName}', '${apiKey}' WHERE NOT EXISTS (SELECT 1 FROM ApiKeys WHERE AccessToken = '${apiKey}')`,
      ],
    },
    requires: ['primary'],
  })
})
