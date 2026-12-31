// Verified source snapshot; ordinary recurrence is not a confirmed payment announcement.
export const CHECKED='2026-12-31';
const moe='https://www.moe.gov.sa/ar/education/academic-calendar';
const national='https://tvtc.gov.sa/ar/Training-Units/Boys-Colleges/RTC/Pages/founding_day2026.aspx';
const salary='https://www.mof.gov.sa/documents/328541/589906/'+encodeURIComponent('تعليمات تنفيذ الميزانية العامة للدولة للعام 2026م')+'.pdf?download=true#page=83';
export const groups=[
 {id:'salary',icon:'wallet',title:'رواتب موظفي الدولة',source:'وزارة المالية',url:salary,day:27,adjust:true,note:'التاريخ تقديري وفق النمط المنشور في جدول وزارة المالية، وقد يتغير بقرار رسمي.'},
 {id:'pension',icon:'wallet',title:'معاشات التقاعد',source:'واس — التأمينات الاجتماعية',url:'https://spa.gov.sa/N2080312',day:1,overrides:{'2027-01':{date:'2026-12-31',source:'التأمينات الاجتماعية — الأسئلة الشائعة',url:'https://www.gosi.gov.sa/ar/ContactUs/Faq/BySubject/FAQ100'}},note:'الموعد المعلن مقدم عند توفره. بقية التواريخ تقديرية حسب الموعد الدوري.'},
 {id:'social',icon:'wallet',title:'الضمان الاجتماعي',source:'وزارة الموارد البشرية',url:'https://www.hrsd.gov.sa/media-center/news/'+encodeURIComponent('معايير وخطوات-للأهلية'),day:1,note:'موعد الصرف الدوري، وليس تأكيد الإيداع.'},
 {id:'citizen',icon:'wallet',title:'حساب المواطن',source:'عاجل — نقلًا عن حساب خدمة المستفيدين',url:'https://ajel.sa/thehour/7mp6y5igz3',day:10,adjust:true,note:'اليوم العاشر عادة؛ يتقدم أو يتأخر عند عطلة نهاية الأسبوع. مصدر ناقل عن البرنامج؛ الموعد تقديري لا إعلان صرف.'},
 {id:'school',icon:'book',title:'التقويم الدراسي',source:'وزارة التعليم',url:moe,note:'التقويم العام المنشور؛ تحقق من أي استثناء محلي أو تحديث.',dates:[
 ['2027-01-08','إجازة منتصف العام الدراسي'],['2027-02-19','إجازة يوم التأسيس الدراسية'],['2027-02-26','إجازة عيد الفطر الدراسية'],['2027-05-07','إجازة عيد الأضحى الدراسية'],['2027-06-24','نهاية دوام العام الدراسي'],['2027-08-10','عودة الهيئة الإدارية والمشرفين'],['2027-08-15','عودة المعلمين'],['2027-08-22','بداية العام الدراسي']]},
 {id:'national',icon:'flag',title:'المناسبات الوطنية',source:'المؤسسة العامة للتدريب التقني والمهني',url:national,note:'تاريخ المناسبة وليس بالضرورة يوم الإجازة الفعلية.',annual:[['02-22','يوم التأسيس'],['09-23','اليوم الوطني']]},
 {id:'religious',icon:'moon',title:'المناسبات الدينية',source:'وزارة التعليم — إجازات دراسية فقط',url:moe,note:'تاريخ العيد الفعلي ينتظر الإعلان الشرعي؛ إجازات المدارس معروضة في التقويم الدراسي.'}
];
const iso=d=>d.toISOString().slice(0,10);
export function groupDates(g,from,months=12){
 const [y,m]=from.split('-').map(Number);
 let dates=[];
 if(g.day){
  for(let i=0;i<=months;i++){
   const d=new Date(Date.UTC(y,m-1+i,g.day));
   const announced=g.overrides?.[iso(d).slice(0,7)];
   if(announced){
    dates.push([announced.date,g.title,'منشور',announced]);
    continue;
   }
   if(g.adjust){
    if(d.getUTCDay()===5)d.setUTCDate(d.getUTCDate()-1);
    else if(d.getUTCDay()===6)d.setUTCDate(d.getUTCDate()+1);
   }
   dates.push([iso(d),g.title,'دوري تقديري']);
  }
 }
 if(g.dates)dates.push(...g.dates.map(([d,t])=>[d,t,'منشور']));
 if(g.annual)for(let yy=y;yy<=y+1;yy++)dates.push(...g.annual.map(([d,t])=>[yy+'-'+d,t,'مناسبة ثابتة']));
 return dates.filter(([d])=>d>=from).sort((a,b)=>a[0].localeCompare(b[0]));
}
