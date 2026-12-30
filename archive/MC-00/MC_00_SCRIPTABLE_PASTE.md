# Milad-MC00 — سكربت جاهز للصق في Scriptable

أنشئ سكربتًا جديدًا باسم Milad-MC00 بالضبط. انسخ كامل ما داخل كتلة الكود التالية، ثم شغله. هذا نموذج معزول لبيانات اصطناعية فقط.

```javascript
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
// Install as Milad-MC00. Test only. Never use real appointment data.
const fm=FileManager.local();
const path=fm.joinPath(fm.documentsDirectory(),'milad-mc00-v1.json');
const read=()=>fm.fileExists(path)?MC.decode(fm.readString(path)):null;
function widget(p,error){
 const w=new ListWidget(), q=MC.projection(p,Date.now());
 const colors={gold:['#101C32','#D4AF70'],indigo:['#17152F','#AA9DFA'],emerald:['#102B27','#C9A568']};
 const [bg,accent]=colors[q.theme]; w.backgroundColor=new Color(bg);
 function line(s,size,color){const t=w.addText(s);t.font=Font.boldSystemFont(size);t.textColor=new Color(color);t.rightAlignText();t.minimumScaleFactor=.65;}
 line('ميلاد | اختبار',15,accent);w.addSpacer(6);
 if(q.mode==='both'||q.mode==='hijri')line(q.hijri,16,'#FFFFFF');
 if(q.mode==='both'||q.mode==='gregorian')line(q.gregorian,14,'#FFFFFF');
 if(q.mode==='both'||q.mode==='countdown')line(q.days===null?'لا موعد تجريبي':q.days===0?'الموعد اليوم':q.days>0?'متبقٍ '+q.days+' يوم':'مضى '+Math.abs(q.days)+' يوم',15,accent);
 w.addSpacer(5);line(error?'تعذر قراءة البيانات':q.rev?'نسخة '+String(q.rev).slice(-6):'بانتظار المزامنة',10,'#FFFFFF');
 w.refreshAfterDate=new Date(Date.now()+60*1000);return w;
}
const io={
 pending:()=>Notification.allPending(),
 remove:ids=>Notification.removePending(ids),
 schedule:async(id,p)=>{const n=new Notification();n.identifier=id;n.title='ميلاد | MC-00';n.body='إشعار تجريبي '+String(p.rev).slice(-6);n.sound='default';n.userInfo={rev:p.rev,at:p.reminder};n.setTriggerDate(new Date(p.reminder));await n.schedule();},
 save:async raw=>{fm.writeString(path,raw);if(fm.readString(path)!==raw)throw Error('SAVE_FAILED');}
};
async function main(){
 if(config.runsInWidget){let p=null,err=false;try{p=read();}catch{err=true;}Script.setWidget(widget(p,err));return;}
 const params=args.queryParameters||{};
 let raw=params.payload;
 if(params.mode==='clipboard')raw=Pasteboard.pasteString();
 if(raw===undefined||raw===null){await widget(read(),false).presentMedium();return;}
 let ack;
 try {const p=MC.decode(raw), old=read();ack=await MC.reconcile(p,old,io,Date.now());}
 catch(e){ack={v:1,status:'error',code:String(e.message||e).slice(0,100)};}
 const a=new Alert();a.title=ack.status==='ok'?'تم التحقق من المزامنة':'تعذرت المزامنة';
 a.message=ack.status==='ok'?'الإشعارات المعلقة: '+ack.pending+'\nانسخ التأكيد وعد إلى صفحة الاختبار.':ack.code;
 a.addAction('نسخ النتيجة');a.addCancelAction('إغلاق');
 if(await a.presentAlert()===0)Pasteboard.copyString(JSON.stringify(ack));
}
try{await main();}finally{Script.complete();}

```
