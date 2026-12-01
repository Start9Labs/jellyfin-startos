import { FileHelper, z } from '@start9labs/start-sdk'
import { readdir, readFile } from 'fs/promises'
import { sdk } from '../sdk'

const librariesDir = 'root/default'

// The media mounts are read-only, and Jellyfin saves subtitles only beside the media while this is true.
const libraryOptionsSchema = z.looseObject({
  SaveSubtitlesWithMedia: z.literal('false').catch('false'),
})

const shape = z.looseObject({
  LibraryOptions: libraryOptionsSchema.catch(() =>
    libraryOptionsSchema.parse({}),
  ),
})

export const libraryOptionsXml = (library: string) =>
  FileHelper.xml(
    {
      base: sdk.volumes.config,
      subpath: `${librariesDir}/${library}/options.xml`,
    },
    shape,
    {
      parser: {
        ignoreAttributes: false,
        ignoreDeclaration: true,
        parseTagValue: false,
      },
      builder: { ignoreAttributes: false, format: true },
    },
  )

// Every folder a library reads media from. Jellyfin keeps each in the
// library's options.xml and, for older libraries, in a .mblink file beside it.
export async function libraryPaths(): Promise<string[]> {
  const paths: string[] = []
  for (const library of await libraryNames()) {
    const dir = sdk.volumes.config.subpath(`${librariesDir}/${library}`)
    const options = await readFile(`${dir}/options.xml`, 'utf8').catch(() => '')
    for (const [, path] of options.matchAll(/<Path>([^<]*)<\/Path>/g))
      paths.push(unescapeXml(path))
    for (const entry of await readdir(dir).catch(() => []))
      if (entry.endsWith('.mblink'))
        paths.push(await readFile(`${dir}/${entry}`, 'utf8').catch(() => ''))
  }
  return paths.map((path) => path.trim()).filter(Boolean)
}

const unescapeXml = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

export async function libraryNames() {
  const entries = await readdir(sdk.volumes.config.subpath(librariesDir), {
    withFileTypes: true,
  }).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return []
    throw e
  })
  return entries.filter((e) => e.isDirectory()).map((e) => e.name)
}
