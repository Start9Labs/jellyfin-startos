<p align="center">
  <img src="icon.svg" alt="Jellyfin Logo" width="21%">
</p>

# Jellyfin on StartOS

> Everything not listed in this document should behave the same as upstream
> Jellyfin. If a feature, setting, or behavior is not mentioned here, the
> upstream documentation is accurate and fully applicable — see the
> Documentation section of `instructions.md` for links.

[Jellyfin](https://github.com/jellyfin/jellyfin) is a media server. This package does not store media of its own: it mounts a StartOS shared volume, or another service's files read-only, so the library lives wherever you already keep it.

- **Upstream repo:** <https://github.com/jellyfin/jellyfin>
- **Wrapper repo:** <https://github.com/Start9Labs/jellyfin-startos>

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

The image is upstream's with an updated system CA store, a replaced SQLite library, and the `sqlite3` command-line tool. One subcontainer runs the service.

| Property      | Value                                                             |
| ------------- | ----------------------------------------------------------------- |
| Image         | Built from `Dockerfile`, `FROM jellyfin/jellyfin`                 |
| Architectures | x86_64, aarch64                                                   |
| Entrypoint    | Upstream default                                                  |
| Subcontainer  | `jellyfin-sub` — the `primary` daemon, and the one to `attach` to |

The build upgrades Debian's `ca-certificates` package to pick up trust-store security updates, including distrust of the compromised eMudhra certificate chains.

The `sqlite3` tool registers the [shared API key](#shared-api-key) in Jellyfin's database.

The bundled SQLite native library is replaced with the one from an earlier upstream release. The current build uses SSE4.1 instructions and crashes with an illegal-instruction fault on CPUs that lack them — pre-2008 Intel, pre-Bulldozer AMD, the original Atom. The SQLite replacement is a workaround for an open upstream issue and is meant to be removed once that is fixed.

The package requests GPU device access from StartOS. On hosts with a compatible GPU and driver, Jellyfin can use the render device exposed under `/dev/dri` for transcoding. Jellyfin manages the acceleration method and codec settings in **Dashboard → Playback → Transcoding**.

## Volume and Data Layout

Five volumes are declared, four of which are in use — and none of them holds media.

| Volume    | Mount Point                    | Purpose                                              |
| --------- | ------------------------------ | ---------------------------------------------------- |
| `config`  | `/config`                      | Jellyfin's configuration, its database, and metadata |
| `cache`   | `/cache`                       | Transcoding and image cache                          |
| `startos` | `config.json` only, read-only  | `store.json` and the web client's `config.json`      |
| `public`  | — (read by dependent services) | `api-key`, the [shared API key](#shared-api-key)     |
| `main`    | — (unused)                     | Retained only for the migration path                 |

The web-client configuration is stored as `config.json` on the `startos` volume and bind-mounted read-only over Jellyfin's bundled `/jellyfin/jellyfin-web/config.json`. StartOS can update the backing file, but Jellyfin cannot overwrite it. Nothing else on the `startos` volume is mounted.

StartOS edits a file on the `config` volume (`network.xml`, `options.xml`, `migrations.xml`) only when no component of its path is a symbolic link; otherwise the service refuses to start.

A `config/migrations.xml` left behind on a dataset whose library database has already been migrated (no `data/library.db`) is renamed to `migrations.xml.backup` before each start. Jellyfin refuses to boot with one present, and the rename is what it does itself after a successful conversion.

Media arrives from another service as a read-only mount — `/mnt/nextexplorer`, `/mnt/filebrowser`, `/mnt/nextcloud/data` (Nextcloud's user files, not its configuration), or any combination — chosen in [Select Media Sources](#actions).

**Every shared volume granted to Jellyfin is mounted at `/mnt/volumes/<volume name>`**, read-only or writable as the grant says. Nothing is chosen in an action: the grant is the switch, and granting, changing, renaming or revoking one restarts the service. qBittorrent, Sonarr, Radarr, Lidarr and Bazarr mount the same volume at the same path.

**A renamed volume stays mounted under its old name too, for as long as a library points there.** Jellyfin derives every item's id from its path, so moving a library to the new path makes Jellyfin add everything again under new ids: playlists break, and anything it could not identify loses its watched state. Keeping the old path working avoids all of that. `store.json` remembers each volume's last name and its former names; on each start a former name is dropped once no library's `options.xml` or `.mblink` uses it, when its volume is revoked, or when a granted volume now has that name. The new name is mounted as well, so new libraries can use it.

## File Models

Five models: three of Jellyfin's own files, the package's state, and the shared API key.

| File                                         | Format | Modelled                  | Written by                                                                |
| -------------------------------------------- | ------ | ------------------------- | ------------------------------------------------------------------------- |
| `/config/config/network.xml`                 | XML    | Yes — `FileHelper.xml`    | Every start                                                               |
| `/config/root/default/<library>/options.xml` | XML    | Yes — `FileHelper.xml`    | Every start, for each existing library                                    |
| `startos/config.json`                        | JSON   | Yes — `FileHelper.json`   | Every init, and the Plugins action                                        |
| `store.json`                                 | JSON   | Yes — `FileHelper.json`   | The Select Media Sources action, API-key init, and shared-volume mounting |
| `public/api-key`                             | Text   | Yes — `FileHelper.string` | Every init, from `store.json`                                             |

### network.xml

Jellyfin reads this file at `/config/config/network.xml`.

**Enforced, on every start:**

- `KnownProxies` is pinned to the StartOS bridge address. Jellyfin sits behind a reverse proxy and needs to trust it to see the real client address; a hand edit is replaced at the next start.
- `LocalNetworkSubnets` always ends with `!10.0.3.0/24` and `!fd00:3::/64`, the StartOS container bridge. Any subnets you add are kept. With no positive entry Jellyfin treats the private ranges as the LAN, so real LAN clients stay local, while Tor visitors (whose address is the Tor service's bridge IP) and other services on the server count as remote. Jellyfin's remote-access settings therefore apply to them; turning **Allow remote connections** off also blocks dependent services such as Unmanic.

Nothing else in the file is modelled, so the rest of Jellyfin's network settings round-trip untouched.

### options.xml

Jellyfin keeps each library's settings in `/config/root/default/<library>/options.xml`.

**Enforced, on every start:** `SaveSubtitlesWithMedia` is set to `false`. With it on, Jellyfin saves an uploaded or downloaded subtitle only beside the video, and the read-only media mount turns that into an HTTP 500. With it off, subtitles go to Jellyfin's metadata under `/config/metadata`. A library added or switched back to "Save subtitles into media folders" while Jellyfin runs fails the same way until the next start.

`PathInfos` is read to retain mounts under names still used by libraries. Path text, including trailing whitespace, is preserved. Other settings round-trip untouched.

### config.json

The web client's configuration is stored at `config.json` on the `startos` volume and mounted read-only over `/jellyfin/jellyfin-web/config.json`. The Plugins action updates the backing file, and an open web client picks up the change when reloaded. `plugins` adds and removes only the two managed entries, leaving the rest of the list alone. Themes, menu links, and the server list are defaulted only if absent.

### store.json

`mediaSources`, which services are mounted in, and `apiKey`, the [shared API key](#shared-api-key). It lives on its own volume, away from Jellyfin's data. `mediaSources` drives both the mount set and the dependency set. `sharedVolumeNames` records the last name handled for each granted volume ID, even if the volume was unavailable. `sharedVolumeFormerNames` records the older names that existing libraries still reference.

## Dependencies

All three are optional. At least one must be selected unless a shared volume is granted. NextExplorer is the default.

| Dependency          | Kind     | Health checks | Mount                                              | Why                   |
| ------------------- | -------- | ------------- | -------------------------------------------------- | --------------------- |
| NextExplorer        | `exists` | none          | `/mnt/nextexplorer`, read-only                     | Where the media lives |
| FileBrowser Quantum | `exists` | none          | `/mnt/filebrowser`, read-only                      | Where the media lives |
| Nextcloud           | `exists` | none          | `data` subpath at `/mnt/nextcloud/data`, read-only | Where the media lives |

Only the volume is needed, so none of them has to be running for Jellyfin to start and read it. NextExplorer's volume root holds one directory per drive, so a library path there starts with the drive name — `/mnt/nextexplorer/Files/Movies` for the default drive.

The mounts are `readonly: true`, so Jellyfin cannot modify or delete anything in your library — it reads, transcodes into its own cache, and writes metadata to its own volume. A shared volume is the one exception: it is writable when you grant it read/write, which lets Jellyfin delete media and save artwork or metadata beside it if you turn those features on.

## Network Access and Interfaces

One interface, serving the web client and Jellyfin's API. Dependent services reach it on the bridge at host `main`, port 8096, exported from `startos/utils.ts` as `uiHostId` and `uiPort`.

| Interface | Id   | Type | Port | Description                |
| --------- | ---- | ---- | ---- | -------------------------- |
| Web UI    | `ui` | ui   | 8096 | The Jellyfin web interface |

The port is bound on the `main` MultiHost and is not masked.

### Shared API key

Init generates a 32-character hex key into `store.json` when there is none, and writes it to `api-key` on the `public` volume. Other packages mount that volume read-only and send the key to Jellyfin's API — Unmanic uses it to request a library rescan after it rewrites a file.

After each start, once Jellyfin is ready, the `register-api-key` oneshot inserts the key into the `ApiKeys` table of `/config/data/jellyfin.db`, named `StartOS`, unless a row with that token already exists. Jellyfin looks keys up on every request, so it is accepted without a restart. The key appears under **Dashboard → API Keys**; revoking it there lasts only until the next start.

## Installation and First-Run Flow

Install raises a `critical` task straight away: **Jellyfin will not start until a media source is selected or a shared volume is granted**, because there would be nothing for it to serve. `main` refuses to run with neither. Granting a volume clears the task without running it.

Init completes Jellyfin's first-run wizard itself whenever `config/system.xml` does not show `IsStartupWizardCompleted` true: it sets `LocalNetworkAddresses` to `127.0.0.1` in `network.xml`, runs Jellyfin in a temporary `jellyfin-setup` subcontainer, calls `GET /Startup/User`, `POST /Startup/User` (name `admin`, a random 32-character password that is not stored) and `POST /Startup/Complete` over loopback, stops it, and clears `LocalNetworkAddresses`. The wizard is never reachable from the network. Init refuses a symbolic link in the `config/system.xml` path rather than treating the wizard as complete. Upstream's defaults for server name, language and metadata country are kept. If the first user already had a password, it is left as is and the wizard is just closed. A server whose wizard was already completed is not touched.

When init created `admin`, it raises an `important` **Reset Password** task. Running it while Jellyfin is up gives the administrator a password. Then sign in and add libraries pointing at paths under `/mnt/volumes/<volume name>`, `/mnt/nextexplorer/<drive>`, `/mnt/filebrowser` or `/mnt/nextcloud/data/<user>/files` (Dashboard → Libraries).

## Actions

Three actions, all user-facing.

### Select Media Sources

Chooses which services are mounted in as media libraries. It may be left empty when a shared volume is granted; shared volumes are not listed here.

- **What it changes:** `mediaSources` in `store.json`, and through it the package's mount set and dependency set.
- **Cost:** seconds, then a restart — mounts can only change when the container is recreated.
- **Repeat safety:** safe to re-run; the form is pre-filled and replaces the selection wholesale.
- **What happens next:** the storage appears at a fixed path. Nothing becomes a library until you point one at a folder under it in Jellyfin's own settings.

### Reset Password

Sets a new random password for one Jellyfin user and shows it.

- **Input:** the user, picked from Jellyfin's user list (`admin` preselected when it exists).
- **What it changes:** calls `POST /Users/Password?userId=<id>` over loopback with the [shared API key](#shared-api-key), which Jellyfin treats as an administrator. Jellyfin revokes that user's sessions on every device.
- **Requires:** Jellyfin running, with the API key registered (seconds after start); otherwise it fails with "Jellyfin is not ready yet".
- **Repeat safety:** each run replaces the password again.

### Plugins

Toggles the two client plugins the package manages.

- **What it changes:** adds or removes those two entries in `config.json`'s plugin list, leaving every other entry untouched.
- **Cost:** seconds, then reload the web client; Jellyfin does not restart.
- **Repeat safety:** idempotent in both directions.

## Tasks

| Task                 | Severity    | Raised when                                   | Cleared when                                |
| -------------------- | ----------- | --------------------------------------------- | ------------------------------------------- |
| Select Media Sources | `critical`  | No selected source and no shared-volume grant | A source is selected or a volume is granted |
| Reset Password       | `important` | When init creates the `admin` account         | The action runs                             |

`critical` because a Jellyfin with no library mounted has nothing to do, and `main` will not start without one. It is cleared while any shared volume is granted, and raised again at the next init if the last grant is revoked with no source selected.

## Health Checks

The server-readiness check reads Jellyfin's own startup log rather than probing the port.

| Check                         | Method                                                           | Grace Period |
| ----------------------------- | ---------------------------------------------------------------- | ------------ |
| `primary` "Server and Web UI" | Watches the daemon's output for Jellyfin's startup-complete line | 42 seconds   |

Jellyfin binds its port well before it is ready to serve, so a port check would report healthy during a startup that can take most of a minute. Watching for the line it prints when it is genuinely up avoids that.

**Shared Volumes** exists only while a shared volume is granted. It checks once at startup: success lists the names mounted under `/mnt/volumes`, with former names in brackets, and failure lists mount names that could not be mounted. If a library points to one of those mounts, Jellyfin waits rather than scan the library and remove unavailable file-based playlists. An offline mount that no library points to does not block startup. Restart Jellyfin once the volume is back if StartOS has not restarted it automatically.

One consequence worth knowing: the check tracks that line **within the current run**, so it reports a failure until the line appears, not a "starting" state — the grace period is what keeps a normal boot from looking like a fault.

## Backups and Restore

Backups copy `startos` and `config` without a dump step, skipping `config/log/`. The backup keeps an empty `cache` directory for older package images.

- **Included:** Jellyfin's database with accounts, libraries, watch state and metadata; and the package state, including the media-source selection and shared API key.
- **Not included:** the contents of `cache` (transcodes and resized images), log history, the `public` volume (init rewrites it from `store.json`), or the media itself. Jellyfin rebuilds the cache and writes fresh logs. Back up dependency media with its source service and shared volumes separately in StartOS.
- **Restore:** reinstall selected source services or regrant the original shared volumes. A separately restored shared volume has a new ID; the old volume's former-name aliases are not transferred to it.

## Limitations and Differences

1. **Jellyfin stores no media of its own.** A media source must be selected or a shared volume granted, and the service will not start with neither.
2. **Media mounts are read-only, except a shared volume granted read/write.** Otherwise Jellyfin cannot rename, move, or delete anything in your library. Subtitles it saves are kept in its own metadata rather than beside the media, on a writable volume too.
3. **Changing the media source restarts the service**, because a container's mounts are fixed for its lifetime. So does granting, changing or revoking a shared volume.
4. **Only two plugins are managed here.** Anything else is installed and configured inside Jellyfin.
5. **A `StartOS` API key always exists** in Jellyfin, and a revoked one is restored at the next start.
6. **The bundled SQLite library is replaced** with an older upstream build, so the server runs on CPUs without SSE4.1. This is a temporary workaround for an upstream issue.
7. **No riscv64 build.** x86_64 and aarch64 only.
8. **Libraries keep a renamed volume's old path.** They go on working, and the library settings go on showing the old name. Pointing a library at the new path by hand makes Jellyfin add its items again as new.
9. **Reusing a renamed volume's old name for another volume takes the path away** from libraries still using it; they then see the other volume's files.
10. **A renamed shared volume is picked up at the next start.** If StartOS has not already restarted Jellyfin after a rename, restart it to mount the new name.
11. **Shared volumes need StartOS 0.4.3 or later**, which this package requires.

---

## Quick Reference for AI Consumers

```yaml
package_id: jellyfin
image: ./Dockerfile # FROM jellyfin/jellyfin, with CA updates, the SQLite native library swapped, and sqlite3 added
architectures:
  - x86_64
  - aarch64
subcontainers:
  - jellyfin-sub
volumes:
  config: /config
  cache: /cache
  startos: store.json; config.json mounted read-only
  public: api-key, read by dependents
  main: unused (retained for the migration)
shared_volumes: /mnt/volumes/<volume name> # every granted volume, read-only or writable as granted; former names stay mounted while a library uses them
file_models:
  - /config/config/network.xml
  - /config/root/default/<library>/options.xml # SaveSubtitlesWithMedia forced false
  - startos/config.json # mounted read-only at /jellyfin/jellyfin-web/config.json
  - store.json
  - public/api-key
startos_managed_env_vars: []
dependencies: # optional, kind "exists"; mounted read-only when selected
  - nextexplorer # /mnt/nextexplorer, the default
  - filebrowser # /mnt/filebrowser
  - nextcloud # data subpath at /mnt/nextcloud/data
interfaces:
  ui: { type: ui, port: 8096, host_id: main }
shared_with_dependents:
  - public/api-key # registered as the "StartOS" key by the register-api-key oneshot
actions:
  - media-sources
  - plugins
  - reset-password # only while running
tasks:
  - { action: media-sources, severity: critical }
  - { action: reset-password, severity: important } # when init created admin
health_checks:
  - primary # displayed "Server and Web UI"; reads the startup log, not the port
  - shared-volumes # displayed "Shared Volumes"; only while a shared volume is granted
```
