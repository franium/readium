import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { jpegPixels, pillTintOf, tintOf } from './tint.ts'

type Rgb = readonly [number, number, number]
const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as unknown as Rgb

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as unknown as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** A red cover with a white band at the foot, 24 by 36, as the phone hands it over. */
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAkABgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5Hooor4Q/q0KKKKACivvj/h1d/wBVP/8ALf8A/uqj/h1d/wBVP/8ALf8A/uqu/wCo4j+X8V/mfKf61ZP/AM//APyWX/yJ8D0V98f8Orv+qn/+W/8A/dVFH1HEfy/iv8w/1qyf/n//AOSy/wDkT74ooor6w/n0KKKKAP/Z'

describe('jpegPixels', () => {
  it('reads a small cover, and its colour', () => {
    const pixels = jpegPixels(Uint8Array.from(atob(JPEG), (char) => char.charCodeAt(0)))
    assert.equal(pixels.length, 24 * 36)
    assert.deepEqual([pixels[0], pixels.at(-1)].map((p) => p?.map((c) => Math.round(c * 10) / 10)), [[0.6, 0.1, 0.1], [1, 1, 1]])
    const [r, g, b] = channels(tintOf(pixels)!.surface)
    assert.ok(r > g * 2 && r > b * 2)
  })
})

describe('tintOf', () => {
  it('reads well whatever the colour of the cover', () => {
    const steps = [0, 0.25, 0.5, 0.75, 1]
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const tint = tintOf([[r, g, b]])!
      const pairs: [string, string, number][] = [['#FFFFFF', tint.surface, 4.5], [tint.muted, tint.surface, 4.5], [tint.onButton, tint.button, 4.5], ['#FFFFFF', tint.track, 4.5], [tint.button, tint.surface, 3]]
      for (const [fg, bg, minimum] of pairs) assert.ok(contrast(fg, bg) >= minimum, `${fg} on ${bg} for ${[r, g, b].join()}`)
    }
  })
  it('takes the strongest colour, not the mix, and leaves a grey cover grey', () => {
    const [red, green]: [Rgb, Rgb] = [[0.8, 0.1, 0.1], [0.1, 0.7, 0.2]]
    const [r, g, b] = channels(tintOf([red, red, red, green, [1, 1, 1]])!.surface)
    assert.ok(r > g * 2 && r > b * 2)
    // Reds on both sides of zero are still red.
    const [r2, g2, b2] = channels(tintOf([[0.8, 0.12, 0.1], [0.8, 0.1, 0.12]])!.surface)
    assert.ok(r2 > g2 * 2 && r2 > b2 * 2)
    assert.equal(new Set(channels(tintOf([[0.5, 0.5, 0.5], [0.9, 0.9, 0.91]])!.surface)).size, 1)
    assert.equal(tintOf([]), null)
  })
})

describe('pillTintOf', () => {
  it('reads well by day and by night, and stands out from the page', () => {
    const steps = [0, 0.25, 0.5, 0.75, 1]
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const tint = pillTintOf([[r, g, b]])
      if (r === g && g === b) {
        assert.equal(tint, null)
        continue
      }
      assert.ok(tint)
      for (const { background, ink } of [tint.light, tint.dark]) assert.ok(contrast(ink, background) >= 4.5, [r, g, b].join())
      assert.ok(contrast(tint.light.background, '#FBF9F4') >= 1.2)
      assert.ok(contrast(tint.dark.background, '#131411') >= 1.2)
    }
  })
  it('has nothing to give without a cover', () => assert.equal(pillTintOf([]), null))
})
