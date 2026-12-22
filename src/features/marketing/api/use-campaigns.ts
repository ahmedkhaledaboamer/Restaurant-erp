import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePeopleMutation } from '@/features/employees/api/mutation'
import { marketingApi } from '@/services/api'
import type { CampaignPayload } from '../schemas/campaign.schema'

export const campaignKeys = {
  all: ['campaigns'] as const,
  list: () => [...campaignKeys.all, 'list'] as const,
  audience: (filters: Record<string, string>) =>
    [...campaignKeys.all, 'audience', filters] as const,
}

export const useCampaigns = () =>
  useQuery({ queryKey: campaignKeys.list(), queryFn: marketingApi.campaigns })

export const useAudience = (filters: Record<string, string>) =>
  useQuery({
    queryKey: campaignKeys.audience(filters),
    queryFn: () => marketingApi.audience(filters),
    placeholderData: keepPreviousData,
  })

export const useCreateCampaign = () =>
  usePeopleMutation({
    mutationFn: (payload: CampaignPayload) => marketingApi.create(payload),
    invalidate: [campaignKeys.all],
    success: 'crm.marketing.toast.created',
  })

export const useSendCampaign = () =>
  usePeopleMutation({
    mutationFn: (id: string) => marketingApi.send(id),
    invalidate: [campaignKeys.all],
    success: 'crm.marketing.toast.sent',
    fieldErrorsInline: false,
  })

export const useDeleteCampaign = () =>
  usePeopleMutation({
    mutationFn: (id: string) => marketingApi.remove(id),
    invalidate: [campaignKeys.all],
    success: 'crm.marketing.toast.deleted',
    fieldErrorsInline: false,
  })
