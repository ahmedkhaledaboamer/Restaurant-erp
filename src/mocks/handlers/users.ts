import { http, HttpResponse } from 'msw'
import type { BulkUserAction, UserPayload, UserStatus } from '@/features/users/schemas/user.schema'
import { db, persist, type UserRecord } from '../db'
import {
  applyListQuery,
  audit,
  diff,
  fail,
  publicUser,
  requirePermission,
  simulate,
  uid,
} from '../utils'

const api = (path: string) => `*/api${path}`
const AUDITED: (keyof UserRecord)[] = [
  'name',
  'email',
  'phone',
  'roleId',
  'branchIds',
  'language',
  'status',
]

const roleName = (id: string) => db.roles.find((r) => r.id === id)?.nameEn ?? id

function findUser(id: string) {
  const user = db.users.find((u) => u.id === id)
  if (!user) throw fail(404, 'NOT_FOUND', 'User not found.')
  return user
}

function assertUniqueEmail(email: string, exceptId?: string) {
  if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase() && u.id !== exceptId)) {
    throw fail(409, 'EMAIL_TAKEN', 'Email already in use.', { email: 'validation.emailTaken' })
  }
}

/** Human-readable diff (role names instead of ids). */
const readable = (changes: ReturnType<typeof diff>) =>
  changes.map((c) =>
    c.field === 'roleId'
      ? { field: 'role', before: roleName(String(c.before)), after: roleName(String(c.after)) }
      : c,
  )

export const userHandlers = [
  http.get(api('/users'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'users.view')
    const result = applyListQuery(db.users, new URL(request.url), {
      search: (u) => [u.name, u.email, u.phone],
      filters: {
        role: { type: 'in', get: (u) => u.roleId },
        branch: { type: 'in', get: (u) => u.branchIds },
        status: { type: 'in', get: (u) => u.status },
        lastLogin: { type: 'dateRange', get: (u) => u.lastLoginAt },
      },
      sorters: {
        name: (u) => u.name,
        email: (u) => u.email,
        phone: (u) => u.phone,
        role: (u) => roleName(u.roleId),
        status: (u) => u.status,
        lastLoginAt: (u) => (u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : null),
        createdAt: (u) => new Date(u.createdAt).getTime(),
      },
      defaultSort: [{ id: 'createdAt', desc: true }],
    })
    return HttpResponse.json({ ...result, data: result.data.map(publicUser) })
  }),

  http.get(api('/users/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, 'users.view')
    return HttpResponse.json(publicUser(findUser(String(params.id))))
  }),

  http.post(api('/users'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'users.create')
    const body = (await request.json()) as UserPayload
    assertUniqueEmail(body.email)
    const now = new Date().toISOString()
    const user: UserRecord = {
      id: uid('usr'),
      name: body.name,
      email: body.email,
      phone: body.phone,
      roleId: body.roleId,
      branchIds: body.branchIds,
      language: body.language,
      status: body.status,
      avatarUrl: body.avatarUrl,
      hasPin: Boolean(body.pin),
      pin: body.pin ?? null,
      password: 'Apex@1234',
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    }
    db.users.unshift(user)
    audit(actor, 'created', 'users', { id: user.id, label: user.name }, [
      { field: 'name', before: null, after: user.name },
      { field: 'email', before: null, after: user.email },
      { field: 'role', before: null, after: roleName(user.roleId) },
      { field: 'status', before: null, after: user.status },
    ])
    persist()
    return HttpResponse.json(publicUser(user), { status: 201 })
  }),

  http.patch(api('/users/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'users.edit')
    const user = findUser(String(params.id))
    const body = (await request.json()) as Partial<UserPayload>
    if (body.email) assertUniqueEmail(body.email, user.id)
    if (user.id === actor.id && body.status === 'inactive') {
      return fail(400, 'CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account.')
    }
    const before = { ...user }
    const { pin, ...rest } = body
    Object.assign(user, rest, { updatedAt: new Date().toISOString() })
    const changes = readable(diff(before, user, AUDITED))
    if (pin) {
      user.pin = pin
      user.hasPin = true
      changes.push({ field: 'pin', before: '••••', after: '••••' })
    }
    if (body.avatarUrl !== undefined && body.avatarUrl !== before.avatarUrl) {
      changes.push({
        field: 'avatar',
        before: before.avatarUrl ? 'image' : null,
        after: body.avatarUrl ? 'image' : null,
      })
    }
    audit(actor, 'updated', 'users', { id: user.id, label: user.name }, changes)
    persist()
    return HttpResponse.json(publicUser(user))
  }),

  http.post(api('/users/:id/status'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'users.edit')
    const user = findUser(String(params.id))
    const { status } = (await request.json()) as { status: UserStatus }
    if (user.id === actor.id && status === 'inactive') {
      return fail(400, 'CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account.')
    }
    const before = user.status
    user.status = status
    user.updatedAt = new Date().toISOString()
    audit(actor, 'updated', 'users', { id: user.id, label: user.name }, [
      { field: 'status', before, after: status },
    ])
    persist()
    return HttpResponse.json(publicUser(user))
  }),

  http.post(api('/users/:id/reset-pin'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'users.resetPin')
    const user = findUser(String(params.id))
    const pin = String(Math.floor(1000 + Math.random() * 9000))
    user.pin = pin
    user.hasPin = true
    user.updatedAt = new Date().toISOString()
    audit(actor, 'updated', 'users', { id: user.id, label: user.name }, [
      { field: 'pin', before: '••••', after: '•••• (reset)' },
    ])
    persist()
    return HttpResponse.json({ pin })
  }),

  http.delete(api('/users/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'users.delete')
    const user = findUser(String(params.id))
    if (user.id === actor.id)
      return fail(400, 'CANNOT_DELETE_SELF', 'You cannot delete your own account.')
    db.users = db.users.filter((u) => u.id !== user.id)
    audit(actor, 'deleted', 'users', { id: user.id, label: user.name }, [
      { field: 'name', before: user.name, after: null },
      { field: 'email', before: user.email, after: null },
      { field: 'role', before: roleName(user.roleId), after: null },
    ])
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(api('/users/bulk'), async ({ request }) => {
    await simulate('write')
    const { action, ids } = (await request.json()) as { action: BulkUserAction; ids: string[] }
    const actor = requirePermission(request, action === 'delete' ? 'users.delete' : 'users.edit')
    const targets = db.users.filter((u) => ids.includes(u.id) && u.id !== actor.id)
    if (action === 'delete') {
      db.users = db.users.filter((u) => !targets.includes(u))
    } else {
      const status: UserStatus = action === 'activate' ? 'active' : 'inactive'
      for (const u of targets) {
        if (u.status === status) continue
        audit(actor, 'updated', 'users', { id: u.id, label: u.name }, [
          { field: 'status', before: u.status, after: status },
        ])
        u.status = status
        u.updatedAt = new Date().toISOString()
      }
    }
    if (action === 'delete') {
      for (const u of targets)
        audit(actor, 'deleted', 'users', { id: u.id, label: u.name }, [
          { field: 'name', before: u.name, after: null },
        ])
    }
    persist()
    return HttpResponse.json({ affected: targets.length })
  }),
]
