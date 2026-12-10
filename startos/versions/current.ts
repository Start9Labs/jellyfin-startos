import { VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '12.4:8',
  releaseNotes: {
    en_US:
      'Jellyfin can read media from StartOS shared volumes. Give Jellyfin access to a volume in StartOS and it appears inside Jellyfin under /mnt/volumes, by name, ready to add as a library; no file manager is needed. If you rename a volume, your existing libraries keep working. Requires StartOS 0.4.3 or later. Backups no longer include Jellyfin’s transcode and image cache or its logs.',
    es_ES:
      'Jellyfin puede leer medios de los volúmenes compartidos de StartOS. Dale acceso a Jellyfin a un volumen en StartOS y aparecerá dentro de Jellyfin en /mnt/volumes, con su nombre, listo para añadirlo como biblioteca; no hace falta un gestor de archivos. Si cambias el nombre de un volumen, tus bibliotecas existentes siguen funcionando. Requiere StartOS 0.4.3 o posterior. Las copias de seguridad ya no incluyen la caché de transcodificación e imágenes de Jellyfin ni sus registros.',
    de_DE:
      'Jellyfin kann Medien von geteilten StartOS-Volumes lesen. Geben Sie Jellyfin in StartOS Zugriff auf ein Volume, dann erscheint es in Jellyfin unter /mnt/volumes mit seinem Namen und kann als Bibliothek hinzugefügt werden; ein Dateimanager ist nicht nötig. Wenn Sie ein Volume umbenennen, funktionieren Ihre vorhandenen Bibliotheken weiter. Erfordert StartOS 0.4.3 oder neuer. Backups enthalten den Transkodierungs- und Bild-Cache von Jellyfin und seine Protokolle nicht mehr.',
    pl_PL:
      'Jellyfin może odczytywać multimedia z woluminów współdzielonych StartOS. Przyznaj Jellyfin dostęp do woluminu w StartOS, a pojawi się on w Jellyfin w /mnt/volumes pod swoją nazwą, gotowy do dodania jako biblioteka; menedżer plików nie jest potrzebny. Jeśli zmienisz nazwę woluminu, istniejące biblioteki działają dalej. Wymaga StartOS 0.4.3 lub nowszego. Kopie zapasowe nie obejmują już pamięci podręcznej transkodowania i obrazów Jellyfin ani jego dzienników.',
    fr_FR:
      'Jellyfin peut lire les médias des volumes partagés de StartOS. Donnez à Jellyfin l’accès à un volume dans StartOS et il apparaît dans Jellyfin sous /mnt/volumes, sous son nom, prêt à être ajouté comme bibliothèque ; aucun gestionnaire de fichiers n’est nécessaire. Si vous renommez un volume, vos bibliothèques existantes continuent de fonctionner. Nécessite StartOS 0.4.3 ou ultérieur. Les sauvegardes n’incluent plus le cache de transcodage et d’images de Jellyfin ni ses journaux.',
  },
  migrations: {},
})
