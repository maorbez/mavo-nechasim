// Short WhatsApp link per property: mavorealestate.com/wa?prop=<office property_number>
// opens a chat prefilled with the property the visitor saw. Homes go to the office bot;
// commercial listings, and any listing whose type cannot be confirmed, go to the office line.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MavoWhatsApp=api;})(this,function(){
  const BOT='972535542002',OFFICE='972548026123';
  const CATALOG='https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev/api/properties';
  const LOOKUP_MS=2000;
  function propertyNumber(search){
    const value=new URLSearchParams(String(search||'')).get('prop');
    return value&&/^[1-9]\d{0,9}$/.test(value)?value:'';
  }
  function numberFor(type){return type==='rent'||type==='sale'?BOT:OFFICE;}
  function chatUrl(search,type){
    const id=propertyNumber(search);
    if(!id)return 'https://wa.me/'+BOT;
    const text='היי, ראיתי את נכס #'+id+' ואשמח לפרטים:\nhttps://mavorealestate.com/?prop='+id;
    // No emoji: WhatsApp's own redirect and landing page turn it into a broken character.
    return 'https://wa.me/'+numberFor(type)+'?text='+encodeURIComponent(text);
  }
  async function propertyType(id,fetcher,ms=LOOKUP_MS){
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),ms);
    try{
      const response=await fetcher(CATALOG,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal});
      if(!response.ok)return '';
      const body=await response.json(),rows=Array.isArray(body)?body:body&&body.properties;
      const row=Array.isArray(rows)?rows.find(item=>String(item.id)===id):null;
      return row&&typeof row.type==='string'?row.type:'';
    }catch{return '';}finally{clearTimeout(timer);}
  }
  async function start(win){
    const search=win.location.search,id=propertyNumber(search),link=win.document.getElementById('go');
    if(link)link.href=chatUrl(search);
    const url=chatUrl(search,id?await propertyType(id,win.fetch.bind(win)):'');
    if(link)link.href=url;
    win.location.replace(url);
  }
  if(typeof window!=='undefined'&&window.document)start(window);
  return {propertyNumber,chatUrl,propertyType,start};
});
