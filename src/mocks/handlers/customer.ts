import { http, HttpResponse } from 'msw'
import {
  ADDRESS_LABELS,
  type Address,
  type AddressPayload,
  type Customer,
  type CustomerSession,
  type OtpRequestResult,
} from '@/features/customer-account/schemas/customer.schema'
import { db, persist } from '../db'
import { addPoints, customerTokenFor, customerView, loyaltySummary, requireCustomer } from '../shop'
import { fail, simulate, uid } from '../utils'

const api = (path: string) => `*/api${path}`

const OTP_TTL_S = 300
const OTP_RESEND_S = 30
const OTP_MAX_ATTEMPTS = 5
/** Welcome bonus from the loyalty program settings (0 while the program is off). */
const welcomePoints = () => (db.people.loyalty.enabled ? db.people.loyalty.welcomePoints : 0)

/** "+971 50 123 4567", "0501234567", "501234567" → "+971501234567" (null when not a UAE mobile) */
function normalizeMobile(raw: string) {
  const digits = raw.replace(/[^\d+]/g, '')
  const local = digits.replace(/^\+?971/, '').replace(/^0/, '')
  return /^5\d{8}$/.test(local) ? `+971${local}` : null
}

function addressesOf(customerId: string) {
  return (db.shop.addresses[customerId] ??= [])
}

function findAddress(customerId: string, id: string) {
  const address = addressesOf(customerId).find((a) => a.id === id)
  if (!address) throw fail(404, 'ADDRESS_NOT_FOUND', 'This address no longer exists.')
  return address
}

function validateAddress(body: Partial<AddressPayload>) {
  const fieldErrors: Record<string, string> = {}
  if (!ADDRESS_LABELS.includes(body.label as never)) fieldErrors.label = 'validation.required'
  if (!db.shop.zones.some((z) => z.id === body.zoneId))
    fieldErrors.zoneId = 'validation.zoneRequired'
  if ((body.building ?? '').trim().length < 2) fieldErrors.building = 'validation.minChars2'
  if (!(body.apartment ?? '').trim()) fieldErrors.apartment = 'validation.required'
  if (Object.keys(fieldErrors).length)
    throw fail(422, 'VALIDATION_ERROR', 'Check the address details.', fieldErrors)
  return {
    label: body.label!,
    zoneId: body.zoneId!,
    building: body.building!.trim(),
    apartment: body.apartment!.trim(),
    street: (body.street ?? '').trim(),
    landmark: (body.landmark ?? '').trim(),
    lat: body.lat ?? null,
    lng: body.lng ?? null,
  }
}

function makeDefault(customerId: string, id: string) {
  for (const a of addressesOf(customerId)) a.isDefault = a.id === id
}

export const customerHandlers = [
  /* ─── Phone + OTP login ─────────────────────────────────────────────────── */

  http.post(api('/public/auth/otp'), async ({ request }) => {
    await simulate('auth')
    const { phone: raw = '' } = (await request.json()) as { phone?: string }
    const phone = normalizeMobile(raw)
    if (!phone)
      throw fail(422, 'VALIDATION_ERROR', 'Enter a valid UAE mobile number.', {
        phone: 'validation.uaeMobile',
      })

    const now = Date.now()
    const previous = db.shop.otps.find((o) => o.phone === phone)
    if (previous) {
      const elapsed = Math.floor((now - new Date(previous.sentAt).getTime()) / 1000)
      if (elapsed < OTP_RESEND_S)
        throw fail(
          429,
          'OTP_RATE_LIMITED',
          'Please wait before requesting a new code.',
          undefined,
          {
            retryAfter: OTP_RESEND_S - elapsed,
          },
        )
    }
    const code = String(Math.floor(100000 + Math.random() * 900000))
    const record = {
      requestId: uid('otp'),
      phone,
      code,
      expiresAt: new Date(now + OTP_TTL_S * 1000).toISOString(),
      attempts: 0,
      sentAt: new Date(now).toISOString(),
    }
    db.shop.otps = [...db.shop.otps.filter((o) => o.phone !== phone), record]
    persist()
    const result: OtpRequestResult = {
      requestId: record.requestId,
      expiresInSeconds: OTP_TTL_S,
      resendInSeconds: OTP_RESEND_S,
      // Only the mock sends the code back, so it can be shown in a development toast
      devCode: code,
    }
    return HttpResponse.json(result, { status: 201 })
  }),

  http.post(api('/public/auth/otp/verify'), async ({ request }) => {
    await simulate('auth')
    const { requestId, code } = (await request.json()) as { requestId?: string; code?: string }
    const record = db.shop.otps.find((o) => o.requestId === requestId)
    if (!record || new Date(record.expiresAt).getTime() < Date.now())
      throw fail(410, 'OTP_EXPIRED', 'This code has expired. Request a new one.')
    if (record.attempts >= OTP_MAX_ATTEMPTS)
      throw fail(429, 'OTP_LOCKED', 'Too many attempts. Request a new code.')
    if (record.code !== code) {
      record.attempts += 1
      persist()
      const attemptsLeft = OTP_MAX_ATTEMPTS - record.attempts
      if (attemptsLeft <= 0) throw fail(429, 'OTP_LOCKED', 'Too many attempts. Request a new code.')
      throw fail(422, 'OTP_INVALID', 'The code is not correct.', undefined, { attemptsLeft })
    }

    db.shop.otps = db.shop.otps.filter((o) => o !== record)
    let customer = db.shop.customers.find((c) => c.phone === record.phone)
    const isNew = !customer
    if (!customer) {
      const created: Customer = {
        id: uid('cus'),
        name: '',
        phone: record.phone,
        email: '',
        language: request.headers.get('Accept-Language')?.startsWith('ar') ? 'ar' : 'en',
        createdAt: new Date().toISOString(),
        points: 0,
        lifetimePoints: 0,
        tier: 'silver',
      }
      db.shop.customers.push(created)
      db.shop.loyalty[created.id] = [
        {
          id: uid('ltx'),
          type: 'bonus',
          points: welcomePoints(),
          orderNumber: null,
          descriptionEn: 'Welcome bonus',
          descriptionAr: 'مكافأة الترحيب',
          createdAt: created.createdAt,
        },
      ]
      addPoints(created, welcomePoints())
      db.shop.coupons[created.id] = ['FAMILY25']
      customer = created
    }
    persist()
    const session: CustomerSession = { token: customerTokenFor(customer.id), customer, isNew }
    return HttpResponse.json(session)
  }),

  http.post(api('/public/auth/logout'), async () => {
    await simulate('auth')
    return new HttpResponse(null, { status: 204 })
  }),

  /* ─── Profile ───────────────────────────────────────────────────────────── */

  http.get(api('/public/me'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(requireCustomer(request))
  }),

  http.patch(api('/public/me'), async ({ request }) => {
    await simulate('write')
    const customer = requireCustomer(request)
    const body = (await request.json()) as Partial<Pick<Customer, 'name' | 'email' | 'language'>>
    const fieldErrors: Record<string, string> = {}
    const name = body.name?.trim()
    const email = body.email?.trim()
    if (name !== undefined && name.length < 2) fieldErrors.name = 'validation.minChars2'
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = 'validation.email'
    if (Object.keys(fieldErrors).length)
      throw fail(422, 'VALIDATION_ERROR', 'Check your details.', fieldErrors)
    if (name !== undefined) customer.name = name
    if (email !== undefined) customer.email = email
    if (body.language === 'en' || body.language === 'ar') customer.language = body.language
    persist()
    return HttpResponse.json(customer)
  }),

  http.get(api('/public/me/orders'), async ({ request }) => {
    await simulate()
    const customer = requireCustomer(request)
    const orders = db.orders
      .filter((o) => o.customer?.id === customer.id)
      .map((o) => customerView(o))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return HttpResponse.json(orders)
  }),

  http.get(api('/public/me/loyalty'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(loyaltySummary(requireCustomer(request)))
  }),

  /* ─── Addresses ─────────────────────────────────────────────────────────── */

  http.get(api('/public/me/addresses'), async ({ request }) => {
    await simulate()
    return HttpResponse.json(addressesOf(requireCustomer(request).id))
  }),

  http.post(api('/public/me/addresses'), async ({ request }) => {
    await simulate('write')
    const customer = requireCustomer(request)
    const body = (await request.json()) as Partial<AddressPayload>
    const list = addressesOf(customer.id)
    if (list.length >= 10) throw fail(422, 'ADDRESS_LIMIT', 'You can save up to 10 addresses.')
    const address: Address = { id: uid('adr'), ...validateAddress(body), isDefault: false }
    list.push(address)
    if (body.isDefault || list.length === 1) makeDefault(customer.id, address.id)
    persist()
    return HttpResponse.json(address, { status: 201 })
  }),

  http.patch(api('/public/me/addresses/:id'), async ({ params, request }) => {
    await simulate('write')
    const customer = requireCustomer(request)
    const address = findAddress(customer.id, String(params.id))
    const body = (await request.json()) as Partial<AddressPayload>
    Object.assign(address, validateAddress({ ...address, ...body }))
    if (body.isDefault) makeDefault(customer.id, address.id)
    persist()
    return HttpResponse.json(address)
  }),

  http.delete(api('/public/me/addresses/:id'), async ({ params, request }) => {
    await simulate('write')
    const customer = requireCustomer(request)
    const address = findAddress(customer.id, String(params.id))
    const rest = addressesOf(customer.id).filter((a) => a.id !== address.id)
    if (address.isDefault && rest[0]) rest[0].isDefault = true
    db.shop.addresses[customer.id] = rest
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(api('/public/me/addresses/:id/default'), async ({ params, request }) => {
    await simulate('write')
    const customer = requireCustomer(request)
    const address = findAddress(customer.id, String(params.id))
    makeDefault(customer.id, address.id)
    persist()
    return HttpResponse.json(addressesOf(customer.id))
  }),
]
