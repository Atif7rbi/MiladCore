// Milad companion 0.5.2 — use Milad locally and Milad-Hosting for the hosted widget.
const SERVER=null;
const MILAD_WEB_URL='';
const WIDGET_LIMIT=16, LIMIT=32;
const SCRIPT_NAME=SERVER?'Milad-Hosting':'Milad';
const storageName=SERVER?'milad-host-'+SERVER.client:'milad-app-v1';
const PREFIX=storageName+'-';
const fm=FileManager.local(), path=fm.joinPath(fm.documentsDirectory(),storageName+'.json');
const allowedThemes=['gold','indigo','emerald'],allowedModes=['both','hijri','gregorian','countdown'];
function validate(raw){
 if(typeof raw!=='string'||raw.length>8192)throw Error('INVALID_SIZE');
 let p;try{p=JSON.parse(raw)}catch{throw Error('INVALID_JSON')}
 if(!p||![1,2].includes(p.v)||typeof p.client!=='string'||!/^[0-9a-f-]{36}$/i.test(p.client)||!Number.isSafeInteger(p.rev)||p.rev<1)throw Error('INVALID_VERSION_OR_CLIENT');
 const fields=p.v===2?'client,mode,reminders,rev,target,targets,theme,v':'client,mode,reminders,rev,target,theme,v';
 if(Object.keys(p).sort().join(',')!==fields)throw Error('INVALID_FIELDS');
 const validTime=t=>Number.isSafeInteger(t)&&t>=946684800000&&t<=4133980800000;
 if(!allowedThemes.includes(p.theme)||!allowedModes.includes(p.mode)||(p.target!==null&&!validTime(p.target))||!Array.isArray(p.reminders)||p.reminders.length>LIMIT)throw Error('INVALID_WIDGET_OR_LIMIT');
 if(p.v===2){
  if(!Array.isArray(p.targets)||p.targets.length>WIDGET_LIMIT||(p.targets[0]?.at??null)!==p.target)throw Error('INVALID_TARGETS');
  let previous=0;
  for(const t of p.targets){
   if(!t||Object.keys(t).sort().join(',')!=='at,expiresAt'||!validTime(t.at)||!validTime(t.expiresAt)||t.at<previous||t.expiresAt<t.at||t.expiresAt-t.at>86400000)throw Error('INVALID_TARGET');
   previous=t.at;
  }
 }
 const ids=new Set();
 for(const r of p.reminders){if(!r||!['at,id','at,id,title'].includes(Object.keys(r).sort().join(','))||('title' in r&&(p.v!==2||typeof r.title!=='string'||!r.title.trim()||Array.from(r.title).length>100))||typeof r.id!=='string'||!/^[0-9a-f-]{36}-[0-9]{1,5}$/i.test(r.id)||!validTime(r.at)||ids.has(r.id))throw Error('INVALID_REMINDER');ids.add(r.id)}
 return p;
}
const read=()=>fm.fileExists(path)?validate(fm.readString(path)):null;
function civilDays(now,target){const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'numeric',day:'numeric'});function t(x){const p=f.formatToParts(new Date(x)),n=k=>Number(p.find(y=>y.type===k).value);return Date.UTC(n('year'),n('month')-1,n('day'))}return Math.round((t(target)-t(now))/86400000)}
function widget(p,failed,now=Date.now()){
 const w=new ListWidget(), c={gold:['#101C32','#D4AF70'],indigo:['#17152F','#AA9DFA'],emerald:['#102B27','#C9A568']};const [bg,accent]=c[p?.theme||'gold'];w.backgroundColor=new Color(bg);w.setPadding(15,15,15,15);
 const family=config.widgetFamily||'medium';const small=family==='small';const mode=p?.mode||'both';
 const target=p?.v===2?p.targets.find(t=>t.expiresAt>now):p?.target>now?{at:p.target,expiresAt:p.target}:null;
 function line(s,size,color){const t=w.addText(s);t.font=Font.boldSystemFont(size);t.textColor=new Color(color);t.rightAlignText();t.minimumScaleFactor=.6;t.lineLimit=1}
 const fmt=cal=>new Intl.DateTimeFormat('ar-SA-u-ca-'+cal,{dateStyle:'long',timeZone:'Asia/Riyadh'}).format(new Date(now));
 line('ميلاد | MILAD',small?13:15,accent);w.addSpacer(6);
 if(mode==='both'||mode==='hijri')line(fmt('islamic-umalqura'),small?15:21,'#FFFFFF');
 if(mode==='both'||mode==='gregorian')line(fmt('gregory'),small?12:17,'#FFFFFF');
 if(mode==='both'||mode==='countdown'){
  const days=target?civilDays(now,target.at):null;
  w.addSpacer(5);
  line(days===null?'لا موعد قادم':days===0?'الموعد اليوم':'متبقٍ '+days+' يوم',small?12:17,accent);
 }
 const stamp=p?new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'}).format(new Date(p.rev)):'';
 w.addSpacer(5);line(failed?(p?'آخر قائمة محفوظة':'بانتظار قائمة الخادم'):p?'بيانات '+stamp:'بانتظار المزامنة',small?9:10,'#FFFFFF');
 const appUrl=SERVER?SERVER.url.replace(/milad-sync\.php$/, ''):MILAD_WEB_URL;
 if(appUrl)w.url=appUrl;
 const refreshAt=target?Math.min(now+15*60000,Math.max(now+60000,target.expiresAt)):now+15*60000;
 w.refreshAfterDate=new Date(refreshAt);return w;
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
  if(!existing||Math.abs(Number(new Date(existing.nextTriggerDate))-r.at)>2000||existing.userInfo?.at!==r.at||existing.userInfo?.route!==2||existing.userInfo?.title!==r.title)await io.schedule(id,r);
 }
 const verified=(await io.pending()).filter(n=>typeof n.identifier==='string'&&n.identifier.startsWith(PREFIX));
 if(verified.length!==desired.size||verified.some(n=>!desired.has(n.identifier)||Math.abs(Number(new Date(n.nextTriggerDate))-desired.get(n.identifier).at)>2000||n.userInfo?.at!==desired.get(n.identifier).at||n.userInfo?.route!==2||n.userInfo?.title!==desired.get(n.identifier).title))throw Error('PENDING_VERIFICATION_FAILED');
 await io.save(JSON.stringify(p));return{v:p.v,client:p.client,rev:p.rev,status:'ok',pending:verified.length};
}
const io={pending:()=>Notification.allPending(),remove:ids=>Notification.removePending(ids),schedule:async(id,r)=>{const n=new Notification();n.identifier=id;n.title='ميلاد | تذكير';n.body='لديك موعد شخصي قريب. افتح ميلاد للاطلاع على التفاصيل.';n.sound='default';n.userInfo={at:r.at,route:2,...(r.title?{title:r.title}:{})};n.openURL='scriptable:///run?scriptName='+encodeURIComponent(SCRIPT_NAME)+'&mode=notice&id='+encodeURIComponent(r.id)+'&at='+r.at;n.setTriggerDate(new Date(r.at));await n.schedule();},save:async raw=>{fm.writeString(path,raw);if(fm.readString(path)!==raw)throw Error('SAVE_FAILED')}};
async function fetchAndReconcile(server,old,io,makeRequest,now){
 const request=makeRequest(server.url);
 request.timeoutInterval=6;
 request.onRedirect=()=>null;
 request.headers={'X-Milad-Key':server.key};
 const raw=await request.loadString();
 if(request.response?.statusCode!==200)throw Error('SERVER_RESPONSE');
 const next=validate(raw);
 if(next.client!==server.client||next.v!==2)throw Error('INVALID_SERVER_INSTALLATION');
 await reconcile(next,old,io,now);
 return next;
}
async function updateWidget(){
 let cached=null;
 try{cached=read();}catch{}
 if(!SERVER)return {p:cached,failed:!cached&&fm.fileExists(path)};
 try{
  const p=await fetchAndReconcile(SERVER,cached,io,url=>new Request(url),Date.now());
  return {p,failed:false};
 }catch{
  return {p:cached,failed:true};
 }
}
function noticeDetails(q){
 const fallback='افتح ميلاد من أيقونته على الشاشة الرئيسية للاطلاع على الموعد.';
 if(!SERVER||typeof q.id!=='string'||!/^([0-9a-f-]{36})-(0|10|60|1440|10080)$/i.test(q.id))return fallback;
 const at=Number(q.at);
 if(!Number.isSafeInteger(at)||at<946684800000||at>4133980800000)return fallback;
 let reminder;
 try{reminder=read()?.reminders.find(r=>r.id===q.id&&r.at===at)}catch{}
 const info=args.notification?.userInfo;
 const title=reminder?.title??(info?.at===at?info.title:null);
 const eventAt=at+Number(q.id.split('-').pop())*60000;
 const format=new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Riyadh'});
 return (title?title+'\n':'')+'موعدك '+format.format(eventAt)+' (الرياض)';
}
async function main(){
 if(config.runsInWidget){const {p,failed}=await updateWidget();Script.setWidget(widget(p,failed));return}
 const q=args.queryParameters||{};
 if(q.mode==='diagnose'){
  const a=new Alert();a.title='ميلاد 0.5.2 | فحص الجدولة';
  try{
   const p=read();
   const pending=(await io.pending()).filter(n=>n.identifier?.startsWith(PREFIX+(p?.client||'')+'-'));
   const next=pending.map(n=>Number(new Date(n.nextTriggerDate))).filter(Number.isFinite).sort((x,y)=>x-y)[0];
   const time=next?new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Riyadh'}).format(new Date(next)):null;
   a.message=p?'التذكيرات المعلقة في iOS: '+pending.length+(time?'\nأقرب تذكير: '+time+' (الرياض)':''):'لم تُستقبل قائمة مواعيد على هذا الجهاز بعد.';
  }catch{a.message='تعذر قراءة قائمة التذكيرات المعلقة.'}
  a.addAction('حسنًا');await a.presentAlert();return;
 }
 if(q.mode==='notice'){const a=new Alert();a.title='ميلاد | تذكير';a.message=noticeDetails(q);a.addAction('حسنًا');await a.presentAlert();return}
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
