import * as zlib from 'node:zlib'

// A zip written by hand, in "store" mode (no compression: mp4 does not shrink), as a stream.
// Each file is read whole (a clip is about 1 MB, 7 MB at most), so its CRC and size go in the
// header in front of it and every unzip tool reads the result. A few files are fetched ahead of
// the one being written; nothing else is held, so memory stays flat however many files there are.
// No zip64: the callers cap a zip far below 4 GB and 65,535 files.

export interface ZipEntry {
  /** File name inside the zip. ASCII only. */
  name: string
  /** The whole file. A rejection aborts the stream, so the browser never gets a half zip that looks finished. */
  read: () => Promise<Uint8Array>
}

const TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

const nativeCrc = (zlib as unknown as { crc32?: (data: Uint8Array) => number }).crc32

export function crc32(data: Uint8Array): number {
  if (nativeCrc) return nativeCrc(data) >>> 0
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function dosTime(d: Date): { time: number; date: number } {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  }
}

export function zipStream(entries: ZipEntry[], ahead = 4): ReadableStream<Uint8Array> {
  const { time, date } = dosTime(new Date())
  const central: Uint8Array[] = []
  const queue: Promise<Uint8Array>[] = []
  let started = 0
  let written = 0
  let offset = 0
  let cancelled = false

  const fill = () => {
    while (!cancelled && queue.length < ahead && started < entries.length) {
      const p = entries[started++].read()
      p.catch(() => {}) // the rejection is handled when its turn comes
      queue.push(p)
    }
  }

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (written >= entries.length) {
        const size = central.reduce((n, c) => n + c.length, 0)
        for (const c of central) controller.enqueue(c)
        const end = Buffer.alloc(22)
        end.writeUInt32LE(0x06054b50, 0)
        end.writeUInt16LE(entries.length, 8)
        end.writeUInt16LE(entries.length, 10)
        end.writeUInt32LE(size, 12)
        end.writeUInt32LE(offset, 16)
        controller.enqueue(end)
        controller.close()
        return
      }
      fill()
      const data = await queue.shift()!
      fill()
      const name = Buffer.from(entries[written].name, 'ascii')
      const crc = crc32(data)

      const local = Buffer.alloc(30 + name.length)
      local.writeUInt32LE(0x04034b50, 0)
      local.writeUInt16LE(10, 4) // version needed: 1.0, plain stored files
      local.writeUInt16LE(0, 6) // flags
      local.writeUInt16LE(0, 8) // method: stored
      local.writeUInt16LE(time, 10)
      local.writeUInt16LE(date, 12)
      local.writeUInt32LE(crc, 14)
      local.writeUInt32LE(data.length, 18)
      local.writeUInt32LE(data.length, 22)
      local.writeUInt16LE(name.length, 26)
      name.copy(local, 30)

      const dir = Buffer.alloc(46 + name.length)
      dir.writeUInt32LE(0x02014b50, 0)
      dir.writeUInt16LE(20, 4) // made by
      dir.writeUInt16LE(10, 6)
      dir.writeUInt16LE(0, 8)
      dir.writeUInt16LE(0, 10)
      dir.writeUInt16LE(time, 12)
      dir.writeUInt16LE(date, 14)
      dir.writeUInt32LE(crc, 16)
      dir.writeUInt32LE(data.length, 20)
      dir.writeUInt32LE(data.length, 24)
      dir.writeUInt16LE(name.length, 28)
      dir.writeUInt32LE(offset, 42)
      name.copy(dir, 46)
      central.push(dir)

      controller.enqueue(local)
      controller.enqueue(data)
      offset += local.length + data.length
      written++
    },
    cancel() {
      // The browser went away: stop reading from storage.
      cancelled = true
      queue.length = 0
    },
  })
}
