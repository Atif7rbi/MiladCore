const VERSION='0.5.2';
const CACHE='milad-foundation-'+VERSION;
const SHELL=['/','/index.html','/style.css','/app.mjs','/date.mjs','/db.mjs','/bridge.mjs','/backup.mjs','/update.mjs','/relay.mjs','/saudi.mjs','/Milad-Scriptable.js','/Milad-Scriptable.js?release='+VERSION,'/manifest.webmanifest','/icon-192.png','/icon-512.png','/apple-touch-icon.png','/icon-maskable.png'];

async function install(){
 const manifest=await fetch('/release.json',{cache:'no-store',redirect:'error'});
 if(!manifest.ok)throw Error('Missing release');
 const release=await manifest.json();
 if(release.version!==VERSION)throw Error('Version mismatch');
 const cache=await caches.open(CACHE);
 try{
  for(const file of SHELL){
   const response=await fetch(file,{cache:'reload',redirect:'error'});
   if(!response.ok)throw Error('Missing file');
   // Git checkouts may use CRLF on Windows and LF on the host.
   const content=file.endsWith('.png')?await response.clone().arrayBuffer():
    new TextEncoder().encode((await response.clone().text()).replaceAll('\r\n','\n'));
   const digest=await crypto.subtle.digest('SHA-256',content);
   const hex=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
   if(hex!==release.files[file==='/'?'index.html':file.split('?')[0].slice(1)])throw Error('File mismatch');
   await cache.put(file,response);
  }
  // The 0.5.1 client has no update button. Later clients activate only on request.
  if((await caches.keys()).includes('milad-foundation-20261231-v9'))await self.skipWaiting();
 }catch(error){
  await caches.delete(CACHE);
  throw error;
 }
}
self.addEventListener('install',event=>event.waitUntil(install()));
self.addEventListener('message',event=>{
 if(event.data?.type==='VERSION')event.ports[0]?.postMessage(VERSION);
 if(event.data?.type==='ACTIVATE'&&event.data.version===VERSION)event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 for(const key of await caches.keys()){
  if(key.startsWith('milad-foundation-')&&key!==CACHE)await caches.delete(key);
 }
})()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
 const file=url.pathname+url.search;
 if(event.request.mode==='navigate'){
  event.respondWith(caches.open(CACHE).then(cache=>cache.match('/index.html')).then(page=>page||fetch(event.request)));
 }else if(SHELL.includes(file)){
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(file)).then(asset=>asset||fetch(event.request)));
 }
});
