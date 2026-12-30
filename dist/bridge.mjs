// Milad local bridge: data is passed through iOS clipboard, NOT URL parameters.
// No user title, notes, category, account or server credentials are transferred.
export const LIMIT=32;
export const OFFSETS=[{v:0,l:'عند الموعد'},{v:10,l:'قبل 10 دقائق'},{v:60,l:'قبل ساعة'},{v:1440,l:'قبل يوم'},{v:10080,l:'قبل أسبوع'}];
export const DEFAULT_BRIDGE={mode:'both',widgetEvent:'auto',client:null,last:null,ack:null,autoSync:true,attempt:null};
export function eventTime(e){const t=Date.parse(e.date+'T'+(e.time||'09:00')+':00+03:00');if(!Number.isFinite(t))throw Error('موعد غير صالح.');return t}
export function projection(events,prefs,bridge,now=Date.now()){
 const future=events.filter(e=>!e.archived&&eventTime(e)>now).sort((a,b)=>eventTime(a)-eventTime(b));
 const chosen=bridge.widgetEvent==='none'?null:bridge.widgetEvent==='auto'?future[0]:future.find(e=>e.id===bridge.widgetEvent);
 const reminders=[];
 for(const e of future){for(const offset of new Set(e.reminders||[])){if(!OFFSETS.some(x=>x.v===offset))continue;const at=eventTime(e)-offset*60000;if(at>now+5000)reminders.push({id:e.id+'-'+offset,at});}}
 reminders.sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));if(reminders.length>LIMIT)throw Error('عدد التذكيرات المستقبلية يتجاوز '+LIMIT+'؛ خفّض العدد أولًا.');
 return {theme:prefs.theme,mode:bridge.mode,target:chosen?eventTime(chosen):null,reminders};
}
export function createSnapshot(bridge,data,now=Date.now()){
 if(!bridge.client)throw Error('التخزين المحلي غير متاح.');
 const signature=JSON.stringify(data);
 if(bridge.last?.signature===signature)return bridge.last;
 return {signature,payload:{v:1,client:bridge.client,rev:Math.max(now,(bridge.last?.payload.rev||0)+1),...data}};
}
export function validateAck(raw,last){
 let a;try{a=JSON.parse(raw)}catch{throw Error('الصق نتيجة المزامنة كاملة.')}
 if(a?.status==='error')throw Error('تعذرت المزامنة: '+String(a.code||'غير معروف').slice(0,90));
 if(a?.v!==1||a.status!=='ok'||a.client!==last?.payload.client||a.rev!==last?.payload.rev||!Number.isInteger(a.pending)||a.pending<0||a.pending>LIMIT)throw Error('التأكيد لا يطابق النسخة المرسلة.');
 return a;
}

export function autoSnapshot(events,prefs,bridge,now=Date.now()){
 if(!bridge.autoSync||!bridge.last)return null;
 const data=projection(events,prefs,bridge,now);
 if(bridge.last.signature===JSON.stringify(data))return null;
 return createSnapshot(bridge,data,now);
}
