import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'

export const mediaName = /^[a-f0-9]{64}\.(?:png|jpg|webp)$/
export function imageExtension(bytes, type) {
  if (!bytes.length || bytes.length > 1024 * 1024) throw Object.assign(new Error('Bilden får vara högst 1 MB.'), { status: 413 })
  if (type === 'image/png' && bytes.length >= 33 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && bytes.toString('ascii', 12, 16) === 'IHDR') return 'png'
  if (type === 'image/jpeg' && bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes.at(-2) === 255 && bytes.at(-1) === 217) return 'jpg'
  if (type === 'image/webp' && bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length && ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16))) return 'webp'
  throw Object.assign(new Error('Bilden måste vara PNG, JPEG eller WebP med korrekt filsignatur.'), { status: 415 })
}
export class LocalMedia {
  constructor(store) { this.store = store }
  async read(name) {
    if (!mediaName.test(name)) throw Object.assign(new Error('Ogiltigt bildnamn.'), { status: 400 })
    try { return await readFile(join(this.store.directory, 'media', name)) }
    catch (error) { if (error.code === 'ENOENT') throw Object.assign(new Error('Bilden finns inte.'), { status: 404 }); throw error }
  }
  save(bytes, type) {
    return this.store.serial(async () => {
      const extension = imageExtension(bytes, type)
      const name = createHash('sha256').update(bytes).digest('hex') + '.' + extension
      const directory = join(this.store.directory, 'media'), path = join(directory, name)
      await mkdir(directory, { recursive: true })
      try { await readFile(path); return { url: '/_cms/media/' + name } } catch (error) { if (error.code !== 'ENOENT') throw error }
      try {
        await writeFile(path + '.tmp', bytes); await rename(path + '.tmp', path)
        this.store.git(['add', '--', 'media/' + name]); this.store.git(['commit', '-m', 'Add local image ' + name])
      } catch (error) {
        this.store.git(['reset', 'HEAD', '--', 'media/' + name]); await unlink(path).catch(() => {}); throw error
      }
      return { url: '/_cms/media/' + name }
    })
  }
}
