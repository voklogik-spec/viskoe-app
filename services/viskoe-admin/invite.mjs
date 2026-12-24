// Viskoé admin: named invite codes and who joined.
// Runs next to the PDS:  docker run --rm -v /pds:/pds -v /opt/viskoe-admin:/app node:22-alpine node --no-warnings /app/invite.mjs <command>
//   create <code> <uses>   make a code (e.g. topcongofm-2026 30)
//   set <code> <uses>      change how many people a code allows (e.g. raise it)
//   uses <code>            who joined with a code
//   members                the newest accounts on Viskoé
import {DatabaseSync} from 'node:sqlite'

const db = new DatabaseSync(process.env.PDS_DB || '/pds/account.sqlite')
const [cmd, code, n] = process.argv.slice(2)

if (cmd === 'create') {
  if (!code || !/^[a-z0-9-]{4,40}$/.test(code) || !(Number(n) > 0)) {
    console.log('Usage: create <code: lowercase letters, numbers, dashes> <number of people>')
    process.exit(1)
  }
  if (db.prepare('SELECT 1 FROM invite_code WHERE code = ?').get(code)) {
    console.log(`The code ${code} already exists.`)
    process.exit(1)
  }
  // Copy the shape of an existing code (made by pdsadmin), so every column is right.
  const model = db.prepare('SELECT * FROM invite_code LIMIT 1').get()
  if (!model) {
    console.log('Make one code with pdsadmin first, then run this again.')
    process.exit(1)
  }
  const row = {...model, code, availableUses: Number(n), disabled: 0, createdAt: new Date().toISOString()}
  const cols = Object.keys(row)
  db.prepare(`INSERT INTO invite_code (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(
    ...cols.map(c => row[c]),
  )
  console.log(`Created invite code ${code} for ${n} people.`)
} else if (cmd === 'set') {
  const c = db.prepare('SELECT availableUses FROM invite_code WHERE code = ?').get(code)
  if (!c || !(Number(n) > 0)) {
    console.log(c ? 'Usage: set <code> <number of people>' : `No code named ${code}.`)
    process.exit(1)
  }
  const used = db.prepare('SELECT COUNT(*) AS n FROM invite_code_use WHERE code = ?').get(code).n
  db.prepare('UPDATE invite_code SET availableUses = ? WHERE code = ?').run(Number(n), code)
  console.log(`${code} now allows ${n} people (${used} have joined, was ${c.availableUses}).`)
} else if (cmd === 'uses') {
  const c = db.prepare('SELECT availableUses FROM invite_code WHERE code = ?').get(code)
  if (!c) {
    console.log(`No code named ${code}.`)
    process.exit(1)
  }
  const rows = db
    .prepare(
      `SELECT u.usedAt, a.handle FROM invite_code_use u LEFT JOIN actor a ON a.did = u.usedBy
       WHERE u.code = ? ORDER BY u.usedAt`,
    )
    .all(code)
  console.log(`${code}: ${rows.length} of ${c.availableUses} used`)
  for (const r of rows) console.log(`  ${r.usedAt.slice(0, 16).replace('T', ' ')}  @${r.handle}`)
} else if (cmd === 'members') {
  const rows = db.prepare('SELECT handle, createdAt FROM actor ORDER BY createdAt DESC LIMIT 25').all()
  console.log(`Newest Viskoé accounts (${db.prepare('SELECT COUNT(*) AS n FROM actor').get().n} in all):`)
  for (const r of rows) console.log(`  ${r.createdAt.slice(0, 16).replace('T', ' ')}  @${r.handle}`)
} else {
  console.log('Commands: create <code> <uses> | set <code> <uses> | uses <code> | members')
}
