import {test} from 'node:test';import assert from 'node:assert/strict';import * as B from '../dist/bridge.mjs';import fs from 'node:fs';import vm from 'node:vm';
const now=Date.parse('2026-12-30T09:00:00+03:00'),id='12345678-1234-1234-1234-123456789abc',client='12345678-1234-1234-1234-123456789def';
const event=(over={})=>({id,title:'عنوان خاص',notes:'ملاحظات خاصة',date:'2026-12-31',time:'10:00',reminders:[0,60],archived:false,...over});
const config={...B.DEFAULT_BRIDGE,client,protocol:2},prefs={theme:'gold'};
test('project dates only, multiple unique offsets',()=>{const d=B.projection([event({reminders:[0,0,60]})],prefs,config,now);assert.equal(d.reminders.length,2);assert.equal(d.target,Date.parse('2026-12-31T10:00:00+03:00'));assert.ok(!JSON.stringify(d).includes('خاص'));assert.equal(d.reminders[0].at,d.target-3600000)});
test('archive and delete clear old target/reminders',()=>{for(const events of [[],[event({archived:true})]]){const d=B.projection(events,prefs,config,now);assert.equal(d.target,null);assert.equal(d.reminders.length,0)}});
test('expired offsets excluded',()=>{const d=B.projection([event({date:'2026-12-30',time:'09:10',reminders:[0,60]})],prefs,config,now);assert.equal(d.reminders.length,1)});
test('appointments expire exactly at the Riyadh time or midnight when untimed',()=>{
 const timed=event({date:'2026-12-31',time:'09:49'});
 const untimed={...timed,time:''};
 for(const [item,deadline] of [[timed,'2026-12-31T09:49:00+03:00'],[untimed,'2027-01-01T00:00:00+03:00']]){
  const at=Date.parse(deadline);
  assert.ok(B.isUpcoming(item,at-1));
  assert.equal(B.isUpcoming(item,at),false);
  assert.equal(B.projection([item],prefs,config,at).targets.length,0);
 }
 assert.ok(B.isUpcoming({...timed,time:'10:00'},Date.parse('2026-12-31T09:49:00+03:00')));
});
test('selected widget event and no date',()=>{assert.equal(B.projection([event()],prefs,{...config,widgetEvent:'none'},now).target,null);assert.equal(B.projection([event()],prefs,{...config,widgetEvent:id},now).target,Date.parse('2026-12-31T10:00:00+03:00'))});
test('snapshot repeat revision, mutation increases, ack tied to client/revision',()=>{const d=B.projection([event()],prefs,config,now),first=B.createSnapshot(config,d,now);assert.equal(B.createSnapshot({...config,last:first},d,now+1).payload.rev,first.payload.rev);const next=B.createSnapshot({...config,last:first},{...d,target:null},now+1);assert.ok(next.payload.rev>first.payload.rev);const ack={v:2,status:'ok',client,rev:next.payload.rev,pending:2};assert.equal(B.validateAck(JSON.stringify(ack),next).pending,2);assert.throws(()=>B.validateAck(JSON.stringify(ack),first));assert.throws(()=>B.validateAck(JSON.stringify({...ack,client:'wrong'}),next))});
test('too many reminders fail rather than truncating',()=>{assert.throws(()=>B.projection(Array.from({length:9},(_,i)=>event({id:id.slice(0,-1)+i,reminders:[0,10,60,1440,10080],date:'2027-02-10'})),prefs,config,now))});
const raw=fs.readFileSync(new URL('../dist/Milad-Scriptable.js',import.meta.url),'utf8').replace('try{await main()}finally{Script.complete()}','globalThis.__test={validate,reconcile,widget,civilDays};');
class MockWidget{constructor(){this.lines=[]}setPadding(){}addText(s){this.lines.push(s);return{rightAlignText(){}}}addSpacer(){}}
const ctx={FileManager:{local:()=>({joinPath:()=>'',documentsDirectory:()=>''})},ListWidget:MockWidget,Font:{boldSystemFont:n=>n},Color:class{constructor(c){this.color=c}},config:{widgetFamily:'small'},Intl,Date,Map,Set,JSON,Number,Math,Error};vm.createContext(ctx);vm.runInContext(raw,ctx);
const A=ctx.__test;
function payload(data,rev=now,clientId=client){return {v:2,client:clientId,rev,...data}}
const data=B.projection([event()],prefs,config,now);
function mock(){const pending=new Map([['other-script',{identifier:'other-script'}]]);let saved=null,scheduled=0,removed=0;return{pending:async()=>[...pending.values()],remove:async ids=>{removed+=ids.length;ids.forEach(id=>pending.delete(id))},schedule:async(id,r)=>{scheduled++;pending.set(id,{identifier:id,nextTriggerDate:new Date(r.at),userInfo:{at:r.at,route:2}})},save:async raw=>{saved=JSON.parse(raw)},get saved(){return saved},get scheduled(){return scheduled},get removed(){return removed},map:pending}}
test('actual standalone validator rejects extra private fields and duplicate IDs',()=>{assert.throws(()=>A.validate(JSON.stringify({...payload(data),title:'secret'})));assert.throws(()=>A.validate(JSON.stringify(payload({...data,reminders:[data.reminders[0],data.reminders[0]]}))));assert.equal(A.validate(JSON.stringify(payload(data))).reminders.length,2)});
test('actual adapter schedules, resends idempotently, edits, cancels; unrelated remains',async()=>{const m=mock(),p=payload(data);let a=await A.reconcile(p,null,m,now);assert.equal(a.pending,2);assert.equal(m.scheduled,2);await A.reconcile(p,m.saved,m,now);assert.equal(m.scheduled,2);
const changed=payload(B.projection([event({time:'11:00',reminders:[0]})],prefs,config,now),now+1);a=await A.reconcile(changed,m.saved,m,now);assert.equal(a.pending,1);assert.equal(m.scheduled,3);assert.equal(m.removed,1);
const deleted=payload(B.projection([],prefs,config,now),now+2);a=await A.reconcile(deleted,m.saved,m,now);assert.equal(a.pending,0);assert.ok(m.map.has('other-script'));assert.equal(m.map.size,1);
await assert.rejects(A.reconcile(p,m.saved,m,now),/STALE_REVISION/)});
test('adapter fails confirmation if schedule not actually stored',async()=>{const m=mock();m.schedule=async()=>{};await assert.rejects(A.reconcile(payload(data),null,m,now),/PENDING_VERIFICATION_FAILED/);assert.equal(m.saved,null)});
test('widget handles configured display and all three themes',()=>{for(const theme of ['gold','indigo','emerald'])for(const mode of ['both','hijri','gregorian','countdown'])assert.ok(A.widget(payload({...data,mode,theme}),false).lines.length>=3)});

test('automatic snapshot only after setup and projected change',()=>{const first=B.createSnapshot(config,data,now);const paired={...config,last:first};assert.equal(B.autoSnapshot([event({title:'new'})],prefs,paired,now),null);assert.equal(B.autoSnapshot([event()],prefs,config,now),null);assert.equal(B.autoSnapshot([],prefs,{...paired,autoSync:false},now),null);assert.equal(B.autoSnapshot([],prefs,paired,now).payload.reminders.length,0)});
test('legacy pending notification routing is refreshed',async()=>{const m=mock(),p=payload(data);await A.reconcile(p,null,m,now);for(const n of m.map.values())if(n.userInfo)delete n.userInfo.route;await A.reconcile(p,m.saved,m,now);assert.equal(m.scheduled,4)});

test('untimed date remains visible until Riyadh midnight without moving 09:00 reminder',()=>{
 const untimed=event({date:'2026-12-30',time:'',reminders:[0]});
 const evening=Date.parse('2026-12-30T21:30:00+03:00');
 const before=Date.parse('2026-12-30T08:00:00+03:00');
 const snapshot=B.projection([untimed,event()],prefs,config,evening);
 assert.equal(B.projection([untimed],prefs,config,before).reminders[0].at,now);
 assert.equal(snapshot.targets[0].expiresAt,Date.parse('2026-12-31T00:00:00+03:00'));
 assert.equal(snapshot.reminders.some(reminder=>reminder.at<=evening),false);
 const data=A.validate(JSON.stringify(payload(snapshot)));
 assert.match(A.widget(data,false,evening).lines.join(' '),/الموعد اليوم/);
 assert.match(A.widget(data,false,snapshot.targets[0].expiresAt).lines.join(' '),/الموعد اليوم/);
 assert.match(A.widget(data,false,snapshot.targets[1].expiresAt).lines.join(' '),/لا موعد قادم/);
});
test('existing v1 widget files remain readable and v2 bounds are enforced',()=>{
 const old=payload(data);old.v=1;delete old.targets;
 assert.equal(A.validate(JSON.stringify(old)).v,1);
 assert.throws(()=>A.validate(JSON.stringify(payload({...data,targets:[{at:data.target,expiresAt:data.target-1}]}))),/INVALID_TARGET/);
 assert.throws(()=>A.validate(JSON.stringify(payload({...data,targets:Array(17).fill(data.targets[0])}))),/INVALID_TARGETS/);
 assert.equal(B.createSnapshot({...config,last:{signature:JSON.stringify(data),payload:old}},data,now).payload.v,2);
});

test('default sync uses wire v1 understood by old Scriptable and can opt into v2',()=>{
 const legacyBridge={...B.DEFAULT_BRIDGE,client};
 const legacy=B.createSnapshot(legacyBridge,data,now);
 assert.deepEqual(Object.keys(legacy.payload).sort(),['client','mode','reminders','rev','target','theme','v']);
 assert.equal(legacy.payload.v,1);
 assert.equal(A.validate(JSON.stringify(legacy.payload)).reminders.length,2);
 const upgraded=B.createSnapshot({...legacyBridge,protocol:2,last:legacy},data,now);
 assert.equal(upgraded.payload.v,2);
 assert.equal(upgraded.payload.rev,legacy.payload.rev+1);
 const recovered=B.createSnapshot({...legacyBridge,last:upgraded},data,now);
 assert.equal(recovered.payload.v,1);
 assert.equal(recovered.payload.rev,upgraded.payload.rev+1);
 assert.equal(B.matchesSnapshot({...legacyBridge,last:recovered},data),true);
});
