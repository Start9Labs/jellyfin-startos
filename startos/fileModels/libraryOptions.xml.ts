import { FileHelper, z } from '@start9labs/start-sdk'
import { readdir, readFile } from 'fs/promises'
import { sdk } from '../sdk'
import { assertNoSymlink } from '../utils'

const librariesDir = 'root/default'
export const libraryOptionsSubpath = (library: string) =>
  `${librariesDir}/${library}/options.xml`

// The media mounts are read-only, and Jellyfin saves subtitles only beside the media while this is true.
const libraryOptionsSchema = z.looseObject({
  SaveSubtitlesWithMedia: z.literal('false').catch('false'),
})

// Read-only: in the write schema, its defaults would rewrite Jellyfin's PathInfos.
const pathInfosSchema = z.object({
  PathInfos: z.object({
    MediaPathInfo: z.array(z.object({ Path: z.string() })),
  }),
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
      subpath: libraryOptionsSubpath(library),
    },
    shape,
    {
      parser: {
        ignoreAttributes: false,
        ignoreDeclaration: true,
        parseTagValue: false,
        // Whitespace is part of a library path.
        trimValues: false,
        tagValueProcessor: (_name, value, _path, _hasAttributes, isLeaf) =>
          isLeaf ? value : value.trim(),
        isArray: (_name, path) =>
          path === 'LibraryOptions.PathInfos.MediaPathInfo',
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
    await assertNoSymlink(
      sdk.volumes.config.path,
      libraryOptionsSubpath(library),
    )
    const mediaPaths = await libraryOptionsXml(library)
      .read(
        (options) =>
          pathInfosSchema.safeParse(options.LibraryOptions).data?.PathInfos
            .MediaPathInfo,
      )
      .once()
    paths.push(...(mediaPaths ?? []).map((info) => info.Path))
    // Jellyfin writes .mblink targets verbatim, without a line terminator.
    for (const entry of await readdir(dir, { withFileTypes: true }).catch(
      () => [],
    ))
      if (entry.isFile() && entry.name.endsWith('.mblink'))
        paths.push(
          await readFile(`${dir}/${entry.name}`, 'utf8').catch(() => ''),
        )
  }
  return paths.filter(Boolean)
}

export async function libraryNames() {
  await assertNoSymlink(sdk.volumes.config.path, librariesDir)
  const entries = await readdir(sdk.volumes.config.subpath(librariesDir), {
    withFileTypes: true,
  }).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return []
    throw e
  })
  return entries.filter((e) => e.isDirectory()).map((e) => e.name)
}
