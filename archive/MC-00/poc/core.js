/* MC-00 only: no personal data, no network. Shared by browser and Scriptable. */
const MC = (() => {
 const ID = 'milad-mc00-reminder-v1';
 const modes = ['both','hijri','gregorian','countdown'];
 const themes = ['gold','indigo','emerald'];
 const keys = ['v','rev','target','reminder','mode','theme'];
 function decode(raw) {
   if (typeof raw !== 'string' || raw.length > 512) throw Error('INVALID_SIZE');
   let p; try { p=JSON.parse(raw); } catch { throw Error('INVALID_JSON'); }
   if (!p || typeof p !== 'object' || Array.isArray(p)) throw Error('INVALID_OBJECT');
   if (p.v !== 1) throw Error('UNSUPPORTED_VERSION');
   if (Object.keys(p).sort().join(',') !== keys.slice().sort().join(',')) throw Error('INVALID_FIELDS');
   if (!Number.isSafeInteger(p.rev) || p.rev < 1) throw Error('INVALID_REV');
   for (const k of ['target','reminder']) if (p[k] !== null && (!Number.isSafeInteger(p[k]) || p[k]<946684800000 || p[k]>4102444800000)) throw Error('INVALID_DATE');
   if (p.reminder!==null && (p.target===null || p.reminder>p.target)) throw Error('INVALID_REMINDER');
   if (!modes.includes(p.mode)||!themes.includes(p.theme)) throw Error('INVALID_WIDGET');
   return Object.fromEntries(keys.map(k=>[k,p[k]]));
 }
 function encode(p){return JSON.stringify(decode(JSON.stringify(p)))}
 function classify(p,old) {
   if (!old) return 'new';
   if (p.rev<old.rev) throw Error('STALE_REVISION');
   if (p.rev===old.rev && encode(p)!==encode(old)) throw Error('REVISION_CONFLICT');
   return p.rev===old.rev?'retry':'new';
 }
 function civil(ms) {
   const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date(ms));
   const n=t=>Number(parts.find(x=>x.type===t).value);
   return Date.UTC(n('year'),n('month')-1,n('day'))/86400000;
 }
 function projection(p,now){
   const date=new Date(now);
   const fmt=c=>new Intl.DateTimeFormat('ar-SA-u-ca-'+c,{dateStyle:'long',timeZone:'Asia/Riyadh'}).format(date);
   return {hijri:fmt('islamic-umalqura'),gregorian:fmt('gregory'),days:!p||p.target===null?null:civil(p.target)-civil(now),mode:p?.mode||'both',theme:p?.theme||'gold',rev:p?.rev||0};
 }
 async function reconcile(p,old,io,now){
   const action=classify(p,old);
   if(action==='new' && p.reminder!==null && p.reminder<=now+5000) throw Error('REMINDER_TOO_SOON');
   const desired=p.reminder!==null && p.reminder>now;
   let rows=(await io.pending()).filter(n=>n.identifier===ID);
   const matches=n=>n.userInfo?.rev===p.rev && n.userInfo?.at===p.reminder && Math.abs(new Date(n.nextTriggerDate).getTime()-p.reminder)<2000;
   if (!desired) {
     if(rows.length) await io.remove([ID]);
   } else if(rows.length!==1 || !matches(rows[0])) {
     if(rows.length) await io.remove([ID]);
     await io.schedule(ID,p);
   }
   rows=(await io.pending()).filter(n=>n.identifier===ID);
   if(desired ? rows.length!==1||!matches(rows[0]) : rows.length!==0) throw Error('PENDING_VERIFICATION_FAILED');
   await io.save(encode(p));
   return {v:1,rev:p.rev,status:'ok',pending:rows.length,at:desired?p.reminder:null};
 }
 function checkAck(raw,p){
   if(typeof raw!=='string'||raw.length>512) throw Error('INVALID_ACK');
   const a=JSON.parse(raw);
   if(!a||a.v!==1||a.rev!==p.rev||a.status!=='ok'||![0,1].includes(a.pending)||a.at!==(a.pending?p.reminder:null)|| (a.pending===1&&p.reminder===null) || (a.pending===0&&p.reminder!==null&&p.reminder>Date.now())) throw Error('ACK_MISMATCH');
   return a;
 }
 return {ID,decode,encode,classify,projection,reconcile,checkAck};
})();
if(typeof module!=='undefined') module.exports=MC;
