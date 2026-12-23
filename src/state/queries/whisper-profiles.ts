import {type AtIdentifierString} from '@atproto/syntax'
import {useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {useAppviewClient} from '#/state/session'
import {app} from '#/lexicons'

export type MiniProfile = {
  did: string
  handle: string
  displayName?: string
  avatar?: string
}

/** Profiles for a set of DIDs (any number), keyed by DID. */
export function useProfilesByDid(dids: string[]) {
  const client = useAppviewClient()
  const unique = [...new Set(dids)].sort()
  return useQuery({
    enabled: unique.length > 0,
    staleTime: STALE.MINUTES.FIVE,
    queryKey: ['whisper-profiles', unique],
    queryFn: async () => {
      const map = new Map<string, MiniProfile>()
      for (let i = 0; i < unique.length; i += 25) {
        const res = await client.call(app.bsky.actor.getProfiles, {
          actors: unique.slice(i, i + 25) as AtIdentifierString[],
        })
        for (const p of res.profiles) map.set(p.did, p)
      }
      return map
    },
  })
}
