import {unlock,validAmount} from './crypto.mjs';
const $=id=>document.getElementById(id);
const dateText=s=>s.split('-').reverse().join('/');
let packet=location.hash.slice(1),person='',hasInk=false,last=null;
if(packet)history.replaceState(null,'',location.pathname);else{$('opening').hidden=true;$('error').textContent='יש לפתוח את הקישור האישי שנשלח אליך.';}
$('opening').onsubmit=async e=>{e.preventDefault();try{
 const f=await unlock(packet,$('code').value);
 if(f.kind!=='dated-bed-memo'||!/^05\d{8}$/.test(f.contact)||!validAmount(f.amount)||![f.issue,f.paid].every(s=>/^\d{4}-\d\d-\d\d$/.test(s))||typeof f.forName!=='string'||!f.forName.trim())throw Error();
 const phone=f.contact.slice(0,3)+'-'+f.contact.slice(3);
 const rows=[['מעביר התשלום',f.payer],['ת״ז המעביר',f.payerId],['מקבל התשלום',f.receiver],['טלפון מקבל התשלום',phone],['הסכום שהתקבל',f.amount+' ₪'],['אמצעי תשלום','ביט'],['מועד קבלת התשלום',dateText(f.paid)]];
 for(const [label,value] of rows){const cell=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd'),b=document.createElement('bdi');dt.textContent=label;b.textContent=value;dd.append(b);cell.append(dt,dd);$('facts').append(cell);}
 $('issued').textContent=dateText(f.issue);$('declaration').textContent=`אני, ${f.receiver}, מאשר כי ביום ${dateText(f.paid)} קיבלתי מ${f.payer} ${f.amount} ש״ח בביט, כהשתתפותו בעלות המיטה הזוגית שנרכשה עבור ${f.forName}.`;person=f.receiver;packet='';$('code').value='';$('gate').hidden=true;$('sheet').hidden=false;
 }catch{$('error').textContent='לא ניתן לפתוח את המסמך. בדוק את הקישור ואת קוד הפתיחה.';}};
const pad=$('ink'),c=pad.getContext('2d');c.lineWidth=3;c.lineCap='round';c.lineJoin='round';
function coords(e){const r=pad.getBoundingClientRect();return [(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height];}
pad.onpointerdown=e=>{if(!person||!e.isPrimary)return;e.preventDefault();pad.setPointerCapture(e.pointerId);last=coords(e);};
pad.onpointermove=e=>{if(!last||!e.isPrimary)return;const p=coords(e);if(Math.hypot(p[0]-last[0],p[1]-last[1])<2)return;c.beginPath();c.moveTo(...last);c.lineTo(...p);c.stroke();last=p;hasInk=true;};
pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=()=>{last=null;};
$('clear').onclick=()=>{c.clearRect(0,0,pad.width,pad.height);last=null;hasInk=false;};
$('signing').onsubmit=e=>{e.preventDefault();if(!person||!hasInk||!$('agree').checked){$('signError').textContent='יש לאשר את הפרטים ולחתום לפני הכנת העותק.';return;}const now=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date());$('signedBy').textContent=person;$('signedAt').textContent='תאריך החתימה: '+now;$('signature').src=pad.toDataURL('image/png');$('signing').hidden=true;$('signed').hidden=false;};
$('save').onclick=()=>window.print();
