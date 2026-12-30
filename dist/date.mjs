export const DAY=86400000;
export const HIJRI_MONTHS=['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
export const GREG_MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const gfmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit',calendar:'gregory'});
const hfmt=new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura',{timeZone:'UTC',year:'numeric',month:'numeric',day:'numeric'});
function parts(fmt,d){const a=fmt.formatToParts(d);const n=k=>Number(a.find(x=>x.type===k)?.value);return {year:n('year'),month:n('month'),day:n('day')}}
export function iso(y,m,d){const z=new Date(Date.UTC(y,m-1,d));if(z.getUTCFullYear()!==y||z.getUTCMonth()+1!==m||z.getUTCDate()!==d||y<1900||y>2100)throw Error('التاريخ غير صالح أو خارج نطاق المعاينة (1900–2100).');return z.toISOString().slice(0,10)}
export function parse(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))throw Error('اختر تاريخًا صالحًا.');const [y,m,d]=s.split('-').map(Number);iso(y,m,d);return new Date(Date.UTC(y,m-1,d))}
export function today(now=new Date()){const {year,month,day}=parts(gfmt,now);return iso(year,month,day)}
export function hijri(s){return parts(hfmt,parse(s))}
export function hijriToGregorian(y,m,d){if(!Number.isInteger(y)||!Number.isInteger(m)||!Number.isInteger(d)||y<1356||y>1500||m<1||m>12||d<1||d>30)throw Error('تحقق من التاريخ الهجري (1356–1500 هـ، نطاق تجريبي).');const key=x=>x.year*10000+x.month*100+x.day;const target=y*10000+m*100+d;let lo=Date.UTC(1937,0,1)/DAY,hi=Date.UTC(2078,11,31)/DAY;while(lo<=hi){const mid=Math.floor((lo+hi)/2),v=key(parts(hfmt,new Date(mid*DAY)));if(v===target)return new Date(mid*DAY).toISOString().slice(0,10);if(v<target)lo=mid+1;else hi=mid-1;}throw Error('اليوم غير موجود في هذا الشهر الهجري حسب محرك الجهاز.')}
export function diff(a,b){return Math.round((parse(b)-parse(a))/DAY)}
export function addDays(s,n){if(!Number.isInteger(n)||Math.abs(n)>73000)throw Error('أدخل عدد أيام صحيحًا.');const d=new Date(+parse(s)+n*DAY);return iso(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate())}
export function addMonths(s,n){if(!Number.isInteger(n)||Math.abs(n)>2400)throw Error('أدخل عدد أشهر صحيحًا.');const d=parse(s),a=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,1)),last=new Date(Date.UTC(a.getUTCFullYear(),a.getUTCMonth()+1,0)).getUTCDate();return iso(a.getUTCFullYear(),a.getUTCMonth()+1,Math.min(d.getUTCDate(),last))}
export function age(a,b){if(diff(a,b)<0)throw Error('التاريخ الثاني يجب أن يكون بعد الأول.');const x=parse(a),y=parse(b);let months=(y.getUTCFullYear()-x.getUTCFullYear())*12+y.getUTCMonth()-x.getUTCMonth();if(diff(addMonths(a,months),b)<0)months--;return {years:Math.floor(months/12),months:months%12,days:diff(addMonths(a,months),b)}}
export function formatDate(s,arabic=true,calendar='gregory',opts={day:'numeric',month:'long',year:'numeric'}){return new Intl.DateTimeFormat(arabic?'ar-SA-u-nu-arab':'ar-SA-u-nu-latn',{...opts,calendar,timeZone:'UTC'}).format(parse(s))}
export function calendarCells(year,month,firstDay=0){const first=iso(year,month,1),n=new Date(Date.UTC(year,month,0)).getUTCDate(),offset=(parse(first).getUTCDay()-firstDay+7)%7,count=Math.ceil((offset+n)/7)*7;return Array.from({length:count},(_,i)=>{let date;try{date=addDays(first,i-offset)}catch{return {date:null,inMonth:false,day:null,hijri:null}}return {date,inMonth:i>=offset&&i<offset+n,day:parse(date).getUTCDate(),hijri:hijri(date).day}})}
export function countWorkdays(a,b,weekend=[5,6]){const n=diff(a,b);if(n<0||n>36600)throw Error('اختر فترة صحيحة لا تتجاوز مئة سنة.');let count=0;for(let i=0;i<n;i++)if(!weekend.includes(parse(addDays(a,i)).getUTCDay()))count++;return count}
export function addHijriMonths(s,n){
 if(!Number.isInteger(n)||Math.abs(n)>2400)throw Error('أدخل مدة أشهر صحيحة.');
 const h=hijri(s),index=h.year*12+h.month-1+n,y=Math.floor(index/12),m=((index%12)+12)%12+1;
 if(y<1356||y>1500)throw Error('النتيجة خارج نطاق الهجري التجريبي.');
 for(let d=h.day;d>=1;d--){try{return hijriToGregorian(y,m,d)}catch(e){if(d===1)throw e}}
 throw Error('تعذر حساب التاريخ الهجري.');
}
export function hijriAge(a,b){
 if(diff(a,b)<0)throw Error('التاريخ الثاني يجب أن يكون بعد الأول.');
 const x=hijri(a),y=hijri(b);
 if(x.year<1356||y.year>1500)throw Error('خارج نطاق الهجري التجريبي.');
 let months=(y.year-x.year)*12+y.month-x.month;
 if(diff(addHijriMonths(a,months),b)<0)months--;
 return {years:Math.floor(months/12),months:months%12,days:diff(addHijriMonths(a,months),b)}
}
