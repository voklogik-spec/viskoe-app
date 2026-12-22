// Viskoe feed: Visks from everyone hosted on pds.viskoe.com, newest first.
// No dependencies. Run with Node 20+:  node server.mjs
// Env: PDS_URL (default https://pds.viskoe.com), PORT (default 3010),
//      FEED_HOST (default feed.svc.viskoe.com), PUBLISHER_DID (the brand account).
import http from 'node:http'

const PDS_URL = process.env.PDS_URL || 'https://pds.viskoe.com'
const PORT = Number(process.env.PORT || 3010)
const FEED_HOST = process.env.FEED_HOST || 'feed.svc.viskoe.com'
const SERVICE_DID = `did:web:${FEED_HOST}`
const PUBLISHER_DID = process.env.PUBLISHER_DID || 'did:plc:jrodzgfq3gqti3dwygmsykdo'
const FEED_URI = `at://${PUBLISHER_DID}/app.bsky.feed.generator/viskoe`
const REFRESH_MS = 60_000
const PER_ACCOUNT = 50
const MAX_POSTS = 2000

let posts = [] // [{uri, createdAt}] newest first
let members = [] // DIDs of active Viskoe accounts
let lastRefresh = 0

async function getJson(path) {
  const res = await fetch(PDS_URL + path)
  if (!res.ok) throw new Error(`${res.status} ${path}`)
  return res.json()
}

async function listAccounts() {
  const dids = []
  let cursor
  do {
    const q = new URLSearchParams({limit: '500'})
    if (cursor) q.set('cursor', cursor)
    const data = await getJson(`/xrpc/com.atproto.sync.listRepos?${q}`)
    for (const r of data.repos || []) if (r.active !== false) dids.push(r.did)
    cursor = data.cursor
  } while (cursor)
  return dids
}

async function recentPosts(did) {
  const q = new URLSearchParams({repo: did, collection: 'app.bsky.feed.post', limit: String(PER_ACCOUNT)})
  const data = await getJson(`/xrpc/com.atproto.repo.listRecords?${q}`)
  return (data.records || [])
    .filter(r => !r.value?.reply) // top-level Visks only, no replies
    .map(r => ({uri: r.uri, createdAt: r.value?.createdAt || ''}))
}

async function refresh() {
  try {
    const dids = await listAccounts()
    const all = []
    for (const did of dids) {
      try { all.push(...(await recentPosts(did))) } catch (e) { console.warn('skip', did, e.message) }
    }
    const now = new Date(Date.now() + 5 * 60_000).toISOString() // ignore future-dated records
    posts = all.filter(p => p.createdAt && p.createdAt <= now)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
      .slice(0, MAX_POSTS)
    members = dids
    lastRefresh = Date.now()
    console.log(new Date().toISOString(), `accounts=${dids.length} posts=${posts.length}`)
  } catch (e) {
    console.error('refresh failed', e.message)
  }
}

function send(res, status, body) {
  res.writeHead(status, {'content-type': 'application/json', 'access-control-allow-origin': '*'})
  res.end(JSON.stringify(body))
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `https://${FEED_HOST}`)
  if (url.pathname === '/.well-known/did.json') {
    return send(res, 200, {
      '@context': ['https://www.w3.org/ns/did/v1'],
      id: SERVICE_DID,
      service: [{id: '#bsky_fg', type: 'BskyFeedGenerator', serviceEndpoint: `https://${FEED_HOST}`}],
    })
  }
  if (url.pathname === '/xrpc/app.bsky.feed.describeFeedGenerator') {
    return send(res, 200, {did: SERVICE_DID, feeds: [{uri: FEED_URI}]})
  }
  if (url.pathname === '/xrpc/app.bsky.feed.getFeedSkeleton') {
    if (url.searchParams.get('feed') !== FEED_URI) return send(res, 400, {error: 'UnknownFeed', message: 'Unknown feed'})
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 30, 1), 100)
    const cursor = url.searchParams.get('cursor') // "<createdAt>::<uri>"
    let start = 0
    if (cursor) {
      const [ts, uri] = cursor.split('::')
      start = posts.findIndex(p => p.createdAt < ts || (p.createdAt === ts && p.uri < uri))
      if (start === -1) return send(res, 200, {feed: []})
    }
    const page = posts.slice(start, start + limit)
    const last = page[page.length - 1]
    const body = {feed: page.map(p => ({post: p.uri}))}
    if (last && start + limit < posts.length) body.cursor = `${last.createdAt}::${last.uri}`
    return send(res, 200, body)
  }
  if (url.pathname === '/members') return send(res, 200, {dids: members})
  if (url.pathname === '/health') return send(res, 200, {ok: true, posts: posts.length, lastRefresh})
  send(res, 404, {error: 'NotFound'})
})

await refresh()
setInterval(refresh, REFRESH_MS)
server.listen(PORT, '127.0.0.1', () => console.log(`Viskoe feed on 127.0.0.1:${PORT}, ${FEED_URI}`))
