import { utils } from '@start9labs/start-sdk'
import { store } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { adminUsername, localUrl } from '../utils'

const { InputSpec, Value } = sdk

async function api(path: string, init: RequestInit = {}) {
  const apiKey = await store.read((s) => s.apiKey).once()
  const res = await fetch(`${localUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `MediaBrowser Token="${apiKey}"`,
      'Content-Type': 'application/json',
    },
  }).catch(() => null)
  if (!res?.ok) {
    throw new Error(i18n('Jellyfin is not ready yet. Try again in a minute.'))
  }
  return res
}

async function users(): Promise<{ Name: string; Id: string }[]> {
  return (await api('/Users')).json()
}

export const inputSpec = InputSpec.of({
  username: Value.dynamicSelect(async () => {
    const names = (await users()).map((u) => u.Name)
    return {
      name: i18n('User'),
      description: i18n('The Jellyfin user whose password is replaced.'),
      default: names.includes(adminUsername) ? adminUsername : null,
      values: Object.fromEntries(names.map((n) => [n, n])),
    }
  }),
})

export const resetPassword = sdk.Action.withInput(
  'reset-password',
  async () => ({
    name: i18n('Reset Password'),
    description: i18n(
      'Generate a new random password for a Jellyfin user, such as the administrator created at install.',
    ),
    warning: i18n(
      "Replaces the user's current password and signs them out on every device.",
    ),
    allowedStatuses: 'only-running',
    group: null,
    visibility: 'enabled',
  }),
  inputSpec,
  async () => {},
  async ({ input }) => {
    const user = (await users()).find((u) => u.Name === input.username)
    if (!user) throw new Error(i18n('No such Jellyfin user'))
    const password = utils.getDefaultString({
      charset: 'a-z,A-Z,0-9',
      len: 32,
    })
    await api(`/Users/Password?userId=${user.Id}`, {
      method: 'POST',
      body: JSON.stringify({ NewPw: password }),
    })
    return {
      version: '1',
      title: i18n('Password Reset'),
      message: i18n('Sign in to Jellyfin with these credentials.'),
      result: {
        type: 'group',
        value: [
          {
            type: 'single',
            name: i18n('Username'),
            description: null,
            value: user.Name,
            masked: false,
            copyable: true,
            qr: false,
            launchable: false,
          },
          {
            type: 'single',
            name: i18n('Password'),
            description: null,
            value: password,
            masked: true,
            copyable: true,
            qr: false,
            launchable: false,
          },
        ],
      },
    }
  },
)
