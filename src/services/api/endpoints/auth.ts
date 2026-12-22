import type {
  AuthSession,
  LoginRequest,
  MeResponse,
  PinLoginRequest,
  StaffMember,
} from '@/features/auth/schemas/auth.schema'
import { http } from '../client'
import { toSearchParams } from '../query-string'

export const authApi = {
  login: (body: LoginRequest) => http.post<AuthSession>('/auth/login', body),
  pinLogin: (body: PinLoginRequest) => http.post<AuthSession>('/auth/pin-login', body),
  staff: (branchId?: string | null) =>
    http.get<StaffMember[]>('/auth/staff', { params: toSearchParams({ branchId }) }),
  me: () => http.get<MeResponse>('/auth/me'),
  verifyPin: (pin: string) => http.post<void>('/auth/verify-pin', { pin }),
  logout: () => http.post<void>('/auth/logout'),
}
