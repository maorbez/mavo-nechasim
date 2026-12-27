/* Public media presentation only. Asset identity and publishing belong to Office. */
(function(root,factory){const api=factory(root);if(root)root.MavoMedia=api;if(typeof module==='object'&&module.exports)module.exports=api;})(typeof window==='undefined'?null:window,function(root){
  'use strict';
  const PUBLIC_ORIGIN='https://tnkiwgewdancvmkhzlwz.supabase.co';
  const PUBLIC_PATH='/storage/v1/object/public/property-photos/';
  const invalid=()=>({mode:'invalid',items:[],cover:null,hasVideo:false});
  function isVideoUrl(value){return /youtube\.com|youtu\.be|vimeo\.com|\.mp4(\?|$)|\.webm(\?|$)|\.mov(\?|$)/i.test(value||'');}
  function safePublicUrl(value){
    if(typeof value!=='string'||value.length>2000||/[\x00-\x20\\%]/.test(value)||/(?:^|\/)\.{1,2}(?:\/|$)/.test(value))return false;
    try{const u=new URL(value);return !u.username&&!u.password&&!u.search&&!u.hash&&((u.origin===PUBLIC_ORIGIN&&u.pathname.startsWith(PUBLIC_PATH)&&u.pathname.length>PUBLIC_PATH.length)||(u.origin==='https://media.mavorealestate.com'&&/^\/property-[1-9][0-9]*\/revision-[1-9][0-9]*\/[0-9]{2,3}-[a-f0-9]{64}\.(jpg|png|webp|mp4)$/.test(u.pathname)));}catch{return false;}
  }
  function deliveryUrl(value){
    if(typeof value!=='string'||!value.startsWith('https://media.mavorealestate.com/'))return value;
    if(!safePublicUrl(value))throw new Error('Invalid public media identity');
    const origin=root?.MAVO_PUBLIC_MEDIA_DELIVERY_ORIGIN||'https://media.mavorealestate.com';
    if(!['https://media.mavorealestate.com','https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev'].includes(origin))throw new Error('Invalid public media delivery origin');
    return origin+new URL(value).pathname;
  }
  function resolve(property){
    const source=property?.media_manifest;
    if(source==null){
      const raw=(Array.isArray(property?.photos)?property.photos:[]).filter(u=>typeof u==='string'&&u);
      const items=raw.map((url,index)=>({id:'legacy:'+index,type:isVideoUrl(url)?'video':'image',url}));
      const ordered=items.filter(x=>x.type==='video').concat(items.filter(x=>x.type==='image'));
      return {mode:'legacy',items:ordered,cover:ordered[0]||null,hasVideo:items.some(x=>x.type==='video')};
    }
    if(!source||source.version!==1||!Array.isArray(source.items)||source.items.length>80||typeof source.cover_media_id!=='string')return invalid();
    const ids=new Set(),items=[];
    for(const item of source.items){
      if(!item||typeof item.id!=='string'||!item.id||item.id.length>128||!/^[-\w:]+$/.test(item.id)||ids.has(item.id)||!['image','video'].includes(item.type)||!safePublicUrl(item.url))return invalid();
      const clean={id:item.id,type:item.type,url:item.url};
      for(const field of ['poster_url','fallback_url'])if(item[field]!=null&&item[field]!==''){if(!safePublicUrl(item[field]))return invalid();clean[field]=item[field];}
      ids.add(item.id);items.push(clean);
    }
    const cover=items.find(item=>item.id===source.cover_media_id)||null;
    if((items.length&&!cover)||(!items.length&&source.cover_media_id))return invalid();
    return {mode:'explicit',items,cover,hasVideo:items.some(item=>item.type==='video')};
  }
  function sanitizeManifest(value){
    if(value==null)return null;
    const result=resolve({media_manifest:value});
    return {version:result.mode==='explicit'?1:0,cover_media_id:result.cover?.id||'',items:result.items};
  }
  function imageCandidates(selection,item=selection.cover){
    const candidates=[];
    if(selection.mode==='explicit'&&item)candidates.push(item.type==='image'?item.url:item.poster_url,item.fallback_url);
    candidates.push(...selection.items.filter(x=>x.type==='image'&&x.id!==item?.id).map(x=>x.url));
    if(selection.mode==='legacy'&&item?.type==='image')candidates.unshift(item.url);
    return [...new Set(candidates.filter(Boolean))];
  }
  const LAST_PROPERTY_PATH=256;
  function propertyPath(id){
    return /^[1-9]\d{0,9}$/.test(String(id)) && Number(id)<=LAST_PROPERTY_PATH ? '/property/'+id+'/' : '';
  }
  function shareUrl(property){
    const id=property?.id;
    if(property?.active===false||!['number','string'].includes(typeof id)||!/^[1-9]\d{0,9}$/.test(id))return 'https://mavorealestate.com/';
    if(resolve(property).mode==='invalid')return 'https://mavorealestate.com/?prop='+id;
    const path=propertyPath(id);
    return path?'https://mavorealestate.com'+path:'https://forms.mavorealestate.com/public/property-preview/'+id;
  }
  function mountStill(host,selection,options={}){
    const urls=imageCandidates(selection,options.item||selection.cover);if(!urls.length){options.onUnavailable?.();return null;}
    const image=host.ownerDocument.createElement('img');image.alt=options.alt||'תמונת הנכס';image.className=options.className||'';image.loading=options.loading||'lazy';image.referrerPolicy='no-referrer';let index=0;
    const photo=host.ownerDocument.defaultView.MavoPhoto;
    // Cards, map previews and lists draw at the size shown; only the gallery asks for full size.
    function showSource(){photo.setSource(image,urls[index],{fit:!options.full});options.onSource?.(urls[index]);}
    image.addEventListener('load',()=>{if(host.contains(image))options.onLoad?.(image);});
    image.addEventListener('error',()=>{if(!host.contains(image))return;index++;if(index<urls.length){showSource();}else{image.remove();options.onUnavailable?.();}});
    host.appendChild(image);showSource();return image;
  }
  function mountGalleryItem(host,selection,item,options={}){
    host.replaceChildren();if(!item)return null;
    if(item.type==='image')return mountStill(host,selection,{...options,item,loading:'eager',full:true,onUnavailable(){const notice=host.ownerDocument.createElement('span');notice.textContent='התמונה אינה זמינה כרגע';host.appendChild(notice);options.onUnavailable?.();}});
    const video=host.ownerDocument.createElement('video');video.controls=true;video.muted=true;video.defaultMuted=true;video.playsInline=true;video.preload='metadata';video.style.cssText='width:100%;height:100%;object-fit:contain;background:#242424;display:block';video.setAttribute('aria-label','סרטון הנכס');if(item.poster_url)host.ownerDocument.defaultView.MavoPhoto.setPoster(video,item.poster_url);
    video.addEventListener('loadedmetadata',()=>{if(host.contains(video))options.onLoad?.(video);});
    video.addEventListener('error',()=>{if(!host.contains(video))return;host.replaceChildren();mountStill(host,selection,{...options,item,loading:'eager',full:true});const notice=host.ownerDocument.createElement('div');notice.className='gallery-media-notice';notice.textContent='הסרטון אינו זמין כרגע';host.appendChild(notice);},{once:true});
    host.appendChild(video);video.src=deliveryUrl(item.url);return video;
  }
  function mountGallery(host,thumbs,selection,options={}){
    thumbs.replaceChildren();const buttons=[];
    function show(item){buttons.forEach(button=>{const active=button.dataset.mediaId===item.id;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});options.onSelect?.(item);mountGalleryItem(host,selection,item,options);}
    selection.items.forEach((item,index)=>{
      const button=host.ownerDocument.createElement('button');button.type='button';button.className='gallery-thumb'+(item.type==='video'?' is-video':'');button.dataset.mediaId=item.id;button.setAttribute('aria-label',(item.type==='video'?'סרטון':'תמונה')+' '+(index+1)+' מתוך '+selection.items.length);
      const still=item.type==='image'?item.url:item.poster_url;if(still){host.ownerDocument.defaultView.MavoPhoto.setBackground(button,still);button.style.backgroundSize='cover';button.style.backgroundPosition='center';}else button.style.background='#242424';
      button.addEventListener('click',()=>{show(item);button.scrollIntoView?.({block:'nearest',inline:'nearest'});});buttons.push(button);thumbs.appendChild(button);
    });
    if(selection.cover)show(selection.cover);else{host.replaceChildren();const empty=host.ownerDocument.createElement('span');empty.textContent='מבוא נכסים';host.appendChild(empty);}
  }
  return {propertyPath,resolve,sanitizeManifest,imageCandidates,isVideoUrl,safePublicUrl,deliveryUrl,shareUrl,mountStill,mountGalleryItem,mountGallery};
});
