const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'map-base.js'),'utf8');
function extractFn(name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,name+' missing');
  const end=source.indexOf('\n  }',start)+4;
  const c=vm.createContext({});
  vm.runInContext(source.slice(start,end),c);
  return c[name];
}
const vec={subtract:()=>vec,divideBy:()=>vec,distanceTo:()=>0};
const wheelZoomDelta=extractFn('wheelZoomDelta');
const isMapNightTime=extractFn('isMapNightTime');
const shouldHandleWheelZoom=extractFn('shouldHandleWheelZoom');
function delta(event){return wheelZoomDelta(event,600);}
test('Mac pinch receives stronger scaling than regular mouse input',()=>{assert.equal(delta({deltaY:-6,deltaMode:0,ctrlKey:true}),-.12);assert.equal(delta({deltaY:-300,deltaMode:0,ctrlKey:false}),-300/550)});
test('fine two-finger scrolling is amplified and direction is preserved',()=>{assert.equal(delta({deltaY:-12,deltaMode:0}),-.1);assert.equal(delta({deltaY:12,deltaMode:0}),.1);assert.equal(delta({deltaY:0,deltaMode:0}),0)});
test('large wheel and pinch events remain bounded',()=>{assert.equal(delta({deltaY:9999,deltaMode:0,ctrlKey:true}),.55);assert.equal(delta({deltaY:-999,deltaMode:1}),-.55)});
test('listing map theme follows local daytime/nighttime hours instead of OS dark mode',()=>{
  assert.equal(isMapNightTime(new Date(2026,11,23,5,59)),true);
  assert.equal(isMapNightTime(new Date(2026,11,23,6,0)),false);
  assert.equal(isMapNightTime(new Date(2026,11,23,13,24)),false);
  assert.equal(isMapNightTime(new Date(2026,11,23,18,59)),false);
  assert.equal(isMapNightTime(new Date(2026,11,23,19,0)),true);
  assert.equal(isMapNightTime(new Date(2026,11,23,23,30)),true);
  assert.doesNotMatch(source,/prefers-color-scheme:\s*dark/);
  const css=fs.readFileSync(path.join(root,'brand.css'),'utf8');
  assert.doesNotMatch(css,/@media\(prefers-color-scheme:dark\)/);
  assert.match(css,/\.mavo-map-night/);
});
test('wheel zoom respects scrollable results and ignores horizontal or consumed events',()=>{
  const over=(selector,height=240)=>({deltaY:-120,target:{closest:s=>s===selector?{scrollHeight:height,clientHeight:120}:null}});
  assert.equal(shouldHandleWheelZoom(over('.mavo-area-list')),false);
  assert.equal(shouldHandleWheelZoom(over('.leaflet-control')),false);
  assert.equal(shouldHandleWheelZoom(over('.mavo-area-list',120)),true);
  assert.equal(shouldHandleWheelZoom({deltaY:0}),false);
  assert.equal(shouldHandleWheelZoom({deltaY:120,defaultPrevented:true}),false);
});
test('phones hand every map gesture to the map, with no lock button',()=>{
  const css=fs.readFileSync(path.join(root,'brand.css'),'utf8');
  assert.match(css,/\.leaflet-container canvas\{touch-action:none!important\}/);
  assert.doesNotMatch(css+source,/mavo-map-lock|mavo-map-unlocked|mavo-map-touch-hint|touch-action:pan-y!important/);
  const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
  assert.doesNotMatch(app,/window\.scrollBy\(/);
});
test('addMavoBasemap wires time-of-day theme, iOS page-zoom block and direct wheel zoom',()=>{
  function runAtHour(hour){
    const classes=new Set(), listeners=new Map(), winListeners=new Map(), docListeners=new Map();
    const styles=[];
    let draggingEnabled=true, inFullView=false, zoomCalls=0, lockBtn=null;
    const container={
      id:'mainMap', clientHeight:400, dataset:{},
      contains:el=>el===container||el===lockBtn,
      classList:{
        add(...cs){cs.forEach(c=>classes.add(c));},
        remove(...cs){cs.forEach(c=>classes.delete(c));},
        toggle(c,on){if(on===undefined)classes.has(c)?classes.delete(c):classes.add(c);else if(on)classes.add(c);else classes.delete(c);},
        contains:c=>classes.has(c),
      },
      closest:sel=>sel==='.mavo-map-view'&&inFullView?{}:null,
      addEventListener(type,fn){(listeners.get(type)||listeners.set(type,[]).get(type)).push(fn);},
      removeEventListener(){},
      insertAdjacentElement(){},
    };
    const map={
      options:{},
      setMinZoom(){}, setMaxZoom(){}, getMinZoom:()=>2, getMaxZoom:()=>19, getZoom(){return this.zoom??12;},
      getContainer:()=>container,
      dragging:{disable(){draggingEnabled=false;}, enable(){draggingEnabled=true;}},
      scrollWheelZoom:{disable(){}},
      mouseEventToContainerPoint:()=>vec,
      _move(center,zoom){this.zoom=zoom;}, _moveStart(){zoomCalls++;}, _moveEnd(){}, getSize:()=>vec, project:()=>vec, unproject:()=>vec, containerPointToLatLng:()=>vec,
      on(){},
    };
    const RealDate=Date;
    class FakeDate extends RealDate{
      constructor(...args){super(...(args.length?args:[2026,11,23,hour,15]));}
    }
    const windowObj={
      addEventListener(type,fn){(winListeners.get(type)||winListeners.set(type,[]).get(type)).push(fn);},
      removeEventListener(){},
      setInterval:()=>1, clearInterval(){},
      matchMedia:()=>({matches:true}),
      L:{
        control(){
          const ctrl={addTo(){lockBtn=this.onAdd();return this;}, remove(){}};
          return ctrl;
        },
        DomEvent:{disableClickPropagation(){}},
        maplibreGL(opts){styles.push(opts.style);return {addTo(){return this;},getMaplibreMap(){return {setStyle(s){styles.push(s);}};}};}
      }
    };
    const docObj={
      baseURI:'https://mavorealestate.com/',
      createElement(){
        const attrs={};
        return {attrs, setAttribute(k,v){attrs[k]=v;}, getAttribute(k){return attrs[k];}};
      },
      addEventListener(type,fn){(docListeners.get(type)||docListeners.set(type,[]).get(type)).push(fn);},
      removeEventListener(){},
    };
    const frames=[];
    const ctx=vm.createContext({
      window:windowObj, document:docObj,
      L:windowObj.L, Date:FakeDate, matchMedia:()=>({matches:true}),
      requestAnimationFrame:fn=>{frames.push(fn);return frames.length;}, cancelAnimationFrame(){frames.length=0;},
      performance, URL,
    });
    vm.runInContext(source,ctx);
    windowObj.addMavoBasemap(map);
    return {classes,styles,listeners,winListeners,docListeners,
      get lockBtn(){return lockBtn;},
      flush(){while(frames.length)frames.shift()(performance.now()+16);},
      get draggingEnabled(){return draggingEnabled;},
      setFullView(v){inFullView=v;},
      get zoomCalls(){return zoomCalls;}};
  }
  const day=runAtHour(13);
  assert.deepEqual(day.styles,['assets/maps/mavo-listings-day.json']);
  assert.equal(day.classes.has('mavo-map-night'),false);

  const night=runAtHour(21);
  assert.deepEqual(night.styles,['assets/maps/mavo-listings-night.json']);
  assert.equal(night.classes.has('mavo-map-night'),true);

  // Ordinary wheel zooms the embedded map without scrolling the page
  let prevented=false;
  day.listeners.get('wheel').forEach(fn=>fn({deltaY:120,deltaMode:0,ctrlKey:false,metaKey:false,defaultPrevented:false,preventDefault(){prevented=true;}}));
  day.flush();
  assert.equal(prevented,true);
  assert.equal(day.zoomCalls,1);

  prevented=false;
  // Pinch (ctrlKey) zooms even when embedded
  day.listeners.get('wheel').forEach(fn=>fn({deltaY:-6,deltaMode:0,ctrlKey:true,metaKey:false,defaultPrevented:false,preventDefault(){prevented=true;}}));
  day.flush();
  assert.equal(prevented,true);
  assert.equal(day.zoomCalls,2);

  // Fullscreen wheel zooms without modifier
  prevented=false;
  day.setFullView(true);
  day.listeners.get('wheel').forEach(fn=>fn({deltaY:-120,deltaMode:0,ctrlKey:false,metaKey:false,defaultPrevented:false,preventDefault(){prevented=true;}}));
  day.flush();
  assert.equal(prevented,true);
  assert.equal(day.zoomCalls,3);

  // Safari gesturestart/gesturechange are prevented so pinch never zooms the page
  let gesturePrevented=0;
  day.listeners.get('gesturestart').forEach(fn=>fn({cancelable:true,preventDefault(){gesturePrevented++;}}));
  day.listeners.get('gesturechange').forEach(fn=>fn({cancelable:true,preventDefault(){gesturePrevented++;}}));
  assert.equal(gesturePrevented,2);

  // One finger pans at once. Two fingers stay inside the map instead of zooming the page.
  day.setFullView(false);
  let touchPrevented=0;
  const touch=(type,n)=>day.listeners.get(type).forEach(fn=>fn({touches:Array(n).fill({}),cancelable:true,preventDefault(){touchPrevented++;}}));
  touch('touchstart',1);touch('touchmove',1);
  assert.equal(touchPrevented,0);
  assert.equal(day.draggingEnabled,true);
  touch('touchstart',2);touch('touchmove',2);
  assert.equal(touchPrevented,2);
  assert.equal(day.lockBtn,null,'the map has no lock control');
});

test('region drawer map uses MAVO day/night vector style and stays directly interactive inside the modal',()=>{
  const classes=new Set(['mavo-region-map']), listeners=new Map(), styles=[];
  let draggingEnabled=true, zoomCalls=0, controlAdded=0;
  const container={
    id:'', clientHeight:420, dataset:{},
    contains:el=>el===container,
    classList:{
      add(...cs){cs.forEach(c=>classes.add(c));},
      remove(...cs){cs.forEach(c=>classes.delete(c));},
      toggle(c,on){if(on===undefined)classes.has(c)?classes.delete(c):classes.add(c);else if(on)classes.add(c);else classes.delete(c);},
      contains:c=>classes.has(c),
    },
    closest:sel=>sel==='.mavo-region-drawer'?{}:null,
    addEventListener(type,fn){(listeners.get(type)||listeners.set(type,[]).get(type)).push(fn);},
    removeEventListener(){},
    insertAdjacentElement(){},
  };
  const map={
    options:{},
    setMinZoom(){}, setMaxZoom(){}, getMinZoom:()=>2, getMaxZoom:()=>19, getZoom(){return this.zoom??12;},
    getContainer:()=>container,
    dragging:{disable(){draggingEnabled=false;}, enable(){draggingEnabled=true;}},
    scrollWheelZoom:{disable(){}},
    mouseEventToContainerPoint:()=>vec,
    _move(center,zoom){this.zoom=zoom;}, _moveStart(){zoomCalls++;}, _moveEnd(){}, getSize:()=>vec, project:()=>vec, unproject:()=>vec, containerPointToLatLng:()=>vec,
    on(){},
  };
  const RealDate=Date;
  class DayDate extends RealDate{constructor(...args){super(...(args.length?args:[2026,11,23,14,0]));}}
  const frames=[];
  const windowObj={
    addEventListener(){}, removeEventListener(){},
    setInterval:()=>1, clearInterval(){},
    matchMedia:()=>({matches:true}),
    L:{
      control(){return {addTo(){controlAdded++;return this;},remove(){}};},
      DomEvent:{disableClickPropagation(){}},
      maplibreGL(opts){styles.push(opts.style);return {addTo(){return this;},getMaplibreMap(){return {setStyle(s){styles.push(s);}};}};}
    }
  };
  const docObj={baseURI:'https://mavorealestate.com/',createElement:()=>({setAttribute(){}}),addEventListener(){},removeEventListener(){}};
  const ctx=vm.createContext({
    window:windowObj, document:docObj, L:windowObj.L, Date:DayDate,
    matchMedia:()=>({matches:true}),
    requestAnimationFrame:fn=>{frames.push(fn);return frames.length;}, cancelAnimationFrame(){frames.length=0;},
    performance, URL,
  });
  vm.runInContext(source,ctx);
  windowObj.addMavoBasemap(map);

  assert.deepEqual(styles,['assets/maps/mavo-listings-day.json']);
  assert.equal(controlAdded,0);
  // Single-finger drag stays enabled inside the modal drawer
  listeners.get('touchstart').forEach(fn=>fn({touches:[{}],cancelable:true,preventDefault(){}}));
  assert.equal(draggingEnabled,true);
  // Regular mouse wheel zooms directly inside the modal drawer
  let prevented=false;
  listeners.get('wheel').forEach(fn=>fn({deltaY:-120,deltaMode:0,ctrlKey:false,metaKey:false,defaultPrevented:false,preventDefault(){prevented=true;}}));
  while(frames.length)frames.shift()(performance.now()+16);
  assert.equal(prevented,true);
  assert.equal(zoomCalls,1);
});
