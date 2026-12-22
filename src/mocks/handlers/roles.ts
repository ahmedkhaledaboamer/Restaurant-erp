import { http, HttpResponse } from 'msw'
import type { Role, RolePayload } from '@/features/roles/schemas/role.schema'
import { ALL_PERMISSIONS, type Permission } from '@/lib/modules'
import { db, persist, type RoleRecord } from '../db'
import { audit, diff, fail, requirePermission, simulate, uid } from '../utils'

const api = (path: string) => `*/api${path}`

const withCount = (role: RoleRecord): Role => ({
  ...role,
  usersCount: db.users.filter((u) => u.roleId === role.id).length,
})

function findRole(id: string) {
  const role = db.roles.find((r) => r.id === id)
  if (!role) throw fail(404, 'NOT_FOUND', 'Role not found.')
  return role
}

function assertUniqueName(nameEn: string, exceptId?: string) {
  if (
    db.roles.some(
      (r) => r.nameEn.toLowerCase() === nameEn.trim().toLowerCase() && r.id !== exceptId,
    )
  ) {
    throw fail(409, 'ROLE_NAME_TAKEN', 'A role with this name already exists.', {
      nameEn: 'validation.roleNameTaken',
    })
  }
}

export const roleHandlers = [
  http.get(api('/roles'), async ({ request }) => {
    await simulate()
    // Role names are needed wherever users are listed
    requirePermission(request, ['roles.view', 'users.view'])
    return HttpResponse.json(db.roles.map(withCount))
  }),

  http.get(api('/roles/:id'), async ({ request, params }) => {
    await simulate()
    requirePermission(request, ['roles.view', 'users.view'])
    return HttpResponse.json(withCount(findRole(String(params.id))))
  }),

  http.post(api('/roles'), async ({ request }) => {
    await simulate('write')
    const actor = requirePermission(request, 'roles.create')
    const body = (await request.json()) as RolePayload
    assertUniqueName(body.nameEn)
    const now = new Date().toISOString()
    const role: RoleRecord = {
      id: uid('role'),
      key: null,
      nameEn: body.nameEn,
      nameAr: body.nameAr,
      description: body.description,
      color: body.color,
      isSystem: false,
      permissions: (body.permissions ?? ['dashboard.view']).filter((p) =>
        ALL_PERMISSIONS.includes(p),
      ),
      createdAt: now,
      updatedAt: now,
    }
    db.roles.push(role)
    audit(actor, 'created', 'roles', { id: role.id, label: role.nameEn }, [
      { field: 'name', before: null, after: role.nameEn },
      { field: 'permissions', before: null, after: role.permissions.length },
    ])
    persist()
    return HttpResponse.json(withCount(role), { status: 201 })
  }),

  http.patch(api('/roles/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'roles.edit')
    const role = findRole(String(params.id))
    const body = (await request.json()) as Partial<RolePayload>
    if (body.nameEn) assertUniqueName(body.nameEn, role.id)
    const before = { ...role }
    const { permissions: _ignored, ...rest } = body
    Object.assign(role, rest, { updatedAt: new Date().toISOString() })
    audit(
      actor,
      'updated',
      'roles',
      { id: role.id, label: role.nameEn },
      diff(before, role, ['nameEn', 'nameAr', 'description', 'color']),
    )
    persist()
    return HttpResponse.json(withCount(role))
  }),

  http.put(api('/roles/:id/permissions'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'roles.edit')
    const role = findRole(String(params.id))
    if (role.key === 'owner')
      return fail(400, 'ROLE_LOCKED', 'The Owner role always has full access.')
    const { permissions } = (await request.json()) as { permissions: Permission[] }
    const next = permissions.filter((p) => ALL_PERMISSIONS.includes(p))
    const added = next.filter((p) => !role.permissions.includes(p))
    const removed = role.permissions.filter((p) => !next.includes(p))
    role.permissions = next
    role.updatedAt = new Date().toISOString()
    const changes = []
    if (added.length) changes.push({ field: 'permissionsGranted', before: null, after: added })
    if (removed.length) changes.push({ field: 'permissionsRevoked', before: removed, after: null })
    audit(actor, 'updated', 'roles', { id: role.id, label: role.nameEn }, changes)
    persist()
    return HttpResponse.json(withCount(role))
  }),

  http.delete(api('/roles/:id'), async ({ request, params }) => {
    await simulate('write')
    const actor = requirePermission(request, 'roles.delete')
    const role = findRole(String(params.id))
    if (role.isSystem) return fail(400, 'SYSTEM_ROLE', 'System roles cannot be deleted.')
    const inUse = db.users.filter((u) => u.roleId === role.id).length
    if (inUse > 0) return fail(409, 'ROLE_IN_USE', `Role is assigned to ${inUse} user(s).`)
    db.roles = db.roles.filter((r) => r.id !== role.id)
    audit(actor, 'deleted', 'roles', { id: role.id, label: role.nameEn }, [
      { field: 'name', before: role.nameEn, after: null },
    ])
    persist()
    return new HttpResponse(null, { status: 204 })
  }),
]
