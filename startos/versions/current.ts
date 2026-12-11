import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '12.4:9',
  releaseNotes: {
    en_US:
      'On servers with a compatible GPU, hardware transcoding can be enabled in Jellyfin under Dashboard → Playback → Transcoding.',
    es_ES:
      'En servidores con una GPU compatible, puedes activar la transcodificación por hardware en el panel de Jellyfin, en Reproducción → Transcodificación.',
    de_DE:
      'Auf Servern mit einer kompatiblen GPU lässt sich die Hardware-Transkodierung in Jellyfin in der Verwaltung unter Wiedergabe → Transkodierung aktivieren.',
    pl_PL:
      'Na serwerach ze zgodnym GPU można włączyć transkodowanie sprzętowe w panelu Jellyfin w sekcji Odtwarzanie → Transkodowanie.',
    fr_FR:
      'Sur les serveurs équipés d’un GPU compatible, le transcodage matériel peut être activé dans Jellyfin, sous Lecture → Transcodage dans le tableau de bord.',
  },
  migrations: {},
})
