# Jellyfin

## Documentation

- [Jellyfin documentation](https://jellyfin.org/docs/) — the upstream administrator and user guide covering libraries, clients, transcoding, and plugins.

## What you get on StartOS

- A **Web UI** interface that serves the Jellyfin web client and acts as the endpoint your Jellyfin mobile, TV, and desktop apps connect to.
- Access to media on any StartOS **shared volume** you give Jellyfin, such as an external drive or a volume your download and library services already use. Each appears inside Jellyfin at `/mnt/volumes/<volume name>`.
- Read-only access to media stored on **NextExplorer**, **FileBrowser Quantum** and/or **Nextcloud**, mounted at `/mnt/nextexplorer`, `/mnt/filebrowser` and `/mnt/nextcloud/data` (Nextcloud's user files only) inside Jellyfin. Jellyfin does not read arbitrary filesystem paths on StartOS — your media lives on a shared volume or in one of those services. NextExplorer is the recommended one.

## Getting set up

Jellyfin posts a critical **Select Media Sources** task after install. You can't start the service until it's done, or until you give Jellyfin a shared volume.

**With a shared volume:**

1. In StartOS, open **System → Shared Volumes** and create a volume, or pick one you already have.
2. Give Jellyfin access to it, either there or on this service's **Shared Volumes** tab. **Read** is enough to play your media. The task goes away.
3. Start Jellyfin, open the **Web UI** and complete the first-run wizard. In its library step, point each library at a folder under `/mnt/volumes/<volume name>`.

**With a file manager:**

1. Install **NextExplorer** (recommended), **FileBrowser Quantum** or **Nextcloud**, in any combination, and upload your media there.
2. Run the **Select Media Sources** task and tick the source(s) you uploaded media to. At least one must be selected.
3. Start Jellyfin and open the **Web UI** interface. Complete the upstream first-run wizard (create the admin user, set preferences).
4. In the wizard's library step, point each library at the read-only mount for the source you selected: `/mnt/nextexplorer/Files` (or another NextExplorer drive by name), `/mnt/filebrowser`, or `/mnt/nextcloud/data/<user>/files`.

## Using Jellyfin

### Web UI

The **Web UI** interface is the Jellyfin web client. After the first-run wizard it becomes your day-to-day server admin and playback surface — users, libraries, playback settings, transcoding, plugin management, and remote access all live there. Point your Jellyfin client apps at the same address.

### Actions

- **Select Media Sources** — change which of NextExplorer, FileBrowser Quantum and Nextcloud Jellyfin reads from. Changing sources updates Jellyfin's dependencies; if you remove a source, also remove or repoint any Jellyfin libraries that referenced its mount point.
- **Plugins** — toggle the bundled **Chromecast** (cast to a Chromecast from Chromium-based browsers) and **YouTube Trailers** (play trailers hosted on YouTube in an embedded player, which connects your browser to YouTube) plugins. Reload the web client for a change to take effect. All other plugins are managed inside the Jellyfin Web UI's plugin catalog.

### Connecting other services

Jellyfin creates an API key named **StartOS** and shares it with services on this server that integrate with Jellyfin, such as Unmanic, which uses it to rescan your libraries after it changes a file. It appears under **Dashboard → API Keys**. If you revoke it, Jellyfin restores it when it next starts.

## Limitations

- **No arbitrary media paths.** Jellyfin reads media from shared volumes granted to it, NextExplorer, FileBrowser Quantum and/or Nextcloud on StartOS — not from arbitrary host directories.
- **Read or read/write is your choice on a shared volume.** With **Read**, Jellyfin can only play what is there. With **Read/write**, a Jellyfin user you allow to delete media deletes the real files, for every service that uses the volume, and Jellyfin can save artwork beside your media if you turn that on.
- **Renaming a shared volume does not disturb your libraries.** Restart Jellyfin after renaming. Existing libraries keep working and keep showing the old name in their settings; the volume also appears under its new name for libraries you add later. Leave existing libraries as they are: pointing one at the new name makes Jellyfin add everything in it again, which breaks playlists and can lose watched status. Don't give the old name to a different volume while a library still uses it.
- **If a shared volume is offline** — an unplugged drive, a network share that is down — Jellyfin keeps running and the **Shared Volumes** health check names what is missing. Restart Jellyfin when it is back.
- **Media is read-only everywhere else.** Jellyfin cannot modify or delete files in `/mnt/nextexplorer`, `/mnt/filebrowser` or `/mnt/nextcloud/data`; manage your media in the source service. Subtitles you upload or download in Jellyfin are kept in Jellyfin's own data instead of beside the video, so StartOS turns off each library's **Save subtitles into media folders** option when Jellyfin starts. If you add a library or turn that option back on, restart Jellyfin before adding subtitles to it.
- **No hardware transcoding.** GPU acceleration is not available; transcoding is CPU-only.
