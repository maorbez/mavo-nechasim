const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../app.js'),'utf8');
function setup(handlerName,phoneValue){
 const fields=new Map(),calls=[],office=[],toasts=[];
 const field=(name,value='')=>{const f={value,checked:true,validity:{},message:'',setCustomValidity(message){this.message=message;},reportValidity(){this.reported=true;return !this.message;},focus(){this.focused=true;},addEventListener(){}};fields.set(name,f);return f;};
 field('name','בדיקה מקומית');const phone=field('phone',phoneValue);field('email');field('message');field('interest');field('subject');field('marketingConsent');field('_honey');
 const button={textContent:'שליחה',disabled:false};
 const form={querySelector(selector){if(selector==='button[type="submit"]')return button;return fields.get(selector.match(/name="([^"]+)"/)?.[1]);},reset(){this.resetCalled=true;}};
 const ctx={crypto:{randomUUID:()=>'00000000-0000-4000-8000-000000000000'},currentPropertyId:handlerName==='submitModalForm'?42:null,fetch:async(url,init)=>{(url.includes('formsubmit')?calls:office).push({url,payload:JSON.parse(init.body)});return {ok:true,json:async()=>({success:'true',ok:true,saved:true,receipt:'a'.repeat(32)})};},CONTACT_EMAIL:'isolated@example.invalid',document:{getElementById:()=>({textContent:'נכס בדיקה'})},showToast:m=>toasts.push(m),closeModalBtn(){}};
 const helperStart=source.indexOf('function contactPhoneError('),helperEnd=source.indexOf('async function submitModalForm(');
 if(helperStart>=0)vm.runInNewContext(source.slice(helperStart,helperEnd),ctx);
 const start=source.indexOf('async function '+handlerName+'('),end=source.indexOf('\n}\n',start)+3;
 vm.runInNewContext(source.slice(start,end),ctx);
 return {ctx,phone,button,form,calls,office,toasts,submit:()=>ctx[handlerName]({target:form,preventDefault(){}})};
}
for(const handler of ['submitForm','submitModalForm']){
 test(handler+' refuses missing, whitespace and malformed phones before sending or success',async()=>{
  for(const input of ['', '   ', '---', 'abc', '050', '050123456', '0501234567abc', '0000000000']){
   const f=setup(handler,input);await f.submit();assert.equal(f.calls.length,0,JSON.stringify(input)+' must never leave the browser');assert.equal(f.toasts.length,0);assert.ok(f.phone.message);assert.ok(f.phone.focused);assert.equal(f.button.disabled,false);assert.equal(f.form.resetCalled,undefined);
  }
 });
 test(handler+' retains valid local/mobile/international contact phones',async()=>{
  for(const input of ['050-123-4567','03-1234567','+972 50 123 4567','972501234567','+44 20 7946 0958']){
   const f=setup(handler,input);await f.submit();assert.equal(f.calls.length,1);assert.equal(f.calls[0].payload.phone,input.trim());assert.equal(f.phone.message,'');
   assert.equal(f.office.length,1);assert.equal(f.office[0].payload.contact.phone,input.trim());
  }
 });
 test(handler+' saves the inquiry in Office and still succeeds when only one channel answers',async()=>{
  const f=setup(handler,'050-123-4567');await f.submit();
  const sent=f.office[0];assert.equal(sent.url,'https://forms.mavorealestate.com/public/contact-requests');
  assert.equal(sent.payload.source,'mavo_public_contact');assert.equal(sent.payload.inquiry.property_number,handler==='submitModalForm'?42:null);
  assert.deepEqual(sent.payload.consent,{privacy_version:'2026-10-02',privacy_accepted:true,contact:true});
  for(const down of ['office','email']){
   const g=setup(handler,'050-123-4567');g.ctx.fetch=async url=>{if((url.includes('formsubmit')?'email':'office')===down)throw new Error('down');return {ok:true,json:async()=>({success:'true',ok:true,saved:true,receipt:'a'.repeat(32)})};};
   await g.submit();assert.deepEqual(g.toasts,['הפנייה נשלחה! ניצור קשר בקרוב.']);
  }
  const h=setup(handler,'050-123-4567');h.ctx.fetch=async()=>({ok:false});await h.submit();assert.deepEqual(h.toasts,['שגיאה בשליחה — נסה שוב.']);
  const inactive=setup(handler,'050-123-4567');inactive.ctx.fetch=async url=>url.includes('formsubmit')?{ok:true,json:async()=>({success:'false',message:'This form needs Activation'})}:{ok:false};
  await inactive.submit();assert.deepEqual(inactive.toasts,['שגיאה בשליחה — נסה שוב.'],'an unactivated email form is not a delivered lead');
 });
 test(handler+' permits correcting an invalid phone without losing other fields',async()=>{
  const f=setup(handler,'abc');await f.submit();f.phone.value='050-123-4567';await f.submit();assert.equal(f.calls.length,1);assert.equal(f.calls[0].payload.name,'בדיקה מקומית');assert.equal(f.phone.message,'');
 });
}
test('search form also refuses absent and whitespace phones',()=>{
 const {phoneValid}=require('../looking.js');for(const input of ['',null,undefined,'   ','---','abc'])assert.equal(phoneValid(input),false);
});
test('phone validation follows dynamically inserted fields and clears errors on correction',()=>{
 const f=setup('submitForm','abc'),listeners={};
 assert.equal(typeof f.ctx.setupContactPhoneValidation,'function');
 f.ctx.setupContactPhoneValidation({addEventListener(name,fn,capture){listeners[name]={fn,capture};}});
 f.phone.matches=selector=>selector==='input[name="phone"]';
 listeners.invalid.fn({target:f.phone});assert.ok(f.phone.message);assert.equal(listeners.invalid.capture,true);
 f.phone.value='050-123-4567';listeners.input.fn({target:f.phone});assert.equal(f.phone.message,'');
});

for(const handler of ['submitForm','submitModalForm']){
 test(handler+' rejects names made entirely of spaces before either delivery',async()=>{
  const f=setup(handler,'050-123-4567');
  const name=f.form.querySelector('[name="name"]');name.value='   ';
  await f.submit();
  assert.ok(name.reported);assert.equal(f.office.length+f.calls.length,0);
 });
 test(handler+' ignores a second submit while busy and restores button children',async()=>{
  const f=setup(handler,'050-123-4567'),children=[{icon:true},{text:'שליחה'}];
  f.button.childNodes=children;f.button.replaceChildren=(...nodes)=>{f.button.restored=nodes;};
  await Promise.all([f.submit(),f.submit()]);
  assert.equal(f.calls.length,1);assert.equal(f.office.length,1);
  assert.equal(f.button.disabled,false);assert.deepEqual(f.button.restored,children);
 });
}
test('an old inquiry cannot close or clear a second property',async()=>{
 const f=setup('submitModalForm','050-123-4567');
 let closed=false;f.ctx.closeModalBtn=()=>{closed=true;};
 const pending=f.submit();f.ctx.currentPropertyId=43;await pending;
 assert.equal(f.office[0].payload.inquiry.property_number,42);
 assert.equal(closed,false);assert.ok(!f.form.resetCalled);
});

for (const handler of ['submitForm','submitModalForm']) {
 test(handler+' retry after ambiguous timeout reuses only the same Office request key across reload', async()=>{
  const storage=new Map(), keys=[];
  let saved=false;
  const load=()=>{
   const f=setup(handler,'050-123-4567');
   Object.assign(f.ctx,{crypto:require('node:crypto').webcrypto,TextEncoder,
    sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    fetch:async(url,init)=>{
     if(url.includes('formsubmit'))return {ok:false};
     keys.push(JSON.parse(init.body).idempotency_key);
     if(!saved)throw new DOMException('Timed out','TimeoutError');
     return {ok:true,json:async()=>({ok:true,saved:true,receipt:'a'.repeat(32)})};
    }});
   return f;
  };
  const f=load();await f.submit();await f.submit();
  assert.equal(storage.size,1);
  assert.match([...storage.keys()][0],/^mavo-contact-retry:[a-f0-9]{64}$/);
  assert.equal([...storage.values()][0],'mail:'+keys[0]);
  assert.equal(keys[0],keys[1]);
  const g=load();
  const message=g.form.querySelector('[name="message"]');
  message.value='different';await g.submit();
  assert.notEqual(keys[2],keys[0]);
  message.value='';saved=true;await g.submit();
  assert.equal(keys[3],keys[0]);
  await g.submit();assert.notEqual(keys[4],keys[0]);
 });
}

test('modal drafts and pending controls belong to one property, including a late response',async()=>{
 const f=setup('submitModalForm','050-123-4567');
 let visible,closed=false,resolveOffice;
 const subtitle={get nextElementSibling(){return visible},textContent:'synthetic'};
 function makeForm(){
  const fields={name:{value:'',setCustomValidity(){}},phone:{value:'',setCustomValidity(){}},message:{value:''},marketingConsent:{checked:false}};
  const btn={disabled:false,textContent:'send'};
  return {fields,btn,elements:Object.values(fields),cloneNode:makeForm,replaceWith(next){visible=next;},
   reset(){for(const field of this.elements) {field.value='';field.checked=false;}},
   querySelector(sel){return sel.startsWith('button')?btn:fields[sel.match(/name="([^"]+)"/)?.[1]];}};
 }
 visible=makeForm();
 f.ctx.document.getElementById=()=>subtitle;f.ctx.closeModalBtn=()=>{closed=true;};
 f.ctx.fetch=async url=>url.includes('formsubmit')?{ok:false}:new Promise(resolve=>{resolveOffice=resolve;});
 const open=id=>{f.ctx.currentPropertyId=id;f.ctx.selectInquiryForm(id);return visible;};
 const first=open(42);
 first.fields.name.value='synthetic';first.fields.phone.value='050-123-4567';
 first.fields.message.value='only 42';first.fields.marketingConsent.checked=true;
 const pending=f.ctx.submitModalForm({target:first,preventDefault(){}});
 await new Promise(resolve=>setImmediate(resolve));
 const second=open(43);
 assert.equal(second.fields.message.value,'');assert.equal(second.fields.marketingConsent.checked,false);
 assert.equal(second.btn.disabled,false);assert.equal(first.btn.disabled,true);
 second.fields.message.value='only 43';
 assert.equal(open(42).fields.message.value,'only 42');
 first.fields.message.value='new draft for 42';
 open(43);resolveOffice({ok:true,json:async()=>({ok:true,saved:true,receipt:'a'.repeat(32)})});await pending;
 assert.equal(visible.fields.message.value,'only 43');
 assert.equal(closed,false);assert.deepEqual(f.toasts,[]);
 assert.equal(open(42).fields.message.value,'new draft for 42');
 assert.equal(first.btn.disabled,false);
});

for (const handler of ['submitForm','submitModalForm']) {
 test(handler+' keeps the Office key after email-only success and a malformed Office response', async()=>{
  const f=setup(handler,'050-123-4567'), keys=[];
  f.ctx.crypto=require('node:crypto').webcrypto;
  f.ctx.fetch=async (url,init)=>{
   if(url.includes('formsubmit'))return {ok:true,json:async()=>({success:keys.length===1})};
   keys.push(JSON.parse(init.body).idempotency_key);
   if(keys.length===1)throw Error('lost reply');
   return {ok:true,json:async()=>keys.length===2?{}:{ok:true,saved:true,receipt:'a'.repeat(32)}};
  };
  await f.submit();await f.submit();await f.submit();await f.submit();
  assert.equal(keys[1],keys[0]);assert.equal(keys[2],keys[0]);assert.notEqual(keys[3],keys[0]);
  assert.match(f.toasts[1],/שגיאה/);
 });
}

for (const handler of ['submitForm','submitModalForm']) {
 test(handler+' retries Office without duplicating an unconfirmed email after reload',async()=>{
  const storage=new Map(), keys=[];
  let emails=0;
  async function submit(){
   const f=setup(handler,'050-123-4567');
   Object.assign(f.ctx,{crypto:require('node:crypto').webcrypto,TextEncoder,
    sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    fetch:async(url,init)=>{
     if(url.includes('formsubmit')){emails++;throw Error('lost acknowledgement');}
     keys.push(JSON.parse(init.body).idempotency_key);
     if(keys.length===1)throw Error('lost acknowledgement');
     return {ok:true,json:async()=>({ok:true,saved:true,receipt:'b'.repeat(32)})};
    }});
   await f.submit();return f;
  }
  await submit();const retry=await submit();
  assert.equal(emails,1);assert.equal(keys[0],keys[1]);assert.equal(retry.form.resetCalled,true);
  await submit();assert.equal(emails,2);assert.notEqual(keys[2],keys[1]);
 });
 test(handler+' permits a second email after an explicit refusal',async()=>{
  const f=setup(handler,'050-123-4567');let attempts=0;
  f.ctx.fetch=async url=>url.includes('formsubmit')?{ok:true,json:async()=>({success:++attempts===2})}:{ok:false};
  await f.submit();await f.submit();assert.equal(attempts,2);assert.equal(f.form.resetCalled,true);
 });
}
test('general form retains edits made while an earlier request is pending',async()=>{
 const f=setup('submitForm','050-123-4567');
 const message=f.form.querySelector('[name="message"]');
 f.form.elements=[message];message.value='original';
 const posted=f.submit();message.value='next draft';await posted;
 assert.ok(!f.form.resetCalled);
});
