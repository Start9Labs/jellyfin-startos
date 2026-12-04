import type { T } from '@start9labs/start-sdk'
import { lstat } from 'fs/promises'
import { join, posix } from 'path'
import { StringDecoder } from 'string_decoder'
export const uiPort = 8096
export const uiHostId = 'main'
export const apiKeyName = 'StartOS'
export const adminUsername = 'admin'
export const localUrl = `http://127.0.0.1:${uiPort}`

// The config volume is writable by Jellyfin, so a path into it must not cross a symlink before the host side touches it.
export async function crossesSymlink(root: string, subpath: string) {
  let path = root
  for (const part of subpath.split('/').filter(Boolean)) {
    path = join(path, part)
    const stat = await lstat(path).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return null
      throw e
    })
    if (!stat) return false
    if (stat.isSymbolicLink()) return true
  }
  return false
}

export async function assertNoSymlink(root: string, subpath: string) {
  if (await crossesSymlink(root, subpath)) {
    throw new Error(`Refusing to follow a symbolic link at ${subpath}`)
  }
}

// Granted storage satisfies setup even while its source is offline.
export function hasMediaSources(
  sources: readonly string[] | null | undefined,
  grants: readonly T.GrantedSharedVolume[],
): boolean {
  return Boolean(sources?.length || grants.length)
}

// Where a shared volume appears inside Jellyfin. The path carries the volume's
// name, so renaming a volume in StartOS moves it.
export const sharedVolumePath = (name: string) => `/mnt/volumes/${name}`
export type SharedVolume = {
  id: string
  name: string
  mounted: boolean
  // Names the volume used to have that are still mounted for existing libraries.
  formerNames: string[]
}

/**
 * The former names each granted volume keeps mounted. Jellyfin identifies every
 * item by its path, so a library cannot be moved to a renamed volume's new path
 * without Jellyfin adding everything again under new ids: playlists break, and
 * what it could not identify loses its watched state. The old path is kept
 * working instead, for as long as a library points at it.
 *
 * A former name is dropped once no library uses it, when its volume is revoked,
 * or when a granted volume now has that name, which then owns the path.
 */
export function formerVolumeNames(
  grants: { id: string; name: string }[],
  known: Record<string, string>,
  former: Record<string, string[]>,
  libraryPaths: string[],
): Record<string, string[]> {
  const current = new Set(grants.map((v) => v.name))
  // Jellyfin stores paths before POSIX normalization.
  const resolvedLibraryPaths = libraryPaths.map(posix.normalize)
  const used = (name: string) => {
    const mountpoint = sharedVolumePath(name)
    return resolvedLibraryPaths.some(
      (path) => path === mountpoint || path.startsWith(`${mountpoint}/`),
    )
  }
  return Object.fromEntries(
    grants
      .map(({ id, name }) => {
        const names = new Set(former[id] ?? [])
        if (known[id] && known[id] !== name) names.add(known[id])
        return [id, [...names].filter((n) => !current.has(n) && used(n))]
      })
      .filter(([, names]) => names.length),
  )
}

const ANSI_SGR = /\x1b\[[0-9;]*m/g
const MAX_PARTIAL_LINE = 64 * 1024

// A pipe chunk can end mid-line or mid-codepoint, so matches run on whole lines; make one per spawn.
export function stdoutLines(onLine: (line: string) => void) {
  const decoder = new StringDecoder('utf8')
  let partial = ''
  return (chunk: Buffer | string) => {
    process.stdout.write(chunk)
    const text = typeof chunk === 'string' ? chunk : decoder.write(chunk)
    const lines = (partial + text).split('\n')
    partial = lines.pop() ?? ''
    if (partial.length > MAX_PARTIAL_LINE) partial = ''
    for (const line of lines)
      onLine(line.replace(/\r$/, '').replace(ANSI_SGR, ''))
  }
}
