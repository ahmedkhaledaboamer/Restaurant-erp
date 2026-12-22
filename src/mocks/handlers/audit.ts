import { http, HttpResponse } from 'msw'
import { db } from '../db'
import { applyListQuery, currentUser, fail, permissionsOf, simulate } from '../utils'

const api = (path: string) => `*/api${path}`

export const auditHandlers = [
  http.get(api('/audit-logs'), async ({ request }) => {
    await simulate()
    const user = currentUser(request)
    const url = new URL(request.url)
    // Users may always read their own activity; everything else needs audit.view
    const ownOnly = url.searchParams.get('user') === user.id
    const canView = permissionsOf(user).includes('audit.view')
    const canViewUsers = permissionsOf(user).includes('users.view')
    if (!canView && !ownOnly && !(canViewUsers && url.searchParams.get('user'))) {
      throw fail(403, 'FORBIDDEN', 'Missing permission: audit.view')
    }
    return HttpResponse.json(
      applyListQuery(db.audit, url, {
        search: (l) => [l.actor.name, l.record?.label, l.record?.id, l.ip, l.module, l.action],
        filters: {
          user: { type: 'in', get: (l) => l.actor.id },
          action: { type: 'in', get: (l) => l.action },
          module: { type: 'in', get: (l) => l.module },
          branch: { type: 'in', get: (l) => l.branchId },
          date: { type: 'dateRange', get: (l) => l.createdAt },
        },
        sorters: {
          createdAt: (l) => new Date(l.createdAt).getTime(),
          user: (l) => l.actor.name,
          action: (l) => l.action,
          module: (l) => l.module,
          record: (l) => l.record?.label ?? null,
          ip: (l) => l.ip,
        },
        defaultSort: [{ id: 'createdAt', desc: true }],
      }),
    )
  }),

  http.get(api('/audit-logs/:id'), async ({ request, params }) => {
    await simulate()
    currentUser(request)
    const entry = db.audit.find((l) => l.id === params.id)
    if (!entry) return fail(404, 'NOT_FOUND', 'Audit entry not found.')
    return HttpResponse.json(entry)
  }),
]
