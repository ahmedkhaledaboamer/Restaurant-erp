export type NotificationKind =
  | 'newOrder'
  | 'lowStock'
  | 'reservation'
  | 'refundRequest'
  | 'shiftStart'
  | 'systemUpdate'
  | 'outOfStock'
  | 'expiringStock'
  | 'priceIncrease'
  | 'invoiceOverdue'
  | 'documentExpiry'
  | 'leaveRequest'

export interface AppNotification {
  id: string
  kind: NotificationKind
  params: Record<string, string | number>
  createdAt: string
  read: boolean
  /** In-app path the notification opens */
  link?: string
}
