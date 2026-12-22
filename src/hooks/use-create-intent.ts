import { useRouter, useRouterState } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * Opens a page's "create" form when the URL asks for it with `?new=1` — how the command palette
 * runs actions such as "Log waste" or "New reservation". The parameter is removed right away (so
 * Back / refresh don't reopen the form); `ready` delays opening until the page can (data loaded,
 * permission known). The form's own permission check still applies.
 */
export function useCreateIntent(open: () => void, ready = true) {
  const router = useRouter()
  const wants = useRouterState({
    select: (s) => String((s.location.search as Record<string, unknown>).new ?? '') === '1',
  })
  const pending = useRef(false)
  const openRef = useRef(open)
  useLayoutEffect(() => {
    openRef.current = open
  })

  useEffect(() => {
    if (!wants) return
    pending.current = true
    const { new: _new, ...rest } = router.state.location.search as Record<string, unknown>
    void router.navigate({ to: '.', search: rest, replace: true } as never)
  }, [wants, router])

  useEffect(() => {
    if (!pending.current || !ready) return
    pending.current = false
    openRef.current()
  }, [ready, wants])
}
