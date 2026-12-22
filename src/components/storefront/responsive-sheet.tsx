import * as DialogPrimitive from '@radix-ui/react-dialog'
import { AnimatePresence, m } from 'framer-motion'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

interface ResponsiveSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Runs after the closing animation (e.g. navigate away from an item route) */
  onExitComplete?: () => void
  title: ReactNode
  description?: ReactNode
  /** Keep the title for screen readers only (when the content shows its own heading) */
  hideTitle?: boolean
  /** Content shown above the scroll area, edge to edge (e.g. a photo gallery) */
  media?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg'
  className?: string
}

const spring = { type: 'spring', damping: 34, stiffness: 380, mass: 0.9 } as const

/**
 * A bottom sheet on phones, a centred modal from `sm` up. Focus trap, Esc and outside-click
 * come from Radix Dialog; the motion from framer-motion (and respects reduced motion).
 */
export function ResponsiveSheet({
  open,
  onOpenChange,
  onExitComplete,
  title,
  description,
  hideTitle,
  media,
  children,
  footer,
  size = 'md',
  className,
}: ResponsiveSheetProps) {
  const { t } = useTranslation()
  const isModal = useMediaQuery('(min-width: 640px)')

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence onExitComplete={onExitComplete}>
        {open && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <m.div
                className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              />
            </DialogPrimitive.Overlay>
            <div
              className={cn(
                'pointer-events-none fixed inset-0 z-50 flex',
                isModal ? 'items-center justify-center p-6' : 'items-end',
              )}
            >
              <DialogPrimitive.Content
                asChild
                forceMount
                {...(description ? {} : { 'aria-describedby': undefined })}
                onOpenAutoFocus={(e) => {
                  // Focus the sheet itself, not the first input (no keyboard popping up on phones)
                  e.preventDefault()
                  ;(e.currentTarget as HTMLElement | null)?.focus()
                }}
              >
                <m.div
                  tabIndex={-1}
                  className={cn(
                    'pointer-events-auto relative flex w-full flex-col overflow-hidden bg-background shadow-2xl outline-none',
                    isModal
                      ? cn('max-h-[88vh] rounded-3xl', size === 'lg' ? 'max-w-2xl' : 'max-w-lg')
                      : 'max-h-[92dvh] rounded-t-[28px]',
                    className,
                  )}
                  initial={isModal ? { opacity: 0, scale: 0.96, y: 16 } : { y: '100%' }}
                  animate={isModal ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
                  exit={isModal ? { opacity: 0, scale: 0.97, y: 8 } : { y: '100%' }}
                  transition={isModal ? { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] } : spring}
                >
                  {!isModal && (
                    <div
                      aria-hidden
                      className="absolute inset-x-0 top-0 z-20 flex justify-center pt-2"
                    >
                      <span className="h-1.5 w-10 rounded-full bg-white/80 mix-blend-luminosity shadow-sm dark:bg-white/40" />
                    </div>
                  )}
                  <DialogPrimitive.Close
                    className="absolute end-3 top-3 z-20 grid size-11 place-items-center rounded-full bg-background/85 text-foreground shadow-soft backdrop-blur transition hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    aria-label={t('common.close')}
                  >
                    <X className="size-5" />
                  </DialogPrimitive.Close>

                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    {media}
                    <div className={cn('px-5 pb-5 sm:px-6', media ? 'pt-5' : 'pt-6')}>
                      <DialogPrimitive.Title
                        className={cn(
                          'pe-12 text-xl font-bold tracking-tight sm:text-2xl',
                          hideTitle && 'sr-only',
                        )}
                      >
                        {title}
                      </DialogPrimitive.Title>
                      {description ? (
                        <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">
                          {description}
                        </DialogPrimitive.Description>
                      ) : null}
                      {children}
                    </div>
                  </div>

                  {footer ? (
                    <div className="border-t bg-background/95 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-6">
                      {footer}
                    </div>
                  ) : null}
                </m.div>
              </DialogPrimitive.Content>
            </div>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  )
}
