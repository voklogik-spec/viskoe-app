import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'

import {
  type BusinessGrant,
  type BusinessInfo,
  type BusinessPlan,
  type PaymentInfo,
  useWhisperFetch,
} from '#/lib/whisper/api'
import {useSession} from '#/state/session'

export function useBusinessQuery() {
  const call = useWhisperFetch()
  const {currentAccount} = useSession()
  return useQuery({
    enabled: !!currentAccount,
    queryKey: ['business', currentAccount?.did],
    queryFn: () => call<BusinessInfo>('GET', '/business'),
    staleTime: 5 * 60_000,
  })
}

export function useAdminBusinessQuery() {
  const call = useWhisperFetch()
  const {currentAccount} = useSession()
  return useQuery({
    enabled: !!currentAccount,
    queryKey: ['admin-business', currentAccount?.did],
    queryFn: () =>
      call<{grants: BusinessGrant[]; payment: PaymentInfo | null}>(
        'GET',
        '/admin/business',
      ),
  })
}

function useInvalidate() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({queryKey: ['admin-business']})
    void queryClient.invalidateQueries({queryKey: ['business']})
  }
}

export function useGrantBusinessMutation() {
  const call = useWhisperFetch()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: {
      member: string
      plan: BusinessPlan
      until: string
      note?: string
    }) => call<{ok: true}>('POST', '/admin/business', input),
    onSuccess: invalidate,
  })
}

export function useRemoveBusinessMutation() {
  const call = useWhisperFetch()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (did: string) =>
      call<{ok: true}>('DELETE', `/admin/business/${encodeURIComponent(did)}`),
    onSuccess: invalidate,
  })
}

export function useSavePaymentInfoMutation() {
  const call = useWhisperFetch()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: PaymentInfo) =>
      call<{ok: true}>('POST', '/admin/payment-info', input),
    onSuccess: invalidate,
  })
}
