// Fake PLC directory + AppView for local tests. Writes test keys to $TEST_DIR/users.json.
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
const DIR = process.env.TEST_DIR || '/tmp/whisper-test'
const B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function b58(buf){let n=BigInt('0x'+buf.toString('hex'));let s='';while(n>0n){s=B58[Number(n%58n)]+s;n/=58n}for(const b of buf){if(b)break;s='1'+s}return s}
const users={}
for (const [name,curve,prefix,alg] of [['alice','secp256k1',[0xe7,0x01],'ES256K'],['bob','secp256k1',[0xe7,0x01],'ES256K'],['carol','prime256v1',[0x80,0x24],'ES256'],['dave','secp256k1',[0xe7,0x01],'ES256K'],['eve','secp256k1',[0xe7,0x01],'ES256K']]){
  const {privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:curve})
  const jwk=publicKey.export({format:'jwk'});const x=Buffer.from(jwk.x,'base64url'),y=Buffer.from(jwk.y,'base64url')
  const comp=Buffer.concat([Buffer.from([y[31]&1?3:2]),x])
  const did='did:plc:'+name
  const pds = name==='eve' ? 'https://bsky.social' : 'https://pds.viskoe.com'
  users[name]={did,alg,pem:privateKey.export({format:'pem',type:'pkcs8'}),doc:{id:did,verificationMethod:[{id:did+'#atproto',type:'Multikey',controller:did,publicKeyMultibase:'z'+b58(Buffer.concat([Buffer.from(prefix),comp]))}],service:[{id:'#atproto_pds',type:'AtprotoPersonalDataServer',serviceEndpoint:pds}]}}
}
fs.mkdirSync(DIR,{recursive:true}); fs.writeFileSync(DIR+'/users.json',JSON.stringify(users))
const pushLog=[]
const takedowns=[]
const dms=[]
const repos=['did:plc:alice','did:plc:bob','did:plc:carol','did:plc:dave']
const followsAlice=new Set(['did:plc:bob','did:plc:carol'])
http.createServer((q,r)=>{const u=new URL(q.url,'http://x');r.setHeader('content-type','application/json')
 const m=/^\/(did:plc:\w+)$/.exec(u.pathname); if(m){const n=m[1].split(':')[2];return r.end(JSON.stringify(users[n].doc))}
 if(u.pathname.endsWith('getRelationships')){const actor=u.searchParams.get('actor');const others=u.searchParams.getAll('others');
  return r.end(JSON.stringify({relationships:others.map(d=>({did:d,followedBy:actor==='did:plc:alice'&&followsAlice.has(d)?'at://x':undefined}))}))}
 if(u.pathname.endsWith('getProfile')){const d=u.searchParams.get('actor');const n=d.split(':')[2];return r.end(JSON.stringify({did:d,handle:n+'.viskoe.com',displayName:n[0].toUpperCase()+n.slice(1)}))}
 if(u.pathname.startsWith('/push/')){const name=u.pathname.slice(6);const ch=[];q.on('data',c=>ch.push(c));q.on('end',()=>{pushLog.push({name,headers:q.headers,body:Buffer.concat(ch).toString('base64')});r.statusCode=name==='gone'?410:201;r.end('{}')});return}
 if(u.pathname==='/pushlog'){const out=pushLog.splice(0);return r.end(JSON.stringify(out))}
 if(u.pathname.endsWith('com.atproto.sync.listRepos')){return r.end(JSON.stringify({repos:repos.map(did=>({did,active:true}))}))}
 if(u.pathname.endsWith('com.atproto.identity.resolveHandle')){return r.end(JSON.stringify({did:'did:plc:'+u.searchParams.get('handle').split('.')[0]}))}
 if(u.pathname.endsWith('com.atproto.repo.describeRepo')){const d=u.searchParams.get('repo');return r.end(JSON.stringify({did:d,handle:d.split(':')[2]+'.viskoe.com'}))}
 if(u.pathname.endsWith('com.atproto.server.createSession')){const ch=[];q.on('data',c=>ch.push(c));q.on('end',()=>{const b=JSON.parse(Buffer.concat(ch).toString());if(b.password!=='welcomepw'||b.identifier!=='alice.viskoe.com'){r.statusCode=401;return r.end('{}')}r.end(JSON.stringify({accessJwt:'jwt-alice',did:'did:plc:alice'}))});return}
 if(u.pathname.endsWith('chat.bsky.convo.getConvoForMembers')){if(q.headers.authorization!=='Bearer jwt-alice'||q.headers['atproto-proxy']!=='did:web:api.bsky.chat#bsky_chat'){r.statusCode=401;return r.end('{}')}return r.end(JSON.stringify({convo:{id:'c-'+u.searchParams.get('members')}}))}
 if(u.pathname.endsWith('chat.bsky.convo.sendMessage')){const ch=[];q.on('data',c=>ch.push(c));q.on('end',()=>{const b=JSON.parse(Buffer.concat(ch).toString());dms.push({to:b.convoId.slice(2),text:b.message.text});r.end('{}')});return}
 if(u.pathname==='/dms'){return r.end(JSON.stringify(dms.splice(0)))}
 if(u.pathname.endsWith('com.atproto.repo.listRecords')){const repo=u.searchParams.get('repo');return r.end(JSON.stringify({records:repo==='did:plc:jade'?[{uri:'at://x'}]:[]}))}
 if(u.pathname.endsWith('app.bsky.feed.getPosts')){return r.end(JSON.stringify({posts:[{uri:u.searchParams.get('uris'),record:{text:'Buy cheap followers!!!'}}]}))}
 if(u.pathname.endsWith('updateSubjectStatus')){const ch=[];q.on('data',c=>ch.push(c));q.on('end',()=>{takedowns.push(JSON.parse(Buffer.concat(ch).toString()));r.end('{}')});return}
 if(u.pathname==='/takedowns'){return r.end(JSON.stringify(takedowns.splice(0)))}
 if(u.pathname.includes('com.atproto.admin.')){if(q.headers.authorization!=='Basic '+Buffer.from('admin:testpw').toString('base64')){r.statusCode=401;return r.end('{}')}
  if(u.pathname.endsWith('getAccountInfos')){return r.end(JSON.stringify({infos:u.searchParams.getAll('dids').map((d,i)=>({did:d,handle:d.split(':')[2]+'.viskoe.com',email:'x@y.z',indexedAt:new Date(Date.now()-(d.endsWith('alice')?30:0)*86400000).toISOString(),invitedBy:d.endsWith('frank')?{code:'topcongofm-2026'}:undefined}))}))}
  if(u.pathname.endsWith('getInviteCodes')){return r.end(JSON.stringify({codes:[{code:'topcongofm-2026',available:30,disabled:false,uses:[{usedBy:'did:plc:frank',usedAt:'x'}]},{code:'old',available:1,disabled:true,uses:[]}]}))}}
 if(u.pathname==='/addrepo'){repos.push(u.searchParams.get('did'));return r.end('{}')}
 if(u.pathname==='/unfollow'){followsAlice.delete(u.searchParams.get('did'));return r.end('{}')}
 if(u.pathname==='/follow'){followsAlice.add(u.searchParams.get('did'));return r.end('{}')}
 r.statusCode=404;r.end('{}')}).listen(5999)
