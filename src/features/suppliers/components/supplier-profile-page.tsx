import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  CalendarClock,
  FileSpreadsheet,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  Printer,
  ReceiptText,
  ShoppingCart,
  Wallet,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PrintSheet, PrintTable, printA4 } from '@/components/back-office/print-sheet'
import { StatusBadge } from '@/components/back-office/status-badge'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { Can } from '@/components/shared/can'
import { exportCsv } from '@/components/shared/data-table/export'
import { EmptyState, ErrorState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useInventoryOptions } from '@/features/inventory/api/use-inventory-options'
import {
  useInvoices,
  usePayments,
  usePurchaseOrders,
  useReturns,
  useSupplier,
  useSupplierStatement,
} from '@/features/purchasing/api/use-purchasing'
import { toIsoDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { SuppliedIngredient, SupplierRow } from '../schemas/supplier.schema'
import { Stars, SupplierSheet } from './supplier-sheet'

const routeApi = getRouteApi('/_app/suppliers/$supplierId')
const TABS = ['ingredients', 'orders', 'invoices', 'payments', 'returns', 'statement'] as const
type Tab = (typeof TABS)[number]

export function SupplierProfilePage() {
  const { supplierId } = routeApi.useParams()
  const query = useSupplier(supplierId)
  if (query.isPending)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    )
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <Profile supplier={query.data.supplier} ingredients={query.data.ingredients} />
}

function Profile({
  supplier,
  ingredients,
}: {
  supplier: SupplierRow
  ingredients: SuppliedIngredient[]
}) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const search = routeApi.useSearch()
  const navigate = routeApi.useNavigate()
  const options = useInventoryOptions()
  const [editing, setEditing] = useState(false)
  const tab: Tab = (TABS as readonly string[]).includes(String(search.tab))
    ? (search.tab as Tab)
    : 'ingredients'

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {f.localized(supplier)}
            {!supplier.isActive && <Badge variant="outline">{t('bo.suppliers.inactive')}</Badge>}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>{supplier.contactName}</span>
            <a
              href={`tel:${supplier.phone}`}
              dir="ltr"
              className="num inline-flex items-center gap-1 hover:underline"
            >
              <Phone className="size-3.5" />
              {f.phone(supplier.phone)}
            </a>
            <a
              href={`mailto:${supplier.email}`}
              className="inline-flex items-center gap-1 hover:underline"
            >
              <Mail className="size-3.5" />
              {supplier.email}
            </a>
            <Stars value={supplier.rating} />
          </span>
        }
        breadcrumbs={[
          { label: t('nav.suppliers'), to: '/suppliers' },
          { label: f.localized(supplier) },
        ]}
        actions={
          <>
            <Button variant="ghost" asChild>
              <Link to="/suppliers">
                <ArrowLeft className="rtl:rotate-180" />
                {t('common.back')}
              </Link>
            </Button>
            <Can permission="suppliers.edit">
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil />
                {t('common.edit')}
              </Button>
            </Can>
            <Can permission="purchasing.create">
              <Button asChild>
                <Link
                  to="/purchasing/orders/$poId"
                  params={{ poId: 'new' }}
                  search={{ supplier: supplier.id }}
                >
                  <Plus />
                  {t('bo.purchasing.newOrder')}
                </Link>
              </Button>
            </Can>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('bo.suppliers.columns.balance')}
          value={f.money(supplier.balance)}
          icon={Wallet}
          footer={t(`bo.suppliers.terms.${supplier.paymentTerms}`)}
        />
        <StatCard
          label={t('bo.suppliers.overdue')}
          value={
            <span className={cn(supplier.overdue > 0 && 'text-destructive')}>
              {f.money(supplier.overdue)}
            </span>
          }
          icon={CalendarClock}
        />
        <StatCard
          label={t('bo.suppliers.ordersCount')}
          value={f.num(supplier.ordersCount, 0)}
          icon={ShoppingCart}
          footer={
            supplier.lastOrderAt
              ? t('bo.suppliers.lastOrderOn', { date: f.date(supplier.lastOrderAt) })
              : undefined
          }
        />
        <StatCard
          label={t('bo.suppliers.fields.trn')}
          value={<span className="num font-mono text-lg">{supplier.trn}</span>}
          icon={ReceiptText}
          footer={
            supplier.address ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" />
                {supplier.address}
              </span>
            ) : undefined
          }
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {supplier.categories.map((c) => (
          <Badge key={c} variant="secondary">
            {options.categoryLabel(c)}
          </Badge>
        ))}
      </div>

      <Tabs value={tab} onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}>
        <TabsList className="mb-4 max-w-full overflow-x-auto">
          {TABS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {t(`bo.suppliers.tabs.${key}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="ingredients">
          <IngredientsTab ingredients={ingredients} />
        </TabsContent>
        <TabsContent value="orders">
          <OrdersTab supplierId={supplier.id} />
        </TabsContent>
        <TabsContent value="invoices">
          <InvoicesTab supplierId={supplier.id} />
        </TabsContent>
        <TabsContent value="payments">
          <PaymentsTab supplierId={supplier.id} />
        </TabsContent>
        <TabsContent value="returns">
          <ReturnsTab supplierId={supplier.id} />
        </TabsContent>
        <TabsContent value="statement">
          <StatementTab supplier={supplier} />
        </TabsContent>
      </Tabs>

      <SupplierSheet supplier={supplier} open={editing} onOpenChange={setEditing} />
    </>
  )
}

const supplierQuery = (supplierId: string) => ({
  page: 1,
  pageSize: 50,
  filters: { supplier: [supplierId] },
})

function ListCard({
  loading,
  error,
  empty,
  children,
}: {
  loading: boolean
  error?: unknown
  empty: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  if (error) return <ErrorState error={error} compact />
  if (loading) return <Skeleton className="h-48 w-full" />
  if (empty)
    return (
      <Card>
        <EmptyState compact icon={Package} title={t('bo.suppliers.nothingYet')} />
      </Card>
    )
  return <Card className="overflow-x-auto">{children}</Card>
}

function IngredientsTab({ ingredients }: { ingredients: SuppliedIngredient[] }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  return (
    <ListCard loading={false} empty={ingredients.length === 0}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('bo.common.ingredient')}</TableHead>
            <TableHead className="text-end">{t('bo.suppliers.lastPrice')}</TableHead>
            <TableHead>{t('bo.suppliers.lastBought')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ingredients.map((i) => (
            <TableRow key={i.ingredientId}>
              <TableCell>
                <Link
                  to="/inventory/ingredients/$ingredientId"
                  params={{ ingredientId: i.ingredientId }}
                  className="font-medium hover:underline"
                >
                  {f.pick(i.nameEn, i.nameAr)}
                </Link>
              </TableCell>
              <TableCell className="num whitespace-nowrap text-end">
                {f.money(i.lastPrice)} / {f.unit(i.purchaseUnit)}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {i.lastDate ? f.date(i.lastDate) : '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ListCard>
  )
}

function OrdersTab({ supplierId }: { supplierId: string }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const go = useNavigate()
  const q = usePurchaseOrders(supplierQuery(supplierId))
  const rows = q.data?.data ?? []
  return (
    <ListCard loading={q.isPending} error={q.error} empty={rows.length === 0}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('bo.purchasing.columns.number')}</TableHead>
            <TableHead>{t('bo.purchasing.columns.orderDate')}</TableHead>
            <TableHead>{t('bo.common.status')}</TableHead>
            <TableHead className="text-end">{t('bo.common.total')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((po) => (
            <TableRow
              key={po.id}
              className="cursor-pointer"
              onClick={() => void go({ to: '/purchasing/orders/$poId', params: { poId: po.id } })}
            >
              <TableCell className="font-mono text-sm font-medium">{po.number}</TableCell>
              <TableCell>{f.date(po.orderDate)}</TableCell>
              <TableCell>
                <StatusBadge domain="po" status={po.status} />
              </TableCell>
              <TableCell className="num text-end">{f.money(po.total)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ListCard>
  )
}

function InvoicesTab({ supplierId }: { supplierId: string }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const q = useInvoices(supplierQuery(supplierId))
  const rows = q.data?.data ?? []
  return (
    <ListCard loading={q.isPending} error={q.error} empty={rows.length === 0}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('bo.invoices.columns.number')}</TableHead>
            <TableHead>{t('bo.invoices.columns.invoiceDate')}</TableHead>
            <TableHead>{t('bo.invoices.columns.dueDate')}</TableHead>
            <TableHead>{t('bo.common.status')}</TableHead>
            <TableHead className="text-end">{t('bo.common.total')}</TableHead>
            <TableHead className="text-end">{t('bo.invoices.columns.balance')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((i) => (
            <TableRow key={i.id}>
              <TableCell className="font-mono text-sm font-medium">{i.number}</TableCell>
              <TableCell>{f.date(i.invoiceDate)}</TableCell>
              <TableCell className={cn(i.status === 'overdue' && 'text-destructive')}>
                {f.date(i.dueDate)}
              </TableCell>
              <TableCell>
                <StatusBadge domain="invoice" status={i.status} />
              </TableCell>
              <TableCell className="num text-end">{f.money(i.total)}</TableCell>
              <TableCell className="num text-end font-medium">{f.money(i.balance)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ListCard>
  )
}

function PaymentsTab({ supplierId }: { supplierId: string }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const q = usePayments(supplierQuery(supplierId))
  const rows = q.data?.data ?? []
  return (
    <ListCard loading={q.isPending} error={q.error} empty={rows.length === 0}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('bo.payments.columns.number')}</TableHead>
            <TableHead>{t('bo.common.date')}</TableHead>
            <TableHead>{t('bo.payments.columns.method')}</TableHead>
            <TableHead>{t('bo.common.reference')}</TableHead>
            <TableHead className="text-end">{t('bo.payments.columns.amount')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="font-mono text-sm font-medium">{p.number}</TableCell>
              <TableCell>{f.date(p.date)}</TableCell>
              <TableCell>{t(`bo.payments.methods.${p.method}`)}</TableCell>
              <TableCell className="text-muted-foreground">{p.reference || '—'}</TableCell>
              <TableCell className="num text-end font-medium">{f.money(p.amount)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ListCard>
  )
}

function ReturnsTab({ supplierId }: { supplierId: string }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const q = useReturns(supplierQuery(supplierId))
  const rows = q.data?.data ?? []
  return (
    <ListCard loading={q.isPending} error={q.error} empty={rows.length === 0}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('bo.returns.columns.number')}</TableHead>
            <TableHead>{t('bo.common.date')}</TableHead>
            <TableHead>{t('bo.common.reason')}</TableHead>
            <TableHead className="text-end">{t('bo.common.total')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-mono text-sm font-medium">{r.number}</TableCell>
              <TableCell>{f.date(r.date)}</TableCell>
              <TableCell>{t(`bo.reasons.${r.reason}`)}</TableCell>
              <TableCell className="num text-end font-medium">{f.money(r.total)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ListCard>
  )
}

function StatementTab({ supplier }: { supplier: SupplierRow }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const [from, setFrom] = useState(() => toIsoDay(new Date(Date.now() - 89 * 86_400_000)))
  const [to, setTo] = useState(() => toIsoDay(new Date()))
  const q = useSupplierStatement(supplier.id, from, to)
  const s = q.data
  const kind = (k: string) => t(`bo.suppliers.statement.kinds.${k}`)

  const print = () => {
    if (!s) return
    printA4(
      <PrintSheet
        title={t('bo.suppliers.statement.title')}
        subtitle={`${f.localized(supplier)} · TRN ${supplier.trn}`}
        meta={[
          { label: t('bo.common.from'), value: f.date(s.from) },
          { label: t('bo.common.to'), value: f.date(s.to) },
          { label: t('bo.suppliers.statement.closing'), value: f.money(s.closing) },
        ]}
      >
        <PrintTable
          head={[
            t('bo.common.date'),
            t('bo.suppliers.statement.type'),
            t('bo.common.reference'),
            t('bo.suppliers.statement.debit'),
            t('bo.suppliers.statement.credit'),
            t('bo.suppliers.statement.balance'),
          ]}
          numeric={[3, 4, 5]}
          rows={s.lines.map((l) => [
            f.date(l.date),
            kind(l.kind),
            l.reference,
            l.debit ? f.money(l.debit) : '',
            l.credit ? f.money(l.credit) : '',
            f.money(l.balance),
          ])}
          foot={[['', '', t('bo.suppliers.statement.closing'), '', '', f.money(s.closing)]]}
        />
      </PrintSheet>,
    )
  }

  const exportFile = () => {
    if (!s) return
    exportCsv(
      s.lines,
      [
        { id: 'date', label: t('bo.common.date'), value: (l) => l.date },
        { id: 'kind', label: t('bo.suppliers.statement.type'), value: (l) => kind(l.kind) },
        { id: 'reference', label: t('bo.common.reference'), value: (l) => l.reference },
        { id: 'debit', label: t('bo.suppliers.statement.debit'), value: (l) => l.debit },
        { id: 'credit', label: t('bo.suppliers.statement.credit'), value: (l) => l.credit },
        { id: 'balance', label: t('bo.suppliers.statement.balance'), value: (l) => l.balance },
      ],
      `statement-${supplier.nameEn.toLowerCase().replace(/\W+/g, '-')}-${from}-${to}`,
    )
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-4 p-4">
        <div className="grid gap-1.5">
          <Label htmlFor="stmt-from">{t('bo.common.from')}</Label>
          <Input
            id="stmt-from"
            type="date"
            value={from}
            max={to}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="stmt-to">{t('bo.common.to')}</Label>
          <Input
            id="stmt-to"
            type="date"
            value={to}
            min={from}
            onChange={(e) => e.target.value && setTo(e.target.value)}
          />
        </div>
        <div className="ms-auto flex gap-2">
          <Button variant="outline" onClick={exportFile} disabled={!s}>
            <FileSpreadsheet />
            {t('bo.suppliers.statement.export')}
          </Button>
          <Button variant="outline" onClick={print} disabled={!s}>
            <Printer />
            {t('bo.common.print')}
          </Button>
        </div>
      </Card>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !s ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('bo.common.date')}</TableHead>
                <TableHead>{t('bo.suppliers.statement.type')}</TableHead>
                <TableHead>{t('bo.common.reference')}</TableHead>
                <TableHead className="text-end">{t('bo.suppliers.statement.debit')}</TableHead>
                <TableHead className="text-end">{t('bo.suppliers.statement.credit')}</TableHead>
                <TableHead className="text-end">{t('bo.suppliers.statement.balance')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {s.lines.map((l, i) => (
                <TableRow
                  key={`${l.kind}-${l.reference}-${i}`}
                  className={cn(l.kind === 'opening' && 'bg-muted/40')}
                >
                  <TableCell className="whitespace-nowrap">{f.date(l.date)}</TableCell>
                  <TableCell>{kind(l.kind)}</TableCell>
                  <TableCell className="font-mono text-xs">{l.reference || '—'}</TableCell>
                  <TableCell className="num text-end">{l.debit ? f.money(l.debit) : ''}</TableCell>
                  <TableCell className="num text-end text-success">
                    {l.credit ? f.money(l.credit) : ''}
                  </TableCell>
                  <TableCell className="num text-end font-medium">{f.money(l.balance)}</TableCell>
                </TableRow>
              ))}
              <TableRow className="border-t-2 bg-muted/40 hover:bg-muted/40">
                <TableCell colSpan={5} className="font-semibold">
                  {t('bo.suppliers.statement.closing')}
                </TableCell>
                <TableCell className="num text-end font-semibold">{f.money(s.closing)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
