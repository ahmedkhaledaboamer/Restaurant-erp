import { http, HttpResponse } from 'msw'
import type {
  Branch,
  BranchPayload,
  RestaurantProfile,
} from '@/features/settings/schemas/settings.schema'
import { db, persist } from '../db'
import { applyListQuery, audit, diff, fail, requirePermission, simulate, uid } from '../utils'

const api = (path: string) => `*/api${path}`

const PROFILE_FIELDS: (keyof RestaurantProfile)[] = [
  'nameEn',
  'nameAr',
  'email',
  'phone',
  'address',
  'trn',
  'vatPercent',
  'serviceChargePercent',
  'pricesIncludeVat',
  'openingHours',
]
const BRANCH_FIELDS: (keyof Branch)[] = [
  'code',
  'nameEn',
  'nameAr',
  'address',
  'phone',
  'email',
  'managerName',
  'tablesCount',
  'isMain',
  'status',
]

function assertUniqueCode(code: string, exceptId?: string) {
  if (db.branches.some((b) => b.code === code && b.id !== exceptId)) {
    throw fail(409, 'BRANCH_CODE_TAKEN', 'Branch code already exists.', {
      code: 'validation.codeTaken',
    })
  }
}

function ensureSingleMain(branch: Branch) {
  if (branch.isMain) for (const b of db.branches) if (b.id !== branch.id) b.isMain = false
}

export const settingsHandlers = [
  http.get(api('/settings/profile'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'settings.view')
    return HttpResponse.json(db.profile)
  }),

  http.put(api('/settings/profile'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'settings.edit')
    const body = (await request.json()) as RestaurantProfile
    const before = db.profile
    db.profile = { ...body, currency: 'AED' }
    const changes = diff(before, db.profile, PROFILE_FIELDS).map((c) =>
      c.field === 'openingHours'
        ? { field: 'openingHours', before: 'previous schedule', after: 'updated schedule' }
        : c,
    )
    if (before.logoUrl !== db.profile.logoUrl)
      changes.push({
        field: 'logo',
        before: before.logoUrl ? 'image' : null,
        after: db.profile.logoUrl ? 'image' : null,
      })
    audit(
      actor,
      'updated',
      'settings',
      { id: 'settings_profile', label: 'Restaurant profile' },
      changes,
    )
    persist()
    return HttpResponse.json(db.profile)
  }),

  // Public: the PIN-login screen on a shared POS tablet lists branches before sign-in
  http.get(api('/branches/options'), async () => {
    await simulate('auth')
    return HttpResponse.json(db.branches)
  }),

  http.get(api('/branches'), async ({ request }) => {
    await simulate()
    requirePermission(request, 'settings.view')
    return HttpResponse.json(
      applyListQuery(db.branches, new URL(request.url), {
        search: (b) => [b.code, b.nameEn, b.nameAr, b.address, b.managerName, b.phone],
        filters: { status: { type: 'in', get: (b) => b.status } },
        sorters: {
          code: (b) => b.code,
          name: (b) => b.nameEn,
          manager: (b) => b.managerName || null,
          tablesCount: (b) => b.tablesCount,
          status: (b) => b.status,
          createdAt: (b) => new Date(b.createdAt).getTime(),
        },
        defaultSort: [{ id: 'code', desc: false }],
      }),
    )
  }),

  http.post(api('/branches'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'settings.edit')
    const body = (await request.json()) as BranchPayload
    assertUniqueCode(body.code)
    const now = new Date().toISOString()
    const branch: Branch = { ...body, id: uid('br'), createdAt: now, updatedAt: now }
    db.branches.push(branch)
    ensureSingleMain(branch)
    // Owners automatically get access to new branches
    for (const u of db.users)
      if (u.roleId === 'role_owner' && !u.branchIds.includes(branch.id)) u.branchIds.push(branch.id)
    audit(actor, 'created', 'settings', { id: branch.id, label: `Branch ${branch.code}` }, [
      { field: 'code', before: null, after: branch.code },
      { field: 'nameEn', before: null, after: branch.nameEn },
    ])
    persist()
    return HttpResponse.json(branch, { status: 201 })
  }),

  http.patch(api('/branches/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'settings.edit')
    const branch = db.branches.find((b) => b.id === params.id)
    if (!branch) return fail(404, 'NOT_FOUND', 'Branch not found.')
    const body = (await request.json()) as Partial<BranchPayload>
    if (body.code) assertUniqueCode(body.code, branch.id)
    if (branch.isMain && body.status === 'inactive') {
      return fail(400, 'MAIN_BRANCH_INACTIVE', 'The main branch cannot be deactivated.')
    }
    const before = { ...branch }
    Object.assign(branch, body, { updatedAt: new Date().toISOString() })
    ensureSingleMain(branch)
    audit(
      actor,
      'updated',
      'settings',
      { id: branch.id, label: `Branch ${branch.code}` },
      diff(before, branch, BRANCH_FIELDS),
    )
    persist()
    return HttpResponse.json(branch)
  }),
]
