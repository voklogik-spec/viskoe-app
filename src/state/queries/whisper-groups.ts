import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'

import {type Shape, useWhisperFetch, type WhisperGroup} from '#/lib/whisper/api'
import {useSession} from '#/state/session'

const RQKEY_ROOT = 'whisper-groups'
export const whisperGroupsQueryKey = (did?: string) => [RQKEY_ROOT, did]

export function useWhisperGroupsQuery() {
  const call = useWhisperFetch()
  const {currentAccount} = useSession()
  return useQuery({
    enabled: !!currentAccount,
    queryKey: whisperGroupsQueryKey(currentAccount?.did),
    queryFn: async () => {
      const res = await call<{groups: WhisperGroup[]}>('GET', '/groups')
      return res.groups
    },
  })
}

type SaveResult = {group: WhisperGroup; alsoInOtherGroups: string[]}

export function useSaveWhisperGroupMutation() {
  const call = useWhisperFetch()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id?: string
      shape: Shape
      name: string
      members: string[]
    }) => {
      if (input.id) {
        return call<SaveResult>('PATCH', `/groups/${input.id}`, {
          name: input.name,
          members: input.members,
        })
      }
      return call<SaveResult>('POST', '/groups', {
        shape: input.shape,
        name: input.name,
        members: input.members,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({queryKey: [RQKEY_ROOT]})
    },
  })
}

export function useDeleteWhisperGroupMutation() {
  const call = useWhisperFetch()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => call<{ok: true}>('DELETE', `/groups/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({queryKey: [RQKEY_ROOT]})
    },
  })
}
