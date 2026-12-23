import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {
  useWhisperFetch,
  type Whisper,
  type WhisperReply,
} from '#/lib/whisper/api'
import {useSession} from '#/state/session'

const ROOT = 'whispers'

export function useWhispersQuery() {
  const call = useWhisperFetch()
  const {currentAccount} = useSession()
  return useInfiniteQuery({
    enabled: !!currentAccount,
    queryKey: [ROOT, 'list', currentAccount?.did],
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam}) =>
      call<{whispers: Whisper[]; cursor?: string}>(
        'GET',
        `/whispers${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`,
      ),
    getNextPageParam: last => last.cursor,
  })
}

export function useWhisperQuery(id: string) {
  const call = useWhisperFetch()
  const {currentAccount} = useSession()
  return useQuery({
    enabled: !!currentAccount && !!id,
    queryKey: [ROOT, 'one', currentAccount?.did, id],
    queryFn: () =>
      call<{whisper: Whisper; replies: WhisperReply[]}>(
        'GET',
        `/whispers/${id}`,
      ),
  })
}

export function useUnreadWhispersQuery() {
  const call = useWhisperFetch()
  const {currentAccount} = useSession()
  return useQuery({
    enabled: !!currentAccount,
    queryKey: [ROOT, 'unread', currentAccount?.did],
    queryFn: async () => (await call<{count: number}>('GET', '/unread')).count,
    refetchInterval: 60_000,
  })
}

function useInvalidate() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({queryKey: [ROOT]})
}

export function useSendWhisperMutation() {
  const call = useWhisperFetch()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: {groupId: string; text: string}) =>
      call<{whisper: Whisper}>('POST', '/whispers', input),
    onSuccess: invalidate,
  })
}

export function useOpenWhisperMutation() {
  const call = useWhisperFetch()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) =>
      call<{whisper: Whisper}>('POST', `/whispers/${id}/open`),
    onSuccess: invalidate,
  })
}

export function useDeleteWhisperMutation() {
  const call = useWhisperFetch()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => call<{ok: true}>('DELETE', `/whispers/${id}`),
    onSuccess: invalidate,
  })
}

export function useReplyWhisperMutation(id: string) {
  const call = useWhisperFetch()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (text: string) =>
      call<{replies: WhisperReply[]}>('POST', `/whispers/${id}/replies`, {
        text,
      }),
    onSuccess: invalidate,
  })
}

export function useDeleteWhisperReplyMutation(id: string) {
  const call = useWhisperFetch()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (replyId: string) =>
      call<{replies: WhisperReply[]}>(
        'DELETE',
        `/whispers/${id}/replies/${replyId}`,
      ),
    onSuccess: invalidate,
  })
}
