import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {publishSnapshot,validRelayKey} from '../dist/relay.mjs';
import * as B from '../dist/bridge.mjs';

const now=Date.parse('2026-12-31T12:00:00+03:00');
const client='12345678-1234-1234-1234-123456789def';
const key='c'.repeat(64);
const event={id:'12345678-1234-1234-1234-123456789abc',title:'private',notes:'private',time:'13:10',date:'2026-12-31',reminders:[0],archived:false};
const server={url:'https://milad.example/milad-sync.php',client,key};
const config={...B.DEFAULT_BRIDGE,client,protocol:2};
const source=readFileSync(new URL('../dist/Milad-Scriptable.js',import.meta.url),'utf8')
 .replace('try{await main()}finally{Script.complete()}','globalThis.sync=fetchAndReconcile;');
const env={FileManager:{local:()=>({joinPath:()=>'',documentsDirectory:()=>''})}};
vm.runInNewContext(source,env);
const snapshot=(events,rev)=>B.createSnapshot(config,B.projection(events,{theme:'gold'},config,now),rev).payload;

test('send and pull are automatic, preserve privacy, edit and remove exactly one scheduled reminder',async()=>{
 let published=null,cached=null,schedules=0;
 const pending=new Map([['unrelated',{identifier:'unrelated'}]]);
 const makeRequest=url=>{
  assert.equal(url,server.url);
  return {response:{statusCode:200},async loadString(){
   assert.equal(this.headers['X-Milad-Key'],key);
   return JSON.stringify(published);
  }};
 };
 const io={
  pending:async()=>[...pending.values()],
  remove:async ids=>ids.forEach(id=>pending.delete(id)),
  schedule:async(id,r)=>{
   schedules++;
   pending.set(id,{identifier:id,nextTriggerDate:new Date(r.at),userInfo:{at:r.at,route:2}});
  },
  save:async raw=>{cached=JSON.parse(raw);}
 };
 for(const [index,data] of [[event],[{...event,time:'15:10'}],[]].entries()){
  const payload=snapshot(data,now+index);
  await publishSnapshot(payload,key,async(url,options)=>{
   assert.equal(url,'/milad-sync.php');
   assert.equal(options.method,'PUT');
   assert.equal(options.redirect,'error');
   assert.equal(options.headers['X-Milad-Key'],key);
   assert.ok(!options.body.includes('private'));
   published=JSON.parse(options.body);
   return Response.json({rev:published.rev});
  });
  await env.sync(server,cached,io,makeRequest,now);
  assert.equal(cached.rev,published.rev);
  assert.equal(pending.size,data.length+1);
  if(data.length)assert.ok([...pending.values()].some(n=>n.userInfo?.at===B.eventTime(data[0])));
 }
 assert.equal(schedules,2);
 assert.ok(pending.has('unrelated'));
 assert.equal(validRelayKey(key),true);
 assert.equal(validRelayKey('short'),false);
});

test('opt-in names stay off the notification banner and appear on tap with the appointment time',async()=>{
 const appointment={...event,title:'مراجعة',notes:'secret',reminders:[60]};
 const data=B.hostedProjection([appointment],{theme:'gold'},config,true,now);
 const unnamed=B.hostedProjection([appointment],{theme:'gold'},config,false,now);
 assert.equal(unnamed.reminders[0].title,undefined);
 assert.equal(data.reminders[0].title,appointment.title);
 assert.ok(!JSON.stringify(data).includes(appointment.notes));
 const payload={...snapshot([appointment],now),...data};
 const script=source.replace('const SERVER=null;','const SERVER='+JSON.stringify(server)+';')
  .replace('globalThis.sync=fetchAndReconcile;', 'globalThis.adapter={io,validate,noticeDetails};');
 let notification;
 const context={
  args:{},
  FileManager:{local:()=>({joinPath:()=>'',documentsDirectory:()=>'',fileExists:()=>true,readString:()=>JSON.stringify(payload)})},
  Notification:class{setTriggerDate(date){this.date=date}async schedule(){notification=this}}
 };
 vm.runInNewContext(script,context);
 const {io,validate,noticeDetails}=context.adapter;
 const reminder=validate(JSON.stringify(payload)).reminders[0];
 await io.schedule('test',reminder);
 assert.ok(!notification.body.includes(appointment.title));
 assert.ok(!notification.openURL.includes(encodeURIComponent(appointment.title)));
 const query=Object.fromEntries(new URL(notification.openURL).searchParams);
 const message=noticeDetails(query);
 assert.ok(message.includes(appointment.title));
 assert.ok(message.includes(new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Riyadh'}).format(B.eventTime(appointment))));
 assert.ok(!message.includes(appointment.notes));
});

test('read failure and foreign installations never touch scheduled notifications',async()=>{
 let calls=0;
 const io={pending:async()=>{calls++;return[]}};
 for(const [status,body] of [[401,{}],[200,{...snapshot([event],now),client:'12345678-1234-1234-1234-123456789abb'}]]){
  await assert.rejects(env.sync(server,null,io,()=>({
   response:{statusCode:status},loadString:async()=>JSON.stringify(body)
  }),now));
 }
 assert.equal(calls,0);
});

test('publisher distinguishes stale and foreign writers and verifies the revision',async()=>{
 const data=snapshot([event],now);
 await assert.rejects(publishSnapshot(data,key,async()=>Response.json({error:'STALE',rev:now+5},{status:409})),err=>err.serverRevision===now+5);
 await assert.rejects(publishSnapshot(data,key,async()=>Response.json({error:'OTHER_INSTALLATION'},{status:409})),/بتثبيت آخر/);
 await assert.rejects(publishSnapshot(data,key,async()=>Response.json({rev:now+1})),/لم يؤكد/);
});

test('the hosted widget cannot cancel or overwrite reminders and cache from the existing preview',async()=>{
 const hostedSource=source.replace('const SERVER=null;','const SERVER='+JSON.stringify(server)+';')
  .replace('globalThis.sync=fetchAndReconcile;', 'globalThis.sync=fetchAndReconcile;globalThis.path=path;');
 const context={FileManager:{local:()=>({joinPath:(dir,name)=>dir+'/'+name,documentsDirectory:()=>'/data'})}};
 vm.runInNewContext(hostedSource,context);
 assert.equal(context.path,'/data/milad-host-'+client+'.json');
 const oldId='milad-app-v1-'+client+'-'+event.id+'-0';
 const pending=new Map([[oldId,{identifier:oldId,nextTriggerDate:new Date(B.eventTime(event))}]]);
 let current=snapshot([event],now);
 const request=()=>({response:{statusCode:200},loadString:async()=>JSON.stringify(current)});
 const io={
  pending:async()=>[...pending.values()],
  remove:async ids=>ids.forEach(id=>pending.delete(id)),
  schedule:async(id,r)=>pending.set(id,{identifier:id,nextTriggerDate:new Date(r.at),userInfo:{at:r.at,route:2}}),
  save:async()=>{}
 };
 const imported=await context.sync(server,null,io,request,now);
 assert.ok([...pending.keys()].some(key=>key.startsWith('milad-host-'+client+'-')));
 current=snapshot([],now+1);
 await context.sync(server,imported,io,request,now);
 assert.deepEqual([...pending.keys()],[oldId]);
});
