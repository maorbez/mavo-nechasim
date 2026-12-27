/* Read-only catalog presentation. Selection stores IDs; listing data stays in the bounded session. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.MavoCatalogUI=api;})(typeof window==='undefined'?null:window,function(root){
 'use strict';
 const validId=id=>Number.isSafeInteger(id)&&id>0;
 const present=value=>value!==null&&value!==undefined&&String(value).trim()!=='';
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const key='mavo-saved-property-ids-v1';
 const pickedKey='mavo-picked-property-ids-v1';
 // Saved homes stay on the device; the current choice lives in this tab, so it survives opening a home and coming back.
 function createState(storage,session){
  let rows=new Map(),saved=new Set();const selected=new Set();
  const keep=()=>{try{session?.setItem(pickedKey,JSON.stringify([...selected]));}catch{}};
  function restore(){try{const ids=JSON.parse(session?.getItem(pickedKey)||'[]');if(Array.isArray(ids)){selected.clear();ids.filter(validId).slice(0,100).forEach(id=>selected.add(id));}}catch{}}
  restore();
  try{const ids=JSON.parse(storage?.getItem(key)||'[]');if(Array.isArray(ids))saved=new Set(ids.filter(validId).slice(0,500));}catch{}
  return {update(list){rows=new Map(list.filter(p=>p&&p.active===true&&validId(p.id)).map(p=>[p.id,p]));if(rows.size)for(const id of selected)if(!rows.has(id))selected.delete(id);},restore,get:id=>rows.get(id),
   toggleCompare(id){if(!rows.has(id))return false;selected.has(id)?selected.delete(id):selected.add(id);keep();return true;},clear(){selected.clear();keep();},isSelected:id=>selected.has(id),selectedRows:()=>[...selected].map(id=>rows.get(id)).filter(Boolean),
   toggleSaved(id){if(!rows.has(id))return;saved.has(id)?saved.delete(id):saved.add(id);try{storage?.setItem(key,JSON.stringify([...saved]));}catch{}},isSaved:id=>saved.has(id),savedRows:()=>[...rows.values()].filter(p=>saved.has(p.id))};
 }
 function comparisonFields(rows){return [['rooms','חדרים',''],['sqm','שטח הדירה',' מ״ר'],['baths','חדרי רחצה',''],['balconySqm','מרפסות',' מ״ר']].filter(([k])=>rows.some(p=>present(p[k]))).map(([key,label,suffix])=>({key,label,value:p=>present(p[key])?p[key]+suffix:'לא צוין'}));}
 function priceMarkup(p){
  const qualified=/(?:למ["״']?ר|למטר|ליום|ללילה|לשבוע|לשנה|כולל|מע["״']?מ)/.test(p.priceLabel||'');
  const n=Number(String(p.price??'').replace(/[,₪\s]/g,''));
  const text=n>0&&!qualified?n.toLocaleString('he-IL')+' ₪':p.priceLabel||'מחיר לפי פנייה';
  const monthly=String(p.type).endsWith('rent')&&!/(?:ליום|ללילה|לשבוע|לשנה)/.test(text)&&/\d/.test(text)&&!/(?:\s+(?:לחודש|בחודש)|\s*\/\s*חודש)\s*$/.test(text);
  return '<strong>'+esc(text)+'</strong>'+(monthly?' <small>לחודש</small>':'');
 }
 // The property card in the Office decides who answers: the bot, or Maor on the office line. Until that is known, the listing type does. The bot reads every "נכס #N" in one message.
 const BOT_WA='972535542002',OFFICE_WA='972548026123';
 const OFFICE_DIRECT_TITLE_RE=/(?:^|[^\u0590-\u05ff])(?:בניינים|בניי?ן\s+(?:שלם|משרדים|מסחרי|למכירה|להשכרה|להשקעה)|מבנה\s+(?:שלם|מסחרי|משרדים|להשקעה|למכירה|להשכרה)|[בלה]?(?:צד\s+ג['׳]?|סאבלט|סבלט|(?:שכירות|השכרת|שכירויות|השכרות)\s+משנה))(?:$|[^\u0590-\u05ff])|^(?!.*(?:דירה|דירת|חדר|סטודיו|פנטהאוז|דופלקס|apartment|flat|studio|room)).*(?:בניי?ן\s+(?:מגורים|לשימור)|כל\s+הבניי?ן|residential\s+building)|\b(?:(?:whole|entire|office)\s+building|building\s+for\s+(?:sale|rent)|sub-?let)\b/i;
 const isOfficeDirect=p=>{const route=root?.MavoInquiryRoutes?.of(p?.id);if(route)return route==='office';const t=String(p?.type||'');return t.startsWith('commercial')||t.startsWith('building')||OFFICE_DIRECT_TITLE_RE.test(String(p?.title||''));};
 function whatsappGroups(rows){
  const homes=rows.filter(p=>!isOfficeDirect(p)),business=rows.filter(isOfficeDirect),mixed=homes.length&&business.length;
  return [[BOT_WA,homes,'המשרד'],[OFFICE_WA,business,'מאור']].filter(([,list])=>list.length).map(([number,list,name])=>{
   const intro=list.length===1?'היי, ראיתי באתר נכס ואשמח לפרטים ולתאם ביקור:':'היי, ראיתי באתר כמה נכסים ואשמח לפרטים ולתאם ביקור:';
   const text=intro+'\n'+list.map(p=>'נכס #'+p.id).join('\n');
   return {ids:list.map(p=>p.id),label:mixed?name+' ('+list.length+')':'וואטסאפ ('+list.length+')',
    description:(list.length===1?'שליחת נכס אחד':'שליחת '+list.length+' נכסים')+(mixed?' – '+name:'')+' בוואטסאפ',
    href:'https://wa.me/'+number+'?text='+encodeURIComponent(text)};
  });
 }
 if(!root)return {createState,comparisonFields,priceMarkup,whatsappGroups};
 const shortPrice=p=>priceMarkup(p).replace(/<small>.*?<\/small>|\s*\/?\s*לחודש/g,'');
 let storage,session;try{storage=root.localStorage;}catch{}try{session=root.sessionStorage;}catch{}
 const state=createState(storage,session),doc=root.document;let onlySaved=false,onFilter=()=>{},openProperty=null,returnFocus=null,noticeTimer;
 // Card photos load as they come near the screen. Once the page itself has settled, the first
 // row is fetched ahead, so it is already there when the visitor scrolls down to the listings.
 const FIRST_ROW=3;
 let warming;
 function warmFirstRow(grid){
  // On the home page the map precedes this grid by several screens. Reserve
  // speculative work for the markers instead of downloading unrelated photos.
  if (doc.getElementById('mainMap') || root.innerWidth<=600 || root.navigator?.connection?.saveData || /2g/.test(root.navigator?.connection?.effectiveType)) return;
  const run=()=>{clearTimeout(warming);warming=setTimeout(()=>[...grid.querySelectorAll('.mavo-property-card:not(.hidden):not(.pg-hidden) [data-ui-photo]>img')].slice(0,FIRST_ROW).forEach(image=>root.MavoPhoto?.warm?.(image)),100);};
  if(doc.readyState==='complete')run();else root.addEventListener('load',run,{once:true});
 }
 const typeLabel=p=>({'rent':'להשכרה','sale':'למכירה','commercial-rent':'מסחרי להשכרה','commercial-sale':'מסחרי למכירה'}[p.type]||'נכס');

 const location=p=>root.MavoCatalog.locationLabel(p);
 const svg=(name)=>{const paths={heart:'<path d="M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 1 0-7.6 7.6L12 21l8.8-8.8a5.4 5.4 0 0 0 0-7.6Z"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',pin:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',room:'<path d="M3 18v3m18-3v3M3 13h18v5H3zM5 13V5h14v8M7 9h4v4M13 9h4v4"/>',area:'<path d="M4 4h16v16H4zM8 4v4m4 4h4m-4 4h4"/>',compare:'<path d="M4 4h6v16H4zM14 4h6v16h-6z"/>'};return '<svg class="mavo-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.area)+'</svg>';};
 const tray=doc.createElement('aside');tray.className='mavo-compare-tray';tray.hidden=true;tray.setAttribute('aria-label','הנכסים שבחרתם');tray.innerHTML='<div class="mavo-compare-picks"></div><div class="mavo-compare-tray-actions"><span class="mavo-compare-count"></span><span class="mavo-wa-group"></span><button class="mavo-ui-button" type="button" data-open-comparison></button><button class="mavo-ui-icon-button" type="button" data-clear-comparison aria-label="ניקוי הבחירה">'+svg('close')+'</button></div>';
 const dialog=doc.createElement('dialog');dialog.className='mavo-comparison';dialog.setAttribute('aria-labelledby','mavoComparisonTitle');dialog.innerHTML='<header class="mavo-comparison-head"><div><h2 id="mavoComparisonTitle">הנכסים שבחרתם</h2><p class="mavo-comparison-sub"></p></div><button class="mavo-ui-icon-button" data-close-comparison type="button" aria-label="סגירת ההשוואה">'+svg('close')+'</button></header><div class="mavo-comparison-grid"></div><footer class="mavo-comparison-send"><span class="mavo-wa-group"></span></footer>';
 const notice=doc.createElement('div');notice.className='mavo-ui-notice';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 doc.body.append(tray,dialog,notice);
 function say(text){notice.textContent=text;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{notice.textContent='';},3200);}
 // eager: how many photos load at once. The rest load as they approach the screen.
 function mountPhotos(parent,eager=Infinity,retry=false){parent.querySelectorAll(retry?'[data-ui-photo].photo-unavailable':'[data-ui-photo]').forEach((host,index)=>{host.classList.remove('photo-unavailable');const p=state.get(Number(host.dataset.uiPhoto));if(!p)return;root.MavoMedia.mountStill(host,root.MavoMedia.resolve(p),{alt:p.title||'תמונת הנכס',loading:index<eager?'eager':'lazy',onUnavailable(){if(host.isConnected)host.classList.add('photo-unavailable');}});});}
 function syncSave(button){
  const active=state.isSaved(Number(button.dataset.mavoSave));
  button.setAttribute('aria-pressed',String(active));
  const property=state.get(Number(button.dataset.mavoSave));
  const label=property?.title||property?.location||'הנכס';
  button.setAttribute('aria-label',(active?'הסרת ':'שמירת ')+label+(active?' מהשמורים':''));
 }
 function mapSave(id){
  const button=doc.createElement('button');
  button.type='button';button.className='sheet-save';button.dataset.mavoSave=id;
  button.innerHTML=svg('heart');syncSave(button);return button;
 }
 const waIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5 5 16.2a8.5 8.5 0 1 1 3 2.9z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.8-2.2-1-1 1a6 6 0 0 1-2.5-2.5l1-1-1-2.2z"/></svg>';
 const sendLinks=rows=>whatsappGroups(rows).map(g=>'<a class="mavo-wa-send" target="_blank" rel="noopener" href="'+esc(g.href)+'" aria-label="'+g.description+'">'+waIcon+g.label+'</a>').join('');
 function sync(){
  const rows=state.selectedRows();tray.hidden=!rows.length;doc.body.classList.toggle('has-mavo-comparison',!!rows.length);
  const signature=JSON.stringify([rows,rows.map(isOfficeDirect)]);
  const changed=tray._selection!==signature;
  if(changed){
  tray._selection=signature;
  tray.querySelector('.mavo-compare-picks').innerHTML=rows.slice(0,3).map(p=>'<button type="button" class="mavo-compare-pick" data-remove-comparison="'+p.id+'" aria-label="הסרת נכס '+p.id+' מההשוואה"><span class="mavo-pick-photo" data-ui-photo="'+p.id+'"></span><span class="mavo-pick-name">'+esc(p.title)+'</span><span class="mavo-pick-remove" aria-hidden="true">×</span></button>').join('')+(rows.length>3?'<button type="button" class="mavo-compare-more" data-open-comparison aria-label="הצגת כל '+rows.length+' הנכסים שנבחרו">+'+(rows.length-3)+'</button>':'');
  mountPhotos(tray);
  tray.querySelector('.mavo-wa-group').innerHTML=sendLinks(rows);
  }
  tray.querySelector('.mavo-compare-count').textContent='נבחרו '+rows.length+' נכסים';const button=tray.querySelector('.mavo-compare-tray-actions [data-open-comparison]');button.disabled=rows.length<2;button.textContent=rows.length<2?'בחרו נכס נוסף':'השוואה ('+rows.length+')';
  doc.querySelectorAll('[data-mavo-compare]').forEach(input=>{input.checked=state.isSelected(Number(input.dataset.mavoCompare));input.closest('.mavo-property-card')?.classList.toggle('is-selected',input.checked);const label=input.parentElement.querySelector('span');if(label)label.textContent=input.checked?'נבחר':'בחירה';});
  doc.querySelectorAll('[data-mavo-save]').forEach(syncSave);
  doc.querySelectorAll('[data-mavo-saved-filter]').forEach(b=>{
    b.setAttribute('aria-pressed',String(onlySaved));
    const count=String(state.savedRows().length);
    if(b.dataset.count!==count){b.dataset.count=count;b.innerHTML=svg('heart')+'שמורים <span>'+count+'</span>';}
  });
  if(dialog.open){if(rows.length<2)closeComparison();else if(changed)drawComparison();}
 }
 // Back/forward can show a page kept from before the choice changed elsewhere in this tab.
 root.addEventListener?.('pageshow',e=>{if(e.persisted){state.restore();sync();}});
 doc.addEventListener?.('mavo-inquiry-routes',()=>sync());
 function drawComparison(){
  const rows=state.selectedRows(),fields=comparisonFields(rows);
  dialog.querySelector('.mavo-comparison-sub').textContent=rows.length+' נכסים';
  dialog.querySelector('.mavo-wa-group').innerHTML=sendLinks(rows);
  const grid=dialog.querySelector('.mavo-comparison-grid');grid.style.setProperty('--compare-columns',Math.min(3,rows.length));
  grid.innerHTML=rows.map(p=>'<article class="mavo-comparison-card"><div class="mavo-comparison-photo" data-ui-photo="'+p.id+'"><button type="button" class="mavo-ui-icon-button" data-remove-comparison="'+p.id+'" aria-label="הסרת נכס '+p.id+' מההשוואה">'+svg('close')+'</button><p class="mavo-comparison-price">'+shortPrice(p)+'</p></div><div class="mavo-comparison-summary"><p class="mavo-comparison-type">'+typeLabel(p)+'</p><h3>'+esc(p.title)+'</h3><p class="mavo-comparison-location">'+esc(location(p))+'</p></div><dl class="mavo-comparison-facts">'+fields.map(f=>'<div><dt>'+f.label+'</dt><dd>'+esc(f.value(p))+'</dd></div>').join('')+'</dl><div class="mavo-comparison-action"><button type="button" class="mavo-ui-button" data-comparison-property="'+p.id+'">לפרטי הנכס</button></div></article>').join('');mountPhotos(grid);
 }
 function showComparison(){if(state.selectedRows().length<2){say('סמנו לפחות שני נכסים להשוואה');return;}returnFocus=doc.activeElement;drawComparison();dialog.showModal();dialog.scrollTop=0;}
 function closeComparison(){dialog.close();dialog.querySelector('.mavo-comparison-grid').replaceChildren();}
 dialog.addEventListener('close',()=>{dialog.querySelector('.mavo-comparison-grid').replaceChildren();if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});returnFocus=null;});
 dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeComparison();});
 doc.addEventListener('click',e=>{const button=e.target.closest('button');if(!button)return;
  if(button.hasAttribute('data-open-comparison'))showComparison();
  if(button.hasAttribute('data-clear-comparison')){state.clear();sync();}
  if(button.hasAttribute('data-close-comparison'))closeComparison();
  if(button.hasAttribute('data-remove-comparison')){const fromDialog=dialog.contains(button);state.toggleCompare(Number(button.dataset.removeComparison));sync();if(fromDialog&&dialog.open)dialog.querySelector('[data-remove-comparison]')?.focus({preventScroll:true});}
  if(button.hasAttribute('data-mavo-save')){e.preventDefault();e.stopPropagation();state.toggleSaved(Number(button.dataset.mavoSave));sync();if(onlySaved)onFilter();}
  if(button.hasAttribute('data-mavo-saved-filter')){onlySaved=!onlySaved;sync();onFilter();}
  if(button.hasAttribute('data-comparison-property')){const p=state.get(Number(button.dataset.comparisonProperty));returnFocus=null;closeComparison();if(p){openProperty?.(p);doc.querySelector('#propModal .modal-close')?.focus({preventScroll:true});}}
 });
 doc.addEventListener('change',e=>{if(!e.target.hasAttribute('data-mavo-compare'))return;e.stopPropagation();if(!state.toggleCompare(Number(e.target.dataset.mavoCompare)))say('הנכס כבר לא זמין בקטלוג הנוכחי.');sync();});
 // Keep the current cover visible until the replacement image has loaded. No
 // background gallery fan-out. Each step requests one verified still for this ID.
 function cardGallery(card,selection){
  const photos=selection.items.filter(item=>item.type==='image');
  if(photos.length<2||selection.hasVideo||!root.MavoPhoto?.swipe)return;
  const host=card.querySelector('.mavo-card-photo');
  const media=card.querySelector('.mavo-card-media');
  const counter=card.querySelector('.mavo-card-photo-count');
  counter.setAttribute('aria-live','polite');
  let pending=null;
  function index(){
   const url=host.querySelector('img')?.dataset.mavoSourceUrl;
   return Math.max(0,photos.findIndex(item=>item.url===url));
  }
  function describe(i){
   counter.dir='ltr';
   counter.textContent=(i+1)+' / '+photos.length;
   counter.setAttribute('aria-label','תמונה '+(i+1)+' מתוך '+photos.length);
  }
  host.addEventListener('load',e=>{if(!pending&&e.target===host.firstElementChild)describe(index());},true);
  function step(delta){
   const current=host.firstElementChild;
   if(!current||pending||!host.isConnected||current.dataset.mavoPhoto!=='ready')return;
   const next=(index()+delta+photos.length)%photos.length;
   const image=doc.createElement('img');
   pending=image;
   image.alt=current.alt;
   image.className='card-photo-pending';
   host.setAttribute('aria-busy','true');
   function finish(){
    pending=null;
    host.removeAttribute('aria-busy');
   }
   image.onload=()=>{
    if(!host.isConnected||pending!==image)return;
    current.remove();
    image.classList.remove('card-photo-pending');
    host.classList.remove('photo-unavailable');
    describe(next);
    finish();
   };
   image.onerror=()=>{
    if(!host.isConnected||pending!==image)return;
    image.remove();
    finish();
    say('התמונה לא נטענה. נסו שוב.');
   };
   host.appendChild(image);
   root.MavoPhoto.setSource(image,photos[next].url,{fit:true});
  }
  // One handler owns swipe direction and suppresses the subsequent synthetic click in Safari.
  root.MavoPhoto.swipe(host,step,()=>null);
  for(const delta of [-1,1]){
   const arrow=doc.createElement('button');
   arrow.type='button';
   arrow.className='card-photo-step '+(delta===1?'next':'previous');
   arrow.setAttribute('aria-label',delta===1?'התמונה הבאה':'התמונה הקודמת');
   arrow.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
   arrow.onclick=()=>step(delta);
   media.append(arrow);
  }
 }
 function toolbar(host,filter){onFilter=filter;if(!host||host.querySelector('.mavo-catalog-tools'))return;const tools=doc.createElement('div');tools.className='mavo-catalog-tools';tools.innerHTML='<button class="mavo-ui-button" type="button" data-mavo-saved-filter aria-pressed="false">'+svg('heart')+'שמורים</button><button class="mavo-ui-button" type="button" data-open-comparison>'+svg('compare')+'השוואת נכסים</button>';const layout=doc.createElement('button');
  layout.type='button';layout.className='mavo-ui-icon-button card-layout';
  layout.setAttribute('aria-label','תצוגת שתי עמודות');
  layout.setAttribute('aria-pressed','false');
  layout.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>';
  layout.onclick=()=>{
   const compact=doc.body.classList.toggle('compact-gallery');
   layout.setAttribute('aria-pressed',String(compact));
  };
  tools.append(layout);host.append(tools);sync();
 }
 function render(grid,rows,options){openProperty=options.open;
  const shown=rows.filter(p=>state.get(p.id)),signature=JSON.stringify([!!options.search,shown]);
  // The catalog is re-read every 45 seconds. An identical answer keeps the cards and their loaded photos in place.
  if(grid._mavoCards===signature&&grid.childElementCount===shown.length&&[...grid.children].every((card,i)=>card._propData&&card._propData.id===shown[i].id)){mountPhotos(grid,0,true);sync();return;}
  grid._mavoCards=signature;
  grid.querySelectorAll('[data-ui-photo] img').forEach(image=>root.MavoPhoto?.dispose(image));
  grid.replaceChildren();shown.forEach(p=>{
  const card=doc.createElement('article');card.className=(options.search?'res-card':'prop-card')+' mavo-property-card';card._propData=p;card.dataset.id=p.id;card.dataset.type=p.type||'';card.dataset.location=p.location||'';card.dataset.hood=p.hood||'';
  const facts=[[p.rooms,' חדרים','room'],[p.sqm,' מ״ר','area'],[p.baths,' חדרי רחצה','room'],[p.balconySqm,' מ״ר מרפסות','area']].filter(([v])=>present(v));
  const selection=root.MavoMedia.resolve(p),count=selection.items.length;
  const videos=selection.items.filter(item=>item.type==='video').length;
  const images=count-videos;
  const mediaLabel=[images===1?'תמונה אחת':images?images+' תמונות':'',videos===1?'סרטון':videos?videos+' סרטונים':''].filter(Boolean).join(' ו');
  card.innerHTML='<div class="mavo-card-media"><button class="mavo-card-photo" type="button" data-ui-photo="'+p.id+'" aria-label="פתיחת נכס '+p.id+'"></button><span class="mavo-card-type">'+typeLabel(p)+'</span><button class="mavo-card-save mavo-ui-icon-button" type="button" data-mavo-save="'+p.id+'">'+svg('heart')+'</button>'+(count?'<span class="mavo-card-photo-count">'+mediaLabel+'</span>':'<span class="mavo-card-no-photo">תמונות יתווספו בהמשך</span>')+'<p class="mavo-card-price">'+shortPrice(p)+'</p></div><div class="mavo-card-body"><button class="mavo-card-title" type="button">'+esc(p.title)+'</button><p class="mavo-card-location">'+svg('pin')+esc(location(p))+'</p><div class="mavo-card-facts">'+facts.map(([v,label,ic])=>'<span>'+svg(ic)+esc(v)+label+'</span>').join('')+'</div><div class="mavo-card-footer"><label class="mavo-card-compare"><input type="checkbox" data-mavo-compare="'+p.id+'" aria-label="בחירת נכס '+p.id+' "><span>בחירה</span></label><button class="mavo-card-details" type="button">לפרטים</button></div></div>';
  card.querySelectorAll('.mavo-card-photo,.mavo-card-title,.mavo-card-details').forEach(button=>button.onclick=()=>{const fresh=state.get(p.id);if(fresh)options.open(fresh,button);});
  const perks=root.MavoCatalog.amenityRow(p);
  if(perks)card.querySelector('.mavo-card-facts').after(perks);
  cardGallery(card,selection);
  grid.append(card);
 });const eagerCount=options.search?(root.innerWidth<=600?1:3):0;mountPhotos(grid,eagerCount);if(!eagerCount)warmFirstRow(grid);sync();}
 return {createState,comparisonFields,mapSave,render,toolbar,update(rows){state.update(rows);sync();},matches:p=>!onlySaved||state.isSaved(p.id),resetSaved(){onlySaved=false;sync();}};
});
