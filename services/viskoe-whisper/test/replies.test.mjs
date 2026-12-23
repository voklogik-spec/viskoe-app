import {call, ok} from './client.mjs'
const B='did:plc:bob',C='did:plc:carol'
let [s,r]=await call('alice','POST','/groups',{shape:'losange',name:'Fam',members:[B,C]}); const g=r.group.id
;[s,r]=await call('alice','POST','/whispers',{groupId:g,text:'Dinner?'}); const w=r.whisper.id
;[s,r]=await call('bob','GET','/unread'); ok(r.count===1,'member has 1 unread')
;[s,r]=await call('alice','GET','/unread'); ok(r.count===0,'sender has 0 unread')
await call('bob','POST','/whispers/'+w+'/open'); ;[s,r]=await call('bob','GET','/unread'); ok(r.count===0,'opened -> 0 unread')
;[s,r]=await call('bob','POST','/whispers/'+w+'/replies',{text:'Oui !'}); ok(s===200&&r.replies.length===1,'member replies')
;[s,r]=await call('carol','GET','/whispers/'+w); ok(r.replies[0].text==='Oui !'&&r.whisper.replyCount===1,'other member sees reply')
;[s,r]=await call('alice','GET','/whispers/'+w); ok(r.replies.length===1,'sender sees reply')
;[s,r]=await call('dave','POST','/whispers/'+w+'/replies',{text:'hi'}); ok(s===404,'outsider cannot reply')
;[s,r]=await call('dave','GET','/whispers/'+w); ok(s===404,'outsider cannot see replies')
const rid=(await call('carol','GET','/whispers/'+w))[1].replies[0].id
;[s,r]=await call('carol','DELETE','/whispers/'+w+'/replies/'+rid); ok(s===404,'cannot delete someone else reply')
;[s,r]=await call('bob','DELETE','/whispers/'+w+'/replies/'+rid); ok(s===200&&r.replies.length===0,'author deletes own reply')
