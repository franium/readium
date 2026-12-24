export class TimeoutError extends Error {
  override name = 'TimeoutError'
}

/**
 * Gives a request `ms` to end, its body included, and fails after that even if it ignores the
 * signal. React Native's fetch has no limit of its own. `outer` is the caller's own way to cancel.
 */
export async function withTimeout<T>(ms: number, request: (signal: AbortSignal) => Promise<T>, outer?: AbortSignal): Promise<T> {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  if (outer?.aborted) cancel()
  outer?.addEventListener('abort', cancel, { once: true })
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new TimeoutError(`No answer in ${ms} ms`))
      controller.abort()
    }, ms)
  })
  try {
    return await Promise.race([request(controller.signal), late])
  } finally {
    clearTimeout(timer)
    outer?.removeEventListener('abort', cancel)
  }
}
