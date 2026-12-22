import type { ListQuery } from './types'

/**
 * Serializes a ListQuery into the REST query-string contract:
 *
 *   page=1&pageSize=20&sort=name:asc,lastLoginAt:desc&q=ali
 *   &role=owner,manager            (select / multi-select)
 *   &lastLoginFrom=2025-01-01&lastLoginTo=2025-01-31   (date range)
 *   &amountMin=10&amountMax=200     (number range)
 */
export function serializeListQuery(query: ListQuery): URLSearchParams {
  const params = new URLSearchParams()
  params.set('page', String(query.page))
  params.set('pageSize', String(query.pageSize))
  if (query.sort?.length) {
    params.set('sort', query.sort.map((s) => `${s.id}:${s.desc ? 'desc' : 'asc'}`).join(','))
  }
  if (query.q?.trim()) params.set('q', query.q.trim())

  for (const [key, value] of Object.entries(query.filters ?? {})) {
    if (value == null) continue
    if (typeof value === 'string') {
      if (value) params.set(key, value)
    } else if (Array.isArray(value)) {
      if (value.length) params.set(key, value.join(','))
    } else if ('from' in value || 'to' in value) {
      if (value.from) params.set(`${key}From`, value.from)
      if (value.to) params.set(`${key}To`, value.to)
    } else if ('min' in value || 'max' in value) {
      if (value.min != null) params.set(`${key}Min`, String(value.min))
      if (value.max != null) params.set(`${key}Max`, String(value.max))
    }
  }
  return params
}

export function toSearchParams(
  input: Record<string, string | number | boolean | null | undefined>,
): URLSearchParams {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(input)) {
    if (v != null && v !== '') params.set(k, String(v))
  }
  return params
}
