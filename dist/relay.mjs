export const RELAY_ENDPOINT='/milad-sync.php';
export const validRelayKey=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);

export async function publishSnapshot(payload,key,request=fetch,writer=null){
 const headers={'Content-Type':'application/json','X-Milad-Key':key};
 if(writer?.id)headers['X-Milad-Writer']=writer.id;
 if(writer?.previous)headers['X-Milad-Transfer']=writer.previous;
 const response=await request(RELAY_ENDPOINT,{
  method:'PUT',
  headers,
  cache:'no-store',
  redirect:'error',
  signal:AbortSignal.timeout(10000),
  body:JSON.stringify(payload)
 });
 const result=await response.json();
 const permanent=response.status===401?'مفتاح إرسال المواعيد غير صحيح.':
  response.status===409&&result.error==='WRITER_CHANGED'?'انتقل إرسال المواعيد إلى جهاز آخر.':
  response.status===409&&result.error==='OTHER_INSTALLATION'?'القائمة مرتبطة بتثبيت آخر من ميلاد.':null;
 if(permanent)throw Object.assign(Error(permanent),{permanent:true});
 if(!response.ok||result.rev!==payload.rev){
  const error=new Error('لم يؤكد الخادم استلام قائمة المواعيد.');
  if(response.status===409&&result.error==='STALE'&&Number.isSafeInteger(result.rev))error.serverRevision=result.rev;
  throw error;
 }
 return result.rev;
}
