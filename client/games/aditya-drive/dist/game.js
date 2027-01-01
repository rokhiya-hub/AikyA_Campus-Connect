import {MAP,HOME,RUN} from './layout.js';
import * as T from './three.js';
import {campus} from './world.js';
import {software} from './render.js';
import {hardware} from './gpu.js';
import {makeCar} from './car.js';
import {makeStudent} from './student.js';
import {makeMaps,gauges,distance} from './map.js';
import {makeRouter} from './routes.js';

const $=s=>document.getElementById(s),pi=Math.PI,{sin,cos,abs,exp}=Math;
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h)),ease=(a,b,t)=>a+(b-a)*t;
const delta=a=>Math.atan2(sin(a),cos(a));
function read(k,other){try{return JSON.parse(localStorage.getItem(k))??other}catch{return other}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
let messageTimer;
function toast(msg,duration=2100){
 clearTimeout(messageTimer);$('toast').textContent=msg;$('toast').classList.add('show');
 messageTimer=setTimeout(()=>$('toast').classList.remove('show'),duration)
}
function createSound(){
 let ac,motor,volume,active=false;
 function tick(speed,running){
  if(!ac)return;
  volume.gain.setTargetAtTime(active&&running?.018+.033*Math.min(speed/24,1):0,ac.currentTime,.06);
  motor.frequency.setTargetAtTime(42+speed*2+speed%9*5,ac.currentTime,.08)
 }
 function tone(hz,sec,loud=.065){
   if(!active)return;
   let osc=ac.createOscillator(),g=ac.createGain();osc.connect(g);g.connect(ac.destination);
   osc.frequency.value=hz;g.gain.value=loud;g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+sec);
   osc.start();osc.stop(ac.currentTime+sec)
 }
 function toggle(){
  if(!ac){
   if(!window.AudioContext){toast('Sound is unavailable in this browser');return}
   ac=new AudioContext();motor=ac.createOscillator();motor.type='sawtooth';let filter=ac.createBiquadFilter();filter.frequency.value=215;volume=ac.createGain();volume.gain.value=0;
   motor.connect(filter);filter.connect(volume);volume.connect(ac.destination);motor.start()
  }
  ac.resume();active=!active;icon('sound',active?'audio':'muted');
  $('sound').setAttribute('aria-label',active?'Mute sound':'Turn on sound');
  if(active)tone(660,.22)
 }
 function horn(){if(!active)toggle();tone(345,.53,.22);tone(437,.58,.19)}
 return {tick,toggle,horn,tone}
}
function icon(id,key){$(id).querySelector('use').setAttribute('href','#'+key)}
async function init(){
 const canvas=$('scene');
 await Promise.allSettled([document.fonts.load('100px Black'),document.fonts.load('800 18px Sans'),document.fonts.load('italic 800 32px Race')]);
 let gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
 let renderer=gl?hardware(canvas,gl):await software(canvas);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,1,.115,365);
 const world=campus(scene),{spots,colliders,walks}=world;
 // Bucket static footprints so driving near the bus lots stays responsive.
 const spatial=new Map();
 for(let b of colliders){
   const w=(b.r||b.w*.5)+1.1,h=(b.r||b.d*.5)+1.1;
   for(let i=Math.floor((b.x-w)/24);i<=Math.floor((b.x+w)/24);i++)
    for(let j=Math.floor((b.z-h)/24);j<=Math.floor((b.z+h)/24);j++){
     const k=i+100*j;if(!spatial.has(k))spatial.set(k,[]);spatial.get(k).push(b)
    }
 }
 const discovered=new Set(read('au.drive.map2.visits',[])),router=makeRouter(world),maps=makeMaps(world,discovered,router),dial=gauges();
 const audio=createSound(),car=makeCar(),player=makeStudent(0),keys=new Set(),touches=new Map();
 scene.add(car,player);car.position.set(HOME.x,.055,HOME.z);car.rotation.y=HOME.bearing;player.visible=false;
 const passengers=[];
 const shadeCanvas=document.createElement('canvas');shadeCanvas.width=shadeCanvas.height=80;
 const shade=shadeCanvas.getContext('2d'),gradient=shade.createRadialGradient(40,40,0,40,40,40);
 gradient.addColorStop(0,'#111216df');gradient.addColorStop(.54,'#111320a0');gradient.addColorStop(1,'#12162100');shade.fillStyle=gradient;shade.fillRect(0,0,80,80);
 const shadeMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadeCanvas),transparent:true,depthWrite:false,opacity:.75});
 function feet(o){
  const shadow=new T.Mesh(new T.PlaneGeometry(.88,1.01).rotateX(-pi/2),shadeMat);
  shadow.position.y=.078;o.add(shadow);return shadow
 }
 const playerShade=feet(player);
 for(let j=0;j<38;j++){
  const o=makeStudent(j+1);feet(o);scene.add(o);
  let w=walks[(j*7+13)%walks.length];
  if(j<5){let s=j<2?-1:1,X=191+s*(j%2?6.68:7.26);w={x:X,z:416,X,Z:470}}
  passengers.push({o,w,d:[16,14,7,10,25][j]??j*31.72,l:distance(w,{x:w.X,z:w.Z}),speed:1.05+(j%4)*.14})
 }
 const hoop=new T.Mesh(new T.TorusGeometry(3.65,.139,7,48).rotateX(pi/2),new T.MeshBasicMaterial({color:0xffc528,fog:false,side:T.DoubleSide}));
 const gem=new T.Mesh(new T.OctahedronGeometry(.95),new T.MeshBasicMaterial({color:0xffc528,fog:false}));
 scene.add(hoop,gem);gem.visible=hoop.visible=false;
 let lastCourt=null,mode=0,foot=false,speed=0,steer=0,yaw=HOME.bearing,elapsed=0,travelled=0,focusYaw=HOME.bearing,orbit=0,pitch=0,drag=null,
   freeUntil=0,jump=0,vy=0,paused=false,nav=null,path=[],lastPath=-20,lap=null,lastRoad={...HOME},lighting=0,dirty=true;
 let simTime=16*60+30,day=1,evening=0;
 const position=()=>foot?player.position:car.position;
 const held=(...names)=>names.some(k=>keys.has(k)||[...touches.values()].includes(k));
 function switchTime(){
  lighting=(lighting+1)%4;
  [day,evening,simTime]=[[1,0,990],[.62,1,1100],[.09,0,1240],[.94,.24,450]][lighting];
  icon('time',lighting===2?'moon':'sun');dirty=true;
  toast(['Afternoon','Sunset','Night','Morning'][lighting],1400)
 }
 function stopInput(){
   keys.clear();drag=null;touches.clear();
   document.querySelectorAll('[data-control]').forEach(el=>el.classList.remove('down'))
 }
 function modal(page){
  stopInput();paused=!!page;$('overlay').hidden=!page;$('atlas').hidden=page!=='atlas';$('menu').hidden=page!=='menu';
  $('hud').style.visibility=page?'hidden':'visible';$('tour').textContent=lap?'End campus run':'Campus run';
  if(page==='atlas')maps.show();
  if(page)audio.tick(0,false);else{dirty=true;document.activeElement?.blur()}
 }
 function refreshMode(){
  $('dial').hidden=foot;$('getOut').textContent=$('exitText').textContent=foot?'Enter car':'Exit car';
  $('moveText').textContent=foot?'Walk':'Drive';$('gas').textContent=foot?'Run':'Gas';$('brake').textContent=foot?'Back':'Brake'
 }
 function setView(){
  mode=(mode+1)%3;orbit=pitch=0;focusYaw=yaw;dirty=true;
  toast([foot?'Follow camera':'Chase camera',foot?'First person':'Bonnet camera','Aerial camera'][mode],1350)
 }
 function warp(p){
   foot=false;mode=0;speed=steer=pitch=orbit=jump=vy=0;focusYaw=yaw=p.bearing||0;
   car.position.set(p.x,.055,p.z);car.rotation.set(0,yaw,0);refreshMode();
   if(world.inRoad(p.x,p.z))lastRoad={...p};else{
    let closest=Infinity;
    for(let o of world.roads){
     let t=clamp(((p.x-o.x)*o.dx+(p.z-o.z)*o.dz)/(o.dist*o.dist),0,1);
     let q={x:o.x+o.dx*t,z:o.z+o.dz*t,bearing:Math.atan2(-o.dx,-o.dz)};
     if(o.dz>0&&o.dx===0)q.bearing=0;
     if(distance(q,p)<closest&&!blocked(q.x,q.z,q.bearing)){closest=distance(q,p);lastRoad=q}
    }
   }
   modal(null);dirty=true
 }
 function changeRide(){
  if(!foot&&abs(speed)>3){toast('Slow down to exit');return}
  if(foot){
   if(distance(player.position,car.position)>4.8){
    const d=Math.round(distance(player.position,car.position));toast('Car is '+d+' m away · Press R to return');return
   }
   yaw=car.rotation.y
  }else{
   let ok=false;
   for(let i=0;i<8;i++){
    let a=yaw+i*pi/4,x=car.position.x-2.25*cos(a),z=car.position.z+2.25*sin(a);
    if(!overlap(x,z,.4)){player.position.set(x,.06,z);ok=true;break}
   }
   if(!ok){toast('Find space beside the car');return}
   player.rotation.y=yaw
  }
  foot=!foot;speed=steer=orbit=jump=vy=pitch=mode=0;focusYaw=yaw;dirty=true;refreshMode()
 }
 function setDest(p){
  nav=p;path=[];lastPath=-20;$('nav').hidden=!p;hoop.visible=gem.visible=!!p;
  if(nav){hoop.position.set(p.x,.29,p.z);gem.position.set(p.x,4.4,p.z)}
  dirty=true
 }
 function cancel(){lap=null;setDest(null)}
 function recover(){
  if(foot){foot=false;speed=orbit=pitch=mode=0;focusYaw=yaw=car.rotation.y;refreshMode();modal(null);toast('Back in the car')}
  else{warp(lastRoad);toast('Back on the road')}
 }
 function startRun(){
  if(lap){cancel();modal(null);toast('Campus run ended');return}
  warp(spots.find(p=>p.name==='Southern Approach'));
  lap={start:elapsed,step:0,stops:RUN.map(name=>spots.find(o=>o.name===name))};
  setDest(lap.stops[0]);toast('Six checkpoints · Follow the gold route')
 }
 function arrived(){
  let done=nav;audio.tone(780,.3);
  if(!lap){setDest(null);toast('Arrived at '+done.name);return}
  lap.step++;
  if(lap.step<lap.stops.length){setDest(lap.stops[lap.step]);toast('Checkpoint '+lap.step+' / 6',1100)}
  else{
   let finish=elapsed-lap.start,record=Math.min(finish,read('au.drive.explore.time',1e9));write('au.drive.explore.time',record);
   toast('Campus run complete · '+finish.toFixed(1)+' s · Best '+record.toFixed(1)+' s',6500);cancel()
  }
 }
 function updateNav(p,nearest){
  if(distance(nearest,p)<16&&!discovered.has(nearest.name)){
   discovered.add(nearest.name);write('au.drive.map2.visits',[...discovered]);
   if(elapsed>2&&!nav)toast(nearest.name+' · '+discovered.size+' / '+spots.length,1700)
  }
  if(!nav)return;
  if(distance(nav,p)<(lap?12:8)){arrived();return}
  if(elapsed-lastPath>.62||!path.length){
   path=router(p,nav);lastPath=elapsed;
  }
  if(path.length)path[0]={x:p.x,z:p.z};
  let length=0;for(let i=1;i<path.length;i++)length+=distance(path[i-1],path[i]);
  $('navtype').textContent=lap?'CAMPUS RUN  '+(lap.step+1)+'/6   ·   '+(elapsed-lap.start).toFixed(1)+' s':'WAYPOINT';
  $('destination').textContent=nav.name+'  ·  '+Math.round(length)+' m';
  gem.rotation.y=elapsed*2;gem.position.y=4+.43*sin(elapsed*3)
 }
 $('time').onclick=switchTime;$('sound').onclick=audio.toggle;$('cancelNav').onclick=cancel;
 $('pause').onclick=()=>modal('menu');$('miniButton').onclick=$('mapBtn').onclick=()=>modal('atlas');
 $('getOut').onclick=changeRide;$('switchCam').onclick=setView;
 $('recover').onclick=recover;$('tour').onclick=startRun;
 $('about').onclick=()=>{$('credits').hidden=!$('credits').hidden;$('credits').scrollIntoView({block:'nearest'})};
 $('fullscreen').onclick=async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}catch{$('fullscreen').textContent='Unavailable'}};
 document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'Windowed':'Full screen'});
 $('restart').onclick=()=>{cancel();warp(HOME)};
 $('resume').onclick=()=>modal(null);document.querySelectorAll('.close').forEach(o=>o.onclick=()=>modal(null));
 $('route').onclick=()=>{lap=null;setDest(maps.selection());modal(null)};
 $('travel').onclick=()=>{let p=maps.selection();cancel();warp(p);toast(p.name)};
 window.addEventListener('blur',stopInput);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stopInput();audio.tick(0,false)}});
 window.addEventListener('keydown',e=>{
  let k=e.code;
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(k==='Escape'||(k==='KeyM'&&e.target!==$('search'))){
   if(!e.repeat)modal(paused?null:k==='KeyM'?'atlas':'menu');e.preventDefault();return
  }
  if(paused||e.target===$('search'))return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(k))e.preventDefault();
  keys.add(k);if(e.repeat)return;
  if(k==='KeyC')setView();
  if(k==='KeyF'||k==='KeyE')changeRide();
  if(k==='KeyR')recover();
  if(k==='KeyT')switchTime();
  if(k==='KeyV')audio.toggle();
  if(k==='KeyH'&&!foot)audio.horn();
  if(k==='Space'&&foot&&jump===0)vy=5.9
 });
 window.addEventListener('keyup',e=>keys.delete(e.code));
 for(let button of document.querySelectorAll('[data-control]')){
  button.onpointerdown=e=>{
   e.preventDefault();button.setPointerCapture(e.pointerId);touches.set(e.pointerId,button.dataset.control);button.classList.add('down')
  };
  button.onlostpointercapture=button.onpointerup=button.onpointercancel=e=>{touches.delete(e.pointerId);button.classList.remove('down')}
 }
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY}};
 canvas.onpointermove=e=>{
  if(!drag)return;
  let d=(e.clientX-drag.x)*.006;pitch=clamp(pitch+(e.clientY-drag.y)*.004,-.14,.63);
  if(foot)yaw-=d;else orbit-=d;
  drag={x:e.clientX,y:e.clientY};dirty=true;freeUntil=elapsed+1.9
 };
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null};
 function overlap(x,z,r,cam=false){
  if(!cam&&(x<4||x>MAP.w-4||z<4||z>MAP.bottom-4))return true;
  for(let b of spatial.get(Math.floor(x/24)+100*Math.floor(z/24))||[]){
   if(cam&&b.small)continue;
   let dx=abs(x-b.x),dz=abs(z-b.z);
   if(b.r){if(dx*dx+dz*dz<(r+b.r)**2)return true}
   else if(dx<b.w*.5+r&&dz<b.d*.5+r){
    if(foot&&b.court){
     const h=b.court,side=abs((x-h.x)*cos(h.yaw)-(z-h.z)*sin(h.yaw)),along=(x-h.x)*sin(h.yaw)+(z-h.z)*cos(h.yaw);
     if((side<h.iw/2-1-r&&abs(along)<h.id/2-1-r)||(side<2.95-r&&along>=0))continue
    }
    return true
   }
  }
  return false
 }
 function blocked(x,z,angle){
  if(foot){
   let u=x-car.position.x,v=z-car.position.z,a=car.rotation.y;
   return overlap(x,z,.31)||(abs(u*cos(a)-v*sin(a))<1.21&&abs(u*sin(a)+v*cos(a))<2.43)
  }
  for(let n of [-1.23,0,1.23])if(overlap(x+n*sin(angle),z+n*cos(angle),.992))return true;
  return false
 }
 function step(dt){
  let p=position(),l=held('KeyA','ArrowLeft'),r=held('KeyD','ArrowRight'),u=held('KeyW','ArrowUp'),d=held('KeyS','ArrowDown'),hand=held('Space');
  const turn=(l?1:0)-(r?1:0),gas=(u?1:0)-(d?1:0),old=yaw;
  if(foot){
   let run=held('ShiftLeft','ShiftRight')||touches.size>0;
   speed=ease(speed,gas*(run?6.8:3.4),1-exp(-15*dt));
   yaw+=turn*dt*2.47;
   vy-=14*dt;jump=Math.max(0,jump+vy*dt);if(!jump)vy=0;
   player.position.y=.067+jump;playerShade.position.y=.078-jump;player.rotation.y=yaw;
  }else{
   let road=world.inRoad(p.x,p.z,.8);
   if(road&&abs(speed)>1&&elapsed-(lastRoad.t||0)>.9&&!blocked(p.x,p.z,yaw))lastRoad={x:p.x,z:p.z,bearing:yaw,t:elapsed};
   steer=ease(steer,turn,1-exp(-10*dt));
   if(hand)speed=Math.sign(speed)*Math.max(0,abs(speed)-20*dt);
   else if(gas){
    let braking=gas*speed<0;
    speed+=gas*(braking?15:gas>0?9.7:6)*dt;
    if(braking&&abs(speed)<.085)speed=0
   }
   else speed=Math.sign(speed)*Math.max(0,abs(speed)-(2.75+abs(speed)*.07)*dt);
   speed=clamp(speed,-9,32);
   if(!road&&abs(speed)>12)speed=Math.sign(speed)*Math.max(12,abs(speed)-17*dt);
   yaw+=steer*Math.sign(speed)*Math.min(1.86,abs(speed)*.262)*(hand?1.33:1)*dt/(1+abs(speed)*.017)
  }
  const vel=speed*dt,dx=-sin(yaw)*vel,dz=-cos(yaw)*vel;
  if(!blocked(p.x+dx,p.z+dz,yaw)){p.x+=dx;p.z+=dz}
  else{
   if(foot){
    if(!blocked(p.x+dx,p.z,yaw))p.x+=dx;
    if(!blocked(p.x,p.z+dz,yaw))p.z+=dz
   }else{
    yaw=old;
    if(abs(speed)>7)audio.tone(83,.28,.15);
    speed=abs(speed)>2?-speed*.16:0
   }
  }
  if(foot)travelled+=abs(vel);
  else{car.rotation.y=yaw;car.rotation.z=ease(car.rotation.z,-steer*clamp(speed*.003,-.02,.045),dt*10)}
  car.userData.drive(foot?0:vel,steer*.41,!foot&&(hand||gas*speed<0),lighting===2);
  elapsed+=dt;simTime+=dt*.048;
  if(!drag&&elapsed>freeUntil&&!foot){orbit*=exp(-dt*3);pitch*=exp(-dt*3)}
  focusYaw+=delta(yaw-focusYaw)*(1-exp(-dt*(foot?18:7)));
 }


 function cameraUpdate(){
  const p=position(),a=(mode===1?yaw:focusYaw)+orbit,aspect=innerWidth/innerHeight;
  let fov=aspect<1?Math.min(92,63+(.99-aspect)*57):63;
  let angle=(foot?.163:.119)+pitch;
  let dist=(foot?4.6:7.95)+Math.max(0,1-aspect)*3.2;
  let height=foot?2.21:3.12;
  if(mode===2){dist=foot?11:20;height=foot?19:33;angle=Math.atan2(height,dist+5)+pitch*.45}
  if(mode===1){angle=(foot?.035:.055)+pitch;height=foot?1.61:1.25;dist=foot?0:-.81;fov+=6}
  let reach=dist;
  if(mode===0){
   height+=Math.max(-.9,dist*sin(pitch)*.9);
   for(let v=1;v<dist;v+=.44)if(overlap(p.x+sin(a)*v,p.z+cos(a)*v,.31,true)){reach=v-.36;break}
   if(reach<dist){height+=1.25;angle=Math.atan2(height-(foot?1.1:.81),reach+1.6)}
  }
  if(foot&&mode===0&&reach<dist)height=Math.min(2.68,height);
  camera.position.set(p.x+sin(a)*reach,p.y+height,p.z+cos(a)*reach);
  camera.rotation.set(-angle,a,0,'YXZ');
  camera.aspect=aspect;camera.fov=fov+(foot?0:abs(speed)*.16);camera.updateProjectionMatrix();
  player.visible=foot&&mode!==1;car.visible=foot||mode!==1||abs(orbit)<.53;
  return a
 }
 let last=performance.now(),lastDraw=-1,slow=0,scale=1,lastUI=0;
 function render(now){
   requestAnimationFrame(render);
   let dt=clamp((now-last)/1000,0,.14);last=now;
   if(paused||document.hidden)return;
   let moving=keys.size||touches.size||abs(speed)>.02||jump>.01||drag||abs(delta(focusYaw-yaw))>.008||abs(orbit)>.01||dirty;
   const n=Math.max(1,Math.ceil(dt/.016));
   for(let j=0;j<n;j++)step(dt/n);
   if(!moving&&now-lastDraw<(renderer.isCPU?94:31))return;
   lastDraw=now;
   const p=position(),a=cameraUpdate();
   let start=performance.now();
   for(let v of passengers){
    const {o,w,l}=v;
    let s=(v.d+elapsed*v.speed)%(2*l),t=s<l?s/l:2-s/l;
    o.position.set(ease(w.x,w.X,t),.055,ease(w.z,w.Z,t));
    let d=distance(o.position,p);
    o.visible=d<78&&d>(foot?.55:2.4);
    if(!o.visible)continue;
    o.rotation.y=Math.atan2(w.X-w.x,w.Z-w.z)+(s<l?pi:0);
    o.userData.walk(elapsed*v.speed,v.speed,elapsed)
   }
   player.userData.walk(travelled,abs(speed),elapsed);audio.tick(abs(speed),!foot);
   if(dirty||now-lastUI>48){
    lastUI=now;
    let near=maps.radar(p,yaw,a,path,nav,foot);
    updateNav(p,near);
    if(foot){
      const active=world.courtyards.find(h=>abs(p.x-h.x)<(abs(cos(h.yaw))>.5?h.w:h.d)*.5&&abs(p.z-h.z)<(abs(cos(h.yaw))>.5?h.d:h.w)*.5);
      if(active!==lastCourt){lastCourt=active;if(active)toast(active.name+' · Courtyard')}
    }
    dial.speed(speed,held('Space'));dial.heading(a);
    let t=Math.floor(simTime);
    $('clock').textContent=String(Math.floor(t/60)%24).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
   }
   let res=renderer.isCPU?moving?scale:1.18:Math.min(1.6,devicePixelRatio||1);
   res=Math.min(res,Math.sqrt((renderer.isCPU?moving?1500000:3200000:3600000)/(innerWidth*innerHeight)));
   let w=Math.round(innerWidth*res),h=Math.round(innerHeight*res);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   renderer.render(scene,camera,p,day,evening);
   if(renderer.isCPU&&moving&&!dirty){
    slow=slow*.86+(performance.now()-start)*.14;
    if(slow>46&&scale>.53){scale-=.085;slow=30}
    if(slow<20&&scale<1){scale+=.05;slow=25}
   }
   if(dirty)$('loading').hidden=true;
   dirty=false
 }
 window.addEventListener('resize',()=>{dirty=true});
 requestAnimationFrame(render)
}
function failure(e){
 console.error(e);$('loadText').textContent='Could not start the scene. Reload to try again.';$('loading').hidden=false;
}
window.addEventListener('error',e=>{if(!$('loading').hidden)failure(e.error)});
init().catch(failure)
