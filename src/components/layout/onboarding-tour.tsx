import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, GraduationCap, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useAppSelector } from '@/app/hooks'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { TOUR_EVENT } from './tour-events'

const storageKey = (userId: string) => `apex.tour.${userId}`

type Status = 'done' | 'skipped'

interface Step {
  key: string
  /** `[data-tour="…"]` to point at; none (or hidden on this screen) = centred card */
  target?: string
}

const STEPS: Step[] = [
  { key: 'nav', target: 'nav' },
  { key: 'branch', target: 'branch' },
  { key: 'search', target: 'search' },
  { key: 'notifications', target: 'notifications' },
  { key: 'user', target: 'user' },
  { key: 'settings' },
]

function readStatus(userId: string): Status | null {
  try {
    return localStorage.getItem(storageKey(userId)) as Status | null
  } catch {
    return null
  }
}

function saveStatus(userId: string, status: Status) {
  try {
    localStorage.setItem(storageKey(userId), status)
  } catch {
    // Storage unavailable: the offer comes back next time, which is harmless
  }
}

function useTargetRect(target: string | undefined, active: boolean) {
  const [rect, setRect] = useState<DOMRect | null>(null)
  useLayoutEffect(() => {
    if (!active || !target) {
      setRect(null)
      return
    }
    const measure = () => {
      const el = document.querySelector(`[data-tour="${target}"]`)
      const r = el?.getBoundingClientRect()
      setRect(r && r.width > 0 && r.height > 0 ? r : null)
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [target, active])
  return rect
}

const CARD_W = 320
const GAP = 12

/** Where the step card goes: beside the target when there is room, otherwise below / centred. */
function cardPosition(rect: DOMRect | null, rtl: boolean): React.CSSProperties {
  if (!rect) return { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
  const vw = window.innerWidth
  const vh = window.innerHeight
  const clampX = (x: number) => Math.min(Math.max(GAP, x), vw - CARD_W - GAP)
  // Tall target (the sidebar): beside it
  if (rect.height > vh * 0.5) {
    const left = rtl ? rect.left - CARD_W - GAP : rect.right + GAP
    return { left: clampX(left), top: Math.min(rect.top + 96, vh - 260) }
  }
  const below = rect.bottom + GAP
  const left = rtl ? rect.right - CARD_W : rect.left
  return { left: clampX(left), top: Math.min(below, vh - 240) }
}

/**
 * First sign-in tour for the owner: a small, non-blocking offer, then a few spotlighted steps
 * (sidebar, branch, search, alerts, account, settings). Skippable at any point, remembered per
 * user, and restartable from the command palette or Preferences.
 */
export function OnboardingTour() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const user = useAppSelector((s) => s.auth.user)
  const [phase, setPhase] = useState<'idle' | 'offer' | 'running'>('idle')
  const [index, setIndex] = useState(0)
  const cardRef = useRef<HTMLDivElement>(null)
  const step = STEPS[index]!
  const rect = useTargetRect(step.target, phase === 'running')
  const rtl = i18n.dir() === 'rtl'

  // Offer it once to the owner
  useEffect(() => {
    if (!user || user.roleKey !== 'owner' || readStatus(user.id)) return
    const id = window.setTimeout(() => setPhase('offer'), 1200)
    return () => window.clearTimeout(id)
  }, [user])

  // Restart on request
  useEffect(() => {
    const start = () => {
      setIndex(0)
      setPhase('running')
    }
    window.addEventListener(TOUR_EVENT, start)
    return () => window.removeEventListener(TOUR_EVENT, start)
  }, [])

  const finish = useCallback(
    (status: Status) => {
      if (user) saveStatus(user.id, status)
      setPhase('idle')
    },
    [user],
  )

  useEffect(() => {
    if (phase !== 'running') return
    cardRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish('skipped')
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const forward = (e.key === 'ArrowRight') !== rtl
        setIndex((i) => Math.min(STEPS.length - 1, Math.max(0, i + (forward ? 1 : -1))))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, index, finish, rtl])

  if (phase === 'idle' || !user) return null

  if (phase === 'offer')
    return createPortal(
      <div
        role="dialog"
        aria-labelledby="tour-offer-title"
        className="fixed bottom-4 end-4 z-[65] w-[calc(100%-2rem)] max-w-sm animate-fade-in-up rounded-xl border bg-popover p-4 shadow-elevated"
        data-testid="tour-offer"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <GraduationCap className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <p id="tour-offer-title" className="font-semibold">
              {t('tour.offerTitle', { name: user.name.split(' ')[0] })}
            </p>
            <p className="text-sm text-muted-foreground">{t('tour.offerBody')}</p>
          </div>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => finish('skipped')}>
            {t('tour.skip')}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setIndex(0)
              setPhase('running')
            }}
          >
            {t('tour.start')}
          </Button>
        </div>
      </div>,
      document.body,
    )

  const last = index === STEPS.length - 1
  const pad = 6
  return createPortal(
    <div className="fixed inset-0 z-[65]" data-testid="tour">
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-xl ring-2 ring-primary transition-all duration-300"
          style={{
            left: rect.left - pad,
            top: rect.top - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.55)',
          }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-black/55" />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
        className={cn(
          'fixed w-[320px] max-w-[calc(100vw-24px)] rounded-xl border bg-popover p-4 shadow-elevated outline-none',
          'animate-fade-in-up',
        )}
        style={cardPosition(rect, rtl)}
      >
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-primary">
            {t('tour.progress', { current: index + 1, total: STEPS.length })}
          </span>
          <button
            type="button"
            onClick={() => finish('skipped')}
            className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={t('tour.skip')}
          >
            <X className="size-4" />
          </button>
        </div>
        <h2 id="tour-title" className="font-semibold">
          {t(`tour.steps.${step.key}.title`)}
        </h2>
        <p id="tour-body" className="mt-1 text-sm text-muted-foreground">
          {t(`tour.steps.${step.key}.body`)}
        </p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex gap-1" aria-hidden>
            {STEPS.map((s, i) => (
              <span
                key={s.key}
                className={cn('size-1.5 rounded-full bg-muted', i === index && 'bg-primary')}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {index > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setIndex((i) => i - 1)}>
                <ArrowLeft className="rtl:-scale-x-100" />
                {t('tour.back')}
              </Button>
            )}
            {last ? (
              <Button
                size="sm"
                onClick={() => {
                  finish('done')
                  void navigate({ to: '/settings' })
                }}
              >
                {t('tour.openSettings')}
              </Button>
            ) : (
              <Button size="sm" onClick={() => setIndex((i) => i + 1)}>
                {t('tour.next')}
                <ArrowRight className="rtl:-scale-x-100" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
