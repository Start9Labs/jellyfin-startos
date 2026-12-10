import { sdk } from './sdk'

export const { createBackup, restoreInit } = sdk.setupBackups(async () =>
  sdk.Backups.ofVolumes('startos')
    // An older s9pk on the target still needs volumes/cache/ to restore.
    .addVolume('cache', {
      backupOptions: { delete: true, exclude: ['/*'] },
    })
    .addVolume('config', {
      backupOptions: { delete: true, exclude: ['/log/'] },
    }),
)
