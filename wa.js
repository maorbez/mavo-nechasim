// Short WhatsApp link per property: mavorealestate.com/wa?prop=<office property_number>
// opens a chat prefilled with the property the visitor saw. Homes go to the office bot;
// commercial or building listings, and any listing whose type cannot be confirmed, go to the office line.
// The choice on the property card in the Office comes first whenever it can be read.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MavoWhatsApp=api;})(this,function(){
  const BOT='972535542002',OFFICE='972548026123';
  const OFFICE_DIRECT_TITLE_RE=/(?:^|[^\u0590-\u05ff])(?:בניינים|בניי?ן\s+(?:שלם|משרדים|מסחרי|למכירה|להשכרה|להשקעה)|מבנה\s+(?:שלם|מסחרי|משרדים|להשקעה|למכירה|להשכרה)|[בלה]?(?:צד\s+ג['׳]?|סאבלט|סבלט|(?:שכירות|השכרת|שכירויות|השכרות)\s+משנה))(?:$|[^\u0590-\u05ff])|^(?!.*(?:דירה|דירת|חדר|סטודיו|פנטהאוז|דופלקס|apartment|flat|studio|room)).*(?:בניי?ן\s+(?:מגורים|לשימור)|כל\s+הבניי?ן|residential\s+building)|\b(?:(?:whole|entire|office)\s+building|building\s+for\s+(?:sale|rent)|sub-?let)\b/i;
  const CATALOG='https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev/api/properties';
  const ROUTES='https://mavo-office-production.up.railway.app/public/inquiry-routes';
  const LOOKUP_MS=2000;
  function propertyNumber(search){
    const value=new URLSearchParams(String(search||'')).get('prop');
    return value&&/^[1-9]\d{0,9}$/.test(value)?value:'';
  }
  function numberFor(target){
    if(target&&target.route)return target.route==='bot'?BOT:OFFICE;
    const type=target&&typeof target==='object'?target.type:target;
    const title=target&&typeof target==='object'?String(target.title||''):'';
    if(type!=='rent'&&type!=='sale')return OFFICE;
    return OFFICE_DIRECT_TITLE_RE.test(title)?OFFICE:BOT;
  }
  function chatUrl(search,target){
    const id=propertyNumber(search);
    if(!id)return 'https://wa.me/'+BOT;
    const link=Number(id)<=256?'https://mavorealestate.com/property/'+id+'/':'https://forms.mavorealestate.com/public/property-preview/'+id;
    const text='היי, ראיתי את נכס #'+id+' ואשמח לפרטים:\n'+link;
    // No emoji: WhatsApp's own redirect and landing page turn it into a broken character.
    return 'https://wa.me/'+numberFor(target)+'?text='+encodeURIComponent(text);
  }
  async function propertyRoute(id,fetcher,ms=LOOKUP_MS){
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),ms);
    try{
      const response=await fetcher(ROUTES,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal});
      if(!response.ok)return '';
      const body=await response.json(),has=list=>Array.isArray(list)&&list.includes(Number(id));
      return has(body.office)?'office':has(body.bot)?'bot':'';
    }catch{return '';}finally{clearTimeout(timer);}
  }
  async function propertyInfo(id,fetcher,ms=LOOKUP_MS){
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),ms);
    try{
      const response=await fetcher(CATALOG,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal});
      if(!response.ok)return null;
      const body=await response.json(),rows=Array.isArray(body)?body:body&&body.properties;
      const row=Array.isArray(rows)?rows.find(item=>String(item.id)===id):null;
      return row&&typeof row.type==='string'?{type:row.type,title:typeof row.title==='string'?row.title:''}:null;
    }catch{return null;}finally{clearTimeout(timer);}
  }
  async function propertyType(id,fetcher,ms=LOOKUP_MS){
    const info=await propertyInfo(id,fetcher,ms);
    return info?info.type:'';
  }
  async function start(win){
    const search=win.location.search,id=propertyNumber(search),link=win.document.getElementById('go');
    if(link)link.href=chatUrl(search);
    const fetcher=win.fetch&&win.fetch.bind(win);
    // The Office's answer is enough on its own; the catalog is only waited for without one.
    const catalog=id?propertyInfo(id,fetcher):null,route=id?await propertyRoute(id,fetcher):'',info=route?null:await catalog;
    const url=chatUrl(search,route?{route}:info);
    if(link)link.href=url;
    win.location.replace(url);
  }
  if(typeof window!=='undefined'&&window.document)start(window);
  return {propertyNumber,chatUrl,propertyInfo,propertyType,propertyRoute,start};
});
