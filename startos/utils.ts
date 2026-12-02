import { lstat } from 'fs/promises'
import { join } from 'path'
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
