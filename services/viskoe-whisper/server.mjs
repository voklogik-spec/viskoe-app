// Viskoe Whisper service: private groups (Losange, Decagon, Triacontagon)
// and Whispers, stored encrypted on Viskoe's own server.
//
// No dependencies. Node 22+:  node --no-warnings server.mjs
// Env:
//   WHISPER_KEY   64 hex chars (32 bytes) used to encrypt Whisper text. Required.
//   DB_PATH       SQLite file (default ./whisper.db)
//   PORT          default 3020
//   SERVICE_HOST  default whisper.svc.viskoe.com  (service DID is did:web:<host>)
//   PDS_HOST      only accounts hosted here may use Whispers (default pds.viskoe.com)
//   PLC_URL       default https://plc.directory
//   APPVIEW_URL   default https://public.api.bsky.app (used to check who follows whom)
//
// Auth: every request carries "Authorization: Bearer <token>", where the token
// is an atproto service-auth JWT the app gets from the user's PDS
// (com.atproto.server.getServiceAuth, aud = did:web:<SERVICE_HOST>).
// The service checks the signature against the user's DID document.

import crypto from 'node:crypto'
import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'

const PORT = Number(process.env.PORT || 3020)
const SERVICE_HOST = process.env.SERVICE_HOST || 'whisper.svc.viskoe.com'
const SERVICE_DID = `did:web:${SERVICE_HOST}`
const PDS_HOST = process.env.PDS_HOST || 'pds.viskoe.com'
const PLC_URL = process.env.PLC_URL || 'https://plc.directory'
const APPVIEW_URL = process.env.APPVIEW_URL || 'https://public.api.bsky.app'
const DB_PATH = process.env.DB_PATH || './whisper.db'
const MAX_TEXT = 140
export const SHAPES = {losange: 4, decagon: 10, triacontagon: 30}

const KEY = Buffer.from(process.env.WHISPER_KEY || '', 'hex')
if (KEY.length !== 32) {
  console.error('WHISPER_KEY must be 64 hex characters (32 bytes).')
  process.exit(1)
}

// ---------- storage ----------

const db = new DatabaseSync(DB_PATH)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    owner_did TEXT NOT NULL,
    shape TEXT NOT NULL,
    name_enc TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS groups_owner ON groups(owner_did);
  CREATE TABLE IF NOT EXISTS group_members (
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    seat INTEGER NOT NULL,
    member_did TEXT NOT NULL,
    PRIMARY KEY (group_id, seat)
  );
  CREATE INDEX IF NOT EXISTS members_did ON group_members(member_did);
  CREATE TABLE IF NOT EXISTS whispers (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    author_did TEXT NOT NULL,
    text_enc TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS whispers_group ON whispers(group_id, created_at);
  -- Who was in the group when the Whisper was sent, and when each opened it.
  CREATE TABLE IF NOT EXISTS whisper_seats (
    whisper_id TEXT NOT NULL REFERENCES whispers(id) ON DELETE CASCADE,
    seat INTEGER NOT NULL,
    member_did TEXT NOT NULL,
    opened_at TEXT,
    PRIMARY KEY (whisper_id, seat)
  );
  CREATE INDEX IF NOT EXISTS seats_member ON whisper_seats(member_did);
  -- Replies stay inside the group: only the sender and the seats can see them.
  CREATE TABLE IF NOT EXISTS whisper_replies (
    id TEXT PRIMARY KEY,
    whisper_id TEXT NOT NULL REFERENCES whispers(id) ON DELETE CASCADE,
    author_did TEXT NOT NULL,
    text_enc TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS replies_whisper ON whisper_replies(whisper_id, created_at);
`)

function encrypt(text) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv)
  const ct = Buffer.concat([c.update(text, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64')
}
function decrypt(b64) {
  const buf = Buffer.from(b64, 'base64')
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, buf.subarray(0, 12))
  d.setAuthTag(buf.subarray(12, 28))
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8')
}

const now = () => new Date().toISOString()
const newId = () => crypto.randomBytes(12).toString('base64url')
const graphemes = t =>
  typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter('en', {granularity: 'grapheme'}).segment(t)].length
    : [...t].length

// ---------- identity: DID documents and service-auth JWTs ----------

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function base58Decode(s) {
  let n = 0n
  for (const ch of s) {
    const v = B58.indexOf(ch)
    if (v < 0) throw new Error('bad base58')
    n = n * 58n + BigInt(v)
  }
  const bytes = []
  while (n > 0n) {
    bytes.unshift(Number(n % 256n))
    n /= 256n
  }
  for (const ch of s) {
    if (ch !== '1') break
    bytes.unshift(0)
  }
  return Buffer.from(bytes)
}

const der = (tag, body) => {
  const len = body.length
  const l = len < 128 ? Buffer.from([len]) : Buffer.from([0x81, len])
  return Buffer.concat([Buffer.from([tag]), l, body])
}
const OID_EC = Buffer.from('06072a8648ce3d0201', 'hex')
const OID_K256 = Buffer.from('06052b8104000a', 'hex')
const OID_P256 = Buffer.from('06082a8648ce3d030107', 'hex')

// "z..." multibase Multikey -> {alg, key: KeyObject}
export function keyFromMultibase(mb) {
  if (!mb.startsWith('z')) throw new Error('unsupported multibase')
  const raw = base58Decode(mb.slice(1))
  let curve, alg, point
  if (raw[0] === 0xe7 && raw[1] === 0x01) {
    curve = OID_K256
    alg = 'ES256K'
    point = raw.subarray(2)
  } else if (raw[0] === 0x80 && raw[1] === 0x24) {
    curve = OID_P256
    alg = 'ES256'
    point = raw.subarray(2)
  } else {
    throw new Error('unsupported key type')
  }
  const spki = der(
    0x30,
    Buffer.concat([
      der(0x30, Buffer.concat([OID_EC, curve])),
      der(0x03, Buffer.concat([Buffer.from([0]), point])),
    ]),
  )
  return {alg, key: crypto.createPublicKey({key: spki, format: 'der', type: 'spki'})}
}

const didCache = new Map() // did -> {doc, at}
async function resolveDid(did, fresh = false) {
  const hit = didCache.get(did)
  if (!fresh && hit && Date.now() - hit.at < 10 * 60_000) return hit.doc
  let url
  if (did.startsWith('did:plc:')) url = `${PLC_URL}/${did}`
  else if (did.startsWith('did:web:'))
    url = `https://${did.slice(8).replaceAll(':', '/')}/.well-known/did.json`
  else throw new Error('unsupported DID method')
  const res = await fetch(url)
  if (!res.ok) throw new Error(`DID resolution failed (${res.status})`)
  const doc = await res.json()
  didCache.set(did, {doc, at: Date.now()})
  return doc
}

function signingKey(doc) {
  const vm = (doc.verificationMethod || []).find(m =>
    String(m.id).endsWith('#atproto'),
  )
  if (!vm?.publicKeyMultibase) throw new Error('no atproto signing key')
  return keyFromMultibase(vm.publicKeyMultibase)
}

function pdsHost(doc) {
  const svc = (doc.service || []).find(s => String(s.id).endsWith('#atproto_pds'))
  try {
    return new URL(svc.serviceEndpoint).host
  } catch {
    return null
  }
}

const b64urlJson = s => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'))

async function verifyJwt(token, fresh = false) {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('malformed token')
  const header = b64urlJson(parts[0])
  const payload = b64urlJson(parts[1])
  if (payload.aud !== SERVICE_DID) throw new Error('wrong audience')
  if (typeof payload.exp !== 'number' || payload.exp * 1000 < Date.now())
    throw new Error('token expired')
  const did = String(payload.iss || '').split('#')[0]
  if (!did.startsWith('did:')) throw new Error('bad issuer')
  const doc = await resolveDid(did, fresh)
  if (pdsHost(doc) !== PDS_HOST) throw new Error('Whispers are for Viskoe accounts')
  const {alg, key} = signingKey(doc)
  if (header.alg !== alg) throw new Error('unexpected algorithm')
  const ok = crypto.verify(
    'sha256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    {key, dsaEncoding: 'ieee-p1363'},
    Buffer.from(parts[2], 'base64url'),
  )
  if (!ok) throw new Error('bad signature')
  return did
}

async function authenticate(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '')
  if (!m) throw httpError(401, 'AuthRequired', 'Sign in required')
  try {
    return await verifyJwt(m[1])
  } catch (e) {
    // The signing key may have rotated: retry once with a fresh DID document.
    try {
      return await verifyJwt(m[1], true)
    } catch {
      throw httpError(401, 'InvalidToken', e.message)
    }
  }
}

// ---------- follow check (consent-based reach) ----------

// Returns the subset of `dids` that follow `owner`.
async function followersOf(owner, dids) {
  const out = new Set()
  for (let i = 0; i < dids.length; i += 30) {
    const q = new URLSearchParams({actor: owner})
    for (const d of dids.slice(i, i + 30)) q.append('others', d)
    const res = await fetch(`${APPVIEW_URL}/xrpc/app.bsky.graph.getRelationships?${q}`)
    if (!res.ok) throw httpError(502, 'UpstreamError', 'Could not check Viskers')
    const data = await res.json()
    for (const r of data.relationships || []) if (r.did && r.followedBy) out.add(r.did)
  }
  return out
}

// ---------- domain ----------

function httpError(status, error, message) {
  return Object.assign(new Error(message), {status, error})
}

function groupView(row, viewer) {
  const members = db
    .prepare('SELECT seat, member_did FROM group_members WHERE group_id = ? ORDER BY seat')
    .all(row.id)
    .map(m => ({seat: m.seat, did: m.member_did}))
  return {
    id: row.id,
    owner: row.owner_did,
    shape: row.shape,
    capacity: SHAPES[row.shape],
    name: decrypt(row.name_enc),
    members,
    isOwner: row.owner_did === viewer,
    createdAt: row.created_at,
  }
}

function getGroup(id) {
  const row = db.prepare('SELECT * FROM groups WHERE id = ?').get(id)
  if (!row) throw httpError(404, 'NotFound', 'Group not found')
  return row
}

async function checkMembers(owner, shape, members) {
  if (!Array.isArray(members)) throw httpError(400, 'InvalidRequest', 'members must be a list')
  const list = [...new Set(members.map(String))].filter(d => d.startsWith('did:'))
  if (list.length !== members.length) throw httpError(400, 'InvalidRequest', 'Duplicate or invalid members')
  if (list.includes(owner)) throw httpError(400, 'InvalidRequest', 'You cannot add yourself')
  if (list.length > SHAPES[shape])
    throw httpError(400, 'TooManyMembers', `A ${shape} holds up to ${SHAPES[shape]} Viskers`)
  if (list.length) {
    const followers = await followersOf(owner, list)
    const notViskers = list.filter(d => !followers.has(d))
    if (notViskers.length)
      throw Object.assign(httpError(400, 'NotAVisker', 'Only your Viskers can join your groups'), {
        dids: notViskers,
      })
  }
  return list
}

function saveMembers(groupId, list) {
  db.prepare('DELETE FROM group_members WHERE group_id = ?').run(groupId)
  const ins = db.prepare('INSERT INTO group_members (group_id, seat, member_did) VALUES (?, ?, ?)')
  // Seats in the order added: on a Losange 1 = top, 2 = right, 3 = left, 4 = bottom;
  // on the larger shapes seats run clockwise from the top.
  list.forEach((did, i) => ins.run(groupId, i + 1, did))
}

function otherGroupsWith(owner, groupId, dids) {
  if (!dids.length) return []
  const rows = db
    .prepare(
      `SELECT DISTINCT m.member_did AS did FROM group_members m JOIN groups g ON g.id = m.group_id
       WHERE g.owner_did = ? AND g.id != ? AND m.member_did IN (${dids.map(() => '?').join(',')})`,
    )
    .all(owner, groupId, ...dids)
  return rows.map(r => r.did)
}

function whisperView(w, viewer) {
  const g = db.prepare('SELECT * FROM groups WHERE id = ?').get(w.group_id)
  const seats = db
    .prepare('SELECT seat, member_did, opened_at FROM whisper_seats WHERE whisper_id = ? ORDER BY seat')
    .all(w.id)
    .map(s => ({seat: s.seat, did: s.member_did, openedAt: s.opened_at}))
  return {
    id: w.id,
    author: w.author_did,
    text: decrypt(w.text_enc),
    createdAt: w.created_at,
    group: {
      id: w.group_id,
      shape: g?.shape,
      capacity: g ? SHAPES[g.shape] : seats.length,
      name: g && g.owner_did === viewer ? decrypt(g.name_enc) : undefined,
    },
    seats,
    replyCount: db.prepare('SELECT COUNT(*) AS n FROM whisper_replies WHERE whisper_id = ?').get(w.id).n,
  }
}

function repliesOf(whisperId) {
  return db
    .prepare('SELECT * FROM whisper_replies WHERE whisper_id = ? ORDER BY created_at')
    .all(whisperId)
    .map(r => ({id: r.id, author: r.author_did, text: decrypt(r.text_enc), createdAt: r.created_at}))
}

function canSee(w, viewer) {
  if (w.author_did === viewer) return true
  return !!db
    .prepare('SELECT 1 FROM whisper_seats WHERE whisper_id = ? AND member_did = ?')
    .get(w.id, viewer)
}

// ---------- routes ----------

const routes = []
const route = (method, pattern, handler) =>
  routes.push({method, re: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), handler})

route('POST', '/groups', async (did, body) => {
  const shape = String(body.shape || '')
  if (!SHAPES[shape]) throw httpError(400, 'InvalidRequest', 'shape must be losange, decagon or triacontagon')
  const name = String(body.name || '').trim().slice(0, 64) || shape
  const members = await checkMembers(did, shape, body.members || [])
  const id = newId()
  db.prepare('INSERT INTO groups (id, owner_did, shape, name_enc, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id, did, shape, encrypt(name), now(),
  )
  saveMembers(id, members)
  return {group: groupView(getGroup(id), did), alsoInOtherGroups: otherGroupsWith(did, id, members)}
})

route('GET', '/groups', async did => {
  const rows = db.prepare('SELECT * FROM groups WHERE owner_did = ? ORDER BY created_at').all(did)
  return {groups: rows.map(r => groupView(r, did))}
})

route('PATCH', '/groups/:id', async (did, body, {id}) => {
  const g = getGroup(id)
  if (g.owner_did !== did) throw httpError(403, 'Forbidden', 'Only the owner can change this group')
  if (body.name !== undefined) {
    const name = String(body.name).trim().slice(0, 64) || g.shape
    db.prepare('UPDATE groups SET name_enc = ? WHERE id = ?').run(encrypt(name), id)
  }
  let also = []
  if (body.members !== undefined) {
    const members = await checkMembers(did, g.shape, body.members)
    saveMembers(id, members)
    also = otherGroupsWith(did, id, members)
  }
  return {group: groupView(getGroup(id), did), alsoInOtherGroups: also}
})

route('DELETE', '/groups/:id', async (did, _b, {id}) => {
  const g = getGroup(id)
  if (g.owner_did !== did) throw httpError(403, 'Forbidden', 'Only the owner can delete this group')
  db.prepare('DELETE FROM groups WHERE id = ?').run(id)
  return {ok: true}
})

route('POST', '/whispers', async (did, body) => {
  const g = getGroup(String(body.groupId || ''))
  if (g.owner_did !== did) throw httpError(403, 'Forbidden', 'Only the owner can Whisper to this group')
  const text = String(body.text || '').trim()
  if (!text) throw httpError(400, 'InvalidRequest', 'A Whisper needs text')
  if (graphemes(text) > MAX_TEXT) throw httpError(400, 'TooLong', `A Visk is up to ${MAX_TEXT} characters`)
  const members = db
    .prepare('SELECT seat, member_did FROM group_members WHERE group_id = ? ORDER BY seat')
    .all(g.id)
  if (!members.length) throw httpError(400, 'EmptyGroup', 'Add Viskers to this group first')
  // Viskers who stopped following since they were added no longer receive Whispers.
  const still = await followersOf(did, members.map(m => m.member_did))
  const seats = members.filter(m => still.has(m.member_did))
  if (!seats.length) throw httpError(400, 'EmptyGroup', 'Nobody in this group follows you anymore')
  const id = newId()
  db.prepare('INSERT INTO whispers (id, group_id, author_did, text_enc, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id, g.id, did, encrypt(text), now(),
  )
  const ins = db.prepare('INSERT INTO whisper_seats (whisper_id, seat, member_did) VALUES (?, ?, ?)')
  for (const s of seats) ins.run(id, s.seat, s.member_did)
  return {whisper: whisperView(db.prepare('SELECT * FROM whispers WHERE id = ?').get(id), did)}
})

// Whispers sent to me and Whispers I sent, newest first.
route('GET', '/whispers', async (did, _b, _p, query) => {
  const limit = Math.min(Math.max(Number(query.get('limit')) || 30, 1), 100)
  const before = query.get('cursor') || '9999'
  const rows = db
    .prepare(
      `SELECT DISTINCT w.* FROM whispers w LEFT JOIN whisper_seats s ON s.whisper_id = w.id
       WHERE (w.author_did = ? OR s.member_did = ?) AND w.created_at < ?
       ORDER BY w.created_at DESC LIMIT ?`,
    )
    .all(did, did, before, limit)
  const whispers = rows.map(w => whisperView(w, did))
  const last = rows[rows.length - 1]
  return {whispers, cursor: rows.length === limit ? last.created_at : undefined}
})

route('GET', '/whispers/:id', async (did, _b, {id}) => {
  const w = db.prepare('SELECT * FROM whispers WHERE id = ?').get(id)
  if (!w || !canSee(w, did)) throw httpError(404, 'NotFound', 'Whisper not found')
  return {whisper: whisperView(w, did), replies: repliesOf(id)}
})

// Unread Whispers sent to me (my seat not opened yet).
route('GET', '/unread', async did => {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n FROM whisper_seats s JOIN whispers w ON w.id = s.whisper_id
       WHERE s.member_did = ? AND s.opened_at IS NULL AND w.author_did != ?`,
    )
    .get(did, did)
  return {count: row.n}
})

route('POST', '/whispers/:id/replies', async (did, body, {id}) => {
  const w = db.prepare('SELECT * FROM whispers WHERE id = ?').get(id)
  if (!w || !canSee(w, did)) throw httpError(404, 'NotFound', 'Whisper not found')
  const text = String(body.text || '').trim()
  if (!text) throw httpError(400, 'InvalidRequest', 'A reply needs text')
  if (graphemes(text) > MAX_TEXT) throw httpError(400, 'TooLong', `A Visk is up to ${MAX_TEXT} characters`)
  db.prepare('INSERT INTO whisper_replies (id, whisper_id, author_did, text_enc, created_at) VALUES (?, ?, ?, ?, ?)').run(
    newId(), id, did, encrypt(text), now(),
  )
  return {replies: repliesOf(id)}
})

route('DELETE', '/whispers/:id/replies/:replyId', async (did, _b, {id, replyId}) => {
  const r = db.prepare('SELECT * FROM whisper_replies WHERE id = ? AND whisper_id = ?').get(replyId, id)
  if (!r || r.author_did !== did) throw httpError(404, 'NotFound', 'Reply not found')
  db.prepare('DELETE FROM whisper_replies WHERE id = ?').run(replyId)
  return {replies: repliesOf(id)}
})

// A member opens the Whisper: their seat lights up.
route('POST', '/whispers/:id/open', async (did, _b, {id}) => {
  const w = db.prepare('SELECT * FROM whispers WHERE id = ?').get(id)
  if (!w || !canSee(w, did)) throw httpError(404, 'NotFound', 'Whisper not found')
  db.prepare(
    'UPDATE whisper_seats SET opened_at = ? WHERE whisper_id = ? AND member_did = ? AND opened_at IS NULL',
  ).run(now(), id, did)
  return {whisper: whisperView(w, did)}
})

route('DELETE', '/whispers/:id', async (did, _b, {id}) => {
  const w = db.prepare('SELECT * FROM whispers WHERE id = ?').get(id)
  if (!w || w.author_did !== did) throw httpError(404, 'NotFound', 'Whisper not found')
  db.prepare('DELETE FROM whispers WHERE id = ?').run(id)
  return {ok: true}
})

// ---------- server ----------

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
}

function send(res, status, body) {
  res.writeHead(status, {'content-type': 'application/json', ...CORS})
  res.end(JSON.stringify(body))
}

async function readBody(req) {
  let size = 0
  const chunks = []
  for await (const c of req) {
    size += c.length
    if (size > 16_384) throw httpError(413, 'TooLarge', 'Request too large')
    chunks.push(c)
  }
  if (!chunks.length) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw httpError(400, 'InvalidRequest', 'Body must be JSON')
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `https://${SERVICE_HOST}`)
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS)
    return res.end()
  }
  if (url.pathname === '/health') return send(res, 200, {ok: true})
  if (url.pathname === '/.well-known/did.json') {
    return send(res, 200, {
      '@context': ['https://www.w3.org/ns/did/v1'],
      id: SERVICE_DID,
      service: [{id: '#viskoe_whisper', type: 'ViskoeWhisperService', serviceEndpoint: `https://${SERVICE_HOST}`}],
    })
  }
  for (const r of routes) {
    const m = r.method === req.method && r.re.exec(url.pathname)
    if (!m) continue
    try {
      const did = await authenticate(req)
      const body = req.method === 'GET' || req.method === 'DELETE' ? {} : await readBody(req)
      return send(res, 200, await r.handler(did, body, m.groups || {}, url.searchParams))
    } catch (e) {
      if (!e.status) console.error(e)
      return send(res, e.status || 500, {
        error: e.error || 'InternalError',
        message: e.status ? e.message : 'Something went wrong',
        ...(e.dids ? {dids: e.dids} : {}),
      })
    }
  }
  send(res, 404, {error: 'NotFound'})
})

server.listen(PORT, '127.0.0.1', () => console.log(`Viskoe Whisper service on 127.0.0.1:${PORT} as ${SERVICE_DID}`))
