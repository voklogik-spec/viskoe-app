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
//   PUSH_SUBJECT  contact for push services (default mailto:voka@voklogik.com)
//   ADMIN_HANDLES comma-separated handles told when someone joins Viskoé (default voka.viskoe.com)
//   PDS_URL       where to list accounts (default https://<PDS_HOST>)
//   MEMBER_POLL_MS how often to look for new accounts (default 60000)
//   Welcome messages: sent from WELCOME_HANDLE (default voka.viskoe.com) with
//     the app password in the file welcome-app-password next to this script
//     (or WELCOME_PASSWORD_FILE). Optional: without it, nothing is sent.
//   CHAT_SERVICE  default did:web:api.bsky.chat#bsky_chat
//   WELCOME_DELAY_MS / WELCOME_NUDGE_MS  default 10 minutes / 24 hours
//   PDS admin password: read from the file pds-admin-password next to this
//     script (for the admin page: members and invite codes). Optional.
//   PUSH_TEST_HOSTS  comma-separated extra push hosts, http allowed (tests only)
//
// Auth: every request carries "Authorization: Bearer <token>", where the token
// is an atproto service-auth JWT the app gets from the user's PDS
// (com.atproto.server.getServiceAuth, aud = did:web:<SERVICE_HOST>).
// The service checks the signature against the user's DID document.

import crypto from 'node:crypto'
import http from 'node:http'
import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'

const PORT = Number(process.env.PORT || 3020)
const SERVICE_HOST = process.env.SERVICE_HOST || 'whisper.svc.viskoe.com'
const SERVICE_DID = `did:web:${SERVICE_HOST}`
const PDS_HOST = process.env.PDS_HOST || 'pds.viskoe.com'
const PDS_URL = process.env.PDS_URL || `https://${PDS_HOST}`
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

// ---------- push notifications (Web Push, RFC 8030 / 8291 / 8292) ----------
//
// A notification never carries the Whisper's text: only who sent it. The
// person opens the Whisper to read it, which lights their seat.

const PUSH_SUBJECT = process.env.PUSH_SUBJECT || 'mailto:voka@voklogik.com'
const PUSH_TEST_HOSTS = (process.env.PUSH_TEST_HOSTS || '').split(',').filter(Boolean)
// Only real push services may be called, so the server can't be pointed elsewhere.
const PUSH_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  '.push.apple.com',
  '.push.services.mozilla.com',
  '.notify.windows.com',
]

db.exec(`
  CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS push_subs (
    endpoint TEXT PRIMARY KEY,
    did TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'en',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS push_subs_did ON push_subs (did);
`)

// VAPID key pair, made once and kept in the database.
const vapid = (() => {
  let row = db.prepare("SELECT v FROM meta WHERE k = 'vapid'").get()
  if (!row) {
    const ecdh = crypto.createECDH('prime256v1')
    ecdh.generateKeys()
    const v = JSON.stringify({pub: ecdh.getPublicKey('base64url'), priv: ecdh.getPrivateKey('base64url')})
    db.prepare("INSERT INTO meta (k, v) VALUES ('vapid', ?)").run(v)
    row = {v}
  }
  const {pub, priv} = JSON.parse(row.v)
  const raw = Buffer.from(pub, 'base64url')
  const key = crypto.createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      d: priv,
      x: raw.subarray(1, 33).toString('base64url'),
      y: raw.subarray(33, 65).toString('base64url'),
    },
  })
  return {pub, key}
})()

function pushHostAllowed(endpoint) {
  let u
  try {
    u = new URL(endpoint)
  } catch {
    return false
  }
  if (PUSH_TEST_HOSTS.includes(u.host)) return true
  if (u.protocol !== 'https:') return false
  return PUSH_HOST_SUFFIXES.some(h => (h.startsWith('.') ? u.hostname.endsWith(h) : u.hostname === h))
}

function vapidHeader(endpoint) {
  const aud = new URL(endpoint).origin
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url')
  const unsigned = `${enc({typ: 'JWT', alg: 'ES256'})}.${enc({aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: PUSH_SUBJECT})}`
  const sig = crypto.sign('sha256', Buffer.from(unsigned), {key: vapid.key, dsaEncoding: 'ieee-p1363'})
  return `vapid t=${unsigned}.${sig.toString('base64url')}, k=${vapid.pub}`
}

// RFC 8291 "aes128gcm" encryption of one payload for one subscription.
function encryptPush(payload, p256dhB64, authB64) {
  const uaPublic = Buffer.from(p256dhB64, 'base64url')
  const authSecret = Buffer.from(authB64, 'base64url')
  const as = crypto.createECDH('prime256v1')
  as.generateKeys()
  const asPublic = as.getPublicKey()
  const shared = as.computeSecret(uaPublic)
  const ikm = Buffer.from(
    crypto.hkdfSync('sha256', shared, authSecret, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32),
  )
  const salt = crypto.randomBytes(16)
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce)
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()])
  const rs = Buffer.alloc(4)
  rs.writeUInt32BE(4096)
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body])
}

async function pushTo(sub, message) {
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        authorization: vapidHeader(sub.endpoint),
        'content-encoding': 'aes128gcm',
        'content-type': 'application/octet-stream',
        ttl: '86400',
        urgency: 'high',
      },
      body: encryptPush(JSON.stringify(message), sub.p256dh, sub.auth),
    })
    // The browser dropped this subscription: forget it.
    if (res.status === 404 || res.status === 410) {
      db.prepare('DELETE FROM push_subs WHERE endpoint = ?').run(sub.endpoint)
    } else if (!res.ok) {
      console.error(`push ${res.status} for ${new URL(sub.endpoint).host}`)
    }
  } catch (e) {
    console.error('push failed', e.message)
  }
}

// Display names for notifications (public profile), cached 10 minutes.
const nameCache = new Map()
async function displayName(did) {
  const hit = nameCache.get(did)
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.name
  let name = 'Someone'
  try {
    const res = await fetch(`${APPVIEW_URL}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`)
    if (res.ok) {
      const p = await res.json()
      name = p.displayName || p.handle || name
    }
  } catch {}
  nameCache.set(did, {name, at: Date.now()})
  return name
}

const joinList = (hs, more) =>
  hs.slice(0, 3).map(h => '@' + h).join(', ') + (hs.length > 3 ? ` +${hs.length - 3} ${more}` : '')

const SHAPE_MARK = {losange: '◆', decagon: '⬟', triacontagon: '●'}
const TEXTS = {
  whisper: {
    en: (n, m) => ({title: "You've been Visked", body: `${n} sent you a Whisper ${m}`}),
    fr: (n, m) => ({title: 'Vous avez été Viské', body: `${n} vous a envoyé un Whisper ${m}`}),
  },
  reply: {
    en: n => ({title: `${n} replied in a Whisper`, body: 'Tap to read'}),
    fr: n => ({title: `${n} a répondu dans un Whisper`, body: 'Touchez pour lire'}),
  },
  joined: {
    en: hs =>
      hs.length === 1
        ? {title: 'New on Viskoé', body: `@${hs[0]} joined`}
        : {title: `${hs.length} new on Viskoé`, body: joinList(hs, 'more')},
    fr: hs =>
      hs.length === 1
        ? {title: 'Nouveau sur Viskoé', body: `@${hs[0]} a rejoint Viskoé`}
        : {title: `${hs.length} nouveaux sur Viskoé`, body: joinList(hs, 'autres')},
  },
  report: {
    en: (r, who) => ({title: 'New report on Viskoé', body: `${r} · ${who}`}),
    fr: (r, who) => ({title: 'Nouveau signalement sur Viskoé', body: `${r} · ${who}`}),
  },
  allOpened: {
    en: (g, m) => ({title: 'Everyone opened your Whisper', body: `${g} ${m}`}),
    fr: (g, m) => ({title: 'Tout le monde a ouvert votre Whisper', body: `${g} ${m}`}),
  },
}

// Send one kind of notification to everyone in `dids` (all their devices).
// Runs in the background: the request that caused it does not wait.
function notify(dids, kind, whisperId, args) {
  if (!dids.length) return
  setImmediate(async () => {
    const q = db.prepare(`SELECT * FROM push_subs WHERE did IN (${dids.map(() => '?').join(',')})`)
    for (const sub of q.all(...dids)) {
      const lang = sub.lang.startsWith('fr') ? 'fr' : 'en'
      const text = TEXTS[kind][lang](...args)
      const url =
        kind === 'report'
          ? '/admin/reports'
          : kind !== 'joined'
            ? `/whispers/${whisperId}`
            : whisperId.startsWith('did:')
              ? `/profile/${whisperId}`
              : '/search'
      await pushTo(sub, {...text, url, tag: `${kind}-${whisperId}`})
    }
  })
}

// ---------- new members: tell the admins when someone joins ----------

const ADMIN_HANDLES = (process.env.ADMIN_HANDLES || 'voka.viskoe.com').split(',').map(h => h.trim()).filter(Boolean)
const MEMBER_POLL_MS = Number(process.env.MEMBER_POLL_MS || 60_000)
// At most one "new on Viskoé" notification per JOIN_BATCH_MS (default one hour).
const JOIN_BATCH_MS = Number(process.env.JOIN_BATCH_MS || 3_600_000)
db.exec(`
  CREATE TABLE IF NOT EXISTS known_members (did TEXT PRIMARY KEY, seen_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS pending_joins (did TEXT PRIMARY KEY, handle TEXT NOT NULL, at TEXT NOT NULL);
`)

async function xrpc(method, params) {
  const res = await fetch(`${PDS_URL}/xrpc/${method}?${new URLSearchParams(params)}`)
  if (!res.ok) throw new Error(`${method} ${res.status}`)
  return res.json()
}

async function listAccounts() {
  const dids = []
  let cursor
  do {
    const page = await xrpc('com.atproto.sync.listRepos', {limit: '1000', ...(cursor ? {cursor} : {})})
    for (const r of page.repos || []) if (r.active !== false) dids.push(r.did)
    cursor = page.cursor
  } while (cursor)
  return dids
}

let adminDids = []
async function checkNewMembers() {
  try {
    if (!adminDids.length) {
      for (const h of ADMIN_HANDLES) {
        try {
          adminDids.push((await xrpc('com.atproto.identity.resolveHandle', {handle: h})).did)
        } catch {}
      }
    }
    const dids = await listAccounts()
    const known = db.prepare('SELECT COUNT(*) AS n FROM known_members').get().n
    const isKnown = db.prepare('SELECT 1 FROM known_members WHERE did = ?')
    const add = db.prepare('INSERT OR IGNORE INTO known_members (did, seen_at) VALUES (?, ?)')
    const fresh = dids.filter(d => !isKnown.get(d))
    for (const d of fresh) add.run(d, now())
    // The first look only learns who is already here; nobody is announced.
    if (!known) return
    const queue = db.prepare('INSERT OR IGNORE INTO pending_joins (did, handle, at) VALUES (?, ?, ?)')
    for (const did of fresh) {
      if (adminDids.includes(did)) continue
      let handle = did
      try {
        handle = (await xrpc('com.atproto.repo.describeRepo', {repo: did})).handle || did
      } catch {}
      queue.run(did, handle, now())
      db.prepare('INSERT OR IGNORE INTO welcome (did, handle, joined_at) VALUES (?, ?, ?)').run(did, handle, now())
    }
    // Send what is waiting, unless a notice already went out within the hour.
    const waiting = db.prepare('SELECT did, handle FROM pending_joins ORDER BY at').all()
    const last = Number(db.prepare("SELECT v FROM meta WHERE k = 'joins_sent_at'").get()?.v || 0)
    if (waiting.length && Date.now() - last >= JOIN_BATCH_MS) {
      notify(adminDids, 'joined', waiting.length === 1 ? waiting[0].did : 'many', [waiting.map(w => w.handle)])
      db.prepare("INSERT INTO meta (k, v) VALUES ('joins_sent_at', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(
        String(Date.now()),
      )
      db.prepare('DELETE FROM pending_joins').run()
    }
  } catch (e) {
    console.error('member check failed:', e.message)
  }
}
setTimeout(checkNewMembers, 2_000)
setInterval(checkNewMembers, MEMBER_POLL_MS)

// ---------- welcome messages from the founder ----------
//
// About 10 minutes after someone joins, they get a direct message from
// WELCOME_HANDLE. 24 hours later, if they still have not posted, a second one.
// New members follow the founder at signup, which lets the messages through.

const WELCOME_HANDLE = process.env.WELCOME_HANDLE || 'voka.viskoe.com'
const CHAT_SERVICE = process.env.CHAT_SERVICE || 'did:web:api.bsky.chat#bsky_chat'
const WELCOME_DELAY_MS = Number(process.env.WELCOME_DELAY_MS || 10 * 60_000)
const WELCOME_NUDGE_MS = Number(process.env.WELCOME_NUDGE_MS || 24 * 3_600_000)
const WELCOME_GIVE_UP_MS = 6 * 3_600_000 // stop retrying message 1 after 6 hours

db.exec(`
  CREATE TABLE IF NOT EXISTS welcome (
    did TEXT PRIMARY KEY,
    handle TEXT NOT NULL,
    joined_at TEXT NOT NULL,
    first_sent_at TEXT,
    second_at TEXT,
    second_status TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT
  );
`)

const WELCOME_1 = (name, handle) => `Bienvenue sur Viskoé, ${name} ! 🔥 Ton compte @${handle} fait partie des tout premiers membres.

Pour bien démarrer, 3 petites étapes :
1. Publie ton premier Visk pour te présenter : d'où tu viens, ce que tu aimes partager.
2. Réagis à 2 ou 3 Visks dans le fil Viskoé pour lancer les discussions.
3. Invite 2 ou 3 proches de confiance avec le code Viskoe100K.

Un bug, une idée ? Réponds-moi directement ici, je lis tout.
Voka, fondateur de Viskoé`

const WELCOME_2 = name => `Salut ${name} ! Bienvenue encore sur Viskoé 🙌

Une idée simple pour ton premier Visk : présente-toi en une phrase, ou partage une photo de ton quotidien. Les premiers membres se découvrent en ce moment, c'est le meilleur moment pour trouver tes premiers Viskers !

Et si tu connais quelqu'un qui aimerait Viskoé, partage-lui le code Viskoe100K.`

function welcomePassword() {
  try {
    const file = process.env.WELCOME_PASSWORD_FILE || new URL('./welcome-app-password', import.meta.url)
    return fs.readFileSync(file, 'utf8').trim() || null
  } catch {
    return null
  }
}

let senderSession = null
async function senderJwt(fresh = false) {
  if (senderSession && !fresh) return senderSession.accessJwt
  const password = welcomePassword()
  if (!password) return null
  const res = await fetch(`${PDS_URL}/xrpc/com.atproto.server.createSession`, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({identifier: WELCOME_HANDLE, password}),
  })
  if (!res.ok) throw new Error(`sender sign-in failed (${res.status})`)
  senderSession = await res.json()
  return senderSession.accessJwt
}

async function chatCall(method, {query, body}, retry = true) {
  const jwt = await senderJwt()
  if (!jwt) throw new Error('no welcome app password')
  const url = `${PDS_URL}/xrpc/${method}${query ? '?' + new URLSearchParams(query) : ''}`
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      authorization: `Bearer ${jwt}`,
      'atproto-proxy': CHAT_SERVICE,
      ...(body ? {'content-type': 'application/json'} : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 401 && retry) {
    await senderJwt(true)
    return chatCall(method, {query, body}, false)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${method} ${res.status} ${data.error || ''} ${data.message || ''}`.trim())
  return data
}

async function sendDm(did, text) {
  const {convo} = await chatCall('chat.bsky.convo.getConvoForMembers', {query: {members: did}})
  await chatCall('chat.bsky.convo.sendMessage', {body: {convoId: convo.id, message: {text}}})
}

async function firstName(did, handle) {
  try {
    const res = await fetch(`${APPVIEW_URL}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`)
    if (res.ok) {
      const name = String((await res.json()).displayName || '').trim().split(/\s+/)[0]
      if (name) return name
    }
  } catch {}
  return handle.split('.')[0]
}

async function hasPosted(did) {
  const r = await xrpc('com.atproto.repo.listRecords', {repo: did, collection: 'app.bsky.feed.post', limit: '1'})
  return (r.records || []).length > 0
}

let welcomeRunning = false
async function runWelcome() {
  if (welcomeRunning || !welcomePassword()) return
  welcomeRunning = true
  try {
    const nowMs = Date.now()
    const rows = db.prepare("SELECT * FROM welcome WHERE second_at IS NULL").all()
    for (const w of rows) {
      const age = nowMs - Date.parse(w.joined_at)
      if (!w.first_sent_at) {
        if (age < WELCOME_DELAY_MS) continue
        if (age > WELCOME_GIVE_UP_MS) {
          db.prepare("UPDATE welcome SET second_at = ?, second_status = 'gave-up' WHERE did = ?").run(now(), w.did)
          continue
        }
        try {
          await sendDm(w.did, WELCOME_1(await firstName(w.did, w.handle), w.handle))
          db.prepare('UPDATE welcome SET first_sent_at = ?, last_error = NULL WHERE did = ?').run(now(), w.did)
        } catch (e) {
          // Usually: they have not finished signup (and followed the founder) yet. Try again later.
          db.prepare('UPDATE welcome SET attempts = attempts + 1, last_error = ? WHERE did = ?').run(String(e.message).slice(0, 300), w.did)
        }
      } else if (age >= WELCOME_NUDGE_MS) {
        try {
          if (await hasPosted(w.did)) {
            db.prepare("UPDATE welcome SET second_at = ?, second_status = 'posted' WHERE did = ?").run(now(), w.did)
          } else {
            await sendDm(w.did, WELCOME_2(await firstName(w.did, w.handle)))
            db.prepare("UPDATE welcome SET second_at = ?, second_status = 'sent' WHERE did = ?").run(now(), w.did)
          }
        } catch (e) {
          db.prepare('UPDATE welcome SET attempts = attempts + 1, last_error = ? WHERE did = ?').run(String(e.message).slice(0, 300), w.did)
          if (w.attempts > 20) db.prepare("UPDATE welcome SET second_at = ?, second_status = 'failed' WHERE did = ?").run(now(), w.did)
        }
      }
    }
  } catch (e) {
    console.error('welcome run failed:', e.message)
  } finally {
    welcomeRunning = false
  }
}
setInterval(runWelcome, Math.min(MEMBER_POLL_MS * 5, 5 * 60_000))

// ---------- business plans ----------
//
// The Losange is free. Décagone and Triacontagone groups need a business plan
// that the admin grants until an end date (paid by mobile money for now).
// Groups made before a plan ends keep working.

const PLAN_RANK = {decagon: 1, triacontagon: 2}
const BUSINESS_GROUP_LIMIT = 5
const PRICES = {
  decagon: {monthly: 5, yearly: 50},
  triacontagon: {monthly: 12, yearly: 120},
}

db.exec(`
  CREATE TABLE IF NOT EXISTS business_access (
    did TEXT PRIMARY KEY,
    plan TEXT NOT NULL,
    until TEXT NOT NULL,
    note TEXT,
    granted_at TEXT NOT NULL
  );
`)

function planOf(did) {
  const r = db.prepare('SELECT * FROM business_access WHERE did = ?').get(did)
  if (!r || Date.parse(r.until) < Date.now()) return null
  return {plan: r.plan, until: r.until}
}

function checkPlanAllows(did, shape) {
  if (shape === 'losange' || adminDids.includes(did)) return
  const p = planOf(did)
  if (!p || PLAN_RANK[p.plan] < PLAN_RANK[shape]) {
    throw httpError(403, 'PlanRequired', `A ${shape === 'decagon' ? 'Décagone' : 'Triacontagone'} needs a Viskoé Business plan`)
  }
  const used = db.prepare("SELECT COUNT(*) AS n FROM groups WHERE owner_did = ? AND shape != 'losange'").get(did).n
  if (used >= BUSINESS_GROUP_LIMIT) {
    throw httpError(403, 'GroupLimit', `Your plan includes up to ${BUSINESS_GROUP_LIMIT} business groups`)
  }
}

function paymentInfo() {
  const row = db.prepare("SELECT v FROM meta WHERE k = 'payment_info'").get()
  return row ? JSON.parse(row.v) : null
}

// ---------- admin page: members and invite codes ----------

function pdsAdminAuth() {
  try {
    const file = process.env.PDS_ADMIN_PASSWORD_FILE || new URL('./pds-admin-password', import.meta.url)
    const pw = fs.readFileSync(file, 'utf8').trim()
    return pw ? 'Basic ' + Buffer.from(`admin:${pw}`).toString('base64') : null
  } catch {
    return null
  }
}

async function adminXrpc(method, params) {
  const auth = pdsAdminAuth()
  if (!auth) throw httpError(503, 'NotConfigured', 'The PDS admin password file is missing on the server')
  const res = await fetch(`${PDS_URL}/xrpc/${method}?${params}`, {headers: {authorization: auth}})
  if (!res.ok) throw new Error(`${method} ${res.status}`)
  return res.json()
}

async function adminPost(method, body) {
  const auth = pdsAdminAuth()
  if (!auth) throw httpError(503, 'NotConfigured', 'The PDS admin password file is missing on the server')
  const res = await fetch(`${PDS_URL}/xrpc/${method}`, {
    method: 'POST',
    headers: {authorization: auth, 'content-type': 'application/json'},
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${method} ${res.status}`)
  return res.json().catch(() => ({}))
}

// ---------- reports and moderation ----------
//
// Reports from the app land here (as well as at Bluesky). The admin can hide
// a Visk or suspend an account. Accounts hosted on Viskoé are taken down on
// the PDS; anything else is hidden inside the Viskoé app (GET /moderation/hidden).

db.exec(`
  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    reporter_did TEXT NOT NULL,
    subject_did TEXT,
    subject_uri TEXT,
    subject_cid TEXT,
    reason_type TEXT NOT NULL,
    reason_enc TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    action TEXT,
    created_at TEXT NOT NULL,
    resolved_at TEXT
  );
  CREATE INDEX IF NOT EXISTS reports_status ON reports (status, created_at);
  CREATE TABLE IF NOT EXISTS hidden_records (uri TEXT PRIMARY KEY, report_id TEXT, at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS hidden_accounts (did TEXT PRIMARY KEY, report_id TEXT, at TEXT NOT NULL);
`)

const REASONS = {
  spam: ['Spam', 'Spam'],
  violation: ['Breaks the rules', 'Enfreint les règles'],
  violence: ['Violence or threats', 'Violence ou menaces'],
  threat: ['Violence or threats', 'Violence ou menaces'],
  harass: ['Harassment', 'Harcèlement'],
  hate: ['Hate', 'Haine'],
  terror: ['Terrorism', 'Terrorisme'],
  misleading: ['False or misleading', 'Faux ou trompeur'],
  sexual: ['Sexual content', 'Contenu sexuel'],
  child: ['Child safety', 'Protection des enfants'],
  rude: ['Rude', 'Impoli'],
  impersonation: ['Impersonation', 'Usurpation d’identité'],
  selfharm: ['Self-harm', 'Automutilation'],
}
function reasonLabel(type, lang = 'en') {
  const t = String(type || '').toLowerCase().split('#').pop().replace(/^reason/, '')
  const key = Object.keys(REASONS).find(k => t.includes(k))
  return key ? REASONS[key][lang === 'fr' ? 1 : 0] : lang === 'fr' ? 'Autre' : 'Other'
}

const didOfUri = uri => (/^at:\/\/(did:[^/]+)/.exec(uri || '') || [])[1] || null

async function hostedHere(did) {
  try {
    return (await listAccounts()).includes(did)
  } catch {
    return false
  }
}

async function handleOf(did) {
  try {
    return (await xrpc('com.atproto.repo.describeRepo', {repo: did})).handle
  } catch {}
  try {
    const res = await fetch(`${APPVIEW_URL}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`)
    if (res.ok) return (await res.json()).handle
  } catch {}
  return did
}

async function postText(uri) {
  try {
    const res = await fetch(`${APPVIEW_URL}/xrpc/app.bsky.feed.getPosts?uris=${encodeURIComponent(uri)}`)
    if (res.ok) return (await res.json()).posts?.[0]?.record?.text ?? null
  } catch {}
  try {
    const [, repo, collection, rkey] = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(uri) || []
    if (repo) return (await xrpc('com.atproto.repo.getRecord', {repo, collection, rkey})).value?.text ?? null
  } catch {}
  return null
}

let statsCache = null
async function adminStats() {
  if (statsCache && Date.now() - statsCache.at < 30_000) return statsCache.data
  const dids = await listAccounts()
  const infos = []
  for (let i = 0; i < dids.length; i += 50) {
    const q = new URLSearchParams()
    for (const d of dids.slice(i, i + 50)) q.append('dids', d)
    infos.push(...((await adminXrpc('com.atproto.admin.getAccountInfos', q)).infos || []))
  }
  const DAY = 86_400_000
  const age = i => Date.now() - Date.parse(i.indexedAt || 0)
  const members = infos
    .map(i => ({did: i.did, handle: i.handle, joinedAt: i.indexedAt, code: i.invitedBy?.code || null}))
    .sort((a, b) => (b.joinedAt || '').localeCompare(a.joinedAt || ''))
  const codes = ((await adminXrpc('com.atproto.admin.getInviteCodes', new URLSearchParams({sort: 'recent', limit: '100'}))).codes || [])
    .filter(c => !c.disabled)
    .map(c => ({code: c.code, used: (c.uses || []).length, places: c.available}))
    .filter(c => c.used > 0 || c.places > 1)
  const data = {
    total: members.length,
    day: infos.filter(i => age(i) < DAY).length,
    week: infos.filter(i => age(i) < 7 * DAY).length,
    newest: members.slice(0, 50),
    codes,
  }
  statsCache = {at: Date.now(), data}
  return data
}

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
  checkPlanAllows(did, shape)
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
  notify(seats.map(s => s.member_did), 'whisper', id, [await displayName(did), SHAPE_MARK[g.shape]])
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
  const group = db.prepare('SELECT member_did FROM whisper_seats WHERE whisper_id = ?').all(id).map(r => r.member_did)
  notify([w.author_did, ...group].filter(d => d !== did), 'reply', id, [await displayName(did)])
  return {replies: repliesOf(id)}
})

route('DELETE', '/whispers/:id/replies/:replyId', async (did, _b, {id, replyId}) => {
  const r = db.prepare('SELECT * FROM whisper_replies WHERE id = ? AND whisper_id = ?').get(replyId, id)
  if (!r || r.author_did !== did) throw httpError(404, 'NotFound', 'Reply not found')
  db.prepare('DELETE FROM whisper_replies WHERE id = ?').run(replyId)
  return {replies: repliesOf(id)}
})

// Push subscriptions: one per device. The same device signing in as someone
// else moves the subscription to them.
route('POST', '/push/subscribe', async (did, body) => {
  const sub = body.subscription || {}
  const endpoint = String(sub.endpoint || '')
  const {p256dh, auth} = sub.keys || {}
  if (!pushHostAllowed(endpoint) || typeof p256dh !== 'string' || typeof auth !== 'string')
    throw httpError(400, 'InvalidRequest', 'Not a valid push subscription')
  if (Buffer.from(p256dh, 'base64url').length !== 65 || Buffer.from(auth, 'base64url').length !== 16)
    throw httpError(400, 'InvalidRequest', 'Not a valid push subscription')
  const lang = String(body.lang || 'en').slice(0, 10)
  db.prepare(
    `INSERT INTO push_subs (endpoint, did, p256dh, auth, lang, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET did = excluded.did, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang`,
  ).run(endpoint, did, p256dh, auth, lang, now())
  return {ok: true}
})

route('POST', '/push/unsubscribe', async (did, body) => {
  db.prepare('DELETE FROM push_subs WHERE endpoint = ? AND did = ?').run(String(body.endpoint || ''), did)
  return {ok: true}
})

// The admin page (only for ADMIN_HANDLES; everyone else gets "not found").
route('GET', '/admin/stats', async did => {
  if (!adminDids.includes(did)) throw httpError(404, 'NotFound', 'Not found')
  const openReports = db.prepare("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'").get().n
  return {...(await adminStats()), openReports}
})

// Anyone on Viskoé can report an account or a Visk.
route('POST', '/reports', async (did, body) => {
  const subj = body.subject || {}
  const uri = typeof subj.uri === 'string' && subj.uri.startsWith('at://') ? subj.uri : null
  const subjectDid = uri ? didOfUri(uri) : typeof subj.did === 'string' && subj.did.startsWith('did:') ? subj.did : null
  if (!subjectDid) throw httpError(400, 'InvalidRequest', 'Report an account or a Visk')
  const reasonType = String(body.reasonType || 'other').slice(0, 200)
  const reason = String(body.reason || '').slice(0, 2000)
  const id = newId()
  db.prepare(
    `INSERT INTO reports (id, reporter_did, subject_did, subject_uri, subject_cid, reason_type, reason_enc, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, did, subjectDid, uri, uri ? String(subj.cid || '') : null, reasonType, reason ? encrypt(reason) : null, now())
  const who = '@' + (await handleOf(subjectDid))
  setImmediate(() => {
    const q = db.prepare(`SELECT * FROM push_subs WHERE did IN (${adminDids.map(() => '?').join(',') || "''"})`)
    for (const sub of q.all(...adminDids)) {
      const lang = sub.lang.startsWith('fr') ? 'fr' : 'en'
      pushTo(sub, {...TEXTS.report[lang](reasonLabel(reasonType, lang), who), url: '/admin/reports', tag: `report-${id}`})
    }
  })
  return {ok: true, id}
})

route('GET', '/admin/reports', async (did, _b, _p, query) => {
  if (!adminDids.includes(did)) throw httpError(404, 'NotFound', 'Not found')
  const status = query.get('status') === 'resolved' ? 'resolved' : 'open'
  const rows = db.prepare('SELECT * FROM reports WHERE status = ? ORDER BY created_at DESC LIMIT 100').all(status)
  const out = []
  for (const r of rows) {
    out.push({
      id: r.id,
      reason: reasonLabel(r.reason_type),
      reasonType: r.reason_type,
      details: r.reason_enc ? decrypt(r.reason_enc) : '',
      reporter: {did: r.reporter_did, handle: await handleOf(r.reporter_did)},
      subject: {
        did: r.subject_did,
        handle: await handleOf(r.subject_did),
        uri: r.subject_uri,
        text: r.subject_uri ? await postText(r.subject_uri) : null,
        hostedHere: await hostedHere(r.subject_did),
      },
      status: r.status,
      action: r.action,
      createdAt: r.created_at,
      resolvedAt: r.resolved_at,
    })
  }
  return {reports: out, open: db.prepare("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'").get().n}
})

// Act on a report: dismiss, hide the Visk, or suspend the account.
route('POST', '/admin/reports/:id/resolve', async (did, body, {id}) => {
  if (!adminDids.includes(did)) throw httpError(404, 'NotFound', 'Not found')
  const r = db.prepare('SELECT * FROM reports WHERE id = ?').get(id)
  if (!r) throw httpError(404, 'NotFound', 'Report not found')
  const action = String(body.action || '')
  if (!['dismiss', 'hide', 'suspend'].includes(action)) throw httpError(400, 'InvalidRequest', 'Unknown action')
  if (action === 'hide' && !r.subject_uri) throw httpError(400, 'InvalidRequest', 'This report is about an account, not a Visk')
  if (action === 'suspend' && adminDids.includes(r.subject_did)) throw httpError(400, 'InvalidRequest', 'You cannot suspend an admin')
  const local = await hostedHere(r.subject_did)
  if (action === 'hide') {
    db.prepare('INSERT OR IGNORE INTO hidden_records (uri, report_id, at) VALUES (?, ?, ?)').run(r.subject_uri, id, now())
    if (local && r.subject_cid) {
      await adminPost('com.atproto.admin.updateSubjectStatus', {
        subject: {$type: 'com.atproto.repo.strongRef', uri: r.subject_uri, cid: r.subject_cid},
        takedown: {applied: true, ref: `viskoe-report-${id}`},
      })
    }
  }
  if (action === 'suspend') {
    if (r.subject_uri) db.prepare('INSERT OR IGNORE INTO hidden_records (uri, report_id, at) VALUES (?, ?, ?)').run(r.subject_uri, id, now())
    db.prepare('INSERT OR IGNORE INTO hidden_accounts (did, report_id, at) VALUES (?, ?, ?)').run(r.subject_did, id, now())
    if (local) {
      await adminPost('com.atproto.admin.updateSubjectStatus', {
        subject: {$type: 'com.atproto.admin.defs#repoRef', did: r.subject_did},
        takedown: {applied: true, ref: `viskoe-report-${id}`},
      })
    }
  }
  // Resolving one report resolves the other open reports about the same thing.
  const same = r.subject_uri && action !== 'suspend' ? 'subject_uri = ?' : 'subject_did = ?'
  db.prepare(`UPDATE reports SET status = 'resolved', action = ?, resolved_at = ? WHERE status = 'open' AND (id = ? OR ${same})`).run(
    action, now(), id, r.subject_uri && action !== 'suspend' ? r.subject_uri : r.subject_did,
  )
  return {ok: true, action, onServer: local && action !== 'dismiss'}
})

// Prices, how to pay, and this member's plan.
route('GET', '/business', async did => ({
  prices: PRICES,
  groupLimit: BUSINESS_GROUP_LIMIT,
  payment: paymentInfo(),
  plan: adminDids.includes(did) ? {plan: 'triacontagon', until: null, admin: true} : planOf(did),
}))

route('GET', '/admin/business', async did => {
  if (!adminDids.includes(did)) throw httpError(404, 'NotFound', 'Not found')
  const rows = db.prepare('SELECT * FROM business_access ORDER BY until DESC').all()
  const grants = []
  for (const r of rows) {
    grants.push({
      did: r.did,
      handle: await handleOf(r.did),
      plan: r.plan,
      until: r.until,
      note: r.note || '',
      active: Date.parse(r.until) >= Date.now(),
      groups: db.prepare("SELECT COUNT(*) AS n FROM groups WHERE owner_did = ? AND shape != 'losange'").get(r.did).n,
    })
  }
  return {grants, payment: paymentInfo()}
})

// Give (or extend, or change) a member's plan until a date.
route('POST', '/admin/business', async (did, body) => {
  if (!adminDids.includes(did)) throw httpError(404, 'NotFound', 'Not found')
  const plan = String(body.plan || '')
  if (!PLAN_RANK[plan]) throw httpError(400, 'InvalidRequest', 'plan must be decagon or triacontagon')
  const until = new Date(String(body.until || ''))
  if (isNaN(until)) throw httpError(400, 'InvalidRequest', 'until must be a date')
  let target = String(body.member || '').trim().replace(/^@/, '')
  if (!target.startsWith('did:')) {
    try {
      target = (await xrpc('com.atproto.identity.resolveHandle', {handle: target})).did
    } catch {
      throw httpError(404, 'NotFound', `No Viskoé member @${body.member}`)
    }
  }
  db.prepare(
    `INSERT INTO business_access (did, plan, until, note, granted_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(did) DO UPDATE SET plan = excluded.plan, until = excluded.until, note = excluded.note`,
  ).run(target, plan, until.toISOString(), String(body.note || '').slice(0, 200), now())
  return {ok: true, did: target, plan, until: until.toISOString()}
})

route('DELETE', '/admin/business/:member', async (did, _b, {member}) => {
  if (!adminDids.includes(did)) throw httpError(404, 'NotFound', 'Not found')
  db.prepare('DELETE FROM business_access WHERE did = ?').run(decodeURIComponent(member))
  return {ok: true}
})

// How businesses pay: shown on the Business screen. Change it without an app update.
route('POST', '/admin/payment-info', async (did, body) => {
  if (!adminDids.includes(did)) throw httpError(404, 'NotFound', 'Not found')
  const info = {
    network: String(body.network || '').slice(0, 60),
    number: String(body.number || '').slice(0, 40),
    name: String(body.name || '').slice(0, 80),
    fcPerDollar: Number(body.fcPerDollar) > 0 ? Number(body.fcPerDollar) : null,
    note: String(body.note || '').slice(0, 300),
  }
  db.prepare("INSERT INTO meta (k, v) VALUES ('payment_info', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(JSON.stringify(info))
  return {ok: true, payment: info}
})

// A member opens the Whisper: their seat lights up.
route('POST', '/whispers/:id/open', async (did, _b, {id}) => {
  const w = db.prepare('SELECT * FROM whispers WHERE id = ?').get(id)
  if (!w || !canSee(w, did)) throw httpError(404, 'NotFound', 'Whisper not found')
  const changed = db.prepare(
    'UPDATE whisper_seats SET opened_at = ? WHERE whisper_id = ? AND member_did = ? AND opened_at IS NULL',
  ).run(now(), id, did).changes
  if (changed) {
    const left = db.prepare('SELECT COUNT(*) AS n FROM whisper_seats WHERE whisper_id = ? AND opened_at IS NULL').get(id).n
    if (left === 0) {
      const g = db.prepare('SELECT * FROM groups WHERE id = ?').get(w.group_id)
      if (g) notify([w.author_did], 'allOpened', id, [decrypt(g.name_enc), SHAPE_MARK[g.shape]])
    }
  }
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
  if (url.pathname === '/push/key') return send(res, 200, {key: vapid.pub})
  // What the Viskoé app hides: Visks and accounts removed by the admin. Public.
  if (url.pathname === '/moderation/hidden') {
    return send(res, 200, {
      uris: db.prepare('SELECT uri FROM hidden_records').all().map(r => r.uri),
      dids: db.prepare('SELECT did FROM hidden_accounts').all().map(r => r.did),
    })
  }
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
