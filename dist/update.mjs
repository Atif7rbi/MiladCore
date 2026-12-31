export const VERSION='0.5.2';
const newer=version=>{
 if(typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version))return false;
 const current=VERSION.split('.').map(Number);
 const next=version.split('.').map(Number);
 const index=next.findIndex((part,i)=>part!==current[i]);
 return index>=0&&next[index]>current[index];
};

export async function checkRelease(){
 const response=await fetch('/release.json',{cache:'no-store',redirect:'error'});
 if(!response.ok)return null;
 const release=await response.json();
 if(!newer(release.version))return null;
 return {version:release.version,changes:typeof release.changes==='string'?release.changes:''};
}

function readyWorker(registration){
 if(registration.waiting)return Promise.resolve(registration.waiting);
 const worker=registration.installing;
 if(!worker)throw Error('تعذر تنزيل التحديث.');
 return new Promise((resolve,reject)=>{
  function changed(){
   if(worker.state==='installed'||worker.state==='activated')resolve(worker);
   if(worker.state==='redundant')reject(Error('تعذر التحقق من ملفات التحديث.'));
  }
  worker.addEventListener('statechange',changed);
  changed();
 });
}

async function workerVersion(worker){
 const channel=new MessageChannel();
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('تعذر التحقق من الإصدار.')),5000);
  channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();resolve(event.data)};
  worker.postMessage({type:'VERSION'},[channel.port2]);
 });
}

export async function applyRelease(registration,version,beforeReload){
 if(!registration.waiting&&!registration.installing)await registration.update();
 const worker=await readyWorker(registration);
 if(await workerVersion(worker)!==version)throw Error('تغير الإصدار المتاح. تحقق من التحديث مجددًا.');
 await beforeReload();
 if(worker.state==='activated')return;
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('تعذر تفعيل التحديث.')),15000);
  const changed=()=>{
   if(worker.state==='activated'||worker.state==='redundant'){
    clearTimeout(timer);
    worker.removeEventListener('statechange',changed);
    if(worker.state==='activated')resolve();
    else reject(Error('تعذر تفعيل التحديث.'));
   }
  };
  worker.addEventListener('statechange',changed);
  worker.postMessage({type:'ACTIVATE',version});
  changed();
 });
}
