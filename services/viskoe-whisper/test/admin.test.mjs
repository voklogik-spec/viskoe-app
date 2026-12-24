import {call, ok} from './client.mjs'
let [s,r]=await call('bob','GET','/admin/stats'); ok(s===404,'admin page hidden from others')
;[s,r]=await call('alice','GET','/admin/stats')
ok(s===200&&r.total>=7,'admin sees member count')
ok(r.newest[0].handle&&!JSON.stringify(r).includes('x@y.z'),'newest members listed, no emails')
ok(r.day>=1&&r.day<r.total,'joined in the last day counted')
const c=r.codes.find(c=>c.code==='topcongofm-2026'); ok(c&&c.used===1&&c.places===30&&!r.codes.find(c=>c.code==='old'),'invite code use shown, disabled codes hidden')
ok(r.newest.find(m=>m.code==='topcongofm-2026'),'shows which code each person used')
