// Shared by the zip route and the select bar in the library (no server imports here).

/** The most clips one zip may hold. More than this and the browser asks for several zips, one after another. */
export const ZIP_MAX_CLIPS = 100

export const ZIP_ROUTE = '/api/reactions/download-zip'

/** `volumereel-12-reactions.zip` */
export const zipName = (clips: number) => `volumereel-${clips}-reactions.zip`

/** The name a clip gets inside a zip (and as a single download; see originalName in original.ts). */
export const clipFileName = (id: string) => `volumereel-${id}.mp4`

/** Bytes a store-mode zip of these clips takes: the files, two headers each, and the end record. For the progress line. */
export function zipBytes(clips: { id: string; bytes: number }[]): number {
  return clips.reduce((n, c) => n + c.bytes + 76 + 2 * clipFileName(c.id).length, 22)
}
