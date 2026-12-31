export const RELAY_ENDPOINT='/milad-sync.php';
export const validRelayKey=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);

export async function publishSnapshot(payload,key,request=fetch){
 const response=await request(RELAY_ENDPOINT,{
  method:'PUT',
  headers:{'Content-Type':'application/json','X-Milad-Key':key},
  cache:'no-store',
  redirect:'error',
  signal:AbortSignal.timeout(10000),
  body:JSON.stringify(payload)
 });
 const result=await response.json();
 if(response.status===409&&result.error==='OTHER_INSTALLATION')throw Error('القائمة مرتبطة بتثبيت آخر من ميلاد.');
 if(response.status===401)throw Error('مفتاح إرسال المواعيد غير صحيح.');
 if(!response.ok||result.rev!==payload.rev){
  const error=new Error('لم يؤكد الخادم استلام قائمة المواعيد.');
  if(response.status===409&&result.error==='STALE'&&Number.isSafeInteger(result.rev))error.serverRevision=result.rev;
  throw error;
 }
 return result.rev;
}
