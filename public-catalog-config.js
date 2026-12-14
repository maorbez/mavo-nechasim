// Public-only temporary delivery configuration. No private publisher credentials.
(function(root){
  'use strict';
  const origin='https://mavo-catalog-pilot-20261011.maor-bezalel.workers.dev';
  root.MAVO_CATALOG_PROVIDER='cloudflare';
  root.MAVO_CATALOG_API_ORIGIN=origin;
  root.MAVO_PUBLIC_MEDIA_DELIVERY_ORIGIN=origin;
  // This file loads at the top of the page, so the catalog is requested while the rest of the
  // page is still downloading. db.js takes this answer once, only while it is seconds old, and
  // validates it exactly like its own request. A hidden or offline page asks for nothing.
  try{
    if(typeof root.fetch==='function'&&root.document.hidden===false&&root.navigator.onLine!==false){
      const url=origin+'/api/properties';
      const response=root.fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',headers:{Accept:'application/json'}});
      response.catch(()=>{});
      root.MAVO_EARLY_CATALOG={url,started:Date.now(),response};
    }
  }catch{}
})(window);
