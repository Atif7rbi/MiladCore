import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const php=spawnSync('php',['-v'],{stdio:'ignore'}).status===0;
const dist=fileURLToPath(new URL('../dist/',import.meta.url));

test('PHP relay authenticates both paths, stores edits and deletions, and rejects stale revisions',{skip:!php},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'milad-php-'));
 const read='a'.repeat(64),write='b'.repeat(64);
 await writeFile(join(dir,'config.php'),"<?php return ['read'=>'"+read+"','write'=>'"+write+"'];");
 const socket=createServer();
 socket.listen(0,'127.0.0.1');
 await once(socket,'listening');
 const {port}=socket.address();
 await new Promise(resolve=>socket.close(resolve));
 const process=spawn('php',['-S','127.0.0.1:'+port,'-t',dist],{
  env:{...globalThis.process.env,MILAD_PRIVATE_DIR:dir},stdio:'ignore'
 });
 t.after(async()=>{
  if(process.exitCode===null&&process.signalCode===null){const exit=once(process,'exit');process.kill();await exit;}
  await rm(dir,{recursive:true,force:true});
 });
 const endpoint='http://127.0.0.1:'+port+'/milad-sync.php';
 let unauthorized;
 for(let attempt=0;attempt<25&&!unauthorized;attempt++){
  try{unauthorized=await fetch(endpoint);}
  catch{await new Promise(resolve=>setTimeout(resolve,40));}
 }
 assert.equal(unauthorized?.status,401);
 const access=key=>({'X-Milad-Key':key});
 const get=key=>fetch(endpoint,{headers:access(key)});
 const put=(payload,key=write,device={})=>fetch(endpoint,{
  method:'PUT',headers:{...access(key),'Content-Type':'application/json',...device},body:JSON.stringify(payload)
 });
 const date=Date.parse('2026-12-31T18:00:00+03:00');
 const client='12345678-1234-1234-1234-123456789def';
 const id='12345678-1234-1234-1234-123456789abc-0';
 const initial={v:2,client,rev:date-60000,mode:'both',theme:'gold',target:null,targets:[],reminders:[{id,at:date}]};
 const edited={...initial,rev:initial.rev+1,reminders:[{id,at:date+60000}]};
 const deleted={...edited,rev:edited.rev+1,reminders:[]};
 assert.equal((await get(read)).status,404);
 assert.equal((await get(write)).status,401);
 assert.equal((await put(initial,read)).status,401);
 assert.equal((await put({...initial,title:'do not transfer'})).status,400);
 assert.equal((await put({...initial,reminders:[{id,at:date,title:'مراجعة',notes:'private'}]})).status,400);
 assert.equal((await put({...initial,reminders:[{id,at:date,title:'x'.repeat(101)}]})).status,400);
 assert.equal((await put(initial)).status,200);
 assert.deepEqual(await (await get(read)).json(),initial);
 assert.equal((await put(edited)).status,200);
 assert.equal((await put(initial)).status,409);
 assert.deepEqual(await (await get(read)).json(),edited);
 assert.equal((await put(deleted)).status,200);
 assert.equal((await put(deleted)).status,200);
 assert.deepEqual(await (await get(read)).json(),deleted);
 const named={...deleted,rev:deleted.rev+1,reminders:[{id,at:date,title:'مراجعة'}]};
 assert.equal((await put(named)).status,200);
 assert.deepEqual(await (await get(read)).json(),named);
 const writer={'X-Milad-Writer':'12345678-1234-1234-1234-123456789aaa'};
 const transfer={...writer,'X-Milad-Transfer':'initial'};
 const moved={...named,rev:named.rev+1};
 assert.equal((await put(moved,write,writer)).status,409);
 assert.equal((await put(moved,read,transfer)).status,401);
 assert.equal((await put(moved,write,transfer)).status,200);
 assert.equal((await put(moved,write,transfer)).status,200);
 assert.deepEqual(await (await get(read)).json(),moved);
 const next={...moved,rev:moved.rev+1};
 assert.equal((await (await put(next)).json()).error,'WRITER_CHANGED');
 assert.equal((await put(next,write,{...transfer,'X-Milad-Writer':'12345678-1234-1234-1234-123456789bbb'})).status,409);
 assert.equal((await put(next,write,writer)).status,200);
 assert.deepEqual(await (await get(read)).json(),next);
});
