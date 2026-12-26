import {useCallback} from 'react'

import {usePdsClient} from '#/state/session'
import {com} from '#/lexicons'

/**
 * Viskoe Whisper service (services/viskoe-whisper). Each request carries a
 * short-lived service-auth token from the user's PDS, so the service knows
 * who is asking without ever seeing their password or session.
 */
export const WHISPER_URL = 'https://whisper.svc.viskoe.com'
export const WHISPER_DID = 'did:web:whisper.svc.viskoe.com'

export type Shape = 'losange' | 'decagon' | 'triacontagon'
export const SHAPES: Shape[] = ['losange', 'decagon', 'triacontagon']
export const SHAPE_CAPACITY: Record<Shape, number> = {
  losange: 4,
  decagon: 10,
  triacontagon: 30,
}
export const SHAPE_NAME: Record<Shape, string> = {
  losange: 'Losange',
  decagon: 'Decagon',
  triacontagon: 'Triacontagon',
}

export type WhisperGroup = {
  id: string
  owner: string
  shape: Shape
  capacity: number
  name: string
  members: {seat: number; did: string}[]
  isOwner: boolean
  createdAt: string
}

export class WhisperError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public dids?: string[],
  ) {
    super(message)
  }
}

export function useWhisperFetch() {
  const client = usePdsClient()
  return useCallback(
    async <T>(method: string, path: string, body?: unknown): Promise<T> => {
      const {token} = await client.call(com.atproto.server.getServiceAuth, {
        aud: WHISPER_DID,
      })
      const res = await fetch(WHISPER_URL + path, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body ? {'content-type': 'application/json'} : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        message?: string
        dids?: string[]
      }
      if (!res.ok) {
        throw new WhisperError(
          res.status,
          data.error || 'Error',
          data.message || 'Something went wrong',
          data.dids,
        )
      }
      return data as T
    },
    [client],
  )
}

export type WhisperSeat = {seat: number; did: string; openedAt: string | null}
export type Whisper = {
  id: string
  author: string
  text: string
  createdAt: string
  group: {id: string; shape: Shape; capacity: number; name?: string}
  seats: WhisperSeat[]
  replyCount: number
}
export type WhisperReply = {
  id: string
  author: string
  text: string
  createdAt: string
}

/** Handles that see the admin page (members and invite codes). */
export const ADMIN_HANDLES = ['voka.viskoe.com']

export type AdminStats = {
  total: number
  day: number
  week: number
  newest: {did: string; handle: string; joinedAt: string; code: string | null}[]
  codes: {code: string; used: number; places: number}[]
  openReports?: number
}

export type AdminReport = {
  id: string
  reason: string
  reasonType: string
  details: string
  reporter: {did: string; handle: string}
  subject: {
    did: string
    handle: string
    uri: string | null
    text: string | null
    hostedHere: boolean
  }
  status: 'open' | 'resolved'
  action: 'dismiss' | 'hide' | 'suspend' | null
  createdAt: string
  resolvedAt: string | null
}

export type BusinessPlan = 'decagon' | 'triacontagon'
export type PaymentInfo = {
  network: string
  number: string
  name: string
  fcPerDollar: number | null
  note: string
}
export type BusinessInfo = {
  prices: Record<BusinessPlan, {monthly: number; yearly: number}>
  groupLimit: number
  payment: PaymentInfo | null
  plan: {plan: BusinessPlan; until: string | null; admin?: boolean} | null
}
export type BusinessGrant = {
  did: string
  handle: string
  plan: BusinessPlan
  until: string
  note: string
  active: boolean
  groups: number
}

/** Can this plan create groups of this shape? */
export function planAllows(info: BusinessInfo | undefined, shape: Shape) {
  if (shape === 'losange') return true
  const p = info?.plan
  if (!p) return false
  return p.plan === 'triacontagon' || shape === 'decagon'
}
