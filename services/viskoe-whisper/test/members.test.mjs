import {ok} from './client.mjs'
import crypto from 'node:crypto'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const log=async()=>(await fetch('http://127.0.0.1:5999/pushlog')).json()
await sleep(700); let L=await log()
ok(L.length===0,'existing members are not announced')
await fetch('http://127.0.0.1:5999/addrepo?did=did:plc:frank'); await sleep(900); L=await log()
ok(L.length===1&&L[0].name==='alice','admin (alice) told when someone joins')
await fetch('http://127.0.0.1:5999/addrepo?did=did:plc:alice'); await sleep(700); L=await log()
ok(L.length===0,'nothing sent twice or for the admin')
