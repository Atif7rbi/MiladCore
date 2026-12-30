const $=id=>document.getElementById(id);
const store='milad-mc00-v1';let state=null,ack=null;
try{const saved=JSON.parse(localStorage.getItem(store)||'null');if(saved){state=MC.decode(saved.payload);ack=saved.ack||null;}}catch{ $('status').textContent='تعذر قراءة النسخة المحلية';}
function persist(){localStorage.setItem(store,JSON.stringify({payload:MC.encode(state),ack}));}
function redraw(){
 if(!state){$('launch').removeAttribute('href');return;}
 $('mode').value=state.mode;$('theme').value=state.theme;
 const raw=MC.encode(state);$('payload').value=raw;
 $('launch').href='scriptable:///run?scriptName=Milad-MC00&payload='+encodeURIComponent(raw);
 const w=MC.projection(state,Date.now());
 $('preview').textContent=w.hijri+' | '+w.gregorian+'\n'+(state.target===null?'لا موعد':new Date(state.target).toLocaleString('ar-SA',{timeZone:'Asia/Riyadh',calendar:'gregory'}))+'\nنسخة '+state.rev;
 $('status').textContent=ack?'آخر تأكيد مستلم: '+ack.pending+' إشعار معلق وقت التأكيد':'بانتظار تأكيد النسخة الحالية';
}
function update(kind){try{
 const delay=Number($('delay').value);if(kind==='save'&&(!Number.isInteger(delay)||delay<1||delay>60))throw Error('اختر من دقيقة إلى 60 دقيقة');
 const at=Math.floor(Date.now()/1000)*1000+delay*60000;
 const next={v:1,rev:Math.max(Date.now(),(state?.rev||0)+1),target:kind==='delete'?null:kind==='cancel'?state?.target??null:at,reminder:kind==='save'?at:null,mode:$('mode').value,theme:$('theme').value};
 state=MC.decode(JSON.stringify(next));ack=null;persist();redraw();
}catch(e){$('status').textContent='خطأ: '+e.message;}}
$('save').onclick=()=>update('save');$('del').onclick=()=>update('delete');$('cancelReminder').onclick=()=>update('cancel');
$('copy').onclick=async()=>{if(!state)return;try{await navigator.clipboard.writeText(MC.encode(state));$('status').textContent='تم النسخ؛ افتح المسار الاحتياطي';}catch{$('payload').select();$('status').textContent='انسخ النص المحدد يدويًا';}};
$('verify').onclick=()=>{try{if(!state)throw Error('لا توجد نسخة');ack=MC.checkAck($('receipt').value,state);persist();redraw();}catch(e){$('status').textContent='لم يعتمد التأكيد: '+e.message;}};
if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>$('offline').textContent='اكتمل تجهيز ملفات التشغيل دون اتصال؛ يلزم اختبار وضع الطيران.').catch(()=>$('offline').textContent='لم يجهز التشغيل دون اتصال؛ يلزم HTTPS أو localhost.');}else $('offline').textContent='لا يتوفر Service Worker في هذا السياق.';
redraw();
