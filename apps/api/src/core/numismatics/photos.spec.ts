import { createHash } from 'node:crypto'

import sharp from 'sharp'

import { MEDIA_PRESETS, SharpImageProcessor } from '../../infrastructure/media/index.js'

import { inspect } from './photos.js'

describe('Coin originals', () => {
  const processor = new SharpImageProcessor({
    maxHeight: 8000,
    maxWidth: 8000,
    maxPixels: 40000000,
    limitInputPixels: 40000000,
  })
  const source = () =>
    sharp({ create: { width: 600, height: 300, channels: 3, background: 'silver' } })
  it.each(['jpeg', 'webp', 'png'] as const)(
    'checks bytes and retains the %s fingerprint',
    async (format) => {
      const bytes = await source().toFormat(format).toBuffer()
      const hash = createHash('sha256').update(bytes).digest('hex')
      expect(await inspect(processor, bytes)).toMatchObject({
        width: 600,
        height: 300,
        format,
        hash,
      })
    }
  )
  it('keeps orientation on the original and rotates the small copy', async () => {
    const bytes = await source().jpeg().withMetadata({ orientation: 6 }).toBuffer()
    expect(await inspect(processor, bytes)).toMatchObject({ orientation: 6 })
    const out = await processor.process(bytes, MEDIA_PRESETS['private-attachment'].derivatives[0]!)
    expect([out.width, out.height]).toEqual([128, 256])
    expect((await sharp(out.buffer).metadata()).exif).toBeUndefined()
  })
  it('rejects HEIC, unsupported rasters and truncated JPEG bodies', async () => {
    const bytes = await source().jpeg().toBuffer()
    const heic = Buffer.from('000000186674797068656963000000006d69663168656963', 'hex')
    for (const invalid of [
      heic,
      await source().gif().toBuffer(),
      bytes.subarray(0, bytes.length / 2),
    ]) {
      await expect(inspect(processor, invalid)).rejects.toMatchObject({ status: 400 })
    }
  })
})
