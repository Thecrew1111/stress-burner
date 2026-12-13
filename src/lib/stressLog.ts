import { LANGUAGE_NAMES, type CounterSnapshot, type HourBucket, type MethodId } from './counterProtocol'

/**
 * Everything the Stress Log can show, and where each line comes from.
 *
 * Two kinds of line, never mixed up (CLAUDE.md: "Filler lines must never be
 * presented as live user activity"):
 *  - `event`   a direct reading of real counter data
 *  - `status`  a statement about the machine itself ("standing by"); it says
 *              nothing about any person and is styled differently
 *
 * Tone: observational, anonymous, never quotes or paraphrases user text.
 */
export type LogIcon = 'person' | 'globe' | 'flame' | 'pulse' | 'trend'
export type LogKind = 'event' | 'status'

export interface LogItem {
  id: string
  kind: LogKind
  icon: LogIcon
  message: string
  /** Small line under the message: "sample", "just now", "last 3 hours"… */
  meta: string
}

/**
 * Below this many events in the last 24 hours the log is "warming up": real
 * lines are still shown, but trend lines would be built on almost nothing,
 * so standing-by status lines fill the space instead.
 */
export const WARM_THRESHOLD = 5

const status = (id: string, message: string, meta = 'status'): LogItem => ({
  id: `status-${id}`,
  kind: 'status',
  icon: 'pulse',
  message,
  meta,
})

export const STATUS_CONNECTING: LogItem[] = [status('connecting', 'Stress Log is connecting…')]
export const STATUS_UNREACHABLE: LogItem[] = [
  status('unreachable', 'The counter can’t be reached right now', 'status · will retry'),
]

const PAST: Record<MethodId, string> = { shred: 'shredded', burn: 'burned', launch: 'launched' }
const NAME: Record<MethodId, string> = { shred: 'Shred', burn: 'Burn', launch: 'Launch' }
const MIN_FOR_TRENDS = 3

function partOfDay(d: Date): string {
  const h = d.getHours()
  if (h >= 5 && h < 12) return 'this morning'
  if (h >= 12 && h < 17) return 'this afternoon'
  if (h >= 17 && h < 22) return 'this evening'
  return 'tonight'
}

/** Key with the strictly highest count, or null if too few events or a tie. */
function leader<K extends string>(totals: Partial<Record<K, number>>): K | null {
  const ranked = (Object.entries(totals) as [K, number][]).sort((a, b) => b[1] - a[1])
  const [first, second] = ranked
  if (!first) return null
  const sum = ranked.reduce((n, [, c]) => n + c, 0)
  if (sum < MIN_FOR_TRENDS || (second && second[1] === first[1])) return null
  return first[0]
}

function sumBuckets<K extends string>(
  buckets: HourBucket[],
  pick: (b: HourBucket) => Partial<Record<K, number>>,
  keep: (k: K) => boolean = () => true,
): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {}
  for (const b of buckets)
    for (const [k, n] of Object.entries(pick(b)) as [K, number][])
      if (keep(k)) out[k] = (out[k] ?? 0) + n
  return out
}

/** Honest, coarse age of a real event. */
function age(mins: number): string {
  if (mins < 2) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const h = Math.floor(mins / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.floor(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

/** The newest real events (last 7 days), one line each. */
function recentLines(snap: CounterSnapshot, max: number): LogItem[] {
  const nowMin = Math.floor(snap.now / 60_000)
  return snap.recent.slice(0, max).map((e, i) => {
    const mins = Math.max(0, nowMin - e.minute)
    const lang = LANGUAGE_NAMES[e.language]
    return {
      id: `recent-${e.minute}-${e.method}-${e.language}-${i}`,
      kind: 'event' as const,
      icon: 'person' as const,
      message: `Someone ${mins < 2 ? 'just ' : ''}${PAST[e.method]} something${lang ? ` in ${lang}` : ''}`,
      meta: age(mins),
    }
  })
}

/** The all-time total, as a plain reading of the counter. */
function totalLine(snap: CounterSnapshot): LogItem | null {
  if (snap.total < 1) return null
  const n = snap.total
  return {
    id: `total-${n}`,
    kind: 'event',
    icon: 'flame',
    message: n === 1 ? 'One thing has gone through the machine so far' : `${n.toLocaleString()} things have gone through the machine so far`,
    meta: 'all time',
  }
}

/** All-time favourite method, once there's enough to call it. */
function favouriteLine(snap: CounterSnapshot): LogItem | null {
  const method = leader(snap.methods ?? {})
  if (!method) return null
  return {
    id: `fav-${method}`,
    kind: 'event',
    icon: 'trend',
    message: `${NAME[method]} is the favourite way to let go`,
    meta: 'all time',
  }
}

export const eventsLast24h = (snap: CounterSnapshot) => snap.hours.reduce((n, b) => n + b.count, 0)
export const isWarmingUp = (snap: CounterSnapshot) => eventsLast24h(snap) < WARM_THRESHOLD

/** Cold start: every real line there is first, then at most one calm status line. */
function warmingUpLog(snap: CounterSnapshot): LogItem[] {
  const items = [...recentLines(snap, 3)]
  const total = totalLine(snap)
  if (total && items.length < 3) items.push(total) // the big number below says it too; only fill a thin log
  const fav = favouriteLine(snap)
  if (fav && items.length < 4) items.push(fav)
  if (items.length < 2) {
    items.push(
      eventsLast24h(snap) === 0
        ? status('standby', 'Stress Log is standing by')
        : status('warming', 'The machine is warming up…'),
    )
  }
  return items.slice(0, 4)
}

/**
 * Turns an aggregate snapshot into Stress Log lines. Every `event` line is a
 * direct reading of real counts — no guessed details, never anything about
 * what was written. Small numbers stay vague.
 */
export function buildStressLog(snap: CounterSnapshot): LogItem[] {
  if (isWarmingUp(snap)) return warmingUpLog(snap)

  const items: LogItem[] = []
  const nowHour = Math.floor(snap.now / 3_600_000)

  items.push(...recentLines(snap, 2))

  const thisHour = snap.hours.find((b) => b.hour === nowHour)?.count ?? 0
  if (thisHour >= 2) {
    items.push({
      id: `hour-${nowHour}-${thisHour}`,
      kind: 'event',
      icon: 'pulse',
      message: `${thisHour.toLocaleString()} things went through the machine this hour`,
      meta: 'this hour',
    })
  }

  const lastThree = snap.hours.filter((b) => b.hour > nowHour - 3)
  const lang = leader(sumBuckets(lastThree, (b) => b.languages, (k) => k in LANGUAGE_NAMES))
  if (lang) {
    items.push({
      id: `lang-${lang}`,
      kind: 'event',
      icon: 'globe',
      message: `${LANGUAGE_NAMES[lang]} is leading ${partOfDay(new Date(snap.now))}`,
      meta: 'last 3 hours',
    })
  }

  const method = leader(sumBuckets(snap.hours, (b) => b.methods))
  if (method) {
    items.push({
      id: `method-${method}`,
      kind: 'event',
      icon: 'trend',
      message: `${NAME[method]} is currently the favourite method`,
      meta: 'last 24 hours',
    })
  }

  const total = totalLine(snap)
  if (total) items.push(total)
  if (items.length === 0) items.push(status('quiet', 'The machine is quiet right now', 'status · last hour'))
  return items.slice(0, 4)
}
