import type { Book } from './book.ts'
import { dayKey } from './month.ts'

/** What a day of reading may be worth celebrating for, and the words for it. */

export type Cheer =
  /** Far more pages than on a usual day. */
  | { kind: 'big-day'; count: number; usual: number }
  /** More pages than on any day before. */
  | { kind: 'page-record'; count: number; before: number }
  /** The days in a row the reader set out to read. */
  | { kind: 'streak-goal'; count: number }
  /** A round number of days in a row. */
  | { kind: 'milestone'; count: number }
  /** More days in a row than ever. */
  | { kind: 'streak-record'; count: number; before: number }

export type CheerWords = { title: string; body: string; also: string | null }

/** Under this a day is a good one, but not one to stop for. */
const PAGES_MIN = 30
const TIMES_USUAL = 2
/** Days with pages noted that it takes to know what is usual, and what is a record. */
const DAYS_FOR_USUAL = 5
const DAYS_FOR_RECORD = 7
/** What was usual a year ago says little of today. */
const USUAL_DAYS = 30
const STREAK_MIN = 7
const MILESTONES = [7, 14, 30, 50, 365]

const isMilestone = (streak: number) => MILESTONES.includes(streak) || (streak > 0 && streak % 100 === 0)

/** Noon of a day some days away, so a change of hour never moves it. */
function dayFrom(time: number, offset: number): string {
  const date = new Date(time)
  return dayKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12).getTime())
}

/**
 * Pages read each day, over all the books. A note after days without one says nothing of when its pages were
 * read, and neither does the first one of a book added that day, which may have been half read already. Of
 * those only the ones timed with the clock count.
 */
export function pagesByDay(books: readonly Book[]): Map<string, number> {
  const days = new Map<string, number>()
  for (const book of books) {
    let previous = book.startedAt
    for (const { at, from, to } of book.pageLog ?? []) {
      const day = dayKey(at)
      const first: boolean = previous === book.startedAt
      const recent = previous !== null && dayKey(previous) <= day && dayKey(previous) >= dayFrom(at, -1) && !(first && dayKey(book.addedAt) === day)
      const timed = (book.sessions ?? []).reduce((sum, session) => (dayKey(session.at) === day ? sum + Math.max(0, session.to - session.from) : sum), 0)
      const pages = recent ? to - from : Math.min(timed, to - from)
      if (pages > 0) days.set(day, (days.get(day) ?? 0) + pages)
      previous = at
    }
  }
  return days
}

/** The days in a row up to today, none until it is marked, and the longest run before them. */
function streaks(readDays: readonly string[], now: number): { current: number; longest: number } {
  const read = new Set(readDays)
  let current = 0
  while (read.has(dayFrom(now, -current))) current += 1
  const start = dayFrom(now, 1 - current)
  let longest = 0
  let run = 0
  let last: string | null = null
  for (const day of [...read].filter((key) => key < start).sort()) {
    run = last !== null && dayFrom(new Date(`${last}T12:00`).getTime(), 1) === day ? run + 1 : 1
    longest = Math.max(longest, run)
    last = day
  }
  return { current, longest }
}

/** All that today is worth celebrating for, the rarest first. */
export function cheersFor(books: readonly Book[], readDays: readonly string[], now: number, streakGoal: number | null = null): Cheer[] {
  const cheers: Cheer[] = []
  const { current, longest } = streaks(readDays, now)
  const goalMet = streakGoal !== null && current === streakGoal
  if (goalMet) cheers.push({ kind: 'streak-goal', count: current })
  // The goal has said the number already.
  const milestone = isMilestone(current) && !goalMet
  if (current >= 100 && milestone) cheers.push({ kind: 'milestone', count: current })

  const today = dayKey(now)
  const days = pagesByDay(books)
  const pages = days.get(today) ?? 0
  const past = [...days].filter(([day]) => day < today).sort(([a], [b]) => (a < b ? 1 : -1)).map(([, count]) => count)
  const best = Math.max(0, ...past)
  const recent = past.slice(0, USUAL_DAYS)
  const usual = Math.round(recent.reduce((sum, count) => sum + count, 0) / (recent.length || 1))
  if (pages >= PAGES_MIN) {
    if (past.length >= DAYS_FOR_RECORD && pages > best) cheers.push({ kind: 'page-record', count: pages, before: best })
    else if (past.length >= DAYS_FOR_USUAL && pages >= usual * TIMES_USUAL) cheers.push({ kind: 'big-day', count: pages, usual })
  }

  // Only the day it is beaten: from then on each one would be a record.
  if (longest >= STREAK_MIN && current === longest + 1) cheers.push({ kind: 'streak-record', count: current, before: longest })
  if (current < 100 && milestone) cheers.push({ kind: 'milestone', count: current })
  const bigDay = cheers.findIndex(({ kind }) => kind === 'big-day')
  return bigDay < 0 ? cheers : [...cheers.filter((_, i) => i !== bigDay), ...cheers.slice(bigDay, bigDay + 1)]
}

type Words = [title: string, body: string]

const BIG_DAY: ((pages: number, usual: number) => Words)[] = [
  (n, u) => ['El marcapáginas pide vacaciones', `Hoy ha recorrido ${n} páginas. Un día normal hace ${u}.`],
  (n, u) => ['«Solo un capítulo más»', `Y han caído ${n} páginas. Lo tuyo suelen ser ${u}.`],
  (n, u) => ['Se te ha enfriado el café', `Normal: ${n} páginas hoy, cuando lo habitual son ${u}.`],
  (n, u) => ['¿Quién ha apagado el mundo?', `${n} páginas sin levantar la vista. Tu media es de ${u}.`],
  (n, u) => ['El sofá ya tiene tu forma', `${n} páginas dan para eso. Otros días se queda en ${u}.`],
  (n, u) => ['Hoy mandaba el libro', `Te ha pedido ${n} páginas y se las has dado. Suele conformarse con ${u}.`],
]
const PAGE_RECORD: ((pages: number, before: number) => Words)[] = [
  (n, b) => ['Que alguien avise a la biblioteca', `${n} páginas en un día. Tu marca de ${b} acaba de jubilarse.`],
  (n, b) => ['Nuevo récord, misma lámpara', `${n} páginas. Las ${b} de tu mejor día ya son historia.`],
  (n, b) => ['El libro ha pedido una tregua', `Le has pasado ${n} páginas en un día. Hasta hoy, lo más eran ${b}.`],
  (n, b) => ['Hoy las páginas iban cuesta abajo', `${n}, para ser exactos. Tu mejor día se quedaba en ${b}.`],
]
const STREAK_RECORD: ((days: number, before: number) => Words)[] = [
  (n, b) => ['Territorio sin explorar', `Día ${n}. Tu mapa de rachas acababa en el ${b}.`],
  (n, b) => ['Tu yo de antes está tomando nota', `Su mejor racha fue de ${b} días. La tuya va por ${n}.`],
  (n, b) => ['Aquí no habías estado nunca', `${n} días seguidos, uno más que los ${b} de tu marca. Las vistas son buenas.`],
  (n, b) => ['Has dejado atrás a tu mejor versión', `Se plantó en ${b} días. Hoy tú sumas ${n}.`],
]
const STREAK_GOAL: ((days: number) => Words)[] = [
  (n) => ['Lo dijiste y lo has hecho', `Querías ${n} días seguidos y aquí están, uno detrás de otro.`],
  (n) => ['Meta tachada de la lista', `${n} días seguidos, tal y como te propusiste. ¿Subimos el listón?`],
  (n) => ['Promesa cumplida', `Te prometiste ${n} días de lectura y no te has fallado ni uno.`],
]
const MILESTONE: Record<number, Words> = {
  7: ['Siete de siete', 'El lunes lo intentó, pero tampoco pudo contigo.'],
  14: ['Quince días menos uno', 'Dos semanas sin faltar. Tu libro ya te guarda el sitio.'],
  30: ['Treinta noches, o treinta desayunos', 'La hora da igual: llevas un mes sin faltar a la cita.'],
  50: ['Cincuenta citas y ningún plantón', 'Tu libro empieza a pensar que esto va en serio.'],
  100: ['Cien días, cero excusas', 'Y eso que las había muy buenas.'],
  200: ['Doscientos días', 'Esto ya no es una racha: es una costumbre con tu nombre.'],
  300: ['Trescientos, como en las Termópilas', 'Pero con mejor final y muchas más páginas.'],
  365: ['Una vuelta al Sol, leyendo', 'La Tierra ha hecho el recorrido entero y tú no has soltado el libro.'],
}

const ALSO: Record<Cheer['kind'], (count: number) => string> = {
  'big-day': (n) => `Y encima, ${n} páginas en un solo día.`,
  'page-record': (n) => `Y encima, tu récord de páginas: ${n}.`,
  'streak-goal': () => 'Y es la meta que te habías puesto.',
  milestone: (n) => `Y ya son ${n} días seguidos.`,
  'streak-record': () => 'Y es la racha más larga que has tenido.',
}

/** The words of the first one, with a mention of the next. The day picks among its versions, so they take turns. */
export function cheerWords([main, next]: readonly [Cheer, ...Cheer[]], now: number): CheerWords {
  const date = new Date(now)
  const turn = Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  const pick = (versions: ((count: number, other: number) => Words)[], other: number) => (versions[turn % versions.length] as (typeof versions)[number])(main.count, other)
  const [title, body] =
    main.kind === 'big-day'
      ? pick(BIG_DAY, main.usual)
      : main.kind === 'page-record'
        ? pick(PAGE_RECORD, main.before)
        : main.kind === 'streak-record'
          ? pick(STREAK_RECORD, main.before)
          : main.kind === 'streak-goal'
            ? pick(STREAK_GOAL, 0)
            : (MILESTONE[main.count] ?? [`${main.count} días`, 'A estas alturas, son los libros los que te llevan la cuenta a ti.'])
  return { title, body, also: next ? ALSO[next.kind](next.count) : null }
}
