import {parse} from './date.mjs';
import {DEFAULT_BRIDGE,OFFSETS} from './bridge.mjs';
import {validRelayKey} from './relay.mjs';

const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const timestamp=value=>Number.isSafeInteger(value)&&value>0&&value<=8640000000000000;
const invalid=()=>{throw Error('ملف النسخة الاحتياطية غير صالح أو غير مكتمل.')};
const text=value=>typeof value==='string';
const offsets=OFFSETS.map(item=>item.v);

export function makeBackup({profile,events,preferences,bridge,relay},origin,createdAt=Date.now()){
 if(relay&&(!validRelayKey(relay.key)||!validRelayKey(relay.readKey))){
  throw Error('أدخل مفتاح القراءة مرة واحدة في إدارة الودجات والإشعارات ثم انسخ السكربت لإكمال النسخة الاحتياطية.');
 }
 const {mode,widgetEvent,autoSync,protocol}=bridge;
 const connection=relay?{
  origin,write:relay.key,read:relay.readKey,includeTitles:relay.includeTitles===true,
  writer:relay.writer?.id??'initial'
 }:null;
 return {format:'MiladCore',version:1,createdAt,profile:{id:profile.id,name:profile.name},
  events,preferences,widget:{mode,widgetEvent,autoSync,protocol},connection};
}

function checkedEvent(event,ids){
 if(!event||!uuid(event.id)||ids.has(event.id)||!text(event.title)||!event.title.trim()||event.title.length>100||
  !text(event.category)||!text(event.notes)||!text(event.time)||!/^$|^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.time)||
  typeof event.archived!=='boolean'||!timestamp(event.createdAt)||!timestamp(event.updatedAt)||
  !Array.isArray(event.reminders)||!event.reminders.every(n=>offsets.includes(n)))invalid();
 parse(event.date);
 ids.add(event.id);
 const {id,title,date,time,category,notes,archived,reminders,createdAt,updatedAt}=event;
 return {id,title,date,time,category,notes,archived,reminders,createdAt,updatedAt};
}

export function parseBackup(raw,origin){
 let data;
 try{data=JSON.parse(raw)}catch{invalid()}
 if(data?.format!=='MiladCore'||data.version!==1||!timestamp(data.createdAt)||!uuid(data.profile?.id)||
  !text(data.profile.name)||!data.profile.name.trim()||data.profile.name.length>60||!Array.isArray(data.events))invalid();
 const ids=new Set();
 const events=data.events.map(event=>checkedEvent(event,ids));
 const p=data.preferences,w=data.widget,c=data.connection;
 if(!p||!['gold','emerald','indigo'].includes(p.theme)||!['light','dark','system'].includes(p.appearance)||
  !['arab','latn'].includes(p.numbering)||![0,1,6].includes(p.firstDay)||!['hijri','gregory'].includes(p.primary))invalid();
 if(!w||!['both','gregorian','hijri','countdown'].includes(w.mode)||(!['auto','none'].includes(w.widgetEvent)&&!uuid(w.widgetEvent))||
  typeof w.autoSync!=='boolean'||![1,2].includes(w.protocol))invalid();
 let relay=null;
 if(c!==null){
  if(!c||!validRelayKey(c.read)||!validRelayKey(c.write)||c.read===c.write||typeof c.includeTitles!=='boolean'||
   (c.writer!=='initial'&&!uuid(c.writer)))invalid();
  if(c.origin!==origin)throw Error('هذه النسخة مرتبطة بعنوان آخر لميلاد. افتح العنوان الأصلي لاستعادتها.');
  relay={key:c.write,readKey:c.read,includeTitles:c.includeTitles,sent:null,draft:null,
   writer:{id:crypto.randomUUID(),previous:c.writer}};
 }
 return {profile:{id:data.profile.id,name:data.profile.name,backupAt:data.createdAt},events,
  preferences:{theme:p.theme,appearance:p.appearance,numbering:p.numbering,firstDay:p.firstDay,primary:p.primary},
  bridge:{...DEFAULT_BRIDGE,client:data.profile.id,mode:w.mode,widgetEvent:w.widgetEvent,autoSync:w.autoSync,protocol:w.protocol},relay};
}
