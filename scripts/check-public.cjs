// Run after npm run check with Playwright, sharp, Chromium and WebKit available.
// All requests are intercepted locally. No external data or form submission.
'use strict';
const {chromium,webkit}=require('playwright');
const {openFixture,rows}=require('./audit-public.cjs');
const assert=require('node:assert/strict');
const routes=['index.html','search.html','florentin.html','lev-hair.html','north-tel-aviv.html',
  'neve-tzedek.html','kerem-hateimanim.html','bat-yam.html','looking.html','index.html?prop=60'];
async function exercise(browser,width,route){
  const noPhotos=route.endsWith('?prop=60');
  const mapPage=route==='index.html'||route==='florentin.html';
  const inventory=noPhotos?[{...rows[0],photos:[]}]:mapPage?rows.map((row,i)=>({
    ...row,has_parking:i<3,has_elevator:i<2,has_shelter:i!==1
  })):rows;
  const touch=mapPage&&width<600;
  const {page,requests,errors}=await openFixture(browser,route,{width,inventory,touch});
  page.setDefaultTimeout(4500);
  const find=selector=>page.locator(selector).first();
  const click=selector=>find(selector).click();
  const escape=()=>page.keyboard.press('Escape');
  const ready=()=>page.waitForFunction(()=>window.getMavoCatalogSession&&!getMavoCatalogSession().current.loading);
  try{
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    assert.equal(await page.locator('main').count(),1);
    if(route==='looking.html'){
      await click('input[value="rent"] + span');
      await find('#budget').fill('6000');await click('.next');
      await find('#search-summary').waitFor();
      assert.match(await find('#search-summary').textContent(),/6,000/);
      assert.ok(!requests.some(r=>r.file.includes('neighborhood-catalog')));
      await click('.previous');await click('#open-map');
      await click('.mavo-region-drawer [data-view="list"]');
      await click('.mavo-region-whole');await find('.mavo-region-query input').fill('פלורנטין');
      await click('.mavo-region-done');await click('#open-map');
      assert.equal(await find('.mavo-region-query input').inputValue(),'');
      await click('.mavo-region-done');await click('.next');
      assert.match(await find('#search-summary').textContent(),/כל /);
      assert.equal(requests.filter(r=>r.file.includes('neighborhood-catalog')).length,1);
      return;
    }
    await ready();
    assert.ok(await page.evaluate(()=>{
      const toast=document.querySelector('.toast:not(.show)');
      return !toast||toast.getBoundingClientRect().left>=innerWidth;
    }),'inactive contact notice protrudes into the viewport');
    if(noPhotos){
      await find('#propModalOverlay.open').waitFor();
      assert.equal(await find('#galleryMain').getAttribute('data-lightbox'),'');
      await escape();return;
    }
    const cards=page.locator('.mavo-property-card');
    if(route==='search.html'){
      const openFilters=async()=>{if(!await find('#queryInput').isVisible())await click('#filterToggle');};
      await openFilters();await click('[data-rooms="3"]');await click('#amParking');
      await find('#priceMax').fill('8500');await find('#sortSelect').selectOption('price-desc');
      await page.reload();await ready();await openFilters();
      assert.equal(await find('#priceMax').inputValue(),'8500');assert.ok(await find('#amParking').isChecked());
      assert.equal(await find('#sortSelect').inputValue(),'price-desc');
      assert.equal(await find('[data-rooms="3"]').getAttribute('aria-pressed'),'true');
      await click('.reset-filters');assert.equal(await cards.count(),23);
      await find('#queryInput').fill('#62');assert.equal(await cards.count(),1);
      await find('#queryInput').fill('');await click('[data-mavo-save]');await click('[data-mavo-saved-filter]');
      assert.equal(await cards.count(),1);
      await click('[data-mavo-saved-filter]');await click('[data-mavo-compare]');
      await page.locator('[data-mavo-compare]').nth(1).click();
      await click('.mavo-compare-tray [data-open-comparison]');await escape();
      assert.equal(await page.locator('.mavo-comparison[open]').count(),0);return;
    }
    await click('#a11yToggle');await click('#a11yFontPlus');
    assert.equal(await find('#a11yFontLabel').textContent(),'110%');await click('#a11yReset');await escape();
    if(await cards.count()){
      await click('.mavo-card-title');await find('#galleryMain img[data-mavo-photo=ready]').waitFor();
      await click('#galleryMain');await find('#lightbox.open').waitFor();await escape();
      assert.equal(await page.locator('#propModalOverlay.open').count(),1);
      await escape();assert.equal(await page.locator('#propModalOverlay.open').count(),0);
      await page.waitForFunction(()=>document.activeElement.classList.contains('mavo-card-title'));
    }
    if(mapPage){
      await find('#mainMap,#hoodMap').scrollIntoViewIfNeeded();
      const total=route==='index.html'?23:7;
      const allIds=()=>page.evaluate(()=>{
        const ids=[];
        probeMap.eachLayer(m=>{if(m._mavoRows)ids.push(...m._mavoRows.map(p=>p.id));});
        return ids.sort((a,b)=>a-b);
      });
      await page.waitForFunction(()=>window.probeMap&&document.querySelector('.mavo-map-target'));
      const ids=inventory.slice(0,total).map(p=>p.id);
      assert.deepEqual(await allIds(),ids);
      assert.ok(await page.evaluate(()=>[...document.querySelectorAll('[data-mavo-map-style]')].every(link=>link.sheet?.cssRules.length)));
      assert.deepEqual(await page.locator('.map-kind-legend span').allTextContents(),['מגורים','מסחרי']);
      const activate=selector=>touch?find(selector).tap():click(selector);
      const verifyLabels=async()=>assert.ok(await page.locator('.mavo-map-target').evaluateAll(pins=>pins.every(pin=>{
        const label=pin.querySelector('.mavo-map-dot');
        return !/^נכס \d+/.test(pin.getAttribute('aria-label'))&&
          (label.classList.contains('map-cluster')?label.querySelector('.map-cluster-label').textContent==='נכסים':/^[\d,]+$/.test(label.textContent)&&pin.getAttribute('aria-label').includes('₪'));
      })));
      await verifyLabels();
      if(route==='index.html')assert.ok(await page.locator('.map-cluster').count()>0);
      const overview=await page.evaluate(()=>probeMap.getZoom());
      // Follow the same listing through each regrouping. No counts are property IDs.
      for(let step=0;step<8;step++){
        const [index,count,zoom]=await page.evaluate(id=>{
          let selected;
          probeMap.eachLayer(m=>{if(m._mavoRows?.some(p=>p.id===id))selected=m;});
          return [[...document.querySelectorAll('.mavo-map-target')].indexOf(selected.getElement()),selected._mavoRows.length,probeMap.getZoom()];
        },ids[0]);
        assert.ok(index>=0);
        await activate('.mavo-map-target >> nth='+index);
        if(count===1)break;
        await page.waitForFunction(z=>probeMap.getZoom()>z&&!probeMap._animatingZoom,zoom);
        assert.deepEqual(await allIds(),ids);
        await verifyLabels();
      }
      const preview=touch?'dialog.map-results[open]':'.leaflet-popup';
      const photo=async()=>{
        const img=find(preview+' .mavo-area-photo img[data-mavo-photo=ready]');
        await img.waitFor();
        assert.match(await img.getAttribute('src'),/^blob:/);
        return img.getAttribute('data-mavo-source-url');
      };
      const first=await photo();
      const listing=inventory.find(row=>row.photos[0]===first);
      assert.equal(listing.id,ids[0]);
      const second=new URL(listing.photos[1]).pathname.slice(1);
      assert.ok(!requests.some(r=>r.file.endsWith(second)),'unopened gallery slide was fetched');
      await activate('[data-map-photo-step="1"]');
      assert.equal(await photo(),listing.photos[1]);
      assert.deepEqual(requests.filter(r=>r.file.endsWith(second)).map(r=>r.file),['map-cover/'+second]);
      assert.equal(await find('.map-photo-controls span').textContent(),'2 / 12');
      await page.evaluate(()=>window.getMavoCatalogSession().refresh());
      assert.equal(await photo(),listing.photos[1]);
      // A failed still should be skipped in either direction for this preview.
      const broken=new URL(listing.photos[2]).pathname;
      const fourth=new URL(listing.photos[3]).pathname.slice(1);
      await page.route(url=>url.pathname.endsWith(broken),route=>route.abort());
      await activate('[data-map-photo-step="1"]');
      assert.equal(await photo(),listing.photos[3]);
      assert.equal(await find('.map-photo-controls span').textContent(),'3 / 11');
      assert.deepEqual(requests.filter(r=>r.file.endsWith(fourth)).map(r=>r.file),['map-cover/'+fourth]);
      await activate('[data-map-photo-step="-1"]');assert.equal(await photo(),listing.photos[1]);
      await activate('[data-map-photo-step="-1"]');assert.equal(await photo(),first);
      assert.equal(await page.locator('#propModalOverlay.open').count(),0);
      await activate(preview+' .mavo-area-property strong');
      await find('#propModalOverlay.open').waitFor();
      assert.equal(await find('#modalTitle').textContent(),listing.title);
      await escape();
      if(await page.locator('.mavo-map-back').count()){
        await activate('.mavo-map-back');
        await page.waitForFunction(z=>Math.abs(probeMap.getZoom()-z)<1e-6,overview);
        assert.deepEqual(await allIds(),ids);
      }
      const expected=async ids=>{
        assert.deepEqual(await page.locator('.prop-card:not(.hidden)').evaluateAll(cards=>cards.map(c=>+c.dataset.id).sort()),ids);
        assert.deepEqual(await allIds(),ids);
      };
      if(route==='index.html'){
        const hood=find('#mapHoods button:has-text("פלורנטין")');
        await hood.evaluate(el=>el.click());
        await find('.mavo-hood-outline').waitFor({state:'attached'});
        await expected([60,61,62,63,64,65,66]);
        assert.equal(await hood.getAttribute('aria-pressed'),'true');
        await find('#mapHoods button').evaluate(el=>el.click());
        await page.waitForFunction(()=>!document.querySelector('.mavo-hood-outline'));
        assert.deepEqual(await allIds(),ids);
      }
      // These three controls stay available with the advanced filters closed.
      const parking=find('label:has(#mapParking)');
      await parking.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      const y=(await parking.boundingBox()).y;
      await activate('label:has(#mapParking)');await expected([60,61,62]);
      assert.ok(Math.abs((await parking.boundingBox()).y-y)<4,'filtering moved the map out of view');
      assert.ok(await find('#catalogParking').isChecked());
      await activate('label:has(#catalogElevator)');await expected([60,61]);
      assert.ok(await find('#mapElevator').isChecked());
      // WebKit lays out off-screen cards after a jump, which moves the button under the tap.
      await find('.mavo-expand-map').evaluate(async el=>{
        for(let still=0,last;still<5;){
          el.scrollIntoView({block:'center',behavior:'instant'});
          await new Promise(requestAnimationFrame);
          const top=el.getBoundingClientRect().top;still=top===last?still+1:0;last=top;
        }
      });
      await activate('.mavo-expand-map');
      await activate('.mavo-map-view label:has(#mapShelter)');await expected([60]);
      assert.equal(await find('.mavo-map-dot').textContent(),'5,500');
      await activate('.mavo-view-bar button');
      assert.ok(await find('#catalogShelter').isChecked());
      await page.waitForFunction(()=>{
        const map=document.querySelector('#mainMap,#hoodMap').getBoundingClientRect();
        const pin=document.querySelector('.mavo-map-target')?.getBoundingClientRect();
        return pin&&pin.top>=map.top&&pin.bottom<=map.bottom&&pin.left>=map.left&&pin.right<=map.right;
      });
      await activate('.mavo-map-target');
      const amenities=find(preview+' .mavo-amenities');
      await amenities.waitFor();
      assert.deepEqual(await amenities.locator('span').allTextContents(),['חניה','מעלית','מרחב מוגן']);
      await activate(preview+' .mavo-area-property strong');
      await find('#propModalOverlay.open').waitFor();
      assert.match(await find('#modalFeatures').textContent(),/חניה.*מעלית.*מרחב מוגן/);
      await escape();
    }
  }catch(error){
    if(process.env.AUDIT_FAILURE_IMAGE)await page.screenshot({path:process.env.AUDIT_FAILURE_IMAGE});
    throw error;
  }finally{
    await page.close();
    assert.deepEqual(errors,[],route);
  }
}
async function checkTrackpad(page){
  const result=await page.evaluate(async()=>{
    const map=probeMap,el=map.getContainer(),rect=el.getBoundingClientRect(),y=scrollY;
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const wheel=(deltaX,deltaY,ctrlKey=false)=>{
      const event=new WheelEvent('wheel',{deltaX,deltaY,ctrlKey,bubbles:true,cancelable:true,
        clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2});
      el.dispatchEvent(event);return event.defaultPrevented;
    };
    const z=map.getZoom(),start=map.project(map.getCenter(),z),used=[];
    let ends=0;
    const count=()=>ends++;
    map.on('moveend',count);
    for(const [x,dy] of [[0,12],[0,25],[0,100],[20,15],[15,0],[-4.5,-3.5],[-.5,-.5]]){
      used.push(wheel(x,dy));await wait(16);
    }
    await wait(600);
    map.off('moveend',count);
    const d=map.project(map.getCenter(),z).subtract(start);
    const pan={dx:Math.round(d.x),dy:Math.round(d.y),zoom:map.getZoom()-z,ends,used:used.every(Boolean)};
    const zoomSteps=[];
    for(const [delta,pinch] of [[-6,true],[6,true],[-120,false],[120,false]]){
      ends=0;
      const initial=map.getZoom();
      map.on('zoomend',count);
      wheel(0,delta,pinch);
      await wait(330);
      map.off('zoomend',count);
      zoomSteps.push([+(map.getZoom()-initial).toFixed(3),ends]);
    }
    const buttons=[];
    for(const dir of ['in','out']){
      const initial=map.getZoom();
      el.querySelector('.leaflet-control-zoom-'+dir).click();
      await wait(330);
      buttons.push([map.getZoom()-initial,!!map._animatingZoom]);
    }
    const quickStart=map.getZoom();
    for(const dir of ['out','out','in','in']){
      el.querySelector('.leaflet-control-zoom-'+dir).click();
      await wait(40);
    }
    await wait(330);
    const reversed=map.getZoom()-quickStart;
    wheel(0,-6,true);await wait(650);
    const pinch=map.getZoom();
    wheel(0,120);await wait(650);
    return {pan,pinched:pinch>z,mouse:map.getZoom()<pinch,scroll:scrollY-y,zoomSteps,buttons,reversed};
  });
  assert.deepEqual(result,{pan:{dx:30,dy:148,zoom:0,ends:1,used:true},pinched:true,mouse:true,scroll:0,
    reversed:0,zoomSteps:[[.12,1],[-.12,1],[.218,1],[-.218,1]],buttons:[[1,false],[-1,false]]});
}
// Fingers send a stream, not one event. The map must follow it in proportion
// and leave the cards alone until the gesture ends.
async function checkContinuousPinch(page,touch){
  const run=kind=>page.evaluate(async kind=>{
    const m=probeMap,el=m.getContainer(),r=el.getBoundingClientRect(),raf=()=>new Promise(requestAnimationFrame);
    m.setView([32.0577,34.7687],14,{animate:false});
    await new Promise(resolve=>setTimeout(resolve,300));
    let ends=0,sum=0,peak;
    const count=()=>ends++,at={bubbles:true,cancelable:true,clientX:r.left+r.width*.6,clientY:r.top+r.height*.4};
    const gesture=(type,scale)=>el.dispatchEvent(Object.assign(new MouseEvent(type,at),{scale}));
    m.on('zoomend',count);
    if(kind==='gesture')gesture('gesturestart',1);
    for(const sign of [-1,1]){
      for(let i=0;i<30;i++){
        const delta=sign*6*Math.sin(Math.PI*(i+.5)/30);
        sum+=delta;
        if(kind==='gesture')gesture('gesturechange',Math.exp(-sum/100));
        else el.dispatchEvent(new WheelEvent('wheel',{...at,deltaY:delta,ctrlKey:true}));
        await raf();
      }
      if(sign<0){
        const expected=-sum/50;
        for(let i=0;i<5;i++)await raf();
        peak=m.getZoom()-14-expected;
      }
    }
    const during=ends;
    await new Promise(resolve=>setTimeout(resolve,350));
    m.off('zoomend',count);
    return {during,ends,even:Math.abs(peak)<.03,back:Math.abs(m.getZoom()-14)<.003};
  },kind);
  const expected={during:0,ends:1,even:true,back:true};
  assert.deepEqual(await run('wheel'),expected);
  if(!touch)assert.deepEqual(await run('gesture'),expected,'Mac Safari pinch');
}
async function checkZoomInterruptions(page){
  const actual=await page.evaluate(async()=>{
    const m=probeMap,el=m.getContainer(),wait=t=>new Promise(r=>setTimeout(r,t)),btn=el.querySelector('.leaflet-control-zoom-in'),target=[32.063,34.773];
    btn.click();await wait(40);m.setView(target,16,{animate:false});await wait(300);
    return [m.getZoom(),m.getCenter().distanceTo(target)];
  });
  assert.equal(actual[0],16,'A new selection must take precedence over a pending zoom');
  assert.ok(actual[1]<2);
  const events=await page.evaluate(async()=>{
    const m=probeMap,el=m.getContainer(),rect=el.getBoundingClientRect(),wait=t=>new Promise(r=>setTimeout(r,t)),btn=el.querySelector('.leaflet-control-zoom-out'),events=[];
    m.on('movestart dragstart moveend zoomstart zoomend dragend',e=>events.push(e.type));
    btn.click();await wait(37);
    const fire=(target,type,offset)=>target.dispatchEvent(new MouseEvent(type,{clientX:rect.x+150+offset,clientY:rect.y+130,buttons:type==='mouseup'?0:1,button:0,bubbles:true,cancelable:true,view:window}));
    fire(el,'mousedown',0);fire(el,'mousemove',30);await wait(125);
    fire(el,'mousemove',50);await wait(40);fire(el,'mouseup',50);await wait(400);
    return events;
  });
  const drag=events.indexOf('dragstart'),start=events.lastIndexOf('movestart',drag);
  assert.ok(start>=0&&drag>start&&events.includes('dragend'),events.join(' '));
  assert.ok(!events.slice(start,events.indexOf('dragend')).includes('moveend'),events.join(' '));
}
async function checkMapReturn(browser,width){
  const inventory=rows.map((r,i)=>({...r,has_parking:i<6,has_elevator:i===0,description:i===0?'עם מרפסת, ממ״ד, ריהוט חלקי':r.description,price_label:['3,400,000 ₪','מחיר בשיחה','120 ש״ח למ״ר'][i]||r.price_label}));
  const {page,requests,errors}=await openFixture(browser,'search.html',{width,touch:width<600,inventory});
  page.setDefaultTimeout(6000);
  try{
    await page.waitForSelector('.res-card');
    assert(!requests.some(r=>r.file.endsWith('/leaflet.js')));
    await page.click('#searchMapToggle');
    await page.waitForSelector('.mavo-pin-photo img[data-mavo-photo=ready]');
    await page.evaluate(()=>{
      probeMap.getContainer().scrollIntoView({block:'center',behavior:'instant'});
      probeMap.setView([32.0577106,34.7686634],17,{animate:false});
    });
    const target=page.locator('.mavo-map-target:not(.map-outside):has(.mavo-pin-photo:not(.map-cluster) img[data-mavo-photo=ready])').first();
    await page.waitForFunction(()=>document.querySelectorAll(".mavo-map-target:not(.map-outside) .mavo-pin-photo:not(.map-cluster)").length===7);
    const amounts=await page.locator('.mavo-map-target:not(.map-outside) .mavo-pin-photo:not(.map-cluster)').evaluateAll(async cards=>{
      await document.fonts.ready;
      return cards.map(card=>{
        const text=new Range();text.selectNodeContents(card.lastChild);
        return [card.textContent,card.clientWidth-text.getBoundingClientRect().width];
      });
    });
    for(const label of ['3,400,000','מחיר בשיחה','120 למ״ר']){
      assert.ok(amounts.some(([amount,space])=>amount===label&&space>=4),JSON.stringify(amounts));
    }
    const featured=page.locator('.mavo-pin-photo').filter({hasText:'3,400,000'}).first();
    assert.deepEqual(await featured.locator('.mavo-pin-perks span').evaluateAll(icons=>icons.map(i=>i.title)),
      ['חניה','מעלית','ממ״ד','מרפסת','ריהוט חלקי']);
    assert.ok(await featured.evaluate(card=>{
      const row=card.querySelector('.mavo-pin-perks').getBoundingClientRect(),box=card.getBoundingClientRect();
      const text=new Range();text.selectNodeContents(card.lastChild);
      return row.top>=text.getBoundingClientRect().bottom&&row.bottom<=box.bottom&&row.left>=box.left&&row.right<=box.right;
    }),'Feature row fits below the amount inside the photo card');
    const themes=await target.locator('.mavo-pin-photo').evaluate(card=>{
      const map=probeMap.getContainer(),original=map.classList.contains('mavo-map-night');
      try{
        return [false,true].map(night=>{
          map.classList.toggle('mavo-map-night',night);
          const rect=card.getBoundingClientRect(),image=card.querySelector('img').getBoundingClientRect();
          return {fills:image.height>=rect.height-4&&image.width>=rect.width-4,
            edge:getComputedStyle(card).borderColor,fade:getComputedStyle(card,'::after').backgroundImage,ink:getComputedStyle(card).color};
        });
      }finally{map.classList.toggle('mavo-map-night',original);}
    });
    for(const [i,theme] of themes.entries()){
      if(i)assert.ok(Number(theme.edge.match(/\d+/)[0])>=140,'Night border must stand out against dark streets');
      assert.ok(theme.fills,'Photo extends behind the price');
      assert.ok(theme.fade.startsWith('linear-gradient(')&&theme.fade.includes(i?'rgb(0, 0, 0)':'rgb(255, 255, 255)'));
      assert.equal(theme.ink,i?'rgb(255, 255, 255)':'rgb(20, 20, 20)');
    }
    await target.click({position:{x:38,y:25}});
    const prop=page.locator('dialog.map-results[open] .mavo-area-property,.leaflet-popup .mavo-area-property').first();
    const id=new URL(await prop.getAttribute('href'),page.url()).searchParams.get('prop');
    await prop.click();
    await page.waitForSelector('#propModalOverlay.open');
    assert.equal(new URL(page.url()).pathname,'/property/'+id+'/');
    await page.click('#propModal .modal-close');
    await page.waitForURL(/search.html/);
    await page.waitForSelector('#searchMapPanel:not([hidden]) .mavo-map-target:not(.map-outside)');
    assert.equal(await page.evaluate(()=>probeMap.getZoom()),17);
    if(!await page.locator('#amParking').isVisible())await page.click('#filterToggle');
    await page.check('#amParking');
    await page.waitForFunction(()=>document.querySelectorAll('.res-card').length===6);
    assert.deepEqual(await page.evaluate(()=>{
      const ids=[];probeMap.eachLayer(m=>m._mavoRows?.forEach(r=>ids.push(r.id)));
      return ids.sort();
    }),inventory.slice(0,6).map(p=>p.id));
    await checkTrackpad(page);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await checkTrackpad(page);
    await checkContinuousPinch(page,width<600);
    if(width>600)await checkZoomInterruptions(page);
    assert.deepEqual(errors,[]);
  }finally{await page.close();}
}
async function checkSearchJourney(browser,width){
  const {page,errors}=await openFixture(browser,'index.html',{width,touch:width<600});
  page.setDefaultTimeout(5000);
  const click=selector=>page.locator(selector).first().click();
  const ids=selector=>page.locator(selector).evaluateAll(cards=>cards.map(card=>Number(card.dataset.id)).sort());
  try{
    await click('.search-tabs [data-type=rent]');
    await page.fill('#heroBudget','6900');
    await page.selectOption('#heroRooms','5');
    await click('.hero-local-link a[href="#map-section"]');
    await page.waitForFunction(()=>window.probeMap&&document.querySelector('.mavo-map-target'));
    const mapIds=await page.evaluate(()=>{
      const result=[];
      probeMap.eachLayer(layer=>layer._mavoRows?.forEach(row=>result.push(row.id)));
      return result.sort();
    });
    assert.deepEqual(mapIds,[64,74]);
    await click('.hero-local-link a[href="#properties"]');
    assert.deepEqual(await ids('.prop-card:not(.hidden)'),mapIds);
    await page.waitForFunction(()=>document.querySelector('#properties .section-title').getBoundingClientRect().top<innerHeight/2);
    assert.ok(await page.evaluate(()=>document.querySelector('#properties .section-title').getBoundingClientRect().top>=document.querySelector('#navbar').getBoundingClientRect().bottom));
    await click('.home-search .search-btn');
    await page.locator('.res-card').first().waitFor();
    assert.deepEqual(await ids('.res-card'),mapIds);
    // Reach a result far below the initial skeletons, then dismiss it as a visitor would.
    await click('#searchSelections button[aria-label*="חדרים"]');
    await click('#searchSelections button[aria-label*="6,900"]');
    const card=page.locator('.res-card').nth(10);
    await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const url=page.url(),id=await card.getAttribute('data-id');
    // WebKit can lay out a nearby card between scrolling into view and the click.
    await card.evaluate(el=>el.addEventListener('click',()=>{
      sessionStorage.setItem('testCardTop',String(el.getBoundingClientRect().top));
    },{capture:true,once:true}));
    const navigation=page.waitForRequest(r=>r.isNavigationRequest()&&r.frame()===page.mainFrame());
    await card.locator('.mavo-card-details').click();
    await page.locator('#propModalOverlay.open').waitFor();
    // Check the actual deep link before the property modal canonicalizes it.
    assert.equal(new URL((await navigation).url()).searchParams.get('prop'),id);
    assert.equal(new URL(page.url()).pathname,'/property/'+id+'/');
    assert.equal(await page.locator('#modalTitle').textContent(),rows.find(row=>String(row.id)===id).title);
    await click('#propModal .modal-close');
    await page.waitForURL(url);
    await page.waitForFunction(id=>document.activeElement.closest('.res-card')?.dataset.id===id,id);
    // An early match can disappear once content-visibility renders the previous card.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
    const y=await page.evaluate(()=>parseFloat(sessionStorage.getItem('testCardTop')));
    const returned=await card.evaluate(el=>el.getBoundingClientRect().top);
    assert.ok(Math.abs(returned-y)<6,`Card ${id} moved from ${y} to ${returned} on return`);
    assert.deepEqual(errors,[]);
  }catch(error){
    if(process.env.AUDIT_FAILURE_IMAGE)await page.screenshot({path:process.env.AUDIT_FAILURE_IMAGE});
    throw error;
  }finally{await page.close();}
}
(async()=>{
  // AUDIT_RUN=0, 1 or 2 runs one browser, so the three can run side by side.
  // AUDIT_PART=0/2 and 1/2 split that browser's pages; together they cover every page.
  const runs=[[chromium,390],[webkit,390],[chromium,1366]];
  for(const [engine,width] of process.env.AUDIT_RUN?[runs[process.env.AUDIT_RUN]]:runs){
    const browser=await engine.launch();
    try{
      console.log(engine.name(),width,'search journey');
      await checkSearchJourney(browser,width);
      await checkMapReturn(browser,width);
      const [part,parts]=(process.env.AUDIT_PART||'0/1').split('/').map(Number);
      for(const route of routes.filter((_,i)=>i%parts===part)){
        console.log(engine.name(),width,route);
        await exercise(browser,width,route);
      }
    }finally{await browser.close();}
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
