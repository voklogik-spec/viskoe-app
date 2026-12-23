import crypto from 'node:crypto'
import {call, ok} from './client.mjs'
const B='did:plc:bob',C='did:plc:carol'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const devices={}
function device(name){const ua=crypto.createECDH('prime256v1');ua.generateKeys();const auth=crypto.randomBytes(16)
 devices[name]={ua,auth};return {endpoint:'http://127.0.0.1:5999/push/'+name,keys:{p256dh:ua.getPublicKey('base64url'),auth:auth.toString('base64url')}}}
function decrypt(name,b64){const {ua,auth}=devices[name];const buf=Buffer.from(b64,'base64')
 const salt=buf.subarray(0,16),idlen=buf[20],as=buf.subarray(21,21+idlen),ct=buf.subarray(21+idlen)
 const shared=ua.computeSecret(as)
 const ikm=Buffer.from(crypto.hkdfSync('sha256',shared,auth,Buffer.concat([Buffer.from('WebPush: info\0'),ua.getPublicKey(),as]),32))
 const cek=Buffer.from(crypto.hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16))
 const nonce=Buffer.from(crypto.hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12))
 const d=crypto.createDecipheriv('aes-128-gcm',cek,nonce);d.setAuthTag(ct.subarray(ct.length-16))
 const pt=Buffer.concat([d.update(ct.subarray(0,ct.length-16)),d.final()]);return JSON.parse(pt.subarray(0,pt.length-1).toString())}
const log=async()=>{await sleep(400);return (await fetch('http://127.0.0.1:5999/pushlog')).json()}

const key=(await (await fetch('http://127.0.0.1:3021/push/key')).json()).key
ok(Buffer.from(key,'base64url').length===65,'public push key available')
let [s,r]=await call('bob','POST','/push/subscribe',{subscription:{endpoint:'https://evil.example.com/x',keys:device('x').keys}}); ok(s===400,'unknown push host rejected')
;[s,r]=await call('bob','POST','/push/subscribe',{subscription:device('bob'),lang:'en'}); ok(s===200,'bob subscribes (English)')
;[s,r]=await call('bob','POST','/push/subscribe',{subscription:device('gone'),lang:'en'}); ok(s===200,'bob second device')
;[s,r]=await call('carol','POST','/push/subscribe',{subscription:device('carol'),lang:'fr-FR'}); ok(s===200,'carol subscribes (French)')
;[s,r]=await call('alice','POST','/push/subscribe',{subscription:device('alice'),lang:'en'}); ok(s===200,'alice subscribes')

;[s,r]=await call('alice','POST','/groups',{shape:'losange',name:'Famille',members:[B,C]}); const g=r.group.id
;[s,r]=await call('alice','POST','/whispers',{groupId:g,text:'Secret dinner plans'}); const w=r.whisper.id
let L=await log()
const bob=L.find(x=>x.name==='bob'),carol=L.find(x=>x.name==='carol')
ok(L.length===3&&!L.find(x=>x.name==='alice'),'whisper notifies the 2 members on 3 devices, not the sender')
const mb=decrypt('bob',bob.body); ok(mb.title==="You've been Visked"&&mb.body==='Alice sent you a Whisper ◆'&&mb.url==='/whispers/'+w,'bob gets English text and link')
ok(!JSON.stringify(mb).includes('Secret')&&!JSON.stringify(mb).includes('Famille'),'no Whisper text or group name in the notification')
ok(decrypt('carol',carol.body).title==='Vous avez été Viské','carol gets French')
ok(bob.headers['content-encoding']==='aes128gcm'&&bob.headers.urgency==='high','encrypted push headers')
const m=/^vapid t=([^,]+), k=(.+)$/.exec(bob.headers.authorization); const [h,p,sig]=m[1].split('.')
const pub=Buffer.from(m[2],'base64url'); const vk=crypto.createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:pub.subarray(1,33).toString('base64url'),y:pub.subarray(33).toString('base64url')}})
ok(crypto.verify('sha256',Buffer.from(h+'.'+p),{key:vk,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url'))&&JSON.parse(Buffer.from(p,'base64url')).aud==='http://127.0.0.1:5999','VAPID signature valid')

;[s,r]=await call('bob','POST','/whispers',{groupId:g,text:'x'}); await log()
await call('bob','POST','/whispers/'+w+'/open'); L=await log(); ok(L.length===0,'no notice while someone has not opened')
await call('carol','POST','/whispers/'+w+'/open'); L=await log()
ok(L.length===1&&L[0].name==='alice'&&decrypt('alice',L[0].body).title==='Everyone opened your Whisper'&&decrypt('alice',L[0].body).body==='Famille ◆','sender told when everyone opened')
await call('carol','POST','/whispers/'+w+'/open'); L=await log(); ok(L.length===0,'opening again sends nothing')

;[s,r]=await call('bob','POST','/whispers/'+w+'/replies',{text:'Oui'}); L=await log()
ok(L.map(x=>x.name).sort().join()==='alice,carol'&&decrypt('carol',L.find(x=>x.name==='carol').body).title==='Bob a répondu dans un Whisper','reply notifies the others, not the replier')
ok(!L.some(x=>x.name==='gone'),'dead device (410) was forgotten')
