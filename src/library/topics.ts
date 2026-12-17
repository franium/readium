/** The fixed list books are sorted into: short enough to browse, unlike the free tags catalogues use. */
export const TOPIC_LABEL = {
  fantasy: 'Fantasía',
  scifi: 'Ciencia ficción',
  mystery: 'Misterio y crimen',
  thriller: 'Suspense',
  horror: 'Terror',
  romance: 'Romántica',
  historical: 'Novela histórica',
  adventure: 'Aventuras',
  juvenile: 'Infantil y juvenil',
  comics: 'Cómic',
  classics: 'Clásicos',
  poetry: 'Poesía',
  theatre: 'Teatro',
  memoir: 'Biografía y memorias',
  history: 'Historia',
  science: 'Ciencia',
  society: 'Sociedad y política',
  psychology: 'Psicología y bienestar',
  business: 'Empresa y economía',
  philosophy: 'Filosofía',
  art: 'Arte',
  sport: 'Deporte',
} as const

export type Topic = keyof typeof TOPIC_LABEL

export const TOPICS = Object.keys(TOPIC_LABEL) as Topic[]

export const isTopic = (value: unknown): value is Topic => typeof value === 'string' && Object.hasOwn(TOPIC_LABEL, value)

/** Words that give a topic away in a subject, folded to lower case without accents. English and Spanish mostly. */
const CLUES: Record<Topic, RegExp> = {
  fantasy: /\bfantasy\b|fantasia\b|novela fantastica|\bmagic\b(?! realism)|\bmagia\b|\bwizards?\b|\bdragons?\b/,
  scifi: /science[ -]fiction|ciencia[ -]ficcion|dystopi|distopi|extraterrestr|\balien\b|space opera|cyberpunk/,
  mystery: /\bmystery\b|detective|\bcrime\b|novela (negra|policiaca|de misterio)|\bmurder\b|asesinato|private investigators/,
  thriller: /thriller|suspense/,
  horror: /\bhorror\b|\bterror\b|ghost stories/,
  // "Romance literature" is about Romance languages.
  romance: /\bromance\b(?! (literature|languages?|philology))|love stories|courtship|cortejo|cuentos de amor|novela (romantica|rosa)/,
  historical: /historical fiction|fiction, historical|novela historica/,
  adventure: /\badventure\b|aventuras?\b/,
  juvenile: /juvenile (fiction|literature|works)|children'?s (fiction|stories|literature)|young adult fiction|ficcion juvenil|literatura (infantil|juvenil)/,
  comics: /comic (books|strips)|\bcomics\b|graphic novels|\bmanga\b|novelas? graficas?/,
  classics: /fiction classics|classic literature|clasicos/,
  poetry: /\bpoetry\b|\bpoems\b|poesia|poemas/,
  theatre: /\bplays\b|\btheat(re|er)\b|\bteatro\b|\btragedies\b/,
  memoir: /biograph|memoirs?\b|biografia|memorias\b/,
  history: /\bhistory\b|\bhistoria\b/,
  science: /^science\b(?! fiction)|\b(life|natural) sciences?\b|\b(physics|biology|evolution|astronomy|mathematics|cosmology|fisica|biologia)\b/,
  society: /\bpolitics\b|political science|social science|sociolog|politica\b|feminis/,
  psychology: /psycholog|psicolog|self-help|personal growth|autoayuda|\bhabit|mindfulness/,
  business: /\bbusiness\b|\beconomics\b|\beconomia\b|management|\bfinance\b|entrepreneur/,
  philosophy: /philosoph|filosof|\bethics\b|stoic|estoic/,
  art: /^art\b|\bpainting\b|\barchitecture\b|photography|\bcinema\b|\bmusic(ians)?\b.*(history|biography)|\barte\b/,
  sport: /\bsports?\b|\btennis\b|\bfootball\b|\bsoccer\b|\bcycling\b|deportes?\b|futbol/,
}

const NON_FICTION: ReadonlySet<Topic> = new Set([
  'memoir', 'history', 'science', 'society', 'psychology', 'business', 'philosophy', 'art', 'sport',
])

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

const FICTION = /\bfiction\b|ficcion|\bnovelas?\b(?! grafica)|\bnovels\b/
const NOT_FICTION = /non-?fiction|graphic novels/
/** Machine tags ("nyt:…", "award:…") and reading levels; "genre:" ones do speak about the book. */
const NOISE = /^(?!genre:)[a-z_-]+:\S|^reading level/

const MAX_TOPICS = 2
/** One subject alone is often a stray tag. */
const MIN_CLUES = 2
/** A second topic has to weigh at least this much of the first. */
const SECOND_SHARE = 0.4

/**
 * The topics a catalogue's free subjects clearly point at, the strongest first. Empty when they do
 * not: no topic is better than a wrong one.
 */
export function topicsFromSubjects(subjects: readonly string[]): Topic[] {
  const texts = [...new Set(subjects.map(fold))].filter((text) => !NOISE.test(text))
  const isFiction = texts.filter((text) => FICTION.test(text) && !NOT_FICTION.test(text)).length >= 2
  const scored = TOPICS.filter((topic) => !(isFiction && NON_FICTION.has(topic)))
    .map((topic) => ({ topic, clues: texts.filter((text) => CLUES[topic].test(text)).length }))
    .filter(({ clues }) => clues >= MIN_CLUES)
    .sort((a, b) => b.clues - a.clues)
  const top = scored[0]?.clues ?? 0
  return scored
    .filter(({ clues }) => clues >= top * SECOND_SHARE)
    .slice(0, MAX_TOPICS)
    .map(({ topic }) => topic)
}
