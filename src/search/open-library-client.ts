import type { GetJson } from './catalog-facts'

const TIMEOUT_MS = 20_000

export const getJson: GetJson = async (url) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`Open Library responded ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}
