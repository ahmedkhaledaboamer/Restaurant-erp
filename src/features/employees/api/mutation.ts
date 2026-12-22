import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/errors'
import i18n from '@/lib/i18n'
import { isApiError } from '@/services/api'

interface Options<TData, TVars> {
  mutationFn: (vars: TVars) => Promise<TData>
  /** Query keys to refresh afterwards (the audit log always is) */
  invalidate: QueryKey[]
  /** i18n key (or a function returning a message) for the success toast */
  success?: string | ((data: TData, vars: TVars) => string | null)
  /** Leave field errors to the form (default true) */
  fieldErrorsInline?: boolean
}

/** Mutation with the app's conventions: toast on success/error, refresh related queries. */
export function usePeopleMutation<TData, TVars>({
  mutationFn,
  invalidate,
  success,
  fieldErrorsInline = true,
}: Options<TData, TVars>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (data, vars) => {
      const message =
        typeof success === 'function' ? success(data, vars) : success && i18n.t(success)
      if (message) toast.success(message)
    },
    onError: (error) => {
      if (fieldErrorsInline && isApiError(error) && error.fieldErrors) return
      toast.error(getErrorMessage(error))
    },
    onSettled: () => {
      for (const key of invalidate) void qc.invalidateQueries({ queryKey: key })
      void qc.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}
