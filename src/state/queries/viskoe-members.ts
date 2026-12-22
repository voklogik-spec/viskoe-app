import {type AtIdentifierString} from '@atproto/syntax'
import {useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {useAppviewClient, useSession} from '#/state/session'
import {app} from '#/lexicons'

/**
 * Viskoe: the list of everyone hosted on pds.viskoe.com, served by the
 * Viskoe feed service (services/viskoe-feed).
 */
const VISKOE_MEMBERS_URL = 'https://feed.svc.viskoe.com/members'

export function useViskoeMembersQuery() {
  const client = useAppviewClient()
  const {currentAccount} = useSession()
  return useQuery({
    staleTime: STALE.MINUTES.FIVE,
    queryKey: ['viskoe-members', currentAccount?.did],
    queryFn: async () => {
      const res = await fetch(VISKOE_MEMBERS_URL)
      if (!res.ok)
        throw new Error(`Could not load Viskoe members (${res.status})`)
      const {dids} = (await res.json()) as {dids: string[]}
      const others = dids.filter(did => did !== currentAccount?.did)
      const profiles: app.bsky.actor.defs.ProfileViewDetailed[] = []
      for (let i = 0; i < others.length; i += 25) {
        const batch = await client.call(app.bsky.actor.getProfiles, {
          actors: others.slice(i, i + 25) as AtIdentifierString[],
        })
        profiles.push(...batch.profiles)
      }
      return profiles
    },
  })
}
