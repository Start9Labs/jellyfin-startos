import { utils } from '@start9labs/start-sdk'
import { readFile } from 'fs/promises'
import { resetPassword } from '../actions/resetPassword'
import { networkXml, networkXmlSubpath } from '../fileModels/network.xml'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import {
  adminUsername,
  assertNoSymlink,
  crossesSymlink,
  localUrl,
} from '../utils'

const systemXml = 'config/system.xml'

async function wizardCompleted() {
  await assertNoSymlink(sdk.volumes.config.path, systemXml)
  const xml = await readFile(
    sdk.volumes.config.subpath(systemXml),
    'utf-8',
  ).catch(() => '')
  return /<IsStartupWizardCompleted>\s*true\s*<\/IsStartupWizardCompleted>/.test(
    xml,
  )
}

const post = (path: string, body?: object) =>
  fetch(`${localUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })

async function completeWizard(password: string) {
  const deadline = Date.now() + 600_000
  let res: Response | null = null
  while (!res?.ok) {
    if (res?.status === 401 || res?.status === 403) return false
    if (Date.now() > deadline) throw new Error('Jellyfin did not start')
    await new Promise((r) => setTimeout(r, 2000))
    res = await fetch(`${localUrl}/Startup/User`).catch(() => null)
  }
  const user = await post('/Startup/User', {
    Name: adminUsername,
    Password: password,
  })
  // 403: the first user already has a password, so the wizard can close as is.
  if (!user.ok && user.status !== 403) {
    throw new Error(`Creating the administrator failed: ${user.status}`)
  }
  const complete = await post('/Startup/Complete')
  if (!complete.ok) {
    throw new Error(`Completing setup failed: ${complete.status}`)
  }
  return user.ok
}

export const setupAdmin = sdk.setupOnInit(async (effects, kind, progress) => {
  if (await wizardCompleted()) return
  if (await crossesSymlink(sdk.volumes.config.path, networkXmlSubpath)) return

  const phase = progress.addPhase(i18n('Creating the Jellyfin administrator'))
  phase.start()

  // Bound to loopback only, so nothing but this step reaches the open wizard.
  await networkXml.merge(effects, {
    NetworkConfiguration: { LocalNetworkAddresses: { string: ['127.0.0.1'] } },
  })
  const daemons = await sdk.Daemons.of(effects)
    .addDaemon('setup', {
      subcontainer: sdk.SubContainer.of(
        effects,
        { imageId: 'jellyfin' },
        sdk.Mounts.of()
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
          }),
        'jellyfin-setup',
      ),
      exec: { command: sdk.useEntrypoint() },
      ready: {
        display: null,
        fn: () => ({ result: 'success', message: null }),
      },
      requires: [],
    })
    .build()
  let created: boolean
  try {
    created = await completeWizard(
      utils.getDefaultString({ charset: 'a-z,A-Z,0-9', len: 32 }),
    )
  } finally {
    await daemons.term()
    await networkXml.merge(effects, {
      NetworkConfiguration: { LocalNetworkAddresses: '' },
    })
  }
  phase.complete()

  if (created) {
    await sdk.action.createOwnTask(effects, resetPassword, 'important', {
      reason: i18n('Set a password for the Jellyfin administrator'),
    })
  }
})
