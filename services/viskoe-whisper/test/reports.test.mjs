import {call, ok} from './client.mjs'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const M='http://127.0.0.1:5999'
await fetch(M+'/pushlog')
const post='at://did:plc:dave/app.bsky.feed.post/abc'
let [s,r]=await call('bob','POST','/reports',{reasonType:'com.atproto.moderation.defs#reasonSpam',reason:'spam links',subject:{uri:post,cid:'bafy1'}}); ok(s===200,'member reports a Visk')
await sleep(400); let L=await (await fetch(M+'/pushlog')).json(); ok(L.length===1&&L[0].name==='alice','admin notified of the report')
;[s,r]=await call('carol','POST','/reports',{reasonType:'tools.ozone.report.defs#reasonViolenceThreats',subject:{uri:post,cid:'bafy1'}})
;[s,r]=await call('carol','POST','/reports',{reasonType:'x',subject:{did:'did:plc:eve'}})
;[s,r]=await call('bob','GET','/admin/reports'); ok(s===404,'reports hidden from others')
;[s,r]=await call('alice','GET','/admin/reports'); ok(r.open===3&&r.reports.length===3,'admin sees 3 open reports')
const spam=r.reports.find(x=>x.reason==='Spam'); ok(spam&&spam.details==='spam links'&&spam.subject.text==='Buy cheap followers!!!'&&spam.subject.handle==='dave.viskoe.com'&&spam.reporter.handle==='bob.viskoe.com','report shows reason, details, the Visk and who')
ok(r.reports.some(x=>x.reason==='Violence or threats'),'new-style reasons understood')
;[s,r]=await call('alice','POST','/admin/reports/'+spam.id+'/resolve',{action:'hide'}); ok(s===200&&r.onServer,'hide the Visk')
let T=await (await fetch(M+'/takedowns')).json(); ok(T.length===1&&T[0].subject.uri===post&&T[0].takedown.applied,'Visk taken down on the PDS')
;[s,r]=await call('alice','GET','/admin/reports'); ok(r.open===1,'both reports about that Visk resolved')
let H=await (await fetch('http://127.0.0.1:3021/moderation/hidden')).json(); ok(H.uris.includes(post),'hidden list (public) includes the Visk')
const acct=r.reports[0]; ;[s,r]=await call('alice','POST','/admin/reports/'+acct.id+'/resolve',{action:'suspend'}); ok(s===200&&r.onServer===false,'suspend a non-Viskoé account: hidden in the app only')
T=await (await fetch(M+'/takedowns')).json(); ok(T.length===0,'no PDS takedown for accounts hosted elsewhere')
H=await (await fetch('http://127.0.0.1:3021/moderation/hidden')).json(); ok(H.dids.includes('did:plc:eve'),'hidden list includes the account')
;[s,r]=await call('bob','POST','/reports',{reasonType:'x',subject:{did:'did:plc:dave'}}); const id=r.id
;[s,r]=await call('alice','POST','/admin/reports/'+id+'/resolve',{action:'suspend'}); T=await (await fetch(M+'/takedowns')).json()
ok(T.length===1&&T[0].subject.did==='did:plc:dave','Viskoé account suspended on the PDS')
;[s,r]=await call('alice','GET','/admin/reports?status=resolved'); ok(r.reports.length===4&&r.reports.every(x=>x.action),'resolved list keeps the history')
