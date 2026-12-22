import {
  BadgeDollarSign,
  BookOpen,
  CalendarPlus,
  ClipboardCheck,
  FileText,
  Globe,
  type LucideIcon,
  MapPinned,
  PackageCheck,
  PackageMinus,
  PackagePlus,
  Receipt,
  ShoppingCart,
  Truck,
  UserPlus,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react'
import { SETTINGS_TABS } from '@/features/settings/components/settings-layout'
import type { PermissionCheck, PermissionMode } from '@/hooks/use-permission'

/** A page that is not in the sidebar (module sub-pages and every settings section). */
export interface CommandPage {
  key: string
  /** i18n key; `parent` is shown before it ("Inventory · Waste") */
  label: string
  parent?: string
  to: string
  icon?: LucideIcon
  permission: PermissionCheck | null
  mode?: PermissionMode
}

/** Something to do: opens the right screen with its form ready (`?new=1`, see useCreateIntent). */
export interface CommandAction {
  key: string
  label: string
  icon: LucideIcon
  permission: PermissionCheck
  mode?: PermissionMode
  to: string
  params?: Record<string, string>
  search?: Record<string, string>
  /** Extra words people may type */
  keywords?: string
}

const sub = (
  key: string,
  parent: string,
  to: string,
  permission: PermissionCheck,
  mode?: PermissionMode,
): CommandPage => ({ key, label: `command.sub.${key}`, parent, to, permission, mode })

export const COMMAND_SUB_PAGES: CommandPage[] = [
  sub('ordersDelivery', 'nav.orders', '/orders/delivery', 'orders.view'),
  sub('tablesEditor', 'nav.tables', '/tables/editor', 'tables.create'),
  sub('menuCategories', 'nav.menu', '/menu-management/categories', 'menu.view'),
  sub('menuModifiers', 'nav.menu', '/menu-management/modifiers', 'menu.view'),
  sub('menuDeals', 'nav.menu', '/menu-management/deals', 'menu.view'),
  sub('recipesPreps', 'nav.recipes', '/recipes/preps', 'menu.view'),
  sub('recipesWhatIf', 'nav.recipes', '/recipes/what-if', 'menu.view'),
  sub(
    'inventoryAlerts',
    'nav.inventory',
    '/inventory/alerts',
    ['inventory.view', 'purchasing.view'],
    'any',
  ),
  sub('inventoryCounts', 'nav.inventory', '/inventory/counts', 'inventory.view'),
  sub('inventoryTransfers', 'nav.inventory', '/inventory/transfers', 'inventory.view'),
  sub('inventoryWaste', 'nav.inventory', '/inventory/waste', 'inventory.view'),
  sub('inventoryUsage', 'nav.inventory', '/inventory/usage', 'inventory.view'),
  sub('purchasingReorder', 'nav.purchasing', '/purchasing/reorder', 'purchasing.view'),
  sub('purchasingReceipts', 'nav.purchasing', '/purchasing/receipts', 'purchasing.view'),
  sub('purchasingInvoices', 'nav.purchasing', '/purchasing/invoices', 'purchasing.view'),
  sub('purchasingPayments', 'nav.purchasing', '/purchasing/payments', 'purchasing.view'),
  sub('purchasingReturns', 'nav.purchasing', '/purchasing/returns', 'purchasing.view'),
  sub('accountingJournal', 'nav.accounting', '/accounting/journal', 'accounting.view'),
  sub('accountingCashBank', 'nav.accounting', '/accounting/cash-bank', 'accounting.view'),
  sub('accountingSettlements', 'nav.accounting', '/accounting/settlements', 'accounting.view'),
  sub('accountingStatements', 'nav.accounting', '/accounting/statements', 'accounting.view'),
  sub('accountingVat', 'nav.accounting', '/accounting/vat', 'accounting.view'),
  sub('reportsEndOfDay', 'nav.reports', '/reports/end-of-day', 'reports.view'),
  ...SETTINGS_TABS.filter((tab) => tab.key !== 'preferences').map((tab): CommandPage => ({
    key: `settings-${tab.key}`,
    label: `settings.tabs.${tab.key}`,
    parent: 'nav.settings',
    to: `/settings/${tab.key}`,
    icon: tab.icon,
    permission: tab.permission,
  })),
  {
    key: 'storefront',
    label: 'command.sub.storefront',
    to: '/menu',
    icon: Globe,
    permission: null,
  },
]

const NEW = { new: '1' }

export const COMMAND_ACTIONS: CommandAction[] = [
  {
    key: 'newOrder',
    label: 'command.do.newOrder',
    icon: ShoppingCart,
    permission: 'pos.create',
    to: '/pos',
    keywords: 'pos sale till',
  },
  {
    key: 'openShift',
    label: 'command.do.openShift',
    icon: Wallet,
    permission: 'pos.pay',
    to: '/shifts',
    search: NEW,
    keywords: 'cash drawer float',
  },
  {
    key: 'newReservation',
    label: 'command.do.newReservation',
    icon: CalendarPlus,
    permission: 'reservations.create',
    to: '/reservations',
    search: NEW,
    keywords: 'booking table',
  },
  {
    key: 'newMenuItem',
    label: 'command.do.newMenuItem',
    icon: UtensilsCrossed,
    permission: 'menu.create',
    to: '/menu-management/items/$itemId',
    params: { itemId: 'new' },
    keywords: 'dish product',
  },
  {
    key: 'newPo',
    label: 'command.do.newPo',
    icon: PackagePlus,
    permission: 'purchasing.create',
    to: '/purchasing/orders/$poId',
    params: { poId: 'new' },
    keywords: 'purchase order buy',
  },
  {
    key: 'receiveGoods',
    label: 'command.do.receiveGoods',
    icon: PackageCheck,
    permission: ['purchasing.edit', 'inventory.create'],
    mode: 'any',
    to: '/purchasing/receipts/new',
    keywords: 'grn delivery note',
  },
  {
    key: 'logWaste',
    label: 'command.do.logWaste',
    icon: PackageMinus,
    permission: ['inventory.waste', 'inventory.create'],
    mode: 'any',
    to: '/inventory/waste',
    search: NEW,
    keywords: 'spoilage',
  },
  {
    key: 'stockCount',
    label: 'command.do.stockCount',
    icon: ClipboardCheck,
    permission: ['inventory.count', 'inventory.edit'],
    mode: 'any',
    to: '/inventory/counts',
    search: NEW,
    keywords: 'stocktake',
  },
  {
    key: 'newSupplier',
    label: 'command.do.newSupplier',
    icon: Truck,
    permission: 'suppliers.create',
    to: '/suppliers',
    search: NEW,
    keywords: 'vendor',
  },
  {
    key: 'addExpense',
    label: 'command.do.addExpense',
    icon: Receipt,
    permission: 'expenses.create',
    to: '/expenses',
    search: NEW,
    keywords: 'bill cost',
  },
  {
    key: 'journalEntry',
    label: 'command.do.journalEntry',
    icon: BookOpen,
    permission: 'accounting.create',
    to: '/accounting/journal',
    search: NEW,
    keywords: 'accounting',
  },
  {
    key: 'newEmployee',
    label: 'command.do.newEmployee',
    icon: UserPlus,
    permission: 'employees.create',
    to: '/employees',
    search: NEW,
    keywords: 'staff hire',
  },
  {
    key: 'newCustomer',
    label: 'command.do.newCustomer',
    icon: UserPlus,
    permission: 'customers.create',
    to: '/customers',
    search: NEW,
    keywords: 'guest crm',
  },
  {
    key: 'runPayroll',
    label: 'command.do.runPayroll',
    icon: BadgeDollarSign,
    permission: 'payroll.view',
    to: '/payroll',
    keywords: 'salary wps',
  },
  {
    key: 'endOfDay',
    label: 'command.do.endOfDay',
    icon: FileText,
    permission: 'reports.view',
    to: '/reports/end-of-day',
    keywords: 'z report daily',
  },
  {
    key: 'newZone',
    label: 'command.do.newZone',
    icon: MapPinned,
    permission: 'settings.edit',
    to: '/settings/delivery',
    search: NEW,
    keywords: 'delivery area',
  },
]
