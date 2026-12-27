/* Who answers a listing's WhatsApp inquiries, as set on its property card in the Office.
   Only listing numbers are read. Without an answer, each caller keeps its rule by listing type. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;if(root)root.MavoInquiryRoutes=api.mount(root);})(typeof window==='undefined'?null:window,function(){
 'use strict';
 const URL='https://mavo-office-production.up.railway.app/public/inquiry-routes';
 const numbers=list=>Array.isArray(list)&&list.every(n=>Number.isSafeInteger(n)&&n>0);
 function parse(body){
  if(!body||!numbers(body.office)||!numbers(body.bot))return null;
  return new Map([...body.bot.map(n=>[n,'bot']),...body.office.map(n=>[n,'office'])]);
 }
 async function load(fetcher,ms=5000){
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),ms);
  try{
   const response=await fetcher(URL,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal});
   return response.ok?parse(await response.json()):null;
  }catch{return null;}finally{clearTimeout(timer);}
 }
 function mount(root,every=300000){
  let routes=new Map(),checked=0;
  async function refresh(){
   checked=Date.now();
   const fresh=await load(root.fetch.bind(root));
   if(!fresh)return;
   routes=fresh;root.document.dispatchEvent(new root.Event('mavo-inquiry-routes'));
  }
  const due=age=>{if(!root.document.hidden&&Date.now()-checked>=age)refresh();};
  root.document.addEventListener('visibilitychange',()=>due(60000));
  root.setInterval(()=>due(every),every);
  refresh();
  return {of:id=>routes.get(Number(id))};
 }
 return {parse,load,mount};
});
