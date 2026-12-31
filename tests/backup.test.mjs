import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeBackup,parseBackup} from '../dist/backup.mjs';
import {DEFAULT_BRIDGE} from '../dist/bridge.mjs';
const origin='https://milad.example';
const id='12345678-1234-1234-1234-123456789abc';
const profile={id,name:'ملفي'};
const data={
 profile,bridge:{...DEFAULT_BRIDGE,client:id},
 preferences:{theme:'gold',appearance:'light',primary:'hijri',numbering:'arab',firstDay:0},
 events:[{id:'12345678-1234-1234-1234-123456789def',title:'موعد',notes:'خاص',time:'',date:'2026-12-31',category:'شخصي',reminders:[0],archived:false,createdAt:1,updatedAt:2}],
 relay:{key:'a'.repeat(64),readKey:'b'.repeat(64),includeTitles:true}
};
const file=makeBackup(data,origin);
test('restore preserves identity, private data and keys and creates a new writer',()=>{
 const restored=parseBackup(JSON.stringify(file),origin);
 assert.equal(restored.bridge.client,id);
 assert.deepEqual(restored.events,data.events);
 assert.equal(restored.relay.key,data.relay.key);
 assert.equal(restored.relay.readKey,data.relay.readKey);
 assert.equal(restored.relay.writer.previous,'initial');
 assert.notEqual(restored.relay.writer.id,parseBackup(JSON.stringify(file),origin).relay.writer.id);
 assert.equal(restored.relay.sent,null);
});
test('backup refuses incomplete links, cross-origin credentials and duplicate events',()=>{
 assert.throws(()=>makeBackup({...data,relay:{key:data.relay.key}},origin));
 assert.throws(()=>parseBackup(JSON.stringify(file),'https://other.example'));
 assert.throws(()=>parseBackup(JSON.stringify({...file,events:[...data.events,...data.events]}),origin));
 assert.throws(()=>parseBackup(JSON.stringify({...file,connection:{...file.connection,read:'invalid'}}),origin));
 assert.equal(parseBackup(JSON.stringify({...file,connection:null}),origin).relay,null);
});
