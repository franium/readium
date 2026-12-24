/**
 * Runs tasks one after another, each once the one before has ended, well or badly. The library and
 * the settings share a database connection, where a transaction takes in, and may roll back,
 * whatever is written meanwhile.
 */
export function createTurns() {
  let last: Promise<unknown> = Promise.resolve()
  return function inTurn<T>(task: () => Promise<T>): Promise<T> {
    const turn = last.then(task, task)
    last = turn
    return turn
  }
}
