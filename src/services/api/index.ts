export { ApiError, configureApiClient, http, isApiError } from './client'
export { API_BASE_URL, SHOW_DEMO_CREDENTIALS, USE_MOCKS } from './config'
export type * from './types'
export { authApi } from './endpoints/auth'
export { usersApi } from './endpoints/users'
export { rolesApi } from './endpoints/roles'
export { auditApi } from './endpoints/audit'
export { branchesApi, settingsApi } from './endpoints/settings'
export { systemConfigApi } from './endpoints/system-config'
export { dashboardApi, notificationsApi } from './endpoints/dashboard'
export { ordersApi, storefrontApi } from './endpoints/storefront'
export { customerApi } from './endpoints/customer'
export { opsApi, type ShiftWithSummary } from './endpoints/ops'
export {
  boSettingsApi,
  inventoryApi,
  menuAdminApi,
  purchasingApi,
  recipesApi,
  stockCountApi,
  suppliersApi,
  wasteApi,
  type ItemPayload,
  type RecipeCostResult,
  type RecipePayload,
} from './endpoints/back-office'
export {
  crmApi,
  hrApi,
  loyaltyApi,
  marketingApi,
  reservationsApi,
  reviewsApi,
  type EmployeeOverview,
  type RangeQuery,
} from './endpoints/people'
export { analyticsApi } from './endpoints/analytics'
export {
  accountingApi,
  expensesApi,
  vatApi,
  type DepositResult,
  type FinanceRange,
  type SettlementSummary,
  type StatementParams,
} from './endpoints/finance'
