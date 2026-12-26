/* Public write-only intake. No Office session, CRM reader, or private key. */
(function (root) {
  'use strict';
  // Enable only after Office production intake and canonical readback pass.
  const INTAKE_READY = true;
  const ENDPOINT = 'https://forms.mavorealestate.com/public/search-requests';
  const BOT_WA_NUMBER = '972535542002';
  const OFFICE_WA_NUMBER = '972548026123';
  const REQUIREMENTS={parking:'חניה',balcony:'מרפסת',elevator:'מעלית',protected_space:'ממ״ד בדירה'};
  // Minimal inline catalog for zero-wait quick picks and Studio Atlas; exact canonical IDs matching 2026-10-08.
  const QUICK_CATALOG={
    version:'2026-10-08',
    cities:[
      {id:'5000',name:'תל אביב-יפו'},
      {id:'6200',name:'בת ים'},
      {id:'8600',name:'רמת גן'},
      {id:'6300',name:'גבעתיים'},
      {id:'6600',name:'חולון'}
    ],
    areas:[
      {id:'tlv:37',city_id:'5000',name:'לב תל-אביב',display_name:'לב תל אביב'},
      {id:'tlv:52',city_id:'5000',name:'פלורנטין'},
      {id:'tlv:39',city_id:'5000',name:'נוה צדק',display_name:'נווה צדק'},
      {id:'tlv:30',city_id:'5000',name:'הצפון הישן - החלק הצפוני'},
      {id:'tlv:31',city_id:'5000',name:'הצפון הישן-החלק הדרומי'},
      {id:'tlv:33',city_id:'5000',name:'הצפון החדש - החלק הצפוני'},
      {id:'tlv:34',city_id:'5000',name:'הצפון החדש-סביבת ככר המדינה'},
      {id:'tlv:35',city_id:'5000',name:'הצפון החדש-החלק הדרומי'},
      {id:'tlv:38',city_id:'5000',name:'כרם התימנים'},
      {id:'tlv:40',city_id:'5000',name:'גני שרונה'},
      {id:'tlv:32',city_id:'5000',name:'בבלי'},
      {id:'tlv:42',city_id:'5000',name:'צפון יפו'},
      {id:'tlv:44',city_id:'5000',name:'יפו העתיקה,נמל יפו',display_name:'יפו העתיקה'},
      {id:'tlv:10',city_id:'5000',name:'רמת-אביב',display_name:'רמת אביב'}
    ]
  };
  const QUICK_PICKS=[
    {label:'לב תל אביב',city_id:'5000',area_ids:['tlv:37']},
    {label:'פלורנטין',city_id:'5000',area_ids:['tlv:52']},
    {label:'נווה צדק',city_id:'5000',area_ids:['tlv:39']},
    {label:'הצפון הישן',city_id:'5000',area_ids:['tlv:30','tlv:31']},
    {label:'הצפון החדש',city_id:'5000',area_ids:['tlv:33','tlv:34','tlv:35']},
    {label:'כרם התימנים',city_id:'5000',area_ids:['tlv:38']},
    {label:'גני שרונה',city_id:'5000',area_ids:['tlv:40']},
    {label:'בבלי',city_id:'5000',area_ids:['tlv:32']},
    {label:'יפו',city_id:'5000',area_ids:['tlv:42','tlv:44']},
    {label:'רמת אביב',city_id:'5000',area_ids:['tlv:10']},
    {label:'כל תל אביב',city_id:'5000',whole_city:true},
    {label:'בת ים',city_id:'6200',whole_city:true},
    {label:'רמת גן',city_id:'8600',whole_city:true},
    {label:'גבעתיים',city_id:'6300',whole_city:true},
    {label:'חולון',city_id:'6600',whole_city:true}
  ];
  function parseRooms(value) {
    const text=String(value??'').trim();
    if (!text) return null;
    const n=Number(text);
    if (!Number.isFinite(n)||n<=0||n>30) return null;
    return n;
  }
  function parseMoveIn(value) {
    const text=String(value??'').trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(text)?text:'';
  }
  function buildSearch({deal,category,budget,geography,requirements,rooms_min=null,move_in='',extra_notes=''}) {
    const labels=requirements.map(r=>REQUIREMENTS[r]).filter(Boolean);
    const reqNote=labels.length?'דרישות חובה: '+labels.join(', ')+'.':'';
    const userNote=String(extra_notes||'').trim().slice(0,400);
    const notes=[reqNote,userNote].filter(Boolean).join(' ');
    const parsedRooms=category==='residential'?parseRooms(rooms_min):null;
    return {deal_type:deal,category,property_type:'',...geography,budget_max:parseBudget(budget),rooms_min:parsedRooms,move_in:parseMoveIn(move_in),requirements:[...requirements],notes};
  }
  function phoneValid(value) { return /^(?:0|972|\+972)5\d{8}$/.test(String(value).replace(/[\s()-]/g,'')); }
  function parseBudget(value) {
    const text=String(value).trim();
    if (!text) return null;
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)\s*₪?$/.test(text)) throw new Error('יש להזין תקציב בספרות בלבד, למשל 5,000.');
    const n=Number(text.replace(/[,₪\s]/g,''));
    if (!Number.isSafeInteger(n)||n<=0||n>1000000000) throw new Error('יש להזין תקציב גדול מאפס ועד מיליארד ₪.');
    return n;
  }
  function safeGroups(groups) {
    if (!Array.isArray(groups)) return [];
    return groups.filter(g=>g && typeof g.name==='string' && g.name.length<=200 && typeof g.url==='string' && /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{15,40}$/.test(g.url)).slice(0,12);
  }
  // Commercial searches, and notes that ask for a whole building or a sublet, are handled by Maor in person.
  const OFFICE_DIRECT_RE=/(?:^|[^\u0590-\u05ff])(?:בניינים|בניי?ן\s+(?:שלם|משרדים|מסחרי|למכירה|להשכרה|להשקעה)|מבנה\s+(?:שלם|מסחרי|משרדים|להשקעה|למכירה|להשכרה)|[בלה]?(?:צד\s+ג['׳]?|סאבלט|סבלט|(?:שכירות|השכרת|שכירויות|השכרות)\s+משנה))(?:$|[^\u0590-\u05ff])|^(?!.*(?:דירה|דירת|חדר|סטודיו|פנטהאוז|דופלקס|apartment|flat|studio|room)).*(?:בניי?ן\s+(?:מגורים|לשימור)|כל\s+הבניי?ן|residential\s+building)|\b(?:(?:whole|entire|office)\s+building|building\s+for\s+(?:sale|rent)|sub-?let)\b/i;
  // A note is a request in the visitor's words, so it also covers "looking for an office", unless it describes a home.
  const NOTE_REQUEST_RE=/(?:^|[^\u0590-\u05ff])(?:מחפש(?:ת|ים|ות)?|לקנות|לרכוש|לשכור|צריך|צריכה)\s+(?:את\s+)?(?:גם\s+)?ה?(?:בניי?ן|משרד|משרדים|חנות|חנויות|קליניקה|שטח\s+מסחרי|נכס\s+מסחרי)(?:$|[^\u0590-\u05ff])|(?:^|[^\u0590-\u05ff])(?:משרד|חנות|קליניקה)\s+(?:להשכרה|למכירה)/;
  const NOTE_HOME_RE=/(?:^|[^\u0590-\u05ff])[הבלו]?(?:דירה|דירת)(?:$|[^\u0590-\u05ff])|חדרים|סטודיו|פנטהאוז/;
  const NOTE_REFUSED_RE=/(?:^|[^\u0590-\u05ff])(?:לא|בלי|ללא)(?:\s+(?:רוצה|מחפש(?:ת|ים|ות)?|צריך|צריכה))?\s+(?:ל|ב)?(?:סאבלט|סבלט|צד\s+ג['׳]?|(?:שכירות|השכרת|שכירויות|השכרות)\s+משנה|בניי?ן(?:\s+(?:שלם|משרדים|מגורים|מסחרי))?|משרד(?:ים)?|חנות|קליניקה)(?=$|[^\u0590-\u05ff])/g;
  function officeDirect({category,notes}) {
    if (category==='commercial') return true;
    const text=String(notes||'').replace(NOTE_REFUSED_RE,' ');
    return OFFICE_DIRECT_RE.test(text)||(NOTE_REQUEST_RE.test(text)&&!NOTE_HOME_RE.test(text));
  }
  function updatesLink({requested,routing,category,notes}) {
    if (officeDirect({category,notes})) return 'https://wa.me/'+OFFICE_WA_NUMBER+'?text='+encodeURIComponent(category==='commercial'?'היי, השארתי באתר בקשה לנכס מסחרי':'היי, השארתי באתר בקשה ואשמח לדבר עליה');
    // Active Mavo WhatsApp bot number (9j84l8, +972-53-554-2002). No applicant data in URL.
    return requested===true && routing==='active_search'
      ? 'https://wa.me/'+BOT_WA_NUMBER+'?text='+encodeURIComponent('עדכוני נכסים') : '';
  }
  if (typeof module==='object' && module.exports) module.exports={phoneValid,parseBudget,parseRooms,parseMoveIn,safeGroups,updatesLink,buildSearch,QUICK_PICKS,QUICK_CATALOG};
  if (!root || !root.document) return;
  const doc=root.document, $=id=>doc.getElementById(id), form=$('search-form');
  const panels=[...form.querySelectorAll('.step-panel')];
  const quickSelection=root.MavoRegions?root.MavoRegions.createSelection({...QUICK_CATALOG,version:form.dataset.regionVersion||QUICK_CATALOG.version}):null;
  const emptyRegions={
    describe:()=>[],
    serialize:()=>({catalog_version:form.dataset.regionVersion,locations:[],cities:[],areas:[]})
  };
  let step=0, busy=false, fallbackKey=null, regionSelection=quickSelection||emptyRegions, regionDrawer=null;
  let studioTheme=((new Date()).getHours()<6||(new Date()).getHours()>=19)?'night':'day';
  const selected=name=>form.querySelector(`input[name="${name}"]:checked`)?.value || '';
  function showError(message) { $('form-error').textContent=message; $('form-error').hidden=false; $('form-error').scrollIntoView({block:'center',behavior:'auto'}); }
  function clearError() { $('form-error').hidden=true; }

  // iOS Safari virtual keyboard viewport tracker (single root helper; clears residual iOS 26 offset on blur).
  (function bindKeyboardViewport(){
    const vv=root.visualViewport;if(!vv)return;
    const isField=el=>Boolean(el&&el.matches&&el.matches('input:not([type=checkbox]):not([type=radio]),textarea,select'));
    const sync=()=>{
      const focused=isField(doc.activeElement);
      const shrink=root.innerHeight-vv.height;
      const open=focused&&shrink>100;
      if(open){
        doc.documentElement.dataset.keyboard='1';
        doc.documentElement.style.setProperty('--visible-top',Math.max(0,Math.round(vv.offsetTop))+'px');
        doc.documentElement.style.setProperty('--visible-height',Math.round(vv.height)+'px');
      }else if(!focused||shrink<=48){
        delete doc.documentElement.dataset.keyboard;
        doc.documentElement.style.removeProperty('--visible-top');
        doc.documentElement.style.removeProperty('--visible-height');
      }
    };
    vv.addEventListener('resize',sync,{passive:true});
    vv.addEventListener('scroll',sync,{passive:true});
    doc.addEventListener('focusin',sync,{passive:true});
    doc.addEventListener('focusout',()=>setTimeout(sync,60),{passive:true});
  })();

  function go(next) {
    clearError();step=next;panels.forEach((p,i)=>p.hidden=i!==step);
    doc.querySelectorAll('.steps li').forEach((li,i)=>{if(i===step)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');});
    if (step===1) updateSummary();
    panels[step].querySelector('h2').focus({preventScroll:true});form.scrollIntoView({block:'start',behavior:'auto'});
  }
  function criteria() {
    return buildSearch({
      deal:selected('deal_type'),
      category:selected('category'),
      budget:$('budget').value,
      geography:regionSelection.serialize(),
      requirements:[...form.querySelectorAll('input[name="requirements"]:checked')].map(i=>i.value),
      rooms_min:selected('rooms_min'),
      move_in:$('move-in')?.value||'',
      extra_notes:$('extra-notes')?.value||''
    });
  }
  function updateBudget() {
    const deal=selected('deal_type');
    if(!deal){
      $('budget-label').textContent='תקציב מרבי';
      $('budget').placeholder='לדוגמה: 6,500 או 2,800,000…';
      return;
    }
    const rent=deal!=='buy';
    $('budget-label').textContent=rent?'תקציב מרבי לחודש':'תקציב מרבי לקנייה';
    $('budget').placeholder=rent?'לדוגמה: 6,500…':'לדוגמה: 2,500,000…';
  }
  function updateCategory() {
    const commercial=selected('category')==='commercial';
    if($('rooms-fieldset'))$('rooms-fieldset').hidden=commercial;
  }
  function updateSummary() {
    const s=criteria();
    const roomsLabel=s.rooms_min?(s.rooms_min===1?'חדר ומעלה':s.rooms_min+' חדרים ומעלה'):'';
    const moveLabel=s.move_in?'כניסה: '+s.move_in:'';
    $('search-summary').textContent=[
      s.deal_type==='rent'?'שכירות':'קנייה',
      s.category==='commercial'?'מסחרי':'',
      roomsLabel,
      ...regionSelection.describe(),
      'עד '+s.budget_max.toLocaleString('en-US')+' ₪'+(s.deal_type==='rent'?' לחודש':''),
      moveLabel,
      s.notes
    ].filter(Boolean).join(' · ');
  }
  function validate(current) {
    if(current===0) {
      if(!selected('deal_type')){showError('בחרו קנייה או שכירות.');return false;}
      if(!regionSelection || $('region-picker').getAttribute('aria-busy')==='true'){showError('רשימת האזורים טרם נטענה. לחצו על ניסיון נוסף לפני שממשיכים.');return false;}
      try{if(parseBudget($('budget').value)===null)throw new Error('מה התקציב המרבי שלכם?');}catch(e){showError(e.message);$('budget').focus();return false;}
    }
    if(current===1) {
      if(!$('name').value.trim()) {showError('מה השם שלכם?');$('name').focus();return false;}
      if(!phoneValid($('phone').value)) {showError($('phone').value.trim()?'יש להזין מספר נייד ישראלי תקין.':'חובה להזין מספר טלפון כדי שנוכל לחזור אליכם.');$('phone').focus();return false;}
      if(!$('privacy-accepted').checked){showError('יש לאשר את מדיניות הפרטיות לצורך טיפול בבקשה.');$('privacy-accepted').focus();return false;}
    }
    return true;
  }
  function payload() {
    return {schema_version:1,contact:{name:$('name').value.trim(),phone:$('phone').value.trim(),email:''},search:criteria(),consent:{privacy_version:'2026-10-02',privacy_accepted:$('privacy-accepted').checked,updates:$('updates').checked,marketing:$('marketing').checked,marketing_version:'2026-10-02'},source:'mavo_public_search',website:$('website').value};
  }
  async function requestKey(body) {
    const hash=[...new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body))))].map(b=>b.toString(16).padStart(2,'0')).join('');
    let previous=fallbackKey;
    try{previous=JSON.parse(root.sessionStorage.getItem('mavo-intake-retry')||'null')||previous;}catch{}
    if(previous?.hash===hash)return previous.key;
    const item={hash,key:root.crypto.randomUUID()};fallbackKey=item;
    // Store only an opaque retry key and hash, never names/phone/search criteria.
    try{root.sessionStorage.setItem('mavo-intake-retry',JSON.stringify(item));}catch{}
    return item.key;
  }
  function success(data) {
    form.hidden=true;doc.querySelector('.steps').hidden=true;$('success').hidden=false;
    $('success-routing').textContent=data.routing==='active_search'?'החיפוש נשמר לטיפול במשרד.':'הפנייה נשמרה. בשלב זה לא נפתח חיפוש אישי פעיל.';
    const groups=safeGroups(data.groups);$('groups').replaceChildren();
    groups.forEach(g=>{const li=doc.createElement('li'),a=doc.createElement('a');a.href=g.url;a.textContent=g.name;a.target='_blank';a.rel='noopener noreferrer';li.append(a);$('groups').append(li);});
    $('groups-section').hidden=!groups.length;$('no-groups').hidden=!!groups.length;
    const category=selected('category'),notes=$('extra-notes')?.value||'',office=officeDirect({category,notes});
    $('success-next').textContent=office?'הפרטים נשמרו במערכת המשרד של מבוא נכסים, ומאור יחזור אליכם אישית.':'הפרטים נשמרו במערכת המשרד של מבוא נכסים, והבוט שלנו יחזור אליכם בוואטסאפ עם דירות מתאימות.';
    $('handoff-title').textContent=office?'לדבר ישירות עם מאור':'להתחיל ישר בוואטסאפ עם הבוט';
    $('handoff-hint').textContent=office?'בבקשות כאלה מאור מטפל אישית. אפשר לכתוב לו עכשיו בוואטסאפ.':'אפשר לפתוח עכשיו את השיחה עם הבוט שלנו בוואטסאפ ולאשר קבלת עדכונים אוטומטיים על דירות חדשות. אפשר להפסיק בכל עת בכתיבת ״הסר״.';
    $('updates-link').textContent=office?'וואטסאפ למאור':'מעבר לבוט בוואטסאפ';
    const handoff=updatesLink({requested:$('updates').checked,routing:data.routing,category,notes});
    $('updates-handoff').hidden=!handoff;
    if(handoff)$('updates-link').href=handoff;else $('updates-link').removeAttribute('href');
    $('success-title').focus();$('success').scrollIntoView({block:'center',behavior:'auto'});
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;
    if(step<1){if(validate(step))go(step+1);return;}
    if(!INTAKE_READY){showError('הטופס עדיין לא פתוח לשליחה. אפשר לפנות למשרד בטלפון 054-802-6123.');return;}
    if(!validate(1))return;
    busy=true;clearError();form.querySelectorAll('button').forEach(b=>b.disabled=true);$('submit-button').textContent='שומרים את הבקשה…';
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),20000);
    try {
      const body=payload();body.idempotency_key=await requestKey(body);
      const response=await root.fetch(ENDPOINT,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
      if(!response.ok)throw new Error(response.status===429?'יש כרגע יותר מדי ניסיונות. המתינו כמה דקות ונסו שוב.':response.status===422?'חלק מהפרטים לא התקבלו. בדקו את השדות ונסו שוב.':response.status===409?'הבקשה השתנתה בזמן השליחה. רעננו את הדף ונסו שוב.':'לא הצלחנו לקבל אישור שמירה מהמשרד. הפרטים נשארו כאן; אפשר לנסות שוב בעוד רגע.');
      const data=await response.json();
      if(data.ok!==true||data.saved!==true||typeof data.receipt!=='string'||!data.receipt||!['lead_only','active_search'].includes(data.routing))throw new Error('לא התקבל אישור שמירה תקין מהמשרד. אפשר לנסות שוב בלי ליצור פנייה כפולה.');
      success(data);
    }catch(error){showError(error.name==='AbortError'||error instanceof TypeError?'החיבור נקטע או שהשרת לא זמין. לא התקבל אישור שמירה. אפשר לנסות שוב — הבקשה תישלח עם אותו מזהה כדי למנוע כפילות.':error.message);}
    finally{clearTimeout(timeout);busy=false;form.querySelectorAll('button').forEach(b=>b.disabled=false);$('submit-button').textContent='שליחת הבקשה';$('submit-button').disabled=!INTAKE_READY;}
  });
  form.querySelectorAll('.next').forEach(b=>b.onclick=()=>{if(validate(step)){updateBudget();go(step+1);}});
  form.querySelectorAll('.previous').forEach(b=>b.onclick=()=>go(step-1));

  form.querySelectorAll('[name="deal_type"]').forEach(i=>i.onchange=()=>{clearError();updateBudget();});
  form.querySelectorAll('[name="category"]').forEach(i=>i.onchange=()=>{clearError();updateCategory();});
  $('budget').addEventListener('input',clearError);
  $('budget').addEventListener('blur',()=>{try{const n=parseBudget($('budget').value);if(n!==null)$('budget').value=n.toLocaleString('en-US');}catch{}updateBudget();});
  $('another-search').onclick=()=>{
    const contact=['name','phone'].map(id=>$(id).value);form.reset();['name','phone'].forEach((id,i)=>$(id).value=contact[i]);
    if(regionDrawer)regionDrawer.clear();else regionSelection?.clear?.();
    refreshRegions();updateBudget();updateCategory();fallbackKey=null;
    try{root.sessionStorage.removeItem('mavo-intake-retry');}catch{}
    $('success').hidden=true;form.hidden=false;doc.querySelector('.steps').hidden=false;go(0);
  };

  function isQuickActive(pick){
    if(!regionSelection?.isWholeCity)return false;
    if(pick.whole_city)return regionSelection.isWholeCity(pick.city_id);
    return !regionSelection.isWholeCity(pick.city_id)&&pick.area_ids.every(id=>{try{return regionSelection.isSelected(id);}catch{return false;}});
  }
  function toggleQuickPick(pick){
    if(!regionSelection?.toggleWholeCity)return;
    clearError();
    if(pick.whole_city){
      regionSelection.toggleWholeCity(pick.city_id);
    }else{
      const active=isQuickActive(pick);
      if(active){pick.area_ids.forEach(id=>regionSelection.removeArea(id));}
      else{
        if(regionSelection.isWholeCity(pick.city_id))regionSelection.removeCity(pick.city_id);
        pick.area_ids.forEach(id=>{if(!regionSelection.isSelected(id))regionSelection.toggleArea(id);});
      }
    }
    if(regionDrawer)regionDrawer.setValue(regionSelection.serialize());
    else refreshRegions();
  }

  // Render interactive real-coordinate Tel Aviv Studio Atlas SVG (zero extra network requests).
  const studioZones=[];
  function renderStudioAtlas(){
    const host=$('studio-atlas-host'), data=root.MAVO_STUDIO_ATLAS;
    if(!host||!data)return;
    const NS='http://www.w3.org/2000/svg';
    const svg=doc.createElementNS(NS,'svg');
    svg.setAttribute('viewBox',data.viewBox);
    svg.setAttribute('class','studio-atlas-svg');
    svg.setAttribute('role','group');
    svg.setAttribute('aria-label','מפת שכונות תל אביב-יפו לבחירה');
    if(data.seaPath){
      const sea=doc.createElementNS(NS,'path');
      sea.setAttribute('d',data.seaPath);sea.setAttribute('class','studio-sea-poly');
      svg.append(sea);
    }
    const seaTag=doc.createElementNS(NS,'text');
    seaTag.setAttribute('x','58');seaTag.setAttribute('y','215');seaTag.setAttribute('text-anchor','middle');
    seaTag.setAttribute('class','studio-sea-tag');seaTag.textContent='הים התיכון';
    svg.append(seaTag);
    const bg=doc.createElementNS(NS,'path');
    bg.setAttribute('d',data.bg);bg.setAttribute('class','studio-atlas-bg');
    svg.append(bg);
    const labelsLayer=doc.createElementNS(NS,'g');
    const hoverLabel=$('studio-hover-label');
    data.groups.forEach(group=>{
      const pick={label:group.label,city_id:group.city_id,area_ids:group.ids};
      const g=doc.createElementNS(NS,'g');
      g.setAttribute('class','studio-zone');
      g.setAttribute('role','button');
      g.setAttribute('tabindex','0');
      g.setAttribute('aria-label','בחירת '+group.label);
      g.setAttribute('aria-pressed','false');
      const path=doc.createElementNS(NS,'path');
      path.setAttribute('d',group.d);
      g.append(path);
      if(group.leader){
        const line=doc.createElementNS(NS,'line');
        line.setAttribute('x1',group.cx);line.setAttribute('y1',group.cy);
        line.setAttribute('x2',group.lx);line.setAttribute('y2',group.ly);
        line.setAttribute('class','studio-zone-leader');
        const dot=doc.createElementNS(NS,'circle');
        dot.setAttribute('cx',group.cx);dot.setAttribute('cy',group.cy);dot.setAttribute('r','2.6');
        dot.setAttribute('class','studio-zone-dot');
        labelsLayer.append(line,dot);
      }
      const txt=doc.createElementNS(NS,'text');
      txt.setAttribute('x',group.lx);txt.setAttribute('y',group.ly);
      txt.setAttribute('text-anchor','middle');txt.setAttribute('dominant-baseline','middle');
      txt.setAttribute('class','studio-zone-label');
      txt.textContent=group.label;
      labelsLayer.append(txt);
      const activate=()=>toggleQuickPick(pick);
      const onEnter=()=>{g.classList.add('is-hover');if(hoverLabel)hoverLabel.textContent=group.label+(isQuickActive(pick)?' · נבחר בחיפוש':' · לחצו לבחירה');};
      const onLeave=()=>{g.classList.remove('is-hover');if(hoverLabel)hoverLabel.textContent='לחצו על שכונה לבחירה ישירה';};
      [g,txt].forEach(el=>{
        el.addEventListener('click',activate);
        el.addEventListener('pointerenter',onEnter);
        el.addEventListener('pointerleave',onLeave);
      });
      g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate();}});
      studioZones.push({pick,el:g,labelEl:txt});
      svg.append(g);
    });
    svg.append(labelsLayer);
    host.replaceChildren(svg);
  }

  function applyStudioTheme(theme){
    studioTheme=theme==='day'?'day':'night';
    const studio=$('map-studio');
    if(studio)studio.dataset.theme=studioTheme;
    doc.querySelectorAll('[data-studio-theme]').forEach(btn=>{
      btn.setAttribute('aria-pressed',String(btn.dataset.studioTheme===studioTheme));
    });
  }
  doc.querySelectorAll('[data-studio-theme]').forEach(btn=>{
    btn.onclick=()=>{
      applyStudioTheme(btn.dataset.studioTheme);
      if(regionDrawer?.setTheme)regionDrawer.setTheme(studioTheme==='night');
    };
  });
  doc.querySelectorAll('[data-studio-city]').forEach(btn=>{
    btn.onclick=()=>toggleQuickPick({label:btn.textContent,city_id:btn.dataset.studioCity,whole_city:true});
  });

  const quickButtons=[];
  function renderQuickPicks(){
    const host=$('quick-regions');if(!host||!quickSelection)return;
    host.replaceChildren();quickButtons.length=0;
    const frag=doc.createDocumentFragment();
    QUICK_PICKS.forEach(pick=>{
      const btn=doc.createElement('button');btn.type='button';btn.className='quick-region-pill'+(pick.whole_city?' quick-city-pill':'');
      btn.textContent=pick.label;btn.setAttribute('aria-pressed','false');
      btn.onclick=()=>toggleQuickPick(pick);
      quickButtons.push({pick,btn});frag.append(btn);
    });
    host.append(frag);
  }
  function syncVisualSelection(count){
    quickButtons.forEach(({pick,btn})=>btn.setAttribute('aria-pressed',String(isQuickActive(pick))));
    const wholeTlv=Boolean(regionSelection?.isWholeCity?.('5000'));
    studioZones.forEach(({pick,el,labelEl})=>{
      const on=wholeTlv||isQuickActive(pick);
      el.setAttribute('aria-pressed',String(on));
      if(labelEl)labelEl.dataset.selected=String(on);
    });
    doc.querySelectorAll('[data-studio-city]').forEach(btn=>{
      btn.setAttribute('aria-pressed',String(Boolean(regionSelection?.isWholeCity?.(btn.dataset.studioCity))));
    });
    if($('studio-count'))$('studio-count').textContent=count?count+(count===1?' אזור נבחר':' אזורים נבחרו'):'ללא הגבלת אזור';
  }
  const AREA_LABELS={'tlv:37':'לב תל אביב','tlv:39':'נווה צדק','tlv:10':'רמת אביב'};
  function closeChipIcon(){
    const NS='http://www.w3.org/2000/svg',s=doc.createElementNS(NS,'svg');
    s.setAttribute('viewBox','0 0 24 24');s.setAttribute('width','12');s.setAttribute('height','12');
    s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','2.4');
    s.setAttribute('stroke-linecap','round');s.setAttribute('aria-hidden','true');
    const p=doc.createElementNS(NS,'path');p.setAttribute('d','M18 6 6 18M6 6l12 12');s.append(p);
    return s;
  }
  function refreshRegions(){
    if(!regionSelection)return;
    const value=regionDrawer?regionDrawer.getValue():regionSelection.serialize(), list=$('selected-regions');list.replaceChildren();
    function chip(text,onRemove){const li=doc.createElement('li'),b=doc.createElement('button'),lbl=doc.createElement('span');b.type='button';lbl.textContent=text;b.append(lbl,closeChipIcon());b.setAttribute('aria-label','הסרת '+text);b.onclick=()=>{onRemove();if(regionDrawer)regionDrawer.setValue(regionSelection.serialize());else refreshRegions();$('selection-count').focus({preventScroll:true});};li.append(b);list.append(li);}
    value.locations.forEach(location=>{
      const city=regionSelection.city(location.city_id);
      if(location.whole_city)chip('כל '+city.name,()=>regionSelection.removeCity(city.id));
      else location.area_ids.forEach(id=>{const a=regionSelection.area(id);chip((AREA_LABELS[a.id]||a.display_name||a.name)+' · '+city.name,()=>regionSelection.removeArea(id));});
    });
    const count=value.locations.reduce((n,l)=>n+(l.whole_city?1:l.area_ids.length),0);
    $('selection-count').textContent=count?count+' בחירות בחיפוש שלכם':'ללא הגבלת אזור';$('clear-regions').hidden=!count;
    syncVisualSelection(count);
  }
  // Pre-warm MapLibre JS on hover/focus of map triggers without fetching the region catalog before click.
  const prewarmMap=()=>root.MavoRegionDrawer?.preloadMap?.().catch(()=>{});
  [$('open-map'),$('studio-open-map')].filter(Boolean).forEach(el=>{
    el.addEventListener('pointerenter',prewarmMap,{once:true,passive:true});
    el.addEventListener('focus',prewarmMap,{once:true,passive:true});
    el.onclick=()=>regionDrawer?regionDrawer.open():loadRegions();
  });
  $('clear-regions').onclick=()=>{if(regionDrawer)regionDrawer.clear();else{regionSelection?.clear?.();refreshRegions();}$('selection-count').focus({preventScroll:true});};
  async function loadRegions(){
    if($('region-picker').getAttribute('aria-busy')==='true')return;
    const previousValue=regionSelection?.serialize?.();
    $('region-picker').setAttribute('aria-busy','true');$('region-loading').hidden=false;$('region-loading').textContent='טוענים מפה ושכונות…';$('retry-regions').hidden=true;$('open-map').disabled=true;
    try{
      regionDrawer=await root.MavoRegionDrawer.create({
        onChange(){clearError();refreshRegions();},
        getTheme:()=>studioTheme,
        onThemeChange(t){applyStudioTheme(t);}
      });
      regionSelection=regionDrawer.selection;
      if(previousValue?.locations?.length)regionDrawer.setValue(previousValue);
      $('region-loading').hidden=true;$('open-map').disabled=false;clearError();refreshRegions();
      $('open-map').focus({preventScroll:true});
      regionDrawer.open();
    }catch{$('region-loading').textContent='רשימת האזורים לא נטענה. אפשר לנסות שוב או להשתמש בבחירה המהירה.';$('retry-regions').hidden=false;$('open-map').disabled=false;}
    finally{$('region-picker').setAttribute('aria-busy','false');}
  }
  $('retry-regions').onclick=loadRegions;
  $('connection-status').hidden=INTAKE_READY;
  $('submit-button').disabled=!INTAKE_READY;
  applyStudioTheme(studioTheme);
  renderStudioAtlas();
  renderQuickPicks();
  refreshRegions();
  updateBudget();
  updateCategory();
})(typeof window==='undefined'?null:window);
