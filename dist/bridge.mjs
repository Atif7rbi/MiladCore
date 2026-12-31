// Milad local bridge: data is passed through iOS clipboard, NOT URL parameters.
// No user title, notes, category, account or server credentials are transferred.
export const LIMIT=32;
export const OFFSETS=[{v:0,l:'عند الموعد'},{v:10,l:'قبل 10 دقائق'},{v:60,l:'قبل ساعة'},{v:1440,l:'قبل يوم'},{v:10080,l:'قبل أسبوع'}];
export const DEFAULT_BRIDGE={mode:'both',widgetEvent:'auto',client:null,last:null,ack:null,autoSync:true,attempt:null,protocol:1};
export function eventTime(e){const t=Date.parse(e.date+'T'+(e.time||'09:00')+':00+03:00');if(!Number.isFinite(t))throw Error('موعد غير صالح.');return t}
export const WIDGET_LIMIT=16;
export function widgetExpiry(event){
 return event.time?eventTime(event):Date.parse(event.date+'T00:00:00+03:00')+86400000;
}
export const isUpcoming=(event,now=Date.now())=>widgetExpiry(event)>now;
export function projection(events,prefs,bridge,now=Date.now()){
 const active=events.filter(event=>!event.archived);
 const widgetEvents=active
  .filter(event=>isUpcoming(event,now))
  .filter(event=>bridge.widgetEvent==='auto'||event.id===bridge.widgetEvent)
  .sort((a,b)=>eventTime(a)-eventTime(b)||a.id.localeCompare(b.id));
 const targets=widgetEvents.slice(0,WIDGET_LIMIT).map(event=>({
  at:eventTime(event),expiresAt:widgetExpiry(event)
 }));
 const reminders=[];
 for(const event of active){
  for(const offset of new Set(event.reminders||[])){
   if(!OFFSETS.some(option=>option.v===offset))continue;
   const at=eventTime(event)-offset*60000;
   if(at>now+5000)reminders.push({id:event.id+'-'+offset,at});
  }
 }
 reminders.sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
 if(reminders.length>LIMIT)throw Error('عدد التذكيرات المستقبلية يتجاوز '+LIMIT+'؛ خفّض العدد أولًا.');
 return {theme:prefs.theme,mode:bridge.mode,target:targets[0]?.at??null,targets,reminders};
}
export function hostedProjection(events,prefs,bridge,includeTitles,now=Date.now()){
 const data=projection(events,prefs,bridge,now);
 if(!includeTitles)return data;
 const names=new Map(events.map(event=>[event.id,event.title]));
 for(const reminder of data.reminders){
  const title=names.get(reminder.id.slice(0,36));
  if(typeof title==='string'&&title.trim())reminder.title=title;
 }
 return data;
}
function wireVersion(bridge){
 return bridge.protocol===2?2:1;
}
function wireData(bridge,data){
 if(wireVersion(bridge)===2)return data;
 const {targets,...legacy}=data;
 return legacy;
}
export function matchesSnapshot(bridge,data){
 return bridge.last?.payload.v===wireVersion(bridge)&&bridge.last.signature===JSON.stringify(wireData(bridge,data));
}
export function createSnapshot(bridge,data,now=Date.now()){
 if(!bridge.client)throw Error('التخزين المحلي غير متاح.');
 if(matchesSnapshot(bridge,data))return bridge.last;
 const wire=wireData(bridge,data);
 return {signature:JSON.stringify(wire),payload:{v:wireVersion(bridge),client:bridge.client,rev:Math.max(now,(bridge.last?.payload.rev||0)+1),...wire}};
}
export function validateAck(raw,last){
 let a;try{a=JSON.parse(raw)}catch{throw Error('الصق نتيجة المزامنة كاملة.')}
 if(a?.status==='error')throw Error('تعذرت المزامنة: '+String(a.code||'غير معروف').slice(0,90));
 if(!a||!last?.payload||a.v!==last.payload.v||a.status!=='ok'||a.client!==last?.payload.client||a.rev!==last?.payload.rev||!Number.isInteger(a.pending)||a.pending<0||a.pending>LIMIT)throw Error('التأكيد لا يطابق النسخة المرسلة.');
 return a;
}

export function autoSnapshot(events,prefs,bridge,now=Date.now()){
 if(!bridge.autoSync||!bridge.last)return null;
 const data=projection(events,prefs,bridge,now);
 if(matchesSnapshot(bridge,data))return null;
 return createSnapshot(bridge,data,now);
}
