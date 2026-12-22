import { Save } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Segmented } from '@/components/back-office/segmented'
import { useBoFormat } from '@/components/back-office/use-bo-format'
import { ImageUpload } from '@/components/shared/image-upload'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { usePermission } from '@/hooks/use-permission'
import { useRecipeComponents } from '@/features/recipes/api/use-recipes'
import { CostPanel } from '@/features/recipes/components/cost-panel'
import {
  completeLines,
  RecipeBuilder,
  StepsEditor,
} from '@/features/recipes/components/recipe-builder'
import { costLines } from '@/features/recipes/lib/component-cost'
import type { RecipeLine } from '@/features/recipes/schemas/recipe.schema'
import { useSaveRecipes } from '../api/use-menu-admin'
import type { ItemDetail } from '../schemas/menu-admin.schema'
import { Section } from './item-form-sections'

interface Draft {
  sizeId: string | null
  lines: RecipeLine[]
  steps: string[]
  photo: string | null
}

const draftsOf = (detail: ItemDetail): Draft[] => {
  const sizes = detail.item.sizes.length ? detail.item.sizes.map((s) => s.id) : [null]
  return sizes.map((sizeId) => {
    const r = detail.recipes.find((x) => x.sizeId === sizeId) ?? detail.recipes[0]
    return {
      sizeId,
      lines: r ? r.lines.map((l) => ({ ...l })) : [],
      steps: r?.steps ?? [],
      photo: r?.photo ?? null,
    }
  })
}

/** Recipe per size with a live cost panel; saved separately from the item form. */
export function ItemRecipeTab({ detail }: { detail: ItemDetail }) {
  const { t } = useTranslation()
  const f = useBoFormat()
  const canEdit = usePermission(['menu.recipes', 'menu.edit'], 'any')
  const components = useRecipeComponents()
  const save = useSaveRecipes()
  const [drafts, setDrafts] = useState<Draft[]>(() => draftsOf(detail))
  const [active, setActive] = useState(0)
  const [dirty, setDirty] = useState(false)

  // A saved item (new sizes, someone else's edit) resets the editor when nothing is pending
  const sourceKey =
    JSON.stringify(detail.recipes.map((r) => [r.id, r.updatedAt])) + detail.item.sizes.length
  useEffect(() => {
    if (!dirty) setDrafts(draftsOf(detail))
  }, [sourceKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const draft = drafts[Math.min(active, drafts.length - 1)]!
  const size = detail.item.sizes.find((s) => s.id === draft.sizeId)
  const price = size ? size.price : detail.item.price
  const list = useMemo(() => components.data ?? [], [components.data])
  const cost = useMemo(() => costLines(draft.lines, list), [draft.lines, list])

  const patch = (next: Partial<Draft>) => {
    setDirty(true)
    setDrafts((all) => all.map((d, i) => (i === active ? { ...d, ...next } : d)))
  }

  const onSave = () => {
    const incomplete = drafts.findIndex((d) => d.lines.some((l) => l.refId && !(l.qty > 0)))
    if (incomplete >= 0) {
      setActive(incomplete)
      toast.error(t('bo.recipes.fixLines'))
      return
    }
    save.mutate(
      {
        id: detail.item.id,
        recipes: drafts.map((d) => ({
          sizeId: d.sizeId,
          lines: completeLines(d.lines),
          steps: d.steps.map((s) => s.trim()).filter(Boolean),
          photo: d.photo,
        })),
      },
      { onSuccess: () => setDirty(false) },
    )
  }

  if (components.isPending) return <Skeleton className="h-80 w-full" />

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
      <div className="space-y-4">
        <Section title={t('bo.recipes.bom')} description={t('bo.recipes.bomHint')}>
          {drafts.length > 1 && (
            <Segmented
              aria-label={t('bo.menu.editor.sizes')}
              value={String(active)}
              onChange={(v) => setActive(Number(v))}
              options={drafts.map((d, i) => {
                const s = detail.item.sizes.find((x) => x.id === d.sizeId)
                return { value: String(i), label: s ? f.localized(s) : t('bo.recipes.default') }
              })}
            />
          )}
          <RecipeBuilder
            key={active}
            lines={draft.lines}
            onChange={(lines) => patch({ lines })}
            components={list}
            readOnly={!canEdit}
          />
        </Section>
        <Section title={t('bo.recipes.steps')}>
          <StepsEditor
            steps={draft.steps}
            onChange={(steps) => patch({ steps })}
            readOnly={!canEdit}
          />
        </Section>
        <Section title={t('bo.recipes.photo')} description={t('bo.recipes.photoHint')}>
          <ImageUpload
            value={draft.photo}
            onChange={(photo) => patch({ photo })}
            maxSize={640}
            disabled={!canEdit}
          />
        </Section>
      </div>
      <div className="space-y-3 xl:sticky xl:top-20 xl:self-start">
        <CostPanel
          foodCost={cost.total}
          price={price}
          title={size ? `${t('bo.costing.panelTitle')} · ${f.localized(size)}` : undefined}
        />
        {canEdit && (
          <Button className="w-full" onClick={onSave} loading={save.isPending} disabled={!dirty}>
            <Save />
            {t('bo.recipes.save')}
          </Button>
        )}
        {dirty && <p className="text-center text-xs text-warning">{t('common.unsavedChanges')}</p>}
      </div>
    </div>
  )
}
