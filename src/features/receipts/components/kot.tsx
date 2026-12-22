import type { Order, OrderItem, Station } from '@/features/orders/schemas/order.schema'
import { STATIONS } from '@/features/orders/schemas/order.schema'
import { receiptText, type ReceiptLanguage } from '../lib/receipt-text'
import { paperStyle, Rule } from './receipt'

export type KotMark = 'new' | 'added' | 'voided'

export interface KotProps {
  order: Order
  /** Kitchen round to print; voided items of that round print as VOIDED */
  round: number
  language: ReceiptLanguage
  /** Only these stations (default: every station with items in the round) */
  stations?: Station[]
}

/** Items of a round grouped by kitchen station (one ticket per station). */
export function kotSections(order: Order, round: number, stations?: Station[]) {
  const items = order.items.filter((i) => i.round === round)
  return STATIONS.filter((s) => !stations || stations.includes(s))
    .map((station) => ({ station, items: items.filter((i) => i.station === station) }))
    .filter((s) => s.items.length > 0)
}

const markOf = (item: OrderItem, round: number): KotMark =>
  item.kitchenStatus === 'voided' ? 'voided' : round > 1 ? 'added' : 'new'

/** Kitchen order ticket: large text, one page per station, notes and allergies stand out. */
export function Kot({ order, round, language, stations }: KotProps) {
  const L = receiptText(language)
  const sections = kotSections(order, round, stations)
  const sentAt = order.items.find((i) => i.round === round)?.sentAt ?? order.createdAt

  return (
    <>
      {sections.map(({ station, items }, index) => (
        <div
          key={station}
          dir={L.dir}
          className={index < sections.length - 1 ? 'print-break' : undefined}
          style={{ ...paperStyle, fontSize: 15 }}
        >
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 13, letterSpacing: 1 }}>{L.label('receipts.kot.title')}</div>
            <div style={{ fontSize: 24, fontWeight: 800, textTransform: 'uppercase' }}>
              {L.label(`ops.station.${station}`)}
            </div>
            <div
              style={{
                display: 'inline-block',
                marginTop: 4,
                padding: '2px 10px',
                border: '2px solid #000',
                fontSize: 16,
                fontWeight: 800,
              }}
            >
              {L.label(round > 1 ? 'receipts.kot.added' : 'receipts.kot.new')}
            </div>
          </div>
          <Rule />
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 20,
              fontWeight: 800,
            }}
          >
            <span>#{order.number}</span>
            <span>
              {order.tableNumber != null
                ? `${L.label('receipts.table')} ${order.tableNumber}`
                : order.type === 'aggregator'
                  ? L.label(`ops.source.${order.source}`)
                  : L.label(`ops.type.${order.type}`)}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>{L.time(sentAt)}</span>
            <span>
              {order.waiter?.name ?? order.cashier?.name ?? ''}
              {order.guests > 1 ? ` · ${L.label('receipts.guests', { count: order.guests })}` : ''}
            </span>
          </div>
          <Rule dashed={false} />
          {items.map((item) => {
            const mark = markOf(item, round)
            const [name, alt] = L.names(item)
            return (
              <div
                key={item.id}
                style={{
                  marginBottom: 8,
                  textDecoration: mark === 'voided' ? 'line-through' : undefined,
                }}
              >
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {item.quantity} × {name}
                  {mark === 'voided' && (
                    <span
                      style={{
                        marginInlineStart: 6,
                        padding: '0 4px',
                        border: '2px solid #000',
                        fontSize: 13,
                        textDecoration: 'none',
                        display: 'inline-block',
                      }}
                    >
                      {L.label('receipts.kot.voided')}
                    </span>
                  )}
                </div>
                {alt && <div style={{ fontSize: 14 }}>{alt}</div>}
                {item.sizeNameEn && (
                  <div style={{ fontSize: 14 }}>
                    • {L.names({ nameEn: item.sizeNameEn, nameAr: item.sizeNameAr ?? '' })[0]}
                  </div>
                )}
                {item.modifiers.map((m) => (
                  <div key={m.optionId} style={{ fontSize: 14 }}>
                    + {L.names(m)[0]}
                  </div>
                ))}
                {(item.seat != null || item.course != null) && (
                  <div style={{ fontSize: 12 }}>
                    {item.seat != null && `${L.label('receipts.kot.seat')} ${item.seat}`}
                    {item.seat != null && item.course != null && ' · '}
                    {item.course != null && `${L.label('receipts.kot.course')} ${item.course}`}
                  </div>
                )}
                {item.note && (
                  <div
                    style={{
                      marginTop: 2,
                      padding: '2px 4px',
                      fontSize: 15,
                      fontWeight: 800,
                      background: '#000',
                      color: '#fff',
                    }}
                  >
                    {item.allergy ? `⚠ ${L.label('receipts.kot.allergy')}: ` : '» '}
                    {item.note}
                  </div>
                )}
                {mark === 'voided' && item.voidReason && (
                  <div style={{ fontSize: 12 }}>{L.reason('voidReason', item.voidReason)}</div>
                )}
              </div>
            )
          })}
          {order.notes && (
            <>
              <Rule />
              <div style={{ fontWeight: 800 }}>» {order.notes}</div>
            </>
          )}
        </div>
      ))}
    </>
  )
}
