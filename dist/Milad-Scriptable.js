// Milad local bridge v1. Name the Scriptable script "Milad".
const LIMIT=32, PREFIX='milad-app-v1-';
// Optional: your own public or private HTTPS deployment URL.
const MILAD_WEB_URL='';
const fm=FileManager.local(), path=fm.joinPath(fm.documentsDirectory(),'milad-app-v1.json');
const allowedThemes=['gold','indigo','emerald'],allowedModes=['both','hijri','gregorian','countdown'];
function validate(raw){
 if(typeof raw!=='string'||raw.length>8192)throw Error('INVALID_SIZE');
 let p;try{p=JSON.parse(raw)}catch{throw Error('INVALID_JSON')}
 if(!p||p.v!==1||typeof p.client!=='string'||!/^[0-9a-f-]{36}$/i.test(p.client)||!Number.isSafeInteger(p.rev)||p.rev<1)throw Error('INVALID_VERSION_OR_CLIENT');
 if(Object.keys(p).sort().join(',')!=='client,mode,reminders,rev,target,theme,v')throw Error('INVALID_FIELDS');
 const validTime=t=>Number.isSafeInteger(t)&&t>=946684800000&&t<=4133980800000;
 if(!allowedThemes.includes(p.theme)||!allowedModes.includes(p.mode)||(p.target!==null&&!validTime(p.target))||!Array.isArray(p.reminders)||p.reminders.length>LIMIT)throw Error('INVALID_WIDGET_OR_LIMIT');
 const ids=new Set();
 for(const r of p.reminders){if(!r||Object.keys(r).sort().join(',')!=='at,id'||typeof r.id!=='string'||!/^[0-9a-f-]{36}-[0-9]{1,5}$/i.test(r.id)||!validTime(r.at)||ids.has(r.id))throw Error('INVALID_REMINDER');ids.add(r.id)}
 return p;
}
const read=()=>fm.fileExists(path)?validate(fm.readString(path)):null;
function civilDays(now,target){const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'numeric',day:'numeric'});function t(x){const p=f.formatToParts(new Date(x)),n=k=>Number(p.find(y=>y.type===k).value);return Date.UTC(n('year'),n('month')-1,n('day'))}return Math.round((t(target)-t(now))/86400000)}
function widget(p,failed){
 const w=new ListWidget(), c={gold:['#101C32','#D4AF70'],indigo:['#17152F','#AA9DFA'],emerald:['#102B27','#C9A568']};const [bg,accent]=c[p?.theme||'gold'];w.backgroundColor=new Color(bg);w.setPadding(15,15,15,15);
 const family=config.widgetFamily||'medium';const small=family==='small';const mode=p?.mode||'both';const now=Date.now();
 function line(s,size,color){const t=w.addText(s);t.font=Font.boldSystemFont(size);t.textColor=new Color(color);t.rightAlignText();t.minimumScaleFactor=.6;t.lineLimit=1}
 const fmt=cal=>new Intl.DateTimeFormat('ar-SA-u-ca-'+cal,{dateStyle:'long',timeZone:'Asia/Riyadh'}).format(new Date(now));
 line('ميلاد | MILAD',small?13:15,accent);w.addSpacer(6);
 if(mode==='both'||mode==='hijri')line(fmt('islamic-umalqura'),small?15:21,'#FFFFFF');
 if(mode==='both'||mode==='gregorian')line(fmt('gregory'),small?12:17,'#FFFFFF');
 if(mode==='both'||mode==='countdown'){
  const days=p?.target===null||p?.target===undefined?null:civilDays(now,p.target);
  w.addSpacer(5);line(days===null?'لا موعد محدد':days<0?'انقضى الموعد':days===0?(p.target<=now?'انقضى الموعد':'الموعد اليوم'):'متبقٍ '+days+' يوم',small?12:17,accent);
 }
 w.addSpacer(5);line(failed?'تعذر قراءة البيانات':p?'آخر مزامنة '+String(p.rev).slice(-6):'بانتظار المزامنة',small?9:10,'#FFFFFF');
 if(MILAD_WEB_URL)w.url=MILAD_WEB_URL;w.refreshAfterDate=new Date(now+15*60000);return w;
}
async function reconcile(p,old,io,now){
 if(old?.client===p.client){
  if(p.rev<old.rev)throw Error('STALE_REVISION');
  if(p.rev===old.rev&&JSON.stringify(p)!==JSON.stringify(old))throw Error('REVISION_CONFLICT');
 }
 const desired=new Map(p.reminders.filter(r=>r.at>now+1000).map(r=>[PREFIX+p.client+'-'+r.id,r]));
 const pending=(await io.pending()).filter(n=>typeof n.identifier==='string'&&n.identifier.startsWith(PREFIX));
 const remove=pending.filter(n=>!desired.has(n.identifier)).map(n=>n.identifier);if(remove.length)await io.remove(remove);
 for(const [id,r] of desired){const existing=pending.find(n=>n.identifier===id);
  if(!existing||Math.abs(Number(new Date(existing.nextTriggerDate))-r.at)>2000||existing.userInfo?.at!==r.at||existing.userInfo?.route!==2)await io.schedule(id,r);
 }
 const verified=(await io.pending()).filter(n=>typeof n.identifier==='string'&&n.identifier.startsWith(PREFIX));
 if(verified.length!==desired.size||verified.some(n=>!desired.has(n.identifier)||Math.abs(Number(new Date(n.nextTriggerDate))-desired.get(n.identifier).at)>2000||n.userInfo?.at!==desired.get(n.identifier).at||n.userInfo?.route!==2))throw Error('PENDING_VERIFICATION_FAILED');
 await io.save(JSON.stringify(p));return{v:1,client:p.client,rev:p.rev,status:'ok',pending:verified.length};
}
const io={pending:()=>Notification.allPending(),remove:ids=>Notification.removePending(ids),schedule:async(id,r)=>{const n=new Notification();n.identifier=id;n.title='ميلاد | تذكير';n.body='لديك موعد شخصي قريب. افتح ميلاد للاطلاع على التفاصيل.';n.sound='default';n.userInfo={at:r.at,route:2};n.openURL='scriptable:///run?scriptName=Milad&mode=notice';n.setTriggerDate(new Date(r.at));await n.schedule();},save:async raw=>{fm.writeString(path,raw);if(fm.readString(path)!==raw)throw Error('SAVE_FAILED')}};
async function main(){
 if(config.runsInWidget){let p=null,failed=false;try{p=read()}catch{failed=true}Script.setWidget(widget(p,failed));return}
 const q=args.queryParameters||{};
 if(q.mode==='notice'){const a=new Alert();a.title='ميلاد | تذكير';a.message='افتح ميلاد من أيقونته على الشاشة الرئيسية للاطلاع على الموعد.';a.addAction('حسنًا');await a.presentAlert();return}
 if(q.mode!=='clipboard'&&q.mode!=='auto'){let p=null,failed=false;try{p=read()}catch{failed=true}await widget(p,failed).presentMedium();return}
 let ack;
 try{
  const p=validate(Pasteboard.pasteString()),old=read();
  // The app must be explicitly paired. A different installation cannot silently replace the owner's reminders.
  if(q.mode!=='auto'||!old||old.client!==p.client){const a=new Alert();a.title=old&&old.client!==p.client?'تغيير ربط ميلاد':'مزامنة ميلاد';
  a.message=old&&old.client!==p.client?'هذه نسخة أخرى من ميلاد. المتابعة تستبدل تذكيرات ميلاد السابقة على هذا الجهاز.':'سيتم تحديث الودجت والتذكيرات المحلية. لا تُنقل أسماء المواعيد أو ملاحظاتها.';
  a.addAction('مزامنة');a.addCancelAction('إلغاء');if(await a.presentAlert()!==0)return;}
  ack=await reconcile(p,old,io,Date.now());
 }catch(e){ack={v:1,status:'error',code:String(e.message||e).slice(0,100)}}
 if(q.mode==='auto'&&ack.status==='ok'){Pasteboard.copyString(JSON.stringify(ack));return}
 const done=new Alert();done.title=ack.status==='ok'?'اكتملت المزامنة':'تعذر إكمال المزامنة';done.message=ack.status==='ok'?'التذكيرات المعلقة: '+ack.pending+'\nانسخ التأكيد وعد إلى ميلاد.':ack.code;done.addAction('نسخ التأكيد');done.addCancelAction('إغلاق');if(await done.presentAlert()===0)Pasteboard.copyString(JSON.stringify(ack));
}
try{await main()}finally{Script.complete()}
