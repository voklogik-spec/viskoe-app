import {
  moderatePost as sdkModeratePost,
  type ModerationDecision,
  type ModerationOpts,
} from '@bsky/sdk/moderation'

/**
 * Viskoé: accounts the admin blocked after a report (mostly accounts hosted
 * elsewhere, such as Bluesky, which Viskoé cannot close). Their Visks are
 * treated as muted everywhere in the app: removed from feeds and lists,
 * behind a "muted" notice elsewhere. Filled by the moderation-opts provider
 * from GET /moderation/hidden.
 */
let hiddenDids = new Set<string>()

export function setViskoeHiddenDids(dids: string[]) {
  hiddenDids = new Set(dids)
}

export function isViskoeHiddenDid(did: string | undefined) {
  return !!did && hiddenDids.has(did)
}

/** `moderatePost` from the SDK, plus Viskoé's blocked accounts. */
export function moderatePost(
  subject: Parameters<typeof sdkModeratePost>[0],
  opts: ModerationOpts,
): ModerationDecision {
  const decision = sdkModeratePost(subject, opts)
  if (
    isViskoeHiddenDid(subject.author?.did) &&
    subject.author.did !== opts.userDid
  ) {
    decision.addMuted(true)
  }
  return decision
}
