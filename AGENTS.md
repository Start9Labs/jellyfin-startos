# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

## This repo

- **Don't rewrite library paths when a shared volume is renamed.** Jellyfin derives item ids from paths, so a rewritten path re-adds every item; `formerVolumeNames` keeps the old path mounted instead. Never change `sharedVolumePath`: the download and library packages mount each volume at the same path.
- **Adding a media source means editing four places in step:** the enum in `startos/fileModels/store.json.ts`, the multiselect values and description in `startos/actions/mediaSources.ts`, the mount branch in `startos/main.ts`, and a `sdk.Dependency.optional` entry in `startos/dependencies.ts`.
- **Don't reuse the `main` volume or drop it from the manifest**; the 0.3.5.1 migration reads from it.
