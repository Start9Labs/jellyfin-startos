import { VersionInfo } from '@start9labs/start-sdk'
import { lstat, readFile, rm } from 'fs/promises'
import {
  configJson,
  legacyConfigJson,
  legacyConfigJsonSubpath,
} from '../fileModels/config.json'
import { sdk } from '../sdk'
import { assertNoSymlink } from '../utils'

export const v_12_4_7 = VersionInfo.of({
  version: '12.4:7',
  releaseNotes: {
    en_US:
      'New installs create the Jellyfin administrator account, named “admin”, automatically; the new Reset Password action sets its password, or that of any other Jellyfin user, and shows it. Jellyfin no longer counts connections over Tor or from other services on this server as local-network connections.',
    es_ES:
      'Las nuevas instalaciones crean automáticamente la cuenta de administrador de Jellyfin, llamada «admin»; la nueva acción Restablecer contraseña establece su contraseña, o la de cualquier otro usuario de Jellyfin, y la muestra. Jellyfin ya no considera conexiones de la red local las que llegan por Tor o desde otros servicios de este servidor.',
    de_DE:
      'Neuinstallationen legen das Jellyfin-Administratorkonto namens „admin“ automatisch an; die neue Aktion „Passwort zurücksetzen“ setzt sein Passwort oder das jedes anderen Jellyfin-Benutzers und zeigt es an. Jellyfin wertet Verbindungen über Tor oder von anderen Diensten auf diesem Server nicht mehr als Verbindungen aus dem lokalen Netzwerk.',
    pl_PL:
      'Nowe instalacje automatycznie tworzą konto administratora Jellyfin o nazwie „admin”; nowa akcja Resetuj hasło ustawia jego hasło lub hasło dowolnego innego użytkownika Jellyfin i je wyświetla. Jellyfin nie traktuje już połączeń przez Tor ani z innych usług na tym serwerze jako połączeń z sieci lokalnej.',
    fr_FR:
      'Les nouvelles installations créent automatiquement le compte administrateur de Jellyfin, nommé « admin » ; la nouvelle action Réinitialiser le mot de passe définit son mot de passe, ou celui de tout autre utilisateur de Jellyfin, et l’affiche. Jellyfin ne considère plus les connexions via Tor ou depuis d’autres services de ce serveur comme des connexions du réseau local.',
  },
  migrations: {
    up: async ({ effects }) => {
      if (await configJson.read().once()) return
      const legacy = sdk.volumes.config.subpath(legacyConfigJsonSubpath)
      const stat = await lstat(legacy).catch((e: NodeJS.ErrnoException) => {
        if (e.code === 'ENOENT') return null
        throw e
      })
      if (!stat?.isFile()) return
      const data = await readFile(legacy, 'utf-8').then((raw) => {
        try {
          return JSON.parse(raw)
        } catch {
          return null
        }
      })
      if (data && typeof data === 'object')
        await configJson.merge(effects, data)
      await rm(legacy)
    },
    down: async ({ effects }) => {
      const data = await configJson.read().once()
      if (!data) return
      await assertNoSymlink(sdk.volumes.config.path, legacyConfigJsonSubpath)
      await legacyConfigJson.write(effects, data)
      await rm(sdk.volumes.startos.subpath('config.json'))
    },
  },
})
