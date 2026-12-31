import {RELAY_ENDPOINT,publishSnapshot,validRelayKey} from './relay.mjs';
import * as D from './date.mjs';
import * as DB from './db.mjs';
import * as B from './bridge.mjs';
import * as S from './saudi.mjs';
import {makeBackup,parseBackup} from './backup.mjs';
import {VERSION,checkRelease,applyRelease} from './update.mjs';
const $=id=>document.getElementById(id), main=$('main'), dialog=$('dialog');
const icons={
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 4h2"/>',
 tools:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 7h8M8 11h2m4 0h2M8 15h2m4 0h2M8 18h2"/>',
 events:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m12 2 2 3 3-.1 1.5 2.6-1.4 2.6 2 2.9-2 2.9 1.4 2.6L17 21l-3-.1-2 1-2-1-3 .1-1.5-2.6 1.4-2.6L5 13l2-2.9L5.5 7.5 7 4.9l3 .1z"/>',
 conversion:'<path d="M4 7h16l-4-4m4 4-4 4M20 17H4l4-4m-4 4 4 4"/>',
 duration:'<path d="M4 4h16M4 20h16M7 4v4l5 4-5 4v4m10-16v4l-5 4 5 4v4"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 bell:'<path d="M18 8a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 20a2 2 0 0 0 4 0"/>',
 moon:'<path d="M20 15.5A9 9 0 1 1 8.5 4a8.4 8.4 0 0 0 11.5 11.5Z"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',
 wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 8h18m-6 5h5v4h-5z"/>',
 book:'<path d="M12 6C8 3 4 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-1-1-5-2-9 1ZM12 6v14"/>',
 flag:'<path d="M5 21V4m0 1c5-5 9 5 14 0v10c-5 5-9-5-14 0"/>',
 left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 pin:'<path d="M8 3h8l-1 6 4 4v2H5v-2l4-4zM12 15v6"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>',
 edit:'<path d="m4 16-1 5 5-1L20 8l-4-4ZM14 6l4 4"/>'
};
const icon=k=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(icons[k]||icons.calendar)+'</svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults={theme:'gold',appearance:'system',numbering:'arab',firstDay:0,primary:'hijri'};
let bridge={...B.DEFAULT_BRIDGE}, prefs={...defaults},events=[],tab='home',selected=D.today(), displayed=D.today().slice(0,7),view='month',tool='convert',eventSearch='',eventFilter='upcoming',storageReady=false,scriptCache=null,offlineState='بانتظار تجهيز التشغيل دون اتصال',lastDialog=null;
const categories=['شخصي','عائلي','مالي','تعليمي','وطني','ديني','وثائق وتجديدات','اشتراكات وفواتير'];
const num=n=>new Intl.NumberFormat(prefs.numbering==='arab'?'ar-SA-u-nu-arab':'ar-SA-u-nu-latn',{useGrouping:false}).format(n);
const arab=()=>prefs.numbering==='arab';
const fd=(s,cal='gregory',opts)=>D.formatDate(s,arab(),cal,opts);
const now=()=>D.today();
const liveEvents=()=>events.filter(e=>!e.archived);
const isUpcoming=B.isUpcoming;
const upcoming=()=>liveEvents().filter(isUpcoming).sort((a,b)=>(a.date+(a.time||'00:00')).localeCompare(b.date+(b.time||'00:00')));
const nextEvent=()=>upcoming()[0];
let toastTimer;function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3400)}
function applyTheme(){document.documentElement.dataset.theme=prefs.theme;document.documentElement.dataset.appearance=prefs.appearance==='dark'||(prefs.appearance==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';document.querySelector('meta[name=theme-color]').content={gold:'#101c32',indigo:'#17152f',emerald:'#102b27'}[prefs.theme];try{localStorage.setItem('milad-appearance',JSON.stringify({theme:prefs.theme,appearance:prefs.appearance}))}catch{}}
async function changePrefs(patch){const old=prefs;prefs={...prefs,...patch};applyTheme();try{const snap=!relay&&patch.theme?B.autoSnapshot(events,prefs,bridge):null;const write=DB.saveSettings(prefs);if(snap)await startSync(snap,write);else await write;if(relay&&patch.theme)queueRelay()}catch{prefs=old;applyTheme();toast('تعذر حفظ التخصيص.');}render()}
const nav=[['home','الرئيسية'],['calendar','التقويم'],['tools','الأدوات'],['events','المواعيد'],['settings','الإعدادات']];
function showTab(t){if(!nav.some(n=>n[0]===t))return;tab=t;render();window.scrollTo(0,0)}
let relay=null, relayRequested=false, relayRunning=false, relayTimer, relayStatus='بانتظار إرسال القائمة';
let profile=null,linkPending=false,restoring=false;
const buttonTimers=new WeakMap();
function buttonResult(selector,message){
 const button=document.querySelector(selector);
 if(!button)return;
 clearTimeout(buttonTimers.get(button));
 button.dataset.label??=button.textContent;
 button.textContent=message;
 button.classList.add('confirmed');
 buttonTimers.set(button,setTimeout(()=>{
  button.textContent=button.dataset.label;
  button.classList.remove('confirmed');
 },4000));
}
function reportRelay(status){
 relayStatus=status;
 const label=$('bridge-status');
 const state=$('relay-state');
 const profileLink=$('profile-link');
 if(profileLink)profileLink.textContent=relay?.sent&&!linkPending?'✓ تم الربط':status;
 if(state)state.textContent=relay?.sent&&!relay.writer?.previous&&!linkPending?'✓ تم الربط بالخادم':status;
 if(label&&dialog.open)label.textContent=status;
}
function queueRelay(){
 if(!relay||!storageReady||restoring)return;
 relayRequested=true;
 if(!relayRunning)void flushRelay();
}
async function flushRelay(){
 if(!relay||relayRunning||!relayRequested)return;
 clearTimeout(relayTimer);
 if(!navigator.onLine){reportRelay('بانتظار الاتصال لإرسال التغييرات');return;}
 relayRunning=true;
 try{
  while(relayRequested){
   relayRequested=false;
   const current=await DB.listEvents();
   const projected=B.hostedProjection(current,prefs,bridge,relay.includeTitles);
   const signature=JSON.stringify(projected);
   if(relay.sent===signature&&!relay.writer?.previous){reportRelay('القائمة وصلت إلى الخادم');continue;}
   reportRelay('جارٍ إرسال القائمة إلى الخادم');
   if(relay.draft?.signature!==signature){
    relay.draft={signature,payload:{v:2,client:bridge.client,
     rev:Math.max(Date.now(),(relay.draft?.payload.rev??0)+1,(bridge.last?.payload.rev??0)+1),...projected}};
    await DB.saveRelay(relay);
   }
   try{await publishSnapshot(relay.draft.payload,relay.key,fetch,relay.writer);}
   catch(error){
    if(error.serverRevision&&error.serverRevision>=relay.draft.payload.rev){
     relay.draft.payload.rev=error.serverRevision+1;
     await DB.saveRelay(relay);
    }
    throw error;
   }
   relay.sent=signature;
   if(relay.writer)delete relay.writer.previous;
   await DB.saveRelay(relay);
   if(linkPending){linkPending=false;buttonResult('[data-link-relay]','✓ تم الربط');}
   reportRelay('القائمة وصلت إلى الخادم؛ يتلقاها الودجت عند تحديثه');
  }
 }catch(error){
  relayRequested=true;
  if(error.permanent){
   relayRequested=false;
   linkPending=false;
   relay.sent=null;
   reportRelay(error.message);
   await DB.saveRelay(relay);
   return;
  }
  reportRelay(error.message||'تعذر الإرسال؛ ستُعاد المحاولة');
  relayTimer=setTimeout(()=>{if(document.visibilityState==='visible')void flushRelay();},30000);
 }finally{relayRunning=false;}
}
window.addEventListener('online',queueRelay);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')queueRelay()});
function relaySetup(){
 const status=relay?.sent&&!relay.writer?.previous?'✓ تم الربط بالخادم':relay?relayStatus:'أدخل مفتاح الإرسال المخصص لميلاد من استضافتك.';
 return '<details class="bridge-setup"><summary>ربط الودجت عبر الخادم</summary><p id="relay-state" aria-live="polite">'+status+'</p>'+
  '<label class="field" for="relay-write">مفتاح الإرسال</label><input type="password" id="relay-write" autocomplete="off" maxlength="64" dir="ltr">'+
  '<button class="btn alt block" data-link-relay>ربط ميلاد بالخادم</button>'+
  (relay?'<label class="check-row"><input type="checkbox" id="relay-titles" '+(relay.includeTitles?'checked':'')+'><span>إرسال أسماء المواعيد إلى الخادم لعرضها عند فتح الإشعار (يتطلب تحديث Milad-Hosting أولًا)</span></label>':'')+
  (relay?.readKey?'<p class="muted">✓ مفتاح القراءة محفوظ في ملفك الشخصي.</p>':'<label class="field" for="relay-read">مفتاح القراءة للودجت</label><input type="password" id="relay-read" autocomplete="off" maxlength="64" dir="ltr">')+
  (relay&&relay.copiedVersion!==VERSION?'<p class="muted">انسخ السكربت المحدّث والصقه في Milad-Hosting لاستخدام هذا الإصدار.</p>':'')+
  '<button class="btn alt block" data-copy-relay>نسخ السكربت المحدّث</button>'+
  '<textarea id="relay-fallback" hidden readonly dir="ltr" aria-label="سكريبت الودجت المربوط"></textarea><a class="text-btn" href="scriptable:///run?scriptName=Milad-Hosting&amp;mode=diagnose">فحص الجدولة في Scriptable</a></details>';
}
function bridgeStatus(){if(relay)return relayStatus;try{const d=B.projection(events,prefs,bridge);return bridge.ack?.status==='ok'&&B.matchesSnapshot(bridge,d)&&bridge.ack.rev===bridge.last.payload.rev?'تمت المزامنة':bridge.attempt===bridge.last?.payload.rev&&B.matchesSnapshot(bridge,d)?'البيانات جاهزة؛ بانتظار تأكيد Scriptable':'بانتظار المزامنة'}catch{return 'يلزم مراجعة التذكيرات'}}
function sectionTitle(title,action='',label=''){return '<div class="section-title"><h2>'+esc(title)+'</h2>'+(action?'<button class="text-btn" '+action+'>'+esc(label)+'</button>':'')+'</div>'}
function heading(h,p=''){return '<div class="screen-heading"><h1>'+h+'</h1>'+(p?'<div class="muted">'+p+'</div>':'')+'</div>'}
function empty(h,p,action=''){return '<div class="card empty"><div class="symbol">'+icon('calendar')+'</div><h3>'+h+'</h3><p>'+p+'</p>'+action+'</div>'}
function countdown(date){const n=D.diff(now(),date);return n===0?'اليوم':n===1?'غدًا':n<0?'منذ '+num(-n)+' يوم':num(n)+' يوم'}
function eventCard(e,controls=false){const d=D.parse(e.date),mon=fd(e.date,'gregory',{month:'short'});return '<div class="card"><div class="event-row"><div class="date-pill"><b>'+num(d.getUTCDate())+'</b><small>'+esc(mon)+'</small></div><div class="event-info"><h3>'+esc(e.title)+'</h3><p>'+esc(e.category)+' · '+esc(fd(e.date,'islamic-umalqura'))+(e.time?' · '+esc(e.time):'')+((e.reminders||[]).length?' · '+num(e.reminders.length)+' تذكير':'')+'</p>'+(e.notes?'<p>'+esc(e.notes)+'</p>':'')+'</div><span class="count">'+(isUpcoming(e)?countdown(e.date):'انتهى')+'</span></div>'+(controls?'<div class="toolbar" style="margin-top:12px"><button class="text-btn" data-edit="'+esc(e.id)+'">'+icon('edit')+' تعديل</button><button class="text-btn" data-archive="'+esc(e.id)+'">'+(e.archived?'استعادة':'أرشفة')+'</button><button class="text-btn" data-delete="'+esc(e.id)+'" style="color:var(--danger)">'+icon('trash')+' حذف</button></div>':'')+'</div>'}
function home(){const t=now(), h=fd(t,'islamic-umalqura'),g=fd(t),weekday=fd(t,'gregory',{weekday:'long'}),next=nextEvent();return '<section class="hero"><div class="hero-top"><span class="hero-tag">'+icon('moon')+' اليوم في ميلاد</span><span class="hero-day">'+esc(weekday)+'</span></div><h1>'+esc(prefs.primary==='hijri'?h:g)+'</h1><div class="greg">'+esc(prefs.primary==='hijri'?g:h)+'</div><div class="hero-foot"><span>'+icon('clock')+' حسب توقيت الرياض</span><button data-tab="calendar">عرض التقويم</button></div></section>'+
sectionTitle('وصول سريع')+'<div class="quick-grid">'+[['conversion','تحويل التاريخ','data-tool="convert"'],['duration','حساب المدة','data-tool="duration"'],['plus','إضافة موعد','data-add'],['bell','التذكيرات','data-bridge']].map(([i,l,a])=>'<button class="quick" '+a+'><span class="symbol">'+icon(i)+'</span>'+l+'</button>').join('')+'</div>'+
sectionTitle('موعدك القادم','data-tab="events"','عرض الكل')+(next?eventCard(next):empty('لا مواعيد قادمة','أضف موعدك الأول ليظهر العدّاد هنا.','<button class="btn alt" data-add style="margin-top:14px">'+icon('plus')+' إضافة موعد</button>'))+
sectionTitle('المواعيد السعودية','data-official','المصادر والتفاصيل')+'<div class="official">'+S.groups.map(g=>{const next=S.groupDates(g,t)[0];return '<button class="card official-card" data-official="'+g.id+'">'+icon(g.icon)+'<h3>'+esc(g.title)+'</h3><p>'+esc(next?next[1]===g.title?next[2]:next[1]:'بانتظار إعلان الموعد')+'</p>'+(next?'<strong>'+esc(fd(next[0]))+'</strong><small>'+esc(countdown(next[0]))+'</small>':'')+'</button>'}).join('')+'</div><p class="notice">المواعيد الدورية تقديرية وقد تتغير؛ راجع المصدر الرسمي. البيانات محفوظة في النسخة دون اتصال.</p>'}
function officialDialog(id){const groups=id?S.groups.filter(g=>g.id===id):S.groups;$('dialog-body').innerHTML='<div class="dialog-head"><h2>المواعيد السعودية</h2><button data-close aria-label="إغلاق">×</button></div><p class="muted">آخر مراجعة للمصادر: '+esc(fd(S.CHECKED))+'</p>'+groups.map(g=>'<section class="card"><h3>'+esc(g.title)+'</h3><p class="muted">'+esc(g.note)+'</p>'+S.groupDates(g,now()).slice(0,g.id==='school'?12:6).map(([date,title,status,announcement])=>'<div class="setting-row"><span>'+esc(title)+'<small style="display:block">'+esc(status)+'</small>'+(announcement?'<a class="text-btn" href="'+esc(announcement.url)+'" target="_blank" rel="noopener noreferrer">'+esc(announcement.source)+'</a>':'')+'</span><strong>'+esc(fd(date))+'</strong></div>').join('')+'<a href="'+esc(g.url)+'" target="_blank" rel="noopener noreferrer" class="text-btn">'+esc(g.source)+' ↗</a></section>').join('');dialog.showModal()}

const weekdays=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const weekdayShort=['أحد','اثن','ثلا','أرب','خمي','جمع','سبت'];
function calendar(){const [y,m]=displayed.split('-').map(Number);let cells=D.calendarCells(y,m,prefs.firstDay),head=fd(D.iso(y,m,1),'gregory',{month:'long',year:'numeric'});const hh=D.hijri(D.iso(y,m,1)), he=D.hijri(D.iso(y,m,new Date(Date.UTC(y,m,0)).getUTCDate())); const hLabel=D.HIJRI_MONTHS[hh.month-1]+(hh.month!==he.month?' – '+D.HIJRI_MONTHS[he.month-1]:'')+' '+num(hh.year)+' هـ';const markers=liveEvents().map(e=>e.date);let content='';if(view==='year'){content='<div class="year-grid">'+D.GREG_MONTHS.map((s,i)=>'<button class="'+(i+1===m?'current':'')+'" data-month="'+(i+1)+'">'+s+'</button>').join('')+'</div>'}
else if(view==='day'){content='<div class="card" style="margin-top:10px"><h2>'+esc(fd(selected,'gregory',{weekday:'long',day:'numeric',month:'long',year:'numeric'}))+'</h2><p>'+esc(fd(selected,'islamic-umalqura'))+'</p></div>'}
else{if(view==='week'){const idx=cells.findIndex(c=>c.date===selected);if(idx>=0)cells=cells.slice(Math.floor(idx/7)*7,Math.floor(idx/7)*7+7);else cells=cells.slice(0,7)}content='<div class="calendar-grid">'+Array.from({length:7},(_,i)=>'<div class="weekday">'+weekdayShort[(i+prefs.firstDay)%7]+'</div>').join('')+cells.map(c=>!c.date?'<div class="day out" aria-hidden="true"></div>':'<button class="day '+(!c.inMonth?'out ':'')+(c.date===now()?'today ':'')+(c.date===selected?'selected ':'')+(markers.includes(c.date)?'has':'')+'" data-day="'+c.date+'" aria-label="'+esc(fd(c.date))+'"><strong>'+num(prefs.primary==='hijri'?c.hijri:c.day)+'</strong><small>'+num(prefs.primary==='hijri'?c.day:c.hijri)+'</small></button>').join('')+'</div>'}
const dayEvents=liveEvents().filter(e=>e.date===selected);return heading('التقويم','الميلادي والهجري في مكان واحد')+'<div class="seg">'+[['day','يوم'],['week','أسبوع'],['month','شهر'],['year','سنة']].map(([v,l])=>'<button class="'+(v===view?'active':'')+'" data-view="'+v+'">'+l+'</button>').join('')+'</div><div class="card calendar" style="margin-top:12px"><div class="calendar-head"><button class="icon-btn" data-move="-1" aria-label="السابق">'+icon('right')+'</button><h2>'+(view==='year'?num(y):esc(head))+'<small>'+esc(hLabel)+'</small></h2><button class="icon-btn" data-move="1" aria-label="التالي">'+icon('left')+'</button></div>'+content+'<div class="toolbar" style="margin-top:12px;justify-content:space-between"><button class="text-btn" data-today>اليوم</button><input type="date" id="goto" value="'+selected+'" aria-label="انتقل إلى تاريخ" style="width:155px;min-height:42px;padding:7px"></div></div>'+sectionTitle(esc(fd(selected,'gregory',{weekday:'long',day:'numeric',month:'long'})),'data-add-selected','إضافة موعد')+(dayEvents.length?dayEvents.map(e=>eventCard(e,true)).join(''):empty('لا مواعيد لهذا اليوم','اختر يومًا أو أضف موعدًا جديدًا.'))+'<p class="muted">عرض الهجري تجريبي وفق تقويم أم القرى في الجهاز؛ التحقق المرجعي النهائي في MC-02.</p>'}
const toolDefs=[['convert','تحويل التاريخ','هجري ↔ ميلادي','conversion'],['duration','العمر والفترة','الفرق بين تاريخين بالتقويمين','duration'],['service','مدة الخدمة','من التعيين إلى تاريخ تحدده','clock'],['completion','تاريخ إكمال مدة','مثل إكمال 25 سنة خدمة','calendar'],['add','إضافة أو طرح مدة','أيام، أشهر، سنوات','plus'],['work','أيام العمل','استبعاد الجمعة والسبت','book'],['weekday','يوم الأسبوع','معرفة اسم اليوم','calendar']];
function dateInput(id,label,val=now()){return '<label class="field" for="'+id+'">'+label+'</label><input type="date" id="'+id+'" value="'+val+'" min="1900-01-01" max="2100-12-31" required>'}
function dualDate(id,label,val=now()){
 const h=D.hijri(val);
 return '<div class="dual-field"><div class="dual-head"><label class="field" for="'+id+'-cal">'+label+'</label><select class="dual-select" id="'+id+'-cal" data-dual="'+id+'" aria-label="تقويم '+label+'"><option value="g">ميلادي</option><option value="h">هجري</option></select></div><div id="'+id+'-g"><input type="date" id="'+id+'-date" aria-label="'+label+' الميلادي" value="'+val+'" min="1900-01-01" max="2100-12-31" required></div><div id="'+id+'-h" class="three" hidden><div><label class="field" for="'+id+'-hy">السنة</label><input type="number" id="'+id+'-hy" min="1356" max="1500" value="'+h.year+'" disabled required></div><div><label class="field" for="'+id+'-hm">الشهر</label><select id="'+id+'-hm" disabled>'+D.HIJRI_MONTHS.map((m,i)=>'<option value="'+(i+1)+'" '+(i+1===h.month?'selected':'')+'>'+m+'</option>').join('')+'</select></div><div><label class="field" for="'+id+'-hd">اليوم</label><input type="number" id="'+id+'-hd" min="1" max="30" value="'+h.day+'" disabled required></div></div><small id="'+id+'-equiv" class="date-equivalent">'+esc(fd(val,'islamic-umalqura'))+'</small></div>';
}
function readDual(id){return $(id+'-cal').value==='h'?D.hijriToGregorian(Number($(id+'-hy').value),Number($(id+'-hm').value),Number($(id+'-hd').value)):$(id+'-date').value}
function dualEquivalent(id){try{const d=readDual(id);D.parse(d);$(id+'-equiv').textContent=fd(d,$(id+'-cal').value==='g'?'islamic-umalqura':'gregory')}catch{$(id+'-equiv').textContent='تحقق من التاريخ المدخل'}}
function switchDual(id,mode){try{let date;if(mode==='h'){date=$(id+'-date').value;const h=D.hijri(date);$(id+'-hy').value=h.year;$(id+'-hm').value=h.month;$(id+'-hd').value=h.day}else{date=D.hijriToGregorian(Number($(id+'-hy').value),Number($(id+'-hm').value),Number($(id+'-hd').value));$(id+'-date').value=date}}catch{}$(id+'-g').hidden=mode==='h';$(id+'-date').disabled=mode==='h';$(id+'-h').hidden=mode!=='h';for(const suf of ['hy','hm','hd'])$(id+'-'+suf).disabled=mode!=='h';dualEquivalent(id)}
function formForTool(){
 if(tool==='convert')return dualDate('a','التاريخ');
 if(tool==='weekday')return dualDate('a','التاريخ');
 if(tool==='completion')return '<div class="notice">أدخل تاريخ التعيين أو بداية المدة، ثم اختر عدد السنوات والأشهر والتقويم الذي تريد حساب المدة وفقه. النتيجة هي تاريخ إكمال المدة، وليست حكمًا على الاستحقاق النظامي للتقاعد.</div>'+dualDate('a','تاريخ البداية')+'<div class="three"><div><label class="field" for="years">السنوات</label><input type="number" id="years" value="25" min="0" max="100" required></div><div><label class="field" for="months">الأشهر</label><input type="number" id="months" value="0" min="0" max="11" required></div><div><label class="field" for="days">الأيام</label><input type="number" id="days" value="0" min="0" max="366" required></div></div><label class="field" for="calc-cal">احتساب المدة وفق</label><select id="calc-cal"><option value="g">السنة الميلادية</option><option value="h">السنة الهجرية</option></select>';
 if(tool==='add')return dualDate('a','التاريخ')+'<div class="two"><div><label class="field" for="amount">المدة (السالب للطرح)</label><input type="number" id="amount" value="1" min="-2400" max="2400" step="1"></div><div><label class="field" for="unit">الوحدة</label><select id="unit"><option value="day">يوم</option><option value="week">أسبوع</option><option value="month">شهر</option><option value="year">سنة</option></select></div></div><label class="field" for="calc-cal">احتساب الأشهر والسنوات وفق</label><select id="calc-cal"><option value="g">الميلادي</option><option value="h">الهجري</option></select>';
 const isService=tool==='service';
 return (tool==='duration'?'<label class="field" for="purpose">نوع الحساب</label><select id="purpose"><option value="age">حساب العمر</option><option value="difference">الفرق بين تاريخين</option></select>':'')+dualDate('a',isService?'تاريخ التعيين':tool==='duration'?'تاريخ الميلاد أو البداية':'من تاريخ',D.addDays(now(),-365))+dualDate('b',isService?'تاريخ نهاية الخدمة / اليوم':'إلى تاريخ')+'<button type="button" class="text-btn" data-settoday="b">استخدام تاريخ اليوم</button>'
}
function tools(){const td=toolDefs.find(t=>t[0]===tool);return heading('الأدوات','حاسبات زمنية للاستخدام اليومي')+'<div class="tool-list">'+toolDefs.map(([k,h,sub,i])=>'<button class="tool" data-tool="'+k+'" '+(k===tool?'style="border-color:var(--accent)"':'')+'>'+icon(i)+'<strong>'+h+'</strong><small>'+sub+'</small></button>').join('')+'</div><div class="card tools-form" id="toolform"><h2 class="settings-title">'+td[1]+'</h2><form id="calculator">'+formForTool()+'<button class="btn block" style="margin-top:14px" type="submit">احسب النتيجة</button></form><div id="cal-result" aria-live="polite"></div></div><p class="notice">'+(tool==='work'?'تستبعد الحسابات الجمعة والسبت فقط؛ الإجازات الرسمية لم تُدمج.':tool==='completion'?'حاسبة زمنية، لا تحدد الاستحقاق القانوني للتقاعد.':'نتائج الهجري أولية تعتمد تقويم أم القرى في الجهاز؛ التوثيق المرجعي النهائي قيد التطوير.')+'</p>'}
function resultDateBlock(s){return '<div class="result-date"><span>الميلادي</span><strong>'+esc(fd(s))+'</strong><span>الهجري</span><strong>'+esc(fd(s,'islamic-umalqura'))+'</strong></div>'}
function periodBlock(label,x){return '<div class="period-section"><h4>'+label+'</h4><div class="period-grid">'+[[x.years,'سنة'],[x.months,'شهر'],[x.days,'يوم']].map(([n,l])=>'<div><strong>'+num(n)+'</strong><span>'+l+'</span></div>').join('')+'</div></div>'}
function resultCard(label,content,sub=''){return '<section class="result-card"><div class="result-top"><span>'+icon('check')+'</span><div><h3>'+esc(label)+'</h3><p>نتيجة الحساب</p></div></div>'+content+(sub?'<p class="result-note">'+esc(sub)+'</p>':'')+'<button class="btn alt block" type="button" data-copy-result>نسخ النتيجة</button></section>'}
function calculate(){
 const a=readDual('a');D.parse(a);const b=$('b-cal')?readDual('b'):null;let label='',content='',sub='',copy='';
 if(tool==='convert'||tool==='weekday'){
  label=tool==='convert'?'التاريخ المحول':'يوم الأسبوع';content='<div class="result-focus">'+esc(fd(a,'gregory',{weekday:'long'}))+'</div>'+resultDateBlock(a);copy=fd(a)+' — '+fd(a,'islamic-umalqura');
 }else if(tool==='completion'||tool==='add'){
  const cal=$('calc-cal').value;let d;
  const monthAdd=(s,n)=>cal==='h'?D.addHijriMonths(s,n):D.addMonths(s,n);
  if(tool==='completion'){
   const y=Number($('years').value),m=Number($('months').value),days=Number($('days').value);
   if(![y,m,days].every(Number.isInteger)||y<0||y>100||m<0||m>11||days<0||days>366)throw Error('أدخل مدة صحيحة.');
   d=D.addDays(monthAdd(a,y*12+m),days);label='تاريخ إكمال المدة';sub='مدة '+num(y)+' سنة و'+num(m)+' شهر و'+num(days)+' يوم وفق التقويم '+(cal==='h'?'الهجري':'الميلادي');
  }else{
   const n=Number($('amount').value),u=$('unit').value;
   d=u==='month'?monthAdd(a,n):u==='year'?monthAdd(a,n*12):D.addDays(a,n*(u==='week'?7:1));label='التاريخ الناتج';
  }
  const left=D.diff(now(),d);content=resultDateBlock(d)+'<div class="result-total"><span>'+(left<0?'مضى على التاريخ':'الأيام المتبقية')+'</span><strong>'+num(Math.abs(left))+' يوم</strong></div>';copy=label+': '+fd(d)+' — '+fd(d,'islamic-umalqura')+' '+sub;
 }else if(tool==='work'){
  const n=D.countWorkdays(a,b);label='أيام العمل';content='<div class="result-focus">'+num(n)+' يوم</div><div class="result-total"><span>إجمالي الأيام</span><strong>'+num(D.diff(a,b))+'</strong></div>';sub='لا يشمل يوم النهاية والإجازات الرسمية غير مدمجة.';copy=label+': '+num(n);
 }else{
  const g=D.age(a,b);let h=null;try{h=D.hijriAge(a,b)}catch{};
  label=tool==='service'?'مدة الخدمة':$('purpose').value==='age'?'العمر':'الفرق بين تاريخين';
  content=periodBlock('بالتقويم الميلادي',g)+(h?periodBlock('بالتقويم الهجري',h):'<p class="result-note">المدة الهجرية خارج نطاق المعاينة.</p>')+'<div class="result-total"><span>إجمالي الأيام الفعلية</span><strong>'+num(D.diff(a,b))+' يوم</strong></div>';
  copy=label+': الميلادي '+num(g.years)+' سنة، '+num(g.months)+' شهر، '+num(g.days)+' يوم'+(h?' | الهجري '+num(h.years)+' سنة، '+num(h.months)+' شهر، '+num(h.days)+' يوم':'')+' | '+num(D.diff(a,b))+' يوم';
 }
 $('cal-result').innerHTML=resultCard(label,content,sub);$('cal-result').scrollIntoView({behavior:'smooth',block:'start'});return copy;
}
function eventList(){
 let list=events.filter(e=>eventFilter==='archive'?e.archived:!e.archived&&(eventFilter==='all'||(eventFilter==='upcoming'?isUpcoming(e):!isUpcoming(e)))).filter(e=>!eventSearch||[e.title,e.notes,e.category].join(' ').includes(eventSearch)).sort((a,b)=>a.date.localeCompare(b.date));
 return (list.length?list.map(e=>eventCard(e,true)).join(''):empty('لا مواعيد في هذه القائمة','جرّب تصنيفًا آخر أو أنشئ موعدًا.'));
}
function eventsScreen(){return heading('المواعيد','مواعيدك الشخصية محفوظة محليًا على هذا الجهاز')+'<button class="btn block" data-add>'+icon('plus')+' موعد جديد</button><div class="seg" style="margin-top:14px">'+[['upcoming','القادمة'],['past','المنقضية'],['all','الكل'],['archive','الأرشيف']].map(([k,l])=>'<button data-filter="'+k+'" class="'+(k===eventFilter?'active':'')+'">'+l+'</button>').join('')+'</div><input type="search" id="event-search" placeholder="ابحث في المواعيد…" aria-label="البحث في المواعيد" style="margin:13px 0" value="'+esc(eventSearch)+'"><div id="event-list">'+eventList()+'</div><div class="card"><div class="setting-row"><span>التذكيرات والودجت</span><small>'+esc(bridgeStatus())+'</small></div><button class="btn alt block" data-bridge>إدارة المزامنة</button></div><p class="notice">المواعيد غير متكررة في هذه النسخة. يُطلب تحديث التذكيرات تلقائيًا عند تغيّر الجدولة بعد الربط.</p>'}
function profileSettings(){
 const stamp=profile?.backupAt?new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Riyadh'}).format(profile.backupAt):'لم تُحفظ نسخة بعد';
 return '<section class="card"><h2 class="settings-title">الملف الشخصي</h2>'+
  '<label class="field" for="profile-name">الاسم</label><input id="profile-name" maxlength="60" value="'+esc(profile?.name)+'" '+(storageReady?'':'disabled')+'>'+
  '<div class="setting-row"><span>الربط بالخادم</span><small id="profile-link">'+(relay?.sent?'✓ تم الربط':relay?'بانتظار تأكيد الربط':'غير مرتبط')+'</small></div>'+
  '<div class="setting-row"><span>آخر نسخة احتياطية</span><small id="backup-date">'+stamp+'</small></div>'+
  '<p class="muted">تضم النسخة المواعيد والملاحظات والإعدادات ومفاتيح الربط المحفوظة. احتفظ بها في مكان خاص.</p>'+
  '<div class="backup-actions"><button class="btn alt" data-export>تصدير نسخة احتياطية</button><button class="btn ghost" data-import>استعادة نسخة احتياطية</button></div>'+
  '<input type="file" id="backup-file" accept=".json,application/json" hidden></section>';
}
async function exportBackup(){
 if(!storageReady||!profile)throw Error('التخزين المحلي غير متاح.');
 if(relay?.writer?.previous)throw Error('انتظر تأكيد نقل الربط قبل تصدير نسخة جديدة.');
 const backup=makeBackup({profile,events,preferences:prefs,bridge,relay},location.origin);
 const file=new File([JSON.stringify(backup)],'Milad-'+now()+'.json',{type:'application/json'});
 let shared=false;
 if(navigator.canShare?.({files:[file]})){
  try{await navigator.share({files:[file]});shared=true}
  catch(error){if(error.name==='AbortError')return}
 }
 if(!shared){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);
  a.download=file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 profile={...profile,backupAt:backup.createdAt};
 await DB.saveProfile(profile);
 render();
 buttonResult('[data-export]','✓ تم تصدير '+num(events.length)+' موعد');
}
async function restoreBackup(file){
 if(!file||!storageReady||restoring)return;
 const data=parseBackup(await file.text(),location.origin);
 const count=num(data.events.length);
 const transfer=data.relay?' سيتولى هذا الجهاز إرسال التعديلات عند الاتصال بالخادم.':'';
 if(!confirm('استعادة ملف «'+data.profile.name+'» وعدد مواعيده '+count+'؟ ستُستبدل البيانات المحلية الحالية.'+transfer))return;
 if(relayRunning)throw Error('انتظر اكتمال المزامنة ثم أعد المحاولة.');
 restoring=true;
 clearTimeout(relayTimer);
 try{
  await DB.restoreProfile(data);
  profile=data.profile;
  prefs=data.preferences;
  events=data.events;
  bridge=data.bridge;
  relay=data.relay;
  relayRequested=false;
  relayStatus='بانتظار إرسال القائمة';
  linkPending=false;
  eventSearch='';
  eventFilter='upcoming';
  render();
  buttonResult('[data-import]','✓ تمت استعادة '+count+' موعد');
 }finally{
  restoring=false;
  if(relay)queueRelay();
 }
}
async function renameProfile(input){
 const name=input.value.trim();
 if(!name){input.value=profile.name;return}
 const next={...profile,name};
 await DB.saveProfile(next);
 profile=next;
 input.value=name;
 toast('✓ تم حفظ الاسم');
}
function settings(){return heading('الإعدادات','تخصيص تجربة ميلاد بما يناسبك')+profileSettings()+'<section class="card"><h2 class="settings-title">الهوية البصرية</h2><div class="theme-grid">'+[['gold','ذهبي ليلي','#101c32','#d4af70'],['indigo','نيلي ملكي','#17152f','#aa9dfa'],['emerald','زمردي','#102b27','#c9a568']].map(([k,l,bg,a])=>'<button class="theme-choice '+(prefs.theme===k?'active':'')+'" data-theme="'+k+'"><span class="swatch" style="background:'+bg+';--swatch:'+a+'"></span>'+l+'</button>').join('')+'</div><h3 style="font-size:15px;margin:18px 0 8px">المظهر</h3><div class="seg">'+[['light','فاتح'],['dark','ليلي'],['system','تلقائي']].map(([k,l])=>'<button class="'+(prefs.appearance===k?'active':'')+'" data-appearance="'+k+'">'+l+'</button>').join('')+'</div></section><section class="card"><h2 class="settings-title">التقويم والأرقام</h2><label class="setting-row">التقويم الأساسي<select id="primary"><option value="hijri" '+(prefs.primary==='hijri'?'selected':'')+'>الهجري</option><option value="gregory" '+(prefs.primary==='gregory'?'selected':'')+'>الميلادي</option></select></label><label class="setting-row">الأرقام<select id="numbering"><option value="arab" '+(arab()?'selected':'')+'>١٢٣</option><option value="latn" '+(!arab()?'selected':'')+'>123</option></select></label><label class="setting-row">بداية الأسبوع<select id="firstDay">'+[0,6,1].map(n=>'<option value="'+n+'" '+(prefs.firstDay===n?'selected':'')+'>'+weekdays[n]+'</option>').join('')+'</select></label></section><section class="card"><h2 class="settings-title">الودجات والإشعارات</h2><p class="muted">خصّص الودجت وجدول تذكيرات مواعيدك عبر Scriptable على هذا الجهاز.</p><button class="btn alt block" data-bridge>'+icon('bell')+' إدارة الودجات والإشعارات</button></section><section class="card"><h2 class="settings-title">حول ميلاد</h2><div class="setting-row"><span>الإصدار</span><span class="badge-label">معاينة '+VERSION+'</span></div><div class="setting-row"><span>التخزين</span><small>'+(storageReady?'محلي':'التخزين غير متاح')+'</small></div><div class="setting-row"><span>الاتصال</span><small id="offline-status">'+esc(offlineState)+'</small></div></section>'}
function openEvent(id,date,draft=null){const e=draft??(id?events.find(x=>x.id===id):null);const d=draft?draft.date:e?.date||date||now();lastDialog=e?.id||null;$('dialog-body').innerHTML='<div class="dialog-head"><h2>'+(id?'تعديل الموعد':'موعد جديد')+'</h2><button type="button" data-close aria-label="إغلاق">×</button></div><form id="event-form"><label class="field" for="ev-title">اسم الموعد</label><input id="ev-title" maxlength="100" required placeholder="مثال: تجديد الهوية" value="'+esc(e?.title)+'">'+dateInput('ev-date','التاريخ الميلادي',d)+'<label class="field" for="ev-time">الوقت (اختياري)</label><input type="time" id="ev-time" value="'+esc(e?.time)+'"><label class="field" for="ev-cat">التصنيف</label><select id="ev-cat">'+categories.map(c=>'<option '+(c===e?.category?'selected':'')+'>'+c+'</option>').join('')+'</select><label class="field" for="ev-notes">ملاحظات (اختياري)</label><textarea id="ev-notes" maxlength="300" placeholder="ملاحظات الموعد">'+esc(e?.notes)+'</textarea><fieldset class="reminder-options"><legend>التذكيرات</legend><p class="muted">وقت الموعد غير المحدد: 9 صباحًا بتوقيت الرياض. اختر التذكيرات المطلوبة؛ تُطلب المزامنة تلقائيًا بعد الحفظ عند الربط.</p>'+B.OFFSETS.map(o=>'<label class="check-row"><input type="checkbox" name="reminder-offset" value="'+o.v+'" '+((e?.reminders||[]).includes(o.v)?'checked':'')+'><span>'+o.l+'</span></label>').join('')+'</fieldset><p class="muted">يُحفظ موعد ميلادي غير متكرر في هذه المعاينة.</p><button class="btn block" type="submit">'+icon('check')+' حفظ الموعد</button><p id="event-error" class="error"></p></form>';dialog.showModal()}
const autoURL='scriptable:///run?scriptName=Milad&mode=auto';
const scriptPath='/Milad-Scriptable.js?release='+VERSION;
const scriptMarker='Milad companion '+VERSION;
function startSync(snapshot,durable){
 let ready=Promise.resolve(durable).then(async()=>{bridge={...bridge,last:snapshot,attempt:null};await persistBridge();return JSON.stringify(snapshot.payload)});
 // Clipboard copy must be initiated in the user gesture; resolve bytes only after durable save.
 let copying;try{if(typeof ClipboardItem==='function'&&navigator.clipboard?.write){copying=navigator.clipboard.write([new ClipboardItem({'text/plain':ready.then(raw=>new Blob([raw],{type:'text/plain'}))})]);}else copying=ready.then(raw=>navigator.clipboard.writeText(raw));}catch(e){copying=Promise.reject(e)}
 return Promise.allSettled([ready,copying]).then(async([saved,copy])=>{
  if(saved.status!=='fulfilled')throw saved.reason;
  if(copy.status!=='fulfilled'){toast('حُفظت البيانات؛ افتح إدارة المزامنة لإعادة المحاولة.');return false}
  bridge={...bridge,attempt:snapshot.payload.rev};await persistBridge();render();
  if(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.standalone){try{location.href=autoURL}catch{}}
  toast('بيانات المزامنة جاهزة؛ إن لم يفتح Scriptable، افتح إدارة المزامنة.');return true
 })
}
async function afterMutation(next,write){
 if(relay){
  await write;
  events=await DB.listEvents();
  render();
  queueRelay();
  toast('تم الحفظ محليًا');
  return;
 }
 let snap;try{snap=B.autoSnapshot(next,prefs,bridge)}catch(err){await write;events=next;render();toast(err.message);return}const committed=Promise.resolve(write).then(()=>{events=next;render()});if(snap){try{await startSync(snap,committed)}catch(err){await committed;toast('حُفظ الموعد؛ تعذر تجهيز المزامنة.')}}else{await committed;toast('تم الحفظ محليًا')}}
async function persistBridge(){await DB.saveBridge(bridge)}
function bridgeDialog(){
 if(!scriptCache)fetch(scriptPath).then(async r=>{if(r.ok&&!r.redirected){const x=await r.text();if(x.includes(scriptMarker))scriptCache=x}}).catch(()=>{});
 let projection;try{projection=B.projection(events,prefs,bridge)}catch{}
 const chosen=bridge.widgetEvent, active=upcoming();
 $('dialog-body').innerHTML='<div class="dialog-head"><h2>الودجات والإشعارات</h2><button data-close aria-label="إغلاق">×</button></div>'+relaySetup()+'<div '+(relay?'hidden':'')+'><p class="muted">المزامنة محلية عبر Scriptable. تُنقل المواعيد الزمنية والمعرفات فقط، دون الأسماء والملاحظات. يتم النقل من الحافظة، ولا تُرسل البيانات إلى خادم.</p><details class="bridge-setup"><summary>إعداد أو تحديث Scriptable (مرة واحدة)</summary><p>انسخ السكربت الجديد والصقه كاملاً بدل كود <bdi>Milad</bdi> الحالي (ليس Milad-MC00). اسم السكربت لا يتغير والودجت يبقى مرتبطًا به. ثم اضغط «تفعيل الودجت المحدّث». إذا بقي السكربت القديم فاختر «استعادة التوافق مع السكربت السابق».</p><button class="btn alt block" data-copy-script>نسخ سكربت ميلاد</button><textarea id="script-fallback" hidden readonly dir="ltr" aria-label="سكربت ميلاد"></textarea><button class="btn alt block" style="margin-top:8px" data-sync-enhanced>تفعيل الودجت المحدّث</button><button class="text-btn" data-sync-legacy>استعادة التوافق مع السكربت السابق</button><a class="text-btn" href="scriptable:///run?scriptName=Milad&amp;mode=diagnose">فحص الجدولة في السكربت المحدّث</a></details></div><label class="field" for="widget-mode">محتوى الودجت</label><select id="widget-mode"><option value="both">التاريخان والعداد</option><option value="hijri">الهجري فقط</option><option value="gregorian">الميلادي فقط</option><option value="countdown">العداد فقط</option></select><label class="field" for="widget-event">الموعد المعروض في الودجت</label><select id="widget-event"><option value="auto">أقرب موعد تلقائيًا</option><option value="none">بدون موعد</option>'+active.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.title)+' — '+esc(fd(e.date))+'</option>').join('')+'</select><div class="bridge-summary"><div><span>التذكيرات المراد جدولتها</span><strong>'+num(projection?.reminders.length||0)+'</strong></div><div><span>حالة المزامنة</span><strong id="bridge-status">'+esc(bridgeStatus())+'</strong></div></div><p class="muted">الحد التجريبي 32 تذكيرًا مستقبليًا. المواعيد المنقضية أو التذكيرات التي فات وقتها لا تُجدول. تحديث الودجت يخضع لنظام iOS.</p><label class="check-row"><input type="checkbox" id="auto-sync" '+(bridge.autoSync?'checked':'')+'><span>طلب المزامنة تلقائيًا بعد حفظ أو تعديل الموعد</span></label><p class="muted">صيغة الربط: '+(bridge.protocol===2?'الودجت المحدّث':'متوافقة مع السكربت السابق')+'</p><div '+(relay?'hidden':'')+'><button class="btn block" data-sync-now>مزامنة الآن</button><button class="text-btn" data-read-ack>تحقق من نتيجة الجدولة</button>'+(bridge.attempt===bridge.last?.payload.rev&&bridge.attempt?'<a class="btn alt block" style="margin-top:8px" href="scriptable:///run?scriptName=Milad&amp;mode=auto">فتح Scriptable إذا لم يفتح تلقائيًا</a>':'')+'<p class="muted">قد يطلب iOS فتح Scriptable أو السماح باللصق. عد إلى ميلاد من الشاشة الرئيسية بعد التنفيذ.</p><details><summary>مزامنة يدوية احتياطية وتأكيد الجدولة</summary><button class="btn alt block" data-copy-snapshot>١. نسخ بيانات المزامنة</button><textarea id="snapshot-fallback" hidden readonly dir="ltr" aria-label="بيانات المزامنة"></textarea><a class="btn alt block" href="scriptable:///run?scriptName=Milad&amp;mode=clipboard" style="margin-top:8px">٢. فتح Scriptable للمزامنة</a><label class="field" for="bridge-ack">٣. ألصق نتيجة التأكيد من Scriptable</label><textarea id="bridge-ack" placeholder="نتيجة التأكيد المنسوخة"></textarea><button class="btn block" data-ack-bridge>تحقق من التأكيد</button></details></div><div id="bridge-feedback" class="muted" aria-live="polite" style="margin-top:8px"></div><p class="notice">الإشعارات تصدر من Scriptable؛ أيقونته من نظام iOS. عند فتح الإشعار يعرض السكربت المحدّث وقت الموعد واسمه إذا فعّلت إرسال الأسماء. تأكيد الجدولة لا يضمن الإظهار في وضع التركيز.</p>';
 $('widget-mode').value=bridge.mode;$('widget-event').value=[...$('widget-event').options].some(o=>o.value===chosen)?chosen:'none';if(!dialog.open)dialog.showModal();
}
async function copyLocal(text,fallback){try{await navigator.clipboard.writeText(text);return true}catch{const el=$(fallback);el.hidden=false;el.value=text;el.focus();el.select();return false}}
async function handleBridge(action){
 if(action==='linkRelay'){
  const key=$('relay-write').value.trim();
  if(!validRelayKey(key))throw Error('أدخل مفتاح الإرسال المكوّن من 64 خانة.');
  if(relayRunning)throw Error('انتظر اكتمال الإرسال الجاري.');
  const next={...relay,key,sent:null,draft:null};
  await DB.saveRelay(next);
  relay=next;
  linkPending=true;
  bridgeDialog();
  $('relay-state').closest('details').open=true;
  reportRelay('جارٍ الربط بالخادم…');
  queueRelay();
  return;
 }
 if(action==='copyRelay'){
  if(!relay)throw Error('اربط ميلاد بالخادم أولًا.');
  const key=relay.readKey??$('relay-read').value.trim();
  if(!validRelayKey(key))throw Error('أدخل مفتاح القراءة المكوّن من 64 خانة.');
  if(location.protocol!=='https:')throw Error('يتطلب ربط الودجت اتصال HTTPS.');
  if(!relay.readKey){
   if(key===relay.key)throw Error('أدخل مفتاح القراءة المخصص للودجت.');
   const response=await fetch(RELAY_ENDPOINT,{headers:{'X-Milad-Key':key},cache:'no-store',redirect:'error'});
   const data=await response.json();
   if(!(response.status===404&&data.error==='EMPTY')&&!(response.ok&&data.client===bridge.client)){
    throw Error('تعذر التحقق من مفتاح القراءة لهذا الملف.');
   }
   relay.readKey=key;
   await DB.saveRelay(relay);
   $('relay-read').value='';
   $('relay-read').disabled=true;
  }
  let code=scriptCache;
  if(!code){
   const response=await fetch(scriptPath);
   if(!response.ok||response.redirected)throw Error('تعذر جلب السكربت.');
   code=await response.text();
  }
  if(!code.includes(scriptMarker))throw Error('حدّث ميلاد ثم أعد نسخ السكربت.');
  const setup={url:new URL(RELAY_ENDPOINT,location.origin).href,key,client:bridge.client};
  const configured=code.replace('const SERVER=null;', 'const SERVER='+JSON.stringify(setup)+';');
  if(configured===code)throw Error('لا يدعم السكربت الربط بالخادم.');
  const copied=await copyLocal(configured,'relay-fallback');
  if(copied){
   buttonResult('[data-copy-relay]','✓ تم نسخ السكربت');
   relay.copiedVersion=VERSION;
   await DB.saveRelay(relay);
   $('bridge-feedback').textContent='الصق السكربت في Milad-Hosting داخل Scriptable.';
   const feedback=$('bridge-feedback');
   setTimeout(()=>{if(feedback.textContent==='الصق السكربت في Milad-Hosting داخل Scriptable.')feedback.textContent=''},4000);
  }else $('bridge-feedback').textContent='انسخ الكود المحدد والصقه في سكربت Milad-Hosting.';
  return;
 }
 if(relay&&['syncNow','syncEnhanced','syncLegacy','copySnapshot'].includes(action)){queueRelay();return;}

 if(['syncNow','syncEnhanced','syncLegacy'].includes(action)){
  if(action!=='syncNow')bridge={...bridge,protocol:action==='syncEnhanced'?2:1};
  const snap=B.createSnapshot(bridge,B.projection(events,prefs,bridge));await startSync(snap,Promise.resolve());bridgeDialog();return}
 if(action==='copyScript'){let code=scriptCache;if(!code){const r=await fetch(scriptPath);if(!r.ok||r.redirected)throw Error('تعذر فتح السكربت.');code=await r.text();if(!code.includes(scriptMarker))throw Error('تعذر قراءة السكربت.');scriptCache=code}const ok=await copyLocal(code,'script-fallback');$('bridge-feedback').textContent=ok?'تم نسخ سكربت ميلاد.':'انسخ الكود المحدد يدويًا.';return}
 if(action==='copySnapshot'){const data=B.projection(events,prefs,bridge);bridge.last=B.createSnapshot(bridge,data);const raw=JSON.stringify(bridge.last.payload);const copying=copyLocal(raw,'snapshot-fallback');await persistBridge();const ok=await copying;$('bridge-feedback').textContent=ok?'تم النسخ. افتح Scriptable الآن ثم عد بالتأكيد.':'انسخ البيانات المحددة يدويًا قبل فتح Scriptable.';return}
 if(action==='ackBridge'||action==='readAck'){
  let raw=$('bridge-ack').value;
  if(action==='readAck'){
   try{raw=await navigator.clipboard.readText()}catch{throw Error('اسمح باللصق أو ألصق التأكيد في قسم المزامنة اليدوية الاحتياطية.')}
   if(!raw)throw Error('لم يصل تأكيد من Scriptable في الحافظة.');
  }
  const received=B.validateAck(raw,bridge.last);
  bridge.ack=received;await persistBridge();$('bridge-status').textContent=bridgeStatus();$('bridge-feedback').textContent='تم تأكيد عدد التذكيرات المعلقة: '+num(bridge.ack.pending)+' وقت المزامنة.';render();return}
}
function render(){applyTheme();$('gear').innerHTML=icon('settings');$('nav').innerHTML=nav.map(([k,l])=>'<button data-tab="'+k+'" '+(tab===k?'class="active" aria-current="page"':'')+'><span class="nav-icon">'+icon(k)+'</span>'+l+'</button>').join('');main.innerHTML=({home,calendar,tools,events:eventsScreen,settings}[tab]||home)();planExpiry()}
async function reloadEvents(){events=await DB.listEvents();render()}
function move(n){try{if(view==='day'||view==='week'){selected=D.addDays(selected,n*(view==='week'?7:1));displayed=selected.slice(0,7)}else{const d=D.addMonths(displayed+'-01',n*(view==='year'?12:1));displayed=d.slice(0,7);selected=d}render()}catch(e){toast(e.message)}}
let resultText='';
document.addEventListener('click',async e=>{const el=e.target.closest('button,[data-tab]');if(!el)return;const d=el.dataset;try{
if(d.tab){showTab(d.tab);return}if(d.tool){const was=tab;tool=d.tool;tab='tools';render();if(was==='tools')$('toolform').scrollIntoView({behavior:'smooth',block:'start'});else window.scrollTo(0,0);return}
if('add' in d){openEvent(null,now());return}if('addSelected' in d){openEvent(null,selected);return}if(d.edit){openEvent(d.edit);return}if('close' in d){dialog.close();return}
if(d.delete){if(confirm('هل تريد حذف هذا الموعد؟')){await afterMutation(events.filter(x=>x.id!==d.delete),DB.deleteEvent(d.delete))}return}
if(d.archive){const ev=events.find(x=>x.id===d.archive);const changed={...ev,archived:!ev.archived,updatedAt:Date.now()};await afterMutation(events.map(x=>x.id===ev.id?changed:x),DB.saveEvent(changed));return}
if(d.filter){eventFilter=d.filter;render();return}if(d.view){view=d.view;render();return}if(d.move){move(Number(d.move));return}if(d.day){selected=d.day;displayed=selected.slice(0,7);render();return}
if(d.month){const [yr]=displayed.split('-').map(Number);selected=D.iso(yr,Number(d.month),1);displayed=selected.slice(0,7);view='month';render();return}if('today' in d){selected=now();displayed=selected.slice(0,7);render();return}
if(d.theme){await changePrefs({theme:d.theme});return}if(d.appearance){await changePrefs({appearance:d.appearance});return}
if('export' in d){await exportBackup();return}
if('import' in d){$('backup-file').click();return}
if('applyUpdate' in d){await updateNow();return}
if('later' in d){$('update-banner').hidden=true;return}
if('official' in d){officialDialog(d.official);return}if('bridge' in d){bridgeDialog();return}if('linkRelay' in d){await handleBridge('linkRelay');return}if('copyRelay' in d){await handleBridge('copyRelay');return}if('syncNow' in d){await handleBridge('syncNow');return}if('syncEnhanced' in d){await handleBridge('syncEnhanced');return}if('syncLegacy' in d){await handleBridge('syncLegacy');return}if('readAck' in d){await handleBridge('readAck');return}if('copyScript' in d){await handleBridge('copyScript');return}if('copySnapshot' in d){await handleBridge('copySnapshot');return}if('ackBridge' in d){await handleBridge('ackBridge');return}if(d.settoday){const id=d.settoday;$(id+'-date').value=now();const h=D.hijri(now());$(id+'-hy').value=h.year;$(id+'-hm').value=h.month;$(id+'-hd').value=h.day;dualEquivalent(id);return}if('copyResult' in d){try{await navigator.clipboard.writeText(resultText);toast('تم نسخ النتيجة')}catch{toast('يمكن تحديد نص النتيجة ونسخه يدويًا')}return}
}catch(err){if($('bridge-feedback')&&dialog.open)$('bridge-feedback').textContent=err.message||'تعذر تنفيذ الإجراء';else toast(err.message||'تعذر تنفيذ الإجراء') }});
document.addEventListener('change',async e=>{const t=e.target;
 if(t.id==='profile-name'){try{await renameProfile(t)}catch{toast('تعذر حفظ الاسم.')}return}
 if(t.id==='backup-file'){const file=t.files[0];t.value='';try{await restoreBackup(file)}catch(err){toast(err.message)}return}
 if(t.dataset.dual){switchDual(t.dataset.dual,t.value);$('cal-result').textContent=''}else if(/^[ab]-(date|hy|hm|hd)$/.test(t.id)){dualEquivalent(t.id[0]);$('cal-result').textContent=''}else if(t.id==='relay-titles'&&relay){relay.includeTitles=t.checked;await DB.saveRelay(relay);queueRelay()}else if(t.id==='auto-sync'){bridge={...bridge,autoSync:t.checked};await persistBridge()}else if(t.id==='widget-mode'||t.id==='widget-event'){bridge={...bridge,[t.id==='widget-mode'?'mode':'widgetEvent']:t.value};try{const snap=relay?null:B.autoSnapshot(events,prefs,bridge);if(snap)await startSync(snap,persistBridge());else await persistBridge();if(relay)queueRelay();bridgeDialog()}catch{toast('تعذر حفظ التخصيص أو المزامنة.')}}else if(t.id==='direction'){$('g-input').hidden=t.value==='h';$('h-input').hidden=t.value!=='h';$('cal-result').textContent=''}else if(t.id==='goto'){try{D.parse(t.value);selected=t.value;displayed=selected.slice(0,7);render()}catch(err){toast(err.message)}}else if(['primary','numbering','firstDay'].includes(t.id))await changePrefs({[t.id]:t.id==='firstDay'?Number(t.value):t.value});});
document.addEventListener('input',e=>{if(e.target.id==='event-search'){eventSearch=e.target.value;$('event-list').innerHTML=eventList()}});
document.addEventListener('submit',async e=>{if(e.target.id==='calculator'){e.preventDefault();try{resultText=calculate()}catch(err){$('cal-result').innerHTML='<p class="error">'+esc(err.message)+'</p>'}return}if(e.target.id==='event-form'){e.preventDefault();try{if(!storageReady)throw Error('تعذر فتح التخزين المحلي.');const title=$('ev-title').value.trim(),date=$('ev-date').value;D.parse(date);if(!title)throw Error('أدخل اسم الموعد.');const old=events.find(x=>x.id===lastDialog);const id=old?.id||crypto.randomUUID();const changed={id,title,date,time:$('ev-time').value,category:$('ev-cat').value,notes:$('ev-notes').value.trim(),reminders:[...document.querySelectorAll('input[name=reminder-offset]:checked')].map(x=>Number(x.value)),archived:old?.archived||false,updatedAt:Date.now(),createdAt:old?.createdAt||Date.now()};const next=old?events.map(x=>x.id===id?changed:x):[...events,changed];const write=DB.saveEvent(changed).then(()=>dialog.close());await afterMutation(next,write)}catch(err){$('event-error').textContent=err.message}}});
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',()=>{if(prefs.appearance==='system')applyTheme()});
let expiryTimer, nextBoundary=0;
function planExpiry(){
 clearTimeout(expiryTimer);
 const time=Date.now();
 nextBoundary=Date.parse(now()+'T00:00:00+03:00')+D.DAY;
 for(const event of liveEvents()){
  const expiry=B.widgetExpiry(event);
  if(expiry>time)nextBoundary=Math.min(nextBoundary,expiry);
 }
 expiryTimer=setTimeout(refreshTime,Math.max(0,nextBoundary-Date.now()));
}
function refreshTime(){
 if(Date.now()<nextBoundary){planExpiry();return}
 if(tab==='events'){
  const list=$('event-list');
  if(list)list.innerHTML=eventList();
 }else if(tab==='home'||tab==='calendar')render();
 planExpiry();
 if(relay)queueRelay();
}
let registration, availableUpdate, updating=false;
function offerUpdate(){
 const banner=$('update-banner');
 if(!availableUpdate||updating)return;
 if(dialog.open)dialog.prepend(banner);
 else main.before(banner);
 banner.innerHTML='<strong>تحديث ميلاد '+esc(availableUpdate.version)+'</strong><p>'+esc(availableUpdate.changes)+'</p>'+
  '<div class="toolbar"><button class="btn" data-apply-update>تحديث الآن</button><button class="text-btn" data-later>لاحقًا</button></div>';
 banner.hidden=false;
}
async function scanUpdates(){
 if(!registration||updating||!navigator.onLine)return;
 try{
  availableUpdate=await checkRelease();
  if(availableUpdate)offerUpdate();
  else $('update-banner').hidden=true;
 }catch{}
}
function captureDraft(){
 if(!$('event-form'))return null;
 return {id:lastDialog,title:$('ev-title').value,date:$('ev-date').value,time:$('ev-time').value,
  category:$('ev-cat').value,notes:$('ev-notes').value,
  reminders:[...document.querySelectorAll('input[name=reminder-offset]:checked')].map(input=>Number(input.value))};
}
async function updateNow(){
 if(!availableUpdate||updating)return;
 updating=true;
 const banner=$('update-banner');
 banner.textContent='جارٍ تنزيل التحديث والتحقق من الملفات…';
 try{
  await applyRelease(registration,availableUpdate.version,async()=>{
   banner.textContent='جارٍ تفعيل التحديث…';
   await DB.saveUpdateDraft({version:availableUpdate.version,tab,draft:captureDraft()});
  });
  location.reload();
 }catch(error){
  updating=false;
  await DB.clearUpdateDraft();
  offerUpdate();
  toast(error.message||'تعذر التحديث. حاول مرة أخرى.');
 }
}
async function init(){
 let update;
 try{
  const saved=await DB.getSettings();
  if(saved)prefs={...defaults,...saved};
  if(!['gold','emerald','indigo'].includes(prefs.theme))prefs.theme='gold';
  if(!['light','dark','system'].includes(prefs.appearance))prefs.appearance='system';
  events=await DB.listEvents();
  bridge={...B.DEFAULT_BRIDGE,...await DB.getBridge()};
  profile=await DB.getProfile();
  if(!profile){
   profile={id:bridge.client||crypto.randomUUID(),name:'ملفي الشخصي',backupAt:null};
   await DB.saveProfile(profile);
  }
  if(bridge.client!==profile.id){bridge.client=profile.id;await persistBridge()}
  relay=await DB.getRelay()??null;
  update=await DB.getUpdateDraft();
  storageReady=true;
  if(relay)queueRelay();
 }catch{toast('التخزين المحلي غير متاح.')}
 if(update?.version===VERSION&&nav.some(([id])=>id===update.tab))tab=update.tab;
 render();
 if(update?.version===VERSION){
  await DB.clearUpdateDraft();
  if(update.draft)openEvent(update.draft.id,update.draft.date,update.draft);
  toast('✓ تم التحديث إلى '+VERSION);
  if(update.draft){
   const status=$('event-error');
   status.textContent='✓ تم التحديث إلى '+VERSION;
   setTimeout(()=>{if(status.textContent==='✓ تم التحديث إلى '+VERSION)status.textContent=''},4000);
  }
 }
 if('serviceWorker' in navigator){
  try{
   registration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
   await navigator.serviceWorker.ready;
   offlineState='جاهز للعمل دون اتصال';
   scanUpdates();
  }catch{offlineState='تعذر إعداد العمل دون اتصال'}
 }else offlineState='العمل دون اتصال غير متاح في هذا السياق';
 if($('offline-status'))$('offline-status').textContent=offlineState;
}
dialog.addEventListener('close',()=>main.before($('update-banner')));
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'){refreshTime();scanUpdates()}
});
window.addEventListener('online',scanUpdates);
window.addEventListener('pageshow',event=>{if(event.persisted){refreshTime();scanUpdates()}});
init();
