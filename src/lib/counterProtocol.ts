/**
 * Shared contract between the browser and the counter backend
 * (functions/api/counter.ts). Dependency-free on purpose: the Worker imports it too.
 *
 * Privacy (CLAUDE.md Core Rules): the ONLY thing a client may send is
 * `{ method, language }`. No text, no identifiers, no client timestamps.
 * The server stores aggregates plus a short list of recent events rounded
 * to the minute — enough for "someone just shredded something", nothing more.
 */

export const METHOD_IDS = ['shred', 'burn', 'launch'] as const
export type MethodId = (typeof METHOD_IDS)[number]

/** Labels produced by detectLanguage(). `latn` / `cyrl` = script known, language not. */
export const LANGUAGE_CODES = [
  'en', 'es', 'pt', 'fr', 'de', 'latn',
  'ru', 'uk', 'cyrl',
  'el', 'ar', 'he', 'hi', 'th', 'ko', 'ja', 'zh',
  'und',
] as const
export type LanguageCode = (typeof LANGUAGE_CODES)[number]

/** Human names for real languages only; generic script labels are never named in the feed. */
export const LANGUAGE_NAMES: Partial<Record<LanguageCode, string>> = {
  en: 'English', es: 'Spanish', pt: 'Portuguese', fr: 'French', de: 'German',
  ru: 'Russian', uk: 'Ukrainian', el: 'Greek', ar: 'Arabic', he: 'Hebrew',
  hi: 'Hindi', th: 'Thai', ko: 'Korean', ja: 'Japanese', zh: 'Chinese',
}

/** The complete payload a client may send. Nothing else, ever. */
export interface CounterEvent {
  method: MethodId
  language: LanguageCode
}

export interface HourBucket {
  /** Hours since epoch (UTC). */
  hour: number
  count: number
  methods: Partial<Record<MethodId, number>>
  languages: Partial<Record<LanguageCode, number>>
}

export interface RecentEvent extends CounterEvent {
  /** Minutes since epoch — deliberately coarse. */
  minute: number
}

export interface CounterState {
  v: 1
  total: number
  /** Last 24 hourly buckets, oldest first. */
  hours: HourBucket[]
  /** Newest first, capped, last 7 days only. */
  recent: RecentEvent[]
  /** All-time method counts (added later, so older stored states lack it). */
  methods?: Partial<Record<MethodId, number>>
  /** All-time language counts (same). */
  languages?: Partial<Record<LanguageCode, number>>
}

export interface CounterSnapshot extends Omit<CounterState, 'v'> {
  /** Server clock (ms) when the snapshot was taken — ages are computed against this. */
  now: number
}

const HOUR_MS = 3_600_000
const MINUTE_MS = 60_000
const KEEP_HOURS = 24
const KEEP_RECENT = 12
const RECENT_WINDOW_MIN = 7 * 24 * 60

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

export const isMethodId = (x: unknown): x is MethodId =>
  (METHOD_IDS as readonly unknown[]).includes(x)

export const isLanguageCode = (x: unknown): x is LanguageCode =>
  (LANGUAGE_CODES as readonly unknown[]).includes(x)

/** Validates an untrusted payload and returns a *fresh* object with only the two allowed fields. */
export function parseCounterEvent(x: unknown): CounterEvent | null {
  if (!isObject(x) || !isMethodId(x.method) || !isLanguageCode(x.language)) return null
  return { method: x.method, language: x.language }
}

export const emptyState = (): CounterState => ({ v: 1, total: 0, hours: [], recent: [], methods: {}, languages: {} })

export function isCounterState(x: unknown): x is CounterState {
  return (
    isObject(x) && x.v === 1 && typeof x.total === 'number' &&
    Array.isArray(x.hours) && Array.isArray(x.recent)
  )
}

export function isCounterSnapshot(x: unknown): x is CounterSnapshot {
  return (
    isObject(x) && typeof x.total === 'number' && typeof x.now === 'number' &&
    Array.isArray(x.hours) && Array.isArray(x.recent)
  )
}

function prune(state: CounterState, now: number): CounterState {
  const hour = Math.floor(now / HOUR_MS)
  const minute = Math.floor(now / MINUTE_MS)
  return {
    v: 1,
    total: state.total,
    hours: state.hours.filter((b) => b.hour > hour - KEEP_HOURS),
    recent: state.recent
      .filter((e) => e.minute > minute - RECENT_WINDOW_MIN)
      .slice(0, KEEP_RECENT),
    methods: { ...state.methods },
    languages: { ...state.languages },
  }
}

/** Pure: folds a batch of events into the state. Used by the Worker and the dev mock alike. */
export function applyEvents(state: CounterState, events: CounterEvent[], now: number): CounterState {
  const next = prune(state, now)
  if (events.length === 0) return next
  const hour = Math.floor(now / HOUR_MS)
  const minute = Math.floor(now / MINUTE_MS)

  let bucket = next.hours.find((b) => b.hour === hour)
  if (!bucket) {
    bucket = { hour, count: 0, methods: {}, languages: {} }
    next.hours.push(bucket)
  } else {
    bucket = { ...bucket, methods: { ...bucket.methods }, languages: { ...bucket.languages } }
    next.hours = next.hours.map((b) => (b.hour === hour ? bucket! : b))
  }

  for (const { method, language } of events) {
    bucket.count += 1
    bucket.methods[method] = (bucket.methods[method] ?? 0) + 1
    bucket.languages[language] = (bucket.languages[language] ?? 0) + 1
    next.recent.unshift({ method, language, minute })
    next.methods![method] = (next.methods![method] ?? 0) + 1
    next.languages![language] = (next.languages![language] ?? 0) + 1
  }
  next.total += events.length
  next.recent = next.recent.slice(0, KEEP_RECENT)
  return next
}

export function toSnapshot(state: CounterState, now: number): CounterSnapshot {
  const { total, hours, recent, methods, languages } = prune(state, now)
  return { total, hours, recent, methods, languages, now }
}
