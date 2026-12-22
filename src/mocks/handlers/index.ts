import { analyticsHandlers } from './analytics'
import { auditHandlers } from './audit'
import { boInventoryHandlers } from './bo-inventory'
import { boMenuHandlers } from './bo-menu'
import { boPurchasingHandlers } from './bo-purchasing'
import { authHandlers } from './auth'
import { crmHandlers } from './crm'
import { customerHandlers } from './customer'
import { customerOrderHandlers } from './customer-orders'
import { dashboardHandlers } from './dashboard'
import { financeHandlers } from './finance'
import { hrHandlers } from './hr'
import { opsFloorHandlers } from './ops-floor'
import { opsKdsHandlers } from './ops-kds'
import { opsOrderHandlers } from './ops-orders'
import { opsShiftHandlers } from './ops-shifts'
import { roleHandlers } from './roles'
import { settingsHandlers } from './settings'
import { storefrontHandlers } from './storefront'
import { systemConfigHandlers } from './system-config'
import { userHandlers } from './users'

export const handlers = [
  ...authHandlers,
  ...userHandlers,
  ...roleHandlers,
  ...auditHandlers,
  ...settingsHandlers,
  ...systemConfigHandlers,
  ...dashboardHandlers,
  ...storefrontHandlers,
  ...customerOrderHandlers,
  ...customerHandlers,
  ...opsOrderHandlers,
  ...opsShiftHandlers,
  ...opsFloorHandlers,
  ...opsKdsHandlers,
  ...boMenuHandlers,
  ...boInventoryHandlers,
  ...boPurchasingHandlers,
  ...hrHandlers,
  ...crmHandlers,
  ...analyticsHandlers,
  ...financeHandlers,
]
