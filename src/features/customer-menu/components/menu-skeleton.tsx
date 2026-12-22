import { Skeleton } from '@/components/ui/skeleton'

export function MenuItemCardSkeleton() {
  return (
    <div className="flex gap-3 rounded-2xl border border-border/70 bg-card p-3">
      <div className="flex-1 space-y-2.5 py-1">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="mt-4 h-4 w-20" />
      </div>
      <Skeleton className="size-[120px] shrink-0 rounded-xl sm:size-[132px]" />
    </div>
  )
}

/** Mirrors the menu layout so nothing jumps when the data arrives. */
export function MenuSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="mx-auto max-w-6xl sm:px-4 sm:pt-4">
        <Skeleton className="h-44 w-full rounded-none sm:h-64 sm:rounded-3xl lg:h-72" />
      </div>
      <div className="mx-auto max-w-6xl px-4">
        <Skeleton className="relative -mt-10 size-20 rounded-2xl ring-4 ring-background sm:-mt-12 sm:ms-4 sm:size-24" />
        <div className="mt-3 space-y-2 sm:px-4">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="mt-4 h-12 w-full rounded-2xl sm:w-80" />
        </div>
        <div className="mt-8 flex gap-3 overflow-hidden">
          <Skeleton className="h-40 w-[82%] shrink-0 rounded-2xl sm:w-[340px]" />
          <Skeleton className="h-40 w-[82%] shrink-0 rounded-2xl sm:w-[340px]" />
        </div>
        <Skeleton className="mt-6 h-12 w-full rounded-2xl lg:max-w-[calc(100%-392px)]" />
        <div className="mt-4 flex gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-24 rounded-full" />
          ))}
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-2 lg:max-w-[calc(100%-392px)]">
          {Array.from({ length: 6 }, (_, i) => (
            <MenuItemCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  )
}
