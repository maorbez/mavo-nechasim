(function(){'use strict';
const ENDPOINT='https://forms.mavorealestate.com/public/branded-shares/';
function tokenFromHash(hash){return /^#[A-Za-z0-9_-]{32}$/.test(hash)?hash.slice(1):''}
function safeImages(values){if(!Array.isArray(values))return [];return values.filter(value=>{if(typeof value!=='string'||value.length>2000||/[\x00-\x20\\]/.test(value)||value.includes('%')||/\/\.\.?\//.test(value))return false;try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='forms.mavorealestate.com'&&!u.username&&!u.password&&!u.hash&&!u.search&&(!u.port||u.port==='443')&&/^\/public\/branded-shares\/[A-Za-z0-9_-]{32}\/media\/[a-f0-9]{64}$/.test(u.pathname)}catch{return false}}).slice(0,51)}
function leaseMs(data,elapsed){const duration=Date.parse(data.expires_at)-Date.parse(data.verified_at);return Number.isFinite(duration)?Math.max(0,Math.min(60000,duration)-Math.max(0,elapsed)):0}
function mediaNotice(row){
 if(row.media_status==='unavailable')return 'לא ניתן להציג כרגע את תמונות הנכס. אפשר לבקש אותן מהמשרד.';
 if(row.media_status!=='partial')return '';
 const count=row.unavailable_image_count;
 if(Number.isInteger(count)&&count>0&&count<=51)return count===1?'לא ניתן להציג כרגע תמונה נוספת אחת. אפשר לבקש אותה מהמשרד.':'לא ניתן להציג כרגע '+count+' תמונות נוספות. אפשר לבקש אותן מהמשרד.';
 return 'לא ניתן להציג כרגע חלק מהתמונות. אפשר לבקש אותן מהמשרד.';
}
const AMENITIES={parking:'חניה',elevator:'מעלית',balcony:'מרפסת',safe_room:'ממ״ד',shelter:'מקלט',air_conditioning:'מיזוג',storage:'מחסן',accessible:'נגישות',furnished:'ריהוט',renovation_project:'תמ״א 38'};
function propertyFacts(row){
 const facts=[];
 for(const [key,label] of Object.entries({property_type:'סוג נכס',rooms:'חדרים',size:'שטח בנוי',balcony_size:'שטח מרפסת',condition:'מצב הנכס'})){
  const value=row[key];if((typeof value==='number'&&Number.isFinite(value))||(typeof value==='string'&&value))facts.push([label,String(value)+(['size','balcony_size'].includes(key)?' מ״ר':'')]);
 }
 if(Number.isInteger(row.floor))facts.push(['קומה',(row.floor===0?'קרקע':String(row.floor))+(Number.isInteger(row.total_floors)?' מתוך '+row.total_floors:'')]);
 for(const [key,label] of Object.entries(AMENITIES))if(typeof row[key]==='boolean')facts.push([label,row[key]?'יש':'אין']);
 return facts;
}
const text=value=>typeof value==='string'&&value?value:'';
function propertyStats(row){
 const stats=[];
 if(typeof row.rooms==='number'&&Number.isFinite(row.rooms))stats.push([String(row.rooms),'חדרים']);
 if(typeof row.size==='number'&&Number.isFinite(row.size))stats.push([String(row.size),'מ״ר']);
 if(Number.isInteger(row.floor))stats.push([row.floor===0?'קרקע':String(row.floor),'קומה'+(Number.isInteger(row.total_floors)?' מתוך '+row.total_floors:'')]);
 return stats;
}
const propertyFeatures=row=>Object.keys(AMENITIES).filter(key=>row[key]===true).map(key=>[key,AMENITIES[key]]);
const propertyTitle=row=>[text(row.neighborhood),text(row.city)].filter(Boolean).join(', ');
const propertyKind=row=>[[text(row.property_type),row.deal_type==='rent'?'להשכרה':row.deal_type==='sale'?'למכירה':''].filter(Boolean).join(' '),text(row.condition)].filter(Boolean).join(' · ');
const propertyPrice=row=>typeof row.price==='number'&&Number.isFinite(row.price)?'₪'+row.price.toLocaleString('he-IL'):'';
// One line the office can match to a home: area, rooms, size and price.
const propertyLine=row=>[propertyTitle(row),...propertyStats(row).filter(([,label])=>!label.startsWith('קומה')).map(pair=>pair.join(' ')),propertyPrice(row)].filter(Boolean).join(' · ');
if(typeof module!=='undefined'&&module.exports)module.exports={tokenFromHash,safeImages,leaseMs,propertyFacts,propertyStats,propertyFeatures,propertyTitle,propertyKind,propertyPrice,propertyLine,mediaNotice};
if(typeof document==='undefined')return;
const $=s=>document.querySelector(s);let generation=0,controller=null,timer=null,expiryTimer=null,galleryPhotos=[],galleryIndex=0,detailController=null,detailSequence=0,currentDetailRow=null,collectionUntil=0,listed=[],place=null,watcher=null;
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function clear(){generation++;if(!$('#properties').hidden&&$('#properties').children.length)place=window.scrollY;watcher?.disconnect();watcher=null;$('#home-nav').hidden=true;$('#pick-bar').hidden=true;collectionUntil=0;currentDetailRow=null;detailSequence++;if(detailController)detailController.abort();detailController=null;if($('#property-details').open)$('#property-details').close();$('#detail-body').replaceChildren();if(controller)controller.abort();controller=null;clearTimeout(timer);clearTimeout(expiryTimer);$('#properties').replaceChildren();$('#properties').hidden=false;$('#collection-meta').hidden=true;galleryPhotos=[];$('#gallery-image').replaceChildren();if($('#gallery').open)$('#gallery').close()}
function status(title,copy,retry=false){$('#status-panel').hidden=false;$('#status-title').textContent=title;$('#status-copy').textContent=copy;$('#retry').hidden=!retry}
function photo(url,alt){const img=node('img');img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';img.alt=alt;img.loading='lazy';img.addEventListener('error',()=>{img.replaceWith(node('span','התמונה אינה זמינה כרגע'))},{once:true});MavoPhoto.setSource(img,url);return img}
function prefetch(url){MavoPhoto.prefetch(url)}
function showPhoto(){const host=$('#gallery-image');host.replaceChildren();if(!galleryPhotos.length){$('#image-position').textContent='';if($('#gallery').open)$('#gallery').close();return}const image=photo(galleryPhotos[galleryIndex],'תמונה '+(galleryIndex+1)+' של הדירה');image.loading='eager';host.append(image);$('#image-position').textContent=(galleryIndex+1)+' / '+galleryPhotos.length;$('#previous').hidden=$('#next').hidden=galleryPhotos.length<2;if(galleryPhotos.length>1){prefetch(galleryPhotos[(galleryIndex+1)%galleryPhotos.length]);prefetch(galleryPhotos[(galleryIndex-1+galleryPhotos.length)%galleryPhotos.length])}}
function step(dir){if(galleryPhotos.length){galleryIndex=(galleryIndex+dir+galleryPhotos.length)%galleryPhotos.length;showPhoto()}}
let galleryDone=null;
function openGallery(images,title,index=0,done=null){galleryDone=done;galleryPhotos=images;galleryIndex=index;$('#gallery-title').textContent=title;showPhoto();$('#gallery').showModal()}
function appendMediaNotice(host,row){const message=mediaNotice(row);if(!message)return;const notice=node('p',message,'media-notice');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');host.append(notice)}
const ICONS={
 parking:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM10 17V7h3a3 3 0 0 1 0 6h-3',
 elevator:'M6 2h12a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3ZM9 10l3-3 3 3m-6 4 3 3 3-3',
 balcony:'M3 13h18M5 13v8m14-8v8M3 21h18M9.7 13v8m4.6-8v8M7 13V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v8',
 safe_room:'M12 2 3.5 5.5V11c0 5 3.5 8.5 8.5 11 5-2.5 8.5-6 8.5-11V5.5L12 2ZM8.5 12l2.5 2.5 4.5-5',
 shelter:'M12 2 3.5 5.5V11c0 5 3.5 8.5 8.5 11 5-2.5 8.5-6 8.5-11V5.5L12 2ZM8.5 12l2.5 2.5 4.5-5',
 air_conditioning:'M4 4h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM7 8.5h10M8 15.5c0 2-2 2-2 4m6-4v4.5m4-4.5c0 2 2 2 2 4',
 storage:'m3 7.5 9-4.5 9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9',
 accessible:'M10.5 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM10.5 8.5V14H15l2.5 5H19M10.5 11H15M7.5 12a5 5 0 1 0 6.5 6.5',
 furnished:'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 18v2m12-2v2',
 renovation_project:'M4 21V9l8-6 8 6v12zM9 21v-6h6v6',
 heart:'M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 1 0-7.6 7.6L12 21l8.8-8.8a5.4 5.4 0 0 0 0-7.6Z',
 chat:'M3.5 20.5 5 16.2a8.5 8.5 0 1 1 3 2.9zM9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.8-2.2-1-1 1a6 6 0 0 1-2.5-2.5l1-1-1-2.2z',
 phone:'M6.5 3h3L11 8 9 9.5a12 12 0 0 0 5.5 5.5l1.5-2 5 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5a2 2 0 0 1 2-2Z',
 previous:'m9 6 6 6-6 6',next:'m15 6-6 6 6 6'
};
function icon(name){const host=node('span',undefined,'icon');host.setAttribute('aria-hidden','true');host.innerHTML='<svg viewBox="0 0 24 24"><path d="'+ICONS[name]+'"/></svg>';return host}
const officeChat=message=>'https://wa.me/972548026123?text='+encodeURIComponent(message);
function chatLink(label,message,cls){const link=node('a',undefined,cls);link.href=officeChat(message);link.target='_blank';link.rel='noopener noreferrer';link.append(icon('chat'),node('span',label));return link}
const visitMessage=row=>'שלום, אשמח לפרטים ולתיאום סיור בנכס '+propertyLine(row)+' מתוך האוסף: '+location.href;
const homeKey=row=>row.key||propertyLine(row);
// The photo each home was left on, so a renewed list or an opened home continues from it.
const shownPhoto=new Map();
// The photos of one home: swipe or arrows page through them in place, a tap opens the gallery there.
function photoCover(row,title,cls){
 const cover=node('div',undefined,cls),images=safeImages(row.images),key=homeKey(row);
 if(!images.length){cover.append(node('span',mediaNotice(row)?'תמונות אינן זמינות':'לא נמסרו תמונות','cover-empty'));return cover}
 let shown=Math.min(shownPhoto.get(key)||0,images.length-1);
 const open=node('button',undefined,'cover-photo'),alt=()=>shown?'תמונה '+(shown+1)+' של הדירה באזור '+title:'תמונת הדירה באזור '+title;
 open.type='button';open.setAttribute('aria-label',(images.length>1?'פתיחת '+images.length+' תמונות':'פתיחת התמונה')+' — '+title);
 open.append(photo(images[shown],alt()));open.onclick=()=>openGallery(images,title,shown,at=>{shown=at;paint(1)});cover.append(open);
 if(images.length===1)return cover;
 const count=node('span',(shown+1)+' / '+images.length,'photo-count');
 const paint=dir=>{shownPhoto.set(key,shown);const next=photo(images[shown],alt());next.loading='eager';open.replaceChildren(next);count.textContent=(shown+1)+' / '+images.length;prefetch(images[(shown+dir+images.length)%images.length])};
 const slide=MavoPhoto.swipe(open,dir=>{shown=(shown+dir+images.length)%images.length;paint(dir)});
 for(const [name,label,dir] of [['previous','התמונה הקודמת',-1],['next','התמונה הבאה',1]]){const arrow=node('button',undefined,'cover-arrow '+name);arrow.type='button';arrow.setAttribute('aria-label',label+' — '+title);arrow.append(icon(name));arrow.onclick=()=>slide(dir);cover.append(arrow)}
 cover.append(count);return cover;
}
function priceLine(row){const price=node('p',propertyPrice(row),'price');if(row.deal_type==='rent')price.append(node('small',' לחודש'));return price}
function statsBlock(row){const list=node('dl',undefined,'stats');for(const [value,label] of propertyStats(row)){const pair=node('div');pair.append(node('dt',label),node('dd',value));list.append(pair)}return list}
function featureList(row){const list=node('ul',undefined,'features');for(const [key,label] of propertyFeatures(row)){const item=node('li');item.append(icon(key),node('span',label));list.append(item)}return list}
function appendFacts(host,row){if(propertyStats(row).length)host.append(statsBlock(row));if(propertyFeatures(row).length)host.append(featureList(row))}
// Homes the visitor marked. They stay in this tab only; the visitor sends them from their own WhatsApp.
const picks=new Set();
function pickButton(row){
 const button=node('button',undefined,'pick'),key=homeKey(row);button.type='button';button.append(icon('heart'),node('span','מתאים לי'));
 button.setAttribute('aria-pressed',String(picks.has(key)));if(button.dataset)button.dataset.pick=key;
 button.onclick=()=>{if(!picks.delete(key))picks.add(key);showPicks()};return button;
}
function picksMessage(rows){
 const chosen=rows.map((row,index)=>[row,index]).filter(([row])=>picks.has(homeKey(row)));
 return 'שלום, '+(chosen.length===1?'זו הדירה שמתאימה לי':'אלה הדירות שמתאימות לי')+' מתוך האוסף:\n'+chosen.map(([row,index])=>'דירה '+(index+1)+': '+propertyLine(row)).join('\n')+'\nאשמח לפרטים ולתיאום סיור.\n'+location.href;
}
function renderDetail(row,loading){
 const host=$('#detail-body'),title=propertyTitle(row)||'פרטי הנכס',info=node('div',undefined,'detail-info');host.replaceChildren();$('#detail-title').textContent=title;
 if(safeImages(row.images).length)host.append(photoCover(row,title,'cover detail-cover'));
 const kind=propertyKind(row);if(kind)info.append(node('p',kind,'kind'));if(propertyPrice(row))info.append(priceLine(row));
 appendMediaNotice(info,row);appendFacts(info,row);
 // The lines above already say these; list only what is left, including what the home does not have.
 const rest=propertyFacts(row).filter(([label,value])=>!['סוג נכס','מצב הנכס','חדרים','שטח בנוי','קומה'].includes(label)&&value!=='יש');
 if(rest.length){const facts=node('dl',undefined,'detail-facts');for(const [label,value]of rest){const pair=node('div');pair.append(node('dt',label),node('dd',value));facts.append(pair)}info.append(node('h3','פרטים נוספים'),facts)}
 if(loading){const note=node('p','משלימים את פרטי הנכס מהמקור…','detail-loading');note.setAttribute('role','status');info.append(note)}
 info.append(node('p','המיקום כללי. הכתובת המדויקת ופרטים נוספים נמסרים דרך המשרד.','location-note'));
 const cta=node('div',undefined,'detail-contact'),phone=node('a',undefined,'call');phone.href='tel:0548026123';phone.append(icon('phone'),node('span','שיחה עם המשרד'));
 cta.append(chatLink('תיאום סיור בוואטסאפ',visitMessage(row),'visit'),pickButton(row),phone);info.append(cta);host.append(info);
}
async function openDetail(row,refresh=false){
 clearTimeout(timer);
 if(detailController)detailController.abort();const serial=++detailSequence,own=generation,abort=new AbortController();detailController=abort;
 if(controller)controller.abort();
 currentDetailRow=row;if(!refresh){place=window.scrollY;$('#properties').hidden=true;$('#collection-meta').hidden=true;$('#home-nav').hidden=true}if(!refresh){renderDetail(row,true);$('#property-details').showModal()}
 if(!/^[a-f0-9]{64}$/.test(row.key||'')){renderDetail(row,false);return}
 const timeout=setTimeout(()=>abort.abort(),15000),start=performance.now();
 try{const response=await fetch(ENDPOINT+tokenFromHash(location.hash)+'/property/'+row.key,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',signal:abort.signal});const data=await response.json();
  if(serial!==detailSequence||own!==generation||document.hidden||!$('#property-details').open)return;
  if(!response.ok||!data.property||data.property.key!==row.key||leaseMs(data,performance.now()-start)<=0)throw Error('unavailable');
  const same=refresh&&JSON.stringify(data.property)===JSON.stringify(row),scroll=$('#property-details').scrollTop;currentDetailRow=data.property;if(!same){renderDetail(data.property,false);$('#property-details').scrollTop=scroll}
  if(!same&&$('#gallery').open){galleryPhotos=safeImages(data.property.images);galleryIndex=Math.min(galleryIndex,Math.max(0,galleryPhotos.length-1));showPhoto()}
  clearTimeout(timer);timer=setTimeout(()=>{if(currentDetailRow&&$('#property-details').open)openDetail(currentDetailRow,true)},Math.min(45000,leaseMs(data,performance.now()-start)));
  clearTimeout(expiryTimer);expiryTimer=setTimeout(expire,leaseMs(data,performance.now()-start));
 }catch(error){if(serial===detailSequence&&own===generation){clear();status('לא ניתן לאמת את פרטי הנכס','הנכס אינו זמין כרגע או שהחיבור למקור נפסק. נסו לרענן את האוסף.',true)}}finally{clearTimeout(timeout)}
}
function render(data){
 if(!Array.isArray(data.listings)||data.listings.length>100)throw Error('invalid');const host=$('#properties'),nav=$('#home-nav'),total=data.listings.length;
 nav.replaceChildren();
 data.listings.forEach((row,index)=>{
  const card=node('article',undefined,'property-card'),title=propertyTitle(row)||'פרטי מיקום לא נמסרו',body=node('div',undefined,'property-body');
  const kind=[total>1?'דירה '+(index+1):'',propertyKind(row)].filter(Boolean).join(' · ');if(kind)body.append(node('p',kind,'kind'));
  body.append(node('h3',title));if(propertyPrice(row))body.append(priceLine(row));
  appendMediaNotice(body,row);appendFacts(body,row);
  const actions=node('div',undefined,'card-actions');actions.append(pickButton(row),chatLink('תיאום סיור',visitMessage(row),'visit'));
  const button=node('button','לכל פרטי הנכס','detail-button');button.type='button';button.setAttribute('aria-label','כל פרטי הנכס — '+title);button.onclick=()=>openDetail(row);body.append(actions,button);
  card.onclick=e=>{if(!e.target.closest('button,a'))openDetail(row)};card.append(photoCover(row,title,'cover'),body);host.append(card);
  const jump=node('button');jump.type='button';jump.setAttribute('aria-label','מעבר לדירה '+(index+1)+' — '+title);jump.append(node('b',String(index+1)),node('span',propertyPrice(row)||title));jump.onclick=()=>card.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});nav.append(jump);
 });
 $('#count').textContent=total===1?'דירה אחת':total+' דירות באוסף';$('#checked').textContent='לבירור זמינות הדירות פנו למשרד';$('#collection-meta').hidden=false;nav.hidden=total<2;$('#status-panel').hidden=total>0;if(!total)status('כרגע אין דירות להצגה באוסף','נשמח לבדוק עבורכם אפשרויות נוספות.');
}
// After a render: back to where the visitor was, mark the home on screen, and restore their choices.
function settle(data){
 listed=data.listings;showPicks();
 if(place!==null){window.scrollTo({top:place,behavior:'instant'});place=null}
 if(listed.length<2||typeof IntersectionObserver==='undefined')return;
 const cards=[...$('#properties').children],nav=$('#home-nav'),jumps=[...nav.children];
 watcher=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;const at=cards.indexOf(entry.target);
  jumps.forEach((jump,index)=>jump.setAttribute('aria-current',String(index===at)));
  const jump=jumps[at].getBoundingClientRect(),bar=nav.getBoundingClientRect();nav.scrollLeft+=jump.left+jump.width/2-bar.left-bar.width/2;
  // The next photo of the home being looked at is ready before the first swipe.
  const images=safeImages(listed[at].images);if(images.length>1)prefetch(images[((shownPhoto.get(homeKey(listed[at]))||0)+1)%images.length])}},{rootMargin:'-38% 0px -60% 0px'});
 cards.forEach(card=>watcher.observe(card));
}
const picksStore=()=>'mavo-share-picks:'+tokenFromHash(location.hash);
function showPicks(){
 const chosen=listed.filter(row=>picks.has(homeKey(row)));
 document.querySelectorAll('[data-pick]').forEach(button=>button.setAttribute('aria-pressed',String(picks.has(button.dataset.pick))));
 [...$('#home-nav').children].forEach((jump,index)=>{const on=picks.has(homeKey(listed[index]||{})),mark=jump.querySelector('.icon');if(on&&!mark)jump.append(icon('heart'));if(!on&&mark)mark.remove()});
 $('#pick-bar').hidden=!chosen.length;document.body.classList.toggle('has-picks',chosen.length>0);
 $('#pick-count').textContent=chosen.length===1?'סימנתם דירה אחת':'סימנתם '+chosen.length+' דירות';if(chosen.length)$('#pick-send').href=officeChat(picksMessage(listed));
 try{sessionStorage.setItem(picksStore(),JSON.stringify([...picks]))}catch{}
}
function recallPicks(){try{const saved=JSON.parse(sessionStorage.getItem(picksStore())||'[]');picks.clear();if(Array.isArray(saved))saved.forEach(key=>typeof key==='string'&&picks.add(key))}catch{}}
function expire(){clear();status('מאמתים שוב את האוסף','המידע הוסתר עד לבדיקה חוזרת.',true);load()}
// Back from a property: show the verified list as it was while its lease lasts, instead of reloading every photo.
function resumeCollection(){const left=collectionUntil-Date.now();if(left<2000){load();return}clearTimeout(timer);clearTimeout(expiryTimer);$('#properties').hidden=false;$('#collection-meta').hidden=false;$('#home-nav').hidden=listed.length<2;if(place!==null){window.scrollTo({top:place,behavior:'instant'});place=null}showPicks();expiryTimer=setTimeout(expire,left);timer=setTimeout(renew,Math.min(45000,left*.75))}
function hold(lease){clearTimeout(timer);clearTimeout(expiryTimer);collectionUntil=Date.now()+lease;expiryTimer=setTimeout(expire,lease);timer=setTimeout(renew,Math.min(45000,lease*.75))}
// Renew in the background so the homes, the open photo and the scroll position stay put.
// Only a valid answer extends the lease. Anything else goes through load() or expire(), which hide the homes.
async function renew(){
 if(document.hidden||currentDetailRow)return;
 const own=generation,start=performance.now(),abort=new AbortController();controller=abort;
 try{
  const response=await fetch(ENDPOINT+tokenFromHash(location.hash),{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal,redirect:'error'}),data=await response.json();
  if(own!==generation||document.hidden||currentDetailRow)return;
  const lease=response.ok?leaseMs(data,performance.now()-start):0;
  if(lease<=0||!Array.isArray(data.listings)){load();return}
  if(JSON.stringify(data.listings)!==JSON.stringify(listed)){clear();render(data);settle(data)}
  hold(lease);
 }catch{}
}
async function load(){clear();recallPicks();if(document.hidden){status('האוסף מושהה','בודקים מחדש כשתחזרו לעמוד.');return}const token=tokenFromHash(location.hash);if(!token){status('הקישור אינו תקין','בדקו שהעתקתם את הקישור המלא שנשלח אליכם.');return}if(navigator.onLine===false){status('אין חיבור לרשת','כדי לראות את הדירות נדרש חיבור לרשת.',true);return}const own=generation,start=performance.now(),abort=new AbortController();controller=abort;const timeout=setTimeout(()=>abort.abort(),15000);status('בודקים את האוסף…','בודקים את תוקף הקישור וטוענים את הדירות.');try{const response=await fetch(ENDPOINT+token,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal,redirect:'error'});const data=await response.json();if(own!==generation||document.hidden)return;if(!response.ok){const closed=[404,410].includes(response.status);status(closed?'השיתוף אינו פעיל':'האוסף אינו זמין כרגע',closed?'השיתוף הסתיים, בוטל או שהקישור אינו תקין. אפשר לבקש מהמשרד קישור חדש.':'לא ניתן לאמת את המקור כרגע. הדירות אינן מוצגות עד שהחיבור יחזור.',!closed);return}const lease=leaseMs(data,performance.now()-start);if(lease<=0){status('השיתוף הסתיים','אפשר לבקש מהמשרד קישור חדש.');return}render(data);settle(data);hold(lease)}catch(error){if(own===generation){clear();status('האוסף אינו זמין כרגע','לא ניתן לאמת את המידע. נסו שוב בעוד כמה רגעים.',true)}}finally{clearTimeout(timeout)}}
$('#detail-close').onclick=()=>$('#property-details').close();$('#property-details').addEventListener('close',()=>{const refreshCollection=!!currentDetailRow,key=currentDetailRow&&homeKey(currentDetailRow);currentDetailRow=null;detailSequence++;if(detailController)detailController.abort();detailController=null;$('#detail-body').replaceChildren();if(refreshCollection){resumeCollection();const at=listed.findIndex(row=>homeKey(row)===key);$('#properties').children[at]?.querySelector('.detail-button')?.focus({preventScroll:true})}});
$('#retry').onclick=load;$('#gallery-close').onclick=()=>$('#gallery').close();$('#gallery').addEventListener('close',()=>{const done=galleryDone,at=galleryIndex,still=galleryPhotos.length>1;galleryDone=null;$('#gallery-image').replaceChildren();galleryPhotos=[];if(still&&done)done(at)});
// Swipe between photos; in RTL a swipe to the right moves forward, like turning a page.
(()=>{const slide=MavoPhoto.swipe($('#gallery-image'),step);$('#previous').onclick=()=>slide(-1);$('#next').onclick=()=>slide(1);
 $('#gallery').addEventListener('keydown',event=>{const dir={ArrowLeft:1,ArrowRight:-1}[event.key];if(dir&&galleryPhotos.length>1){event.preventDefault();slide(dir)}})})();
document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();status('האוסף מושהה','בודקים מחדש כשתחזרו לעמוד.')}else load()});window.addEventListener('offline',()=>{clear();status('אין חיבור לרשת','הדירות הוסתרו עד שאפשר יהיה לאמת את המידע.',true)});window.addEventListener('online',load);window.addEventListener('hashchange',load);window.addEventListener('pagehide',clear);window.addEventListener('pageshow',event=>{if(event.persisted)load()});load();
})();
