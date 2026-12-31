const DB='MiladCorePreviewDB', VERSION=1;
let promise;
export function db(){return promise??=new Promise((res,rej)=>{const r=indexedDB.open(DB,VERSION);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('events'))d.createObjectStore('events',{keyPath:'id'});if(!d.objectStoreNames.contains('settings'))d.createObjectStore('settings')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('أغلق النسخة الأخرى من التطبيق.'))})}
async function execute(store,mode,fn){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(store,mode),r=fn(tx.objectStore(store));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error||r.error);tx.onabort=()=>reject(tx.error||Error('تعذر إتمام العملية.'))})}
export const listEvents=()=>execute('events','readonly',s=>s.getAll());
export const saveEvent=e=>execute('events','readwrite',s=>s.put(e));
export const deleteEvent=id=>execute('events','readwrite',s=>s.delete(id));
export const getSettings=()=>execute('settings','readonly',s=>s.get('preferences'));
export const saveSettings=p=>execute('settings','readwrite',s=>s.put(p,'preferences'));
export const getBridge=()=>execute('settings','readonly',s=>s.get('bridge'));
export const saveBridge=p=>execute('settings','readwrite',s=>s.put(p,'bridge'));

export const getRelay=()=>execute('settings','readonly',s=>s.get('relay'));
export const saveRelay=value=>execute('settings','readwrite',s=>s.put(value,'relay'));
