import type { ReactNode } from 'react'
import type { OpsMenu } from '@/features/orders/schemas/ops.schema'
import { activeItems, type Order } from '@/features/orders/schemas/order.schema'
import {
  DEFAULT_RECEIPT_LAYOUT,
  type ReceiptLayout,
} from '@/features/settings/schemas/system-config.schema'
import { formatPhone } from '@/lib/format'
import { receiptText, type ReceiptLanguage, type ReceiptText } from '../lib/receipt-text'
import { QrCode } from './qr-code'

/** Width of the printable area on 80 mm thermal paper. */
export const PAPER_WIDTH = '72mm'

export const paperStyle = {
  width: PAPER_WIDTH,
  margin: '0 auto',
  padding: '4mm 0',
  fontFamily: 'ui-sans-serif, system-ui, "IBM Plex Sans Arabic", sans-serif',
  fontSize: '12px',
  lineHeight: 1.35,
  color: '#000',
  background: '#fff',
} as const

export function Rule({ dashed = true }: { dashed?: boolean }) {
  return (
    <hr
      style={{
        border: 0,
        borderTop: `1px ${dashed ? 'dashed' : 'solid'} #000`,
        margin: '6px 0',
      }}
    />
  )
}

export function Row({
  label,
  value,
  bold,
  big,
}: {
  label: ReactNode
  value: ReactNode
  bold?: boolean
  big?: boolean
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 8,
        fontWeight: bold ? 700 : 400,
        fontSize: big ? 15 : undefined,
      }}
    >
      <span>{label}</span>
      <span style={{ whiteSpace: 'nowrap', direction: 'ltr' }}>{value}</span>
    </div>
  )
}

const tenderName = (L: ReceiptText, method: string) => L.label(`ops.method.${method}`)

export interface ReceiptProps {
  order: Order
  menu: OpsMenu
  language: ReceiptLanguage
  reprint?: boolean
  /** Link encoded in the QR code (the order's e-receipt / tracking page) */
  qrUrl?: string
  /** Receipt designer settings (Settings → Receipt); defaults when absent */
  layout?: ReceiptLayout
}

/** Header / footer text in the receipt language ("both" prints the two lines). */
const pickText = (language: ReceiptLanguage, en: string, ar: string) =>
  [language !== 'ar' ? en : '', language !== 'en' ? ar : ''].filter(Boolean)

/** 80 mm tax invoice (or the guest's bill before payment), English / Arabic / bilingual. */
export function Receipt({
  order,
  menu,
  language,
  reprint,
  qrUrl,
  layout = DEFAULT_RECEIPT_LAYOUT,
}: ReceiptProps) {
  const L = receiptText(language)
  const narrow = layout.paperWidth === 58
  const header = pickText(language, layout.headerEn, layout.headerAr)
  const footer = pickText(language, layout.footerEn, layout.footerAr)
  const { restaurant } = menu
  const branch = menu.branches.find((b) => b.id === order.branchId)
  const t = order.totals
  const isInvoice = order.payments.length > 0
  const items = activeItems(order)
  const [businessName, businessAlt] = L.names(restaurant)
  const [branchName] = branch ? L.names(branch) : ['', null]
  const url = qrUrl ?? `${window.location.origin}/order/${order.id}`

  return (
    <div
      dir={L.dir}
      style={narrow ? { ...paperStyle, width: '48mm', fontSize: '11px' } : paperStyle}
    >
      <div style={{ textAlign: 'center' }}>
        {layout.showLogo && restaurant.logoUrl && (
          <img
            src={restaurant.logoUrl}
            alt=""
            style={{ width: 64, height: 64, objectFit: 'contain', margin: '0 auto 4px' }}
          />
        )}
        <div style={{ fontSize: 15, fontWeight: 700 }}>{businessName}</div>
        {businessAlt && <div style={{ fontSize: 14, fontWeight: 700 }}>{businessAlt}</div>}
        {branchName && <div>{branchName}</div>}
        {header.map((line) => (
          <div key={line} style={{ fontSize: 11, fontStyle: 'italic' }}>
            {line}
          </div>
        ))}
        {layout.showAddress && (
          <div style={{ fontSize: 11 }}>{branch?.address ?? restaurant.address}</div>
        )}
        {layout.showPhone && (
          <div style={{ fontSize: 11, direction: 'ltr' }}>
            {formatPhone(branch?.phone ?? restaurant.phone)}
          </div>
        )}
        <div style={{ fontSize: 11 }}>
          {L.label('receipts.trn')}: <span style={{ direction: 'ltr' }}>{restaurant.trn}</span>
        </div>
        <div style={{ marginTop: 6, fontSize: 14, fontWeight: 700 }}>
          {L.label(isInvoice ? 'receipts.taxInvoice' : 'receipts.bill')}
        </div>
        {reprint && <div style={{ fontWeight: 700 }}>** {L.label('receipts.reprint')} **</div>}
      </div>
      <Rule />
      <Row
        label={L.label('receipts.invoiceNo')}
        value={`${branch?.code ?? 'INV'}-${order.number}`}
      />
      <Row label={L.label('receipts.date')} value={L.dateTime(order.paidAt ?? order.createdAt)} />
      <Row
        label={L.label('receipts.type')}
        value={
          order.type === 'aggregator'
            ? L.label(`ops.source.${order.source}`)
            : L.label(`ops.type.${order.type}`)
        }
      />
      {order.tableNumber != null && (
        <Row
          label={L.label('receipts.table')}
          value={`${order.tableNumber} · ${L.label('receipts.guests', { count: order.guests })}`}
        />
      )}
      {layout.showCashier && order.cashier && (
        <Row label={L.label('receipts.cashier')} value={order.cashier.name} />
      )}
      {layout.showWaiter && order.waiter && (
        <Row label={L.label('receipts.waiter')} value={order.waiter.name} />
      )}
      {layout.showCustomer && order.customer?.name && (
        <Row label={L.label('receipts.customer')} value={order.customer.name} />
      )}
      {order.aggregatorRef && (
        <Row label={L.label('receipts.reference')} value={order.aggregatorRef} />
      )}
      <Rule />

      {items.map((item) => {
        const [name, alt] = L.names(item)
        const size = item.sizeNameEn
          ? L.names({ nameEn: item.sizeNameEn, nameAr: item.sizeNameAr ?? '' })[0]
          : null
        return (
          <div key={item.id} style={{ marginBottom: 4 }}>
            <Row
              label={
                <span>
                  <b>{item.quantity}×</b> {name}
                  {size ? ` (${size})` : ''}
                </span>
              }
              value={L.money(item.unitPrice * item.quantity)}
            />
            {alt && <div style={{ paddingInlineStart: 18, fontSize: 11 }}>{alt}</div>}
            {(layout.showModifiers ? item.modifiers : []).map((m) => (
              <div key={m.optionId} style={{ paddingInlineStart: 18, fontSize: 11 }}>
                + {L.names(m)[0]}
                {m.price > 0 ? ` (${L.money(m.price)})` : ''}
              </div>
            ))}
            {item.discount && (
              <div style={{ paddingInlineStart: 18, fontSize: 11 }}>
                − {L.label('receipts.itemDiscount')}{' '}
                {item.discount.type === 'percent'
                  ? `${item.discount.value}%`
                  : L.money(item.discount.value)}
              </div>
            )}
          </div>
        )
      })}
      <Rule />

      <Row label={L.label('receipts.subtotal')} value={L.money(t.subtotal)} />
      {t.discount > 0 && (
        <Row label={L.label('receipts.discount')} value={`−${L.money(t.discount)}`} />
      )}
      {t.serviceCharge > 0 && (
        <Row
          label={L.label('receipts.serviceCharge', { rate: t.serviceChargeRate })}
          value={L.money(t.serviceCharge)}
        />
      )}
      {t.deliveryFee > 0 && (
        <Row label={L.label('receipts.deliveryFee')} value={L.money(t.deliveryFee)} />
      )}
      <Row
        label={L.label(t.vatIncluded ? 'receipts.vatIncluded' : 'receipts.vat', {
          rate: t.vatRate,
        })}
        value={L.money(t.vat)}
      />
      <Rule dashed={false} />
      <Row label={L.label('receipts.total')} value={L.money(t.total)} bold big />
      <Rule dashed={false} />

      {order.payments.map((p) => (
        <div key={p.id}>
          <Row
            label={`${tenderName(L, p.method)}${p.cardLast4 ? ` ••••${p.cardLast4}` : ''}${p.splitLabel ? ` · ${p.splitLabel}` : ''}`}
            value={L.money(p.amount)}
          />
          {p.method === 'cash' && p.tendered > p.amount && (
            <>
              <Row label={L.label('receipts.tendered')} value={L.money(p.tendered)} />
              <Row label={L.label('receipts.change')} value={L.money(p.changeGiven)} bold />
            </>
          )}
          {p.tip > 0 && <Row label={L.label('receipts.tip')} value={L.money(p.tip)} />}
        </div>
      ))}
      {order.refunds.map((r) => (
        <Row
          key={r.id}
          label={`${L.label('receipts.refund')} (${tenderName(L, r.method)})`}
          value={`−${L.money(r.amount)}`}
        />
      ))}
      {t.due > 0 && <Row label={L.label('receipts.due')} value={L.money(t.due)} bold />}
      <Rule />

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        {layout.showQr && (
          <>
            <QrCode value={url} size={narrow ? 88 : 104} label={L.label('receipts.scan')} />
            <div style={{ fontSize: 11 }}>{L.label('receipts.scan')}</div>
          </>
        )}
        {footer.length > 0 ? (
          footer.map((line) => (
            <div key={line} style={{ fontWeight: 700, marginTop: 4, textAlign: 'center' }}>
              {line}
            </div>
          ))
        ) : (
          <div style={{ fontWeight: 700, marginTop: 4 }}>{L.label('receipts.thanks')}</div>
        )}
        {layout.showTaxNote && (
          <div style={{ fontSize: 10 }}>
            {L.label(t.vatIncluded ? 'receipts.footerIncl' : 'receipts.footerExcl')}
          </div>
        )}
      </div>
    </div>
  )
}
