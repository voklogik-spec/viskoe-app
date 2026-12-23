import crypto from 'node:crypto'; import fs from 'node:fs'
const DIR = process.env.TEST_DIR || '/tmp/whisper-test'
const users=JSON.parse(fs.readFileSync(DIR+'/users.json'))
export function token(name,{aud='did:web:whisper.svc.viskoe.com',exp=60}={}){const u=users[name]
 const h=Buffer.from(JSON.stringify({alg:u.alg,typ:'JWT'})).toString('base64url')
 const p=Buffer.from(JSON.stringify({iss:u.did,aud,exp:Math.floor(Date.now()/1000)+exp,iat:Math.floor(Date.now()/1000)})).toString('base64url')
 const sig=crypto.sign('sha256',Buffer.from(h+'.'+p),{key:u.pem,dsaEncoding:'ieee-p1363'}).toString('base64url');return h+'.'+p+'.'+sig}
export async function call(name,method,path,body,opts){const res=await fetch('http://127.0.0.1:3021'+path,{method,headers:{'content-type':'application/json',...(name?{authorization:'Bearer '+token(name,opts)}:{})},body:body?JSON.stringify(body):undefined});return [res.status,await res.json()]}
export const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1}
export const follow=d=>fetch('http://127.0.0.1:5999/follow?did='+d)
export const unfollow=d=>fetch('http://127.0.0.1:5999/unfollow?did='+d)
