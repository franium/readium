import { coverPixels } from './cover-pixels'
import { tintOf } from './tint'

const known = new Map<string, string>()

/** The colours of a cover already in the widget's folder, as the widget takes them; empty when there are none. */
export async function widgetTint(cover: string): Promise<string> {
  if (!cover) return ''
  const before = known.get(cover)
  if (before !== undefined) return before
  try {
    const tint = tintOf(await coverPixels(cover))
    const colours = tint ? [tint.surface, tint.muted, tint.track, tint.button, tint.onButton].join() : ''
    known.set(cover, colours)
    return colours
  } catch (error) {
    if (__DEV__) console.warn('[widget] no colours', error)
    return ''
  }
}
