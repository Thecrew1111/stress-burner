import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Close, Lock } from './icons'

interface PrivacyDialogProps {
  open: boolean
  onClose: () => void
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="border-t border-edge pt-5">
      <h3 id={id} className="font-display text-lg font-semibold tracking-wide text-ink uppercase">
        {title}
      </h3>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-ink/85">{children}</div>
    </section>
  )
}

const Small = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>

/**
 * The privacy page. A native modal <dialog>: it traps focus, closes on Escape
 * and hands focus back to whatever opened it, without extra code.
 * Copy rules: plain, specific, no overclaiming (CLAUDE.md).
 */
export function PrivacyDialog({ open, onClose }: PrivacyDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => open && onClose()} // Escape; ignore our own close() calls
      onClick={(e) => e.target === ref.current && onClose()} // click on the backdrop
      className="privacy-dialog m-auto h-full max-h-[100dvh] w-full max-w-none bg-transparent p-0 text-ink backdrop:bg-black/75 backdrop:backdrop-blur-sm sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:p-4"
    >
      <div className="flex h-full flex-col overflow-hidden border-edge bg-panel shadow-2xl sm:max-h-[calc(90dvh-2rem)] sm:rounded-xl sm:border">
        <header className="flex items-center justify-between gap-4 border-b border-edge px-5 py-4 sm:px-7">
          <h2 id={titleId} className="flex items-center gap-2.5 font-display text-2xl font-semibold tracking-wide">
            <Lock className="h-6 w-6 text-signal" />
            PRIVACY
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy page"
            className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-edge bg-card text-ink transition-colors hover:border-muted/60"
          >
            <Close className="h-6 w-6" />
          </button>
        </header>

        <div
          tabIndex={0}
          role="region"
          aria-label="Privacy details"
          className="focus-ring scanlines flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          <div className="rounded-lg border border-signal/40 bg-signal/[0.07] px-4 py-3.5">
            <p className="font-display text-sm font-semibold tracking-wider text-signal uppercase">Short version</p>
            <ul className="mt-2 space-y-1.5 text-base leading-snug text-ink">
              <li>What you type never leaves your browser.</li>
              <li>
                “Count my destroys” shares <strong className="font-semibold">only the method + language</strong>.
                Never your text.
              </li>
              <li>It’s off by default. Anyone can watch the Stress Log without it.</li>
            </ul>
          </div>

          <Section title="What stays in your browser">
            <p>Everything you type stays on this device, in this tab.</p>
            <p>When you destroy it, the app clears it from the page and from its own memory.</p>
            <p>
              It is never sent to a server, saved to storage, logged, or passed to analytics. There are no analytics,
              and the app sets no cookies.
            </p>
            <Small>
              Two honest limits: your browser may hold short-lived copies in memory until it reclaims them, and
              software outside this page (keyboard apps, browser extensions) can see what you type here, as in any
              text box. That part is outside our control.
            </Small>
          </Section>

          <Section title="What the Stress Log shares">
            <p>
              Everyone sees the Stress Log. To show it, the app reads the shared totals about every 30 seconds while
              the tab is open. Reading sends nothing about you or your text.
            </p>
            <p>
              Adding your own destroys is <strong className="font-medium text-ink">off by default</strong>. Nothing
              about you is sent unless you turn on “Count my destroys”.
            </p>
            <p>When it’s on, each destruction sends exactly two things:</p>
            <ul className="list-disc space-y-1 pl-5 marker:text-muted">
              <li>the method: Shred, Burn or Launch</li>
              <li>a language or script label, like “Spanish” or “Cyrillic”, worked out in your browser</li>
            </ul>
            <pre
              aria-label="Example of everything that is sent"
              className="overflow-x-auto rounded-lg border border-edge bg-[#101317] px-4 py-3 font-mono text-sm text-signal"
            >
              {'{ "method": "burn", "language": "es" }'}
            </pre>
            <p>Never the text. No account, no name, no cookie, no ID from us.</p>
            <p>
              The counter keeps a running total, all-time counts per method and language, hourly counts for the
              last 24 hours, and the last few events (method and language, rounded to the minute) from the past
              week. Older detail is dropped.
            </p>
          </Section>

          <Section title="What we can’t hide">
            <p>
              The site is hosted on Cloudflare. Like any web host, Cloudflare sees standard connection data, such as
              your IP address, browser type and the time of each request. That happens when the page loads and
              each time the app reads or updates the Stress Log.
            </p>
            <p>
              Our code does not read, store or use any of it, but we can’t switch it off at the network level.
              Cloudflare’s own privacy policy covers that layer.
            </p>
            <p>
              We count visits with Cloudflare Web Analytics: pages viewed, country, browser and the site that
              linked here. It uses no cookies, doesn’t follow you to other sites and never sees what you type.
            </p>
            <Small>“No logs • Zero trace” in the app is about your text, not this connection data.</Small>
          </Section>

          <Section title="Settings on this device">
            <p>
              Your mute and sharing choices are saved in this browser’s local storage (<code className="font-mono text-sm text-ink">sb:muted</code>,{' '}
              <code className="font-mono text-sm text-ink">sb:optin</code>), plus whether you’ve answered the one-time
              “Add this to the Stress Log?” question (<code className="font-mono text-sm text-ink">sb:asked</code>).
              Nothing else is stored. Clearing site data removes them.
            </p>
          </Section>

          <Section title="Not therapy">
            <p>
              Stress Burner is a stress-relief toy for everyday friction. It is not a mental health service, a crisis
              tool or therapy. It doesn’t understand or respond to what you write. The tension meter only counts
              length, capitals and exclamation marks.
            </p>
            <p>
              If you’re in danger or thinking about hurting yourself, please contact local emergency services or a
              crisis line where you are.
            </p>
          </Section>

          <p className="border-t border-edge pt-4 text-xs text-muted">Last updated December 2026.</p>
        </div>
      </div>
    </dialog>
  )
}
