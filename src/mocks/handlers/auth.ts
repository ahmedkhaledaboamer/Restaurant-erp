import { http, HttpResponse } from 'msw'
import type {
  LoginRequest,
  PinLoginRequest,
  StaffMember,
} from '@/features/auth/schemas/auth.schema'
import { db, persist } from '../db'
import {
  audit,
  currentUser,
  fail,
  permissionsOf,
  simulate,
  tokenFor,
  toSessionUser,
} from '../utils'

const api = (path: string) => `*/api${path}`

export const authHandlers = [
  http.post(api('/auth/login'), async ({ request }) => {
    await simulate('auth')
    const body = (await request.json()) as LoginRequest
    const user = db.users.find((u) => u.email.toLowerCase() === body.email.trim().toLowerCase())
    if (!user || user.password !== body.password) {
      if (user) audit(user, 'loginFailed', 'auth', null)
      return fail(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.')
    }
    if (user.status !== 'active') return fail(403, 'ACCOUNT_INACTIVE', 'This account is inactive.')

    user.lastLoginAt = new Date().toISOString()
    audit(user, 'login', 'auth', null)
    persist()
    return HttpResponse.json({
      token: tokenFor(user.id),
      user: toSessionUser(user),
      permissions: permissionsOf(user),
    })
  }),

  http.post(api('/auth/pin-login'), async ({ request }) => {
    await simulate('auth')
    const body = (await request.json()) as PinLoginRequest
    const user = db.users.find((u) => u.id === body.userId)
    if (!user || user.status !== 'active') return fail(404, 'NOT_FOUND', 'User not found.')
    if (!user.pin || user.pin !== body.pin) {
      audit(user, 'loginFailed', 'auth', null)
      return fail(401, 'INVALID_PIN', 'Incorrect PIN.')
    }
    user.lastLoginAt = new Date().toISOString()
    audit(user, 'login', 'auth', null)
    persist()
    return HttpResponse.json({
      token: tokenFor(user.id),
      user: toSessionUser(user),
      permissions: permissionsOf(user),
    })
  }),

  http.get(api('/auth/staff'), async ({ request }) => {
    await simulate('auth')
    const branchId = new URL(request.url).searchParams.get('branchId')
    const staff: StaffMember[] = db.users
      .filter(
        (u) => u.status === 'active' && u.pin && (!branchId || u.branchIds.includes(branchId)),
      )
      .map((u) => {
        const role = db.roles.find((r) => r.id === u.roleId)
        return {
          id: u.id,
          name: u.name,
          avatarUrl: u.avatarUrl,
          roleNameEn: role?.nameEn ?? '',
          roleNameAr: role?.nameAr ?? '',
          roleColor: role?.color ?? 'slate',
          pinLength: u.pin!.length,
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name))
    return HttpResponse.json(staff)
  }),

  http.get(api('/auth/me'), async ({ request }) => {
    await simulate('auth')
    const user = currentUser(request)
    return HttpResponse.json({ user: toSessionUser(user), permissions: permissionsOf(user) })
  }),

  http.post(api('/auth/verify-pin'), async ({ request }) => {
    await simulate('auth')
    const user = currentUser(request)
    const { pin } = (await request.json()) as { pin: string }
    if (!user.pin || user.pin !== pin) return fail(401, 'INVALID_PIN', 'Incorrect PIN.')
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(api('/auth/logout'), async ({ request }) => {
    await simulate('auth')
    try {
      audit(currentUser(request), 'logout', 'auth', null)
    } catch {
      /* already signed out */
    }
    return new HttpResponse(null, { status: 204 })
  }),
]
