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
      const controller=root.AbortController && new root.AbortController();
      const early={url,started:Date.now()};
      const cancel=()=>{
        early.cancelled=true;
        controller?.abort();
        if(root.MAVO_EARLY_CATALOG===early)root.MAVO_EARLY_CATALOG=null;
        early.cleanup();
      };
      const visibility=()=>{if(root.document.hidden)cancel();};
      early.cleanup=()=>{
        root.clearTimeout?.(timer);
        root.clearTimeout?.(connectTimer);
        root.document.removeEventListener?.('visibilitychange',visibility);
        root.removeEventListener?.('offline',cancel);
        root.removeEventListener?.('pagehide',cancel);
      };
      // A cold, stalled connection must not hold all pins and photos behind it.
      // Only abandon a request without headers. Keep the original freshness limit for its body.
      const connectTimer=root.setTimeout?.(cancel,2200);
      const timer=root.setTimeout?.(cancel,5000);
      root.document.addEventListener?.('visibilitychange',visibility);
      root.addEventListener?.('offline',cancel);
      root.addEventListener?.('pagehide',cancel);
      early.response=root.fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',headers:{Accept:'application/json'},signal:controller?.signal});
      const connected=()=>root.clearTimeout?.(connectTimer);
      early.response.then(connected,connected);
      root.MAVO_EARLY_CATALOG=early;
    }
  }catch{}
})(window);
