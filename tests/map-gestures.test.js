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
const wheelZoomDelta=extractFn('wheelZoomDelta');
const isMapNightTime=extractFn('isMapNightTime');
const shouldHandleWheelZoom=extractFn('shouldHandleWheelZoom');
function delta(event){return wheelZoomDelta(event,600);}
test('Mac pinch receives stronger scaling than regular mouse input',()=>{assert.equal(delta({deltaY:-6,deltaMode:0,ctrlKey:true}),-.2);assert.equal(delta({deltaY:-300,deltaMode:0,ctrlKey:false}),-300/550)});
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
test('embedded map leaves regular wheel scrolling to the page and zooms on pinch, modifier, or fullscreen',()=>{
  assert.equal(shouldHandleWheelZoom({ctrlKey:false,metaKey:false},false),false);
  assert.equal(shouldHandleWheelZoom({ctrlKey:true,metaKey:false},false),true);
  assert.equal(shouldHandleWheelZoom({ctrlKey:false,metaKey:true},false),true);
  assert.equal(shouldHandleWheelZoom({ctrlKey:false,metaKey:false},true),true);
});
test('mobile touch CSS permits pinch-zoom and app.js does not hijack vertical scroll on properties grids',()=>{
  const css=fs.readFileSync(path.join(root,'brand.css'),'utf8');
  assert.match(css,/touch-action:pan-y pinch-zoom!important/);
  assert.match(css,/\.mavo-map-pinching[^}]*touch-action:none!important/);
  const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
  assert.doesNotMatch(app,/window\.scrollBy\(/);
});
test('addMavoBasemap wires time-of-day theme, iOS-safe touch cleanup and non-hijacking wheel zoom',()=>{
  function runAtHour(hour){
    const classes=new Set(), listeners=new Map(), winListeners=new Map();
    const styles=[];
    let draggingEnabled=true, inFullView=false, zoomCalls=0;
    const container={
      id:'mainMap', clientHeight:400, dataset:{},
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
      setMinZoom(){}, setMaxZoom(){}, getMinZoom:()=>2, getMaxZoom:()=>19, getZoom:()=>12,
      getContainer:()=>container,
      dragging:{disable(){draggingEnabled=false;}, enable(){draggingEnabled=true;}},
      scrollWheelZoom:{disable(){}},
      mouseEventToContainerPoint:()=>({x:100,y:100}),
      setZoomAround(){zoomCalls++;},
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
      L:{maplibreGL(opts){styles.push(opts.style);return {addTo(){return this;},getMaplibreMap(){return {setStyle(s){styles.push(s);}};}};}}
    };
    const frames=[];
    const ctx=vm.createContext({
      window:windowObj, document:{baseURI:'https://mavorealestate.com/'},
      L:windowObj.L, Date:FakeDate, matchMedia:()=>({matches:true}),
      requestAnimationFrame:fn=>{frames.push(fn);return frames.length;}, cancelAnimationFrame(){frames.length=0;},
      performance, URL,
    });
    vm.runInContext(source,ctx);
    windowObj.addMavoBasemap(map);
    return {classes,styles,listeners,winListeners,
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

  // Embedded regular wheel does not preventDefault or zoom
  let prevented=false;
  day.listeners.get('wheel').forEach(fn=>fn({deltaY:120,deltaMode:0,ctrlKey:false,metaKey:false,defaultPrevented:false,preventDefault(){prevented=true;}}));
  day.flush();
  assert.equal(prevented,false);
  assert.equal(day.zoomCalls,0);

  // Pinch (ctrlKey) zooms even when embedded
  day.listeners.get('wheel').forEach(fn=>fn({deltaY:-6,deltaMode:0,ctrlKey:true,metaKey:false,defaultPrevented:false,preventDefault(){prevented=true;}}));
  day.flush();
  assert.equal(prevented,true);
  assert.equal(day.zoomCalls,1);

  // Fullscreen wheel zooms without modifier
  prevented=false;
  day.setFullView(true);
  day.listeners.get('wheel').forEach(fn=>fn({deltaY:-120,deltaMode:0,ctrlKey:false,metaKey:false,defaultPrevented:false,preventDefault(){prevented=true;}}));
  day.flush();
  assert.equal(prevented,true);
  assert.equal(day.zoomCalls,2);

  // Touch: 1 finger shows hint without preventing native vertical scroll; 2 fingers enables pinching & prevents Safari scroll; window touchend restores dragging
  day.setFullView(false);
  let touchPrevented=false;
  day.listeners.get('touchstart').forEach(fn=>fn({touches:[{}],cancelable:true,preventDefault(){touchPrevented=true;}}));
  assert.equal(touchPrevented,false);
  assert.equal(day.classes.has('mavo-map-touch-hint'),true);
  assert.equal(day.draggingEnabled,false);

  day.listeners.get('touchstart').forEach(fn=>fn({touches:[{},{}],cancelable:true,preventDefault(){touchPrevented=true;}}));
  assert.equal(touchPrevented,true);
  assert.equal(day.classes.has('mavo-map-touch-hint'),false);
  assert.equal(day.classes.has('mavo-map-pinching'),true);

  day.winListeners.get('touchend').forEach(fn=>fn({touches:[]}));
  assert.equal(day.classes.has('mavo-map-pinching'),false);
  assert.equal(day.draggingEnabled,true);
});
