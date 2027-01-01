import {MAP,HOME} from './layout.js';
const $=id=>document.getElementById(id),tau=Math.PI*2,{sin,cos}=Math;
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const palette={'Landmarks':'#ffb322','Academic':'#508cf6','Campus life':'#f18245','Hostels':'#b389ef','Sports':'#2bba86'};
const symbols={
 'Bus':'M-10 -9 -6 -12 6 -12 10 -9 10 8 8 8 8 11 5 11 5 8 -5 8 -5 11 -8 11 -8 8 -10 8Z M-7 -6H7V0H-7Z M-7 3H-4V6H-7Z M4 3H7V6H4Z',
 'Academic':'M-13 -4 0 -11 13 -4 0 2Z M-8 1 0 5 8 1 8 7 0 11 -8 7Z',
 'Hostels':'M-11 -9H-8V3H11V10H8V7H-8V10H-11Z M-6 -5H-1V0H-6Z M1 -6H9L11 -3V1H1Z',
 'Landmarks':'M0 -12 3 -4 12 -4 5 2 7 11 0 6 -7 11 -5 2 -12 -4 -3 -4Z',
 'Sports':'M-9 -7 -4 -11 4 -11 10 -6 12 2 7 10 -3 12 -11 6 -12 -1Z M0 -5 -5 -1 -3 5 3 5 5 -1Z',
 'Campus life':'M-10 -10H-8V-3H-6V-10H-4V-3H-2V-10H0V-1L-4 3V11H-7V3L-10 -1Z M8 -11H10V11H7V3H4L4 -2Z'
};
const icons=Object.fromEntries(Object.entries(symbols).map(([k,v])=>[k,new Path2D(v)]));
function disk(c,x,y,r,fill,stroke,width=1){c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}}
function line(c,a,b,w,color){c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(a.x,a.z);c.lineTo(b.x,b.z);c.stroke()}
function arrow(c,x,y,angle,scale){
 c.save();c.translate(x,y);c.rotate(-angle);c.scale(scale,scale);c.shadowColor='#102538';c.shadowBlur=5;
 c.fillStyle='#ffc326';c.strokeStyle='white';c.lineWidth=3;c.lineJoin='round';c.beginPath();c.moveTo(0,-19);c.lineTo(13,15);c.lineTo(0,9);c.lineTo(-13,15);c.closePath();c.fill();c.stroke();c.restore()
}
function icon(c,spot,x,y,s,selected=false){
 c.save();c.translate(x,y);c.scale(s,s);disk(c,0,0,17,selected?'#ffce34':'#132332',selected?'white':palette[spot.group],selected?4:2.8);
 c.fillStyle=selected?'#132332':'#fff';c.fill(icons[spot.name.startsWith('Bus ')?'Bus':spot.group],'evenodd');c.restore()
}
function buildBase(world){
 const base=document.createElement('canvas');base.width=MAP.w*3;base.height=MAP.bottom*3;
 const c=base.getContext('2d');c.scale(3,3);
 c.fillStyle='#49795d';c.fillRect(0,0,MAP.w,MAP.bottom);
 const fill=col=>typeof col==='string'?col:'#'+col.toString(16).padStart(6,'0');
 const shapes={'parking':'#ad966f','grove':'#245c44','water':'#3898be','garden':'#70a164'};
 for(let {points,holes,c:col,kind} of world.polygons){
  c.beginPath();for(const ring of [points,...(holes||[])]){
   c.moveTo(...ring[0]);for(const point of ring.slice(1))c.lineTo(...point);c.closePath();
  }
  c.fillStyle=shapes[kind]||fill(col);c.fill("evenodd");c.lineWidth=1.4;c.strokeStyle='#20393099';c.stroke()
 }
 const cols={hostel:'#edcca2',building:'#eae6d8',annex:'#b1c0b3'};
 for(let s of world.zones){
  let {x,z,w,d,kind}=s;
  c.fillStyle='#183e39';c.fillRect(x-w/2-1,z-d/2-1,w+2,d+3);
  c.fillStyle=cols[kind]||fill(s.c);c.fillRect(x-w/2,z-d/2,w,d);
  if(kind==='sport'&&d===149){
    c.fillStyle='#89ab55';c.fillRect(x-w/2-1,z-d/2-1,w+2,d+3);
    for(let i=0;i<5;i++){
     let m=2.1*i;c.beginPath();c.roundRect(x-w/2+m,z-d/2+m,w-2*m,d-2*m,41-m);c.fillStyle=i===4?'#5f9956':'#be5b3e';c.fill();
     c.strokeStyle='#ffc88d';c.lineWidth=.55;c.stroke()
    }
  }
  if(kind==='sport'&&d===95){
   c.strokeStyle='#d8ecc980';c.lineWidth=1;c.strokeRect(x-w/2+1,z-d/2+1,w-2,d-2);line(c,{x:x-w/2,z},{x:x+w/2,z},1,'#d8ecc980');
   disk(c,x,z,8,'transparent','#d8ecc980');
  }
  if(kind==='building'||kind==='hostel'){
    c.fillStyle='#a3afa5';c.fillRect(x-w/2+2,z-d/2+2,w-4,d-4);
    let iw=s.court?s.iw:w*.52,id=s.court?s.id:d*.53;
    c.fillStyle=s.court?'#5d9269':kind==='hostel'?'#bc956a':'#c4c9c2';c.fillRect(x-iw/2,z-id/2,iw,id);
    if(s.court){
     c.strokeStyle='#f8eee0';c.lineWidth=1.55;c.strokeRect(x-iw/2,z-id/2,iw,id);
     disk(c,x,z,Math.min(iw,id)*.21,'#6c9858','#ecdbb7',1.1)
    }
    c.fillStyle='#556b777a';
    for(let k of [-1,1]){
     c.fillRect(x-w*.42,z+k*d*.39-d*.05,w*.84,d*.10);
     c.fillRect(x+k*w*.39-w*.056,z-d*.3,w*.112,d*.60)
    }
  }
 }
 for(let s of world.buses){c.fillStyle='#574b39';c.fillRect(s.x-s.w*.5-.35,s.z-s.d*.5-.35,s.w+.7,s.d+.7);
  c.fillStyle='#f9c14d';c.fillRect(s.x-s.w*.5,s.z-s.d*.5,s.w,s.d)}
 c.lineCap='round';
 for(const path of world.walks)line(c,path,{x:path.X,z:path.Z},1.7,'#bfab8a');
 for(let j=0;j<2;j++)for(let o of world.roads)line(c,o,{x:o.X,z:o.Z},o.w+(j?0:2.5),j?'#f3ebd6':'#25413e');
 for(let s of world.circles){disk(c,s.x,s.z,s.r,'#f3ebd6');disk(c,s.x,s.z,s.internal,'#7dbb5f','#395740')}
 for(let s of world.colliders)if(s.small){
  disk(c,s.x,s.z,3.66,'#183f3480');
  disk(c,s.x-.43,s.z-.65,3.04,'#356c43','#2b573f',.55)
 }
 return base
}
function path(c,route){
 if(!route?.length)return;
 c.beginPath();c.moveTo(route[0].x,route[0].z);for(let p of route.slice(1))c.lineTo(p.x,p.z);
 c.lineWidth=7;c.strokeStyle='#483813';c.lineJoin='round';c.stroke();c.lineWidth=4.5;c.strokeStyle='#ffc62d';c.stroke()
}
export function makeMaps(world,discovered,router){
 const base=buildBase(world),{spots}=world;
 const big=$('bigMap'),b=big.getContext('2d'),c=$('mini').getContext('2d');
 let selected,from=HOME,angle=HOME.bearing,route,poi,nearest,previewPath,buttons=[];
 let zoom=1,cx=MAP.w/2,cz=MAP.bottom/2,fac=1,vw=1,vh=1,drag=null;
 const clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
 const center=()=>{zoom=1;cx=MAP.w/2;cz=MAP.bottom/2};
 function radar(pos,yaw,heading,waypoints,target,onFoot){
  from=pos;angle=yaw;route=waypoints;poi=target;
  let zoom=onFoot?2.01:1.48;
  c.fillStyle="#406859";c.fillRect(0,0,448,448);c.save();c.translate(224,224);c.rotate(heading);c.scale(zoom,zoom);
  c.translate(-pos.x,-pos.z);c.drawImage(base,0,0,MAP.w,MAP.bottom);
  path(c,waypoints);c.restore();
  let near=spots[0];
  for(let p of spots){
   let d=distance(pos,p),pin={x:p.ax,z:p.az};
   if(d<distance(pos,near))near=p;
   if(p!==target)d=distance(pos,pin);else pin=p;if(d*zoom>200&&p!==target)continue;
   let r=Math.min(195/(d||1),zoom),x=(pin.x-pos.x)*r,z=(pin.z-pos.z)*r;
   if(d*zoom>27||p===target)icon(c,p,224+cos(heading)*x-sin(heading)*z,224+sin(heading)*x+cos(heading)*z,p===target?1.45:1.06,p===target)
  }
  let x=224+sin(heading)*198,y=224-cos(heading)*198;
  disk(c,x,y,20,'#142331');c.font='800 22px Sans';c.fillStyle='white';c.textAlign='center';c.textBaseline='middle';c.fillText('N',x,y);
  arrow(c,224,224,yaw-heading,1.38);
  if(nearest!==near){$('local').textContent=near.name;$('zone').textContent=near.group;nearest=near}
  return near
 }
 function screen(x,z){return [vw/2+(x-cx)*fac,vh/2+(z-cz)*fac]}
 function project(u,v){return [cx+(u-vw/2)/fac,cz+(v-vh/2)/fac]}
 function draw(){
  if($('atlas').hidden||!selected)return;
  let r=big.getBoundingClientRect();
  if(!r.width||!r.height)return;
  vw=r.width;vh=r.height;
  if(big.width!==Math.round(vw*2)||big.height!==Math.round(vh*2)){big.width=Math.round(vw*2);big.height=Math.round(vh*2)}
  fac=Math.min(vw/MAP.w,vh/MAP.bottom)*zoom;
  let dx=Math.min(vw*.5/fac,MAP.w*.5),dz=Math.min(vh*.5/fac,MAP.bottom*.5);
  cx=clamp(cx,dx,MAP.w-dx);cz=clamp(cz,dz,MAP.bottom-dz);
  b.setTransform(2,0,0,2,0,0);b.fillStyle='#1d3b35';b.fillRect(0,0,vw,vh);
  for(let x=0;x<vw;x+=26)for(let z=0;z<vh;z+=26){b.fillStyle='#cbe0e627';b.fillRect(x,z,1.5,1.5)}
  b.save();b.translate(...screen(0,0));b.scale(fac,fac);b.drawImage(base,0,0,MAP.w,MAP.bottom);
  if(route&&poi!==selected){b.globalAlpha=.4;path(b,route);b.globalAlpha=1}
  if(distance(from,selected)>8)path(b,previewPath);
  b.restore();
  const compact=vw<406||vh<380,details=zoom>1.52||(!compact&&zoom>=1);
  buttons=[];
  const offset={'James Watt':[-8,-7],'Ramanujan':[0,21],'Newton':[11,-4],'Girls’ Hostel':[-6,6],'Boys’ Hostel':[-3,-14],'Pencil Towers':[0,22],'Pasteur':[12,-4],'Fleming':[-12,0],'BBA Block':[3,3],'Abdul Kalam':[-13,0],'Cotton':[2,10],'RTB':[0,-13],'Volleyball':[-7,-11],'Basketball':[12,-8]};
  function tag(s,active){
    let [x,y]=screen(s.ax,s.az),[ox,oy]=offset[s.title]||[0,0];
    if(x<-40||x>vw+40||y<-30||y>vh+30)return;
    let txt=s.title;
    let show=details||active||s.estimated;
    if(zoom<=1.12&&['Volleyball','Basketball'].includes(txt)&&!active)show=false;
    if(!show){disk(b,x,y,3.8,palette[s.group],'#fff',1);return}
    const f=compact&&zoom<1.4?10.5:zoom<1.2?11.3:13;
    b.font='800 '+(active?f+1:f)+'px Sans';b.textAlign='center';b.textBaseline='middle';
    const w=b.measureText(txt).width+12,h=active?23:19;
    let u=clamp(x+ox,3+w/2,vw-w/2-3),v=clamp(y+oy,3+h/2,vh-h/2-3);
    if(!active&&buttons.some(b=>Math.abs(u-b.u)<(w+b.w)/2+1&&Math.abs(v-b.v)<(h+b.h)/2+1)){
      if(zoom>1.4)v+=22;else{disk(b,x,y,3,palette[s.group],'#ffffff',1.2);return}
    }
    if(ox||oy)line(b,{x,z:y},{x:u,z:v},1.4,'#213548aa');
    b.fillStyle=active?'#ffce2e':'#091926e8';b.beginPath();b.roundRect(u-w/2,v-h/2,w,h,6);b.fill();
    if(s.estimated){b.setLineDash([2.5,2]);b.strokeStyle=active?'#263443':'#ffcf31';b.lineWidth=1.4;b.stroke();b.setLineDash([])}
    b.fillStyle=active?'#142135':'#fff';b.fillText(txt,u,v+.4);
    buttons.push({u,v,w,h,s})
  }
  for(let s of spots)if(s!==selected)tag(s,false);
  tag(selected,true);
  let [x,y]=screen(selected.x,selected.z);
  if(distance(from,selected)>8){disk(b,x,y,6.7,'#ffce2c','#1c2b3b',2.2);disk(b,x,y,2.35,'#fff')}
  arrow(b,...screen(from.x,from.z),angle,compact?.51:.64);
  $('zin').disabled=zoom>=3.99;$('zout').disabled=zoom<=1
 }
 function select(p,scroll=false,recenter=false){
  selected=p;previewPath=router(from,p);
  let length=0;for(let j=1;j<previewPath.length;j++)length+=distance(previewPath[j-1],previewPath[j]);
  $('selected').textContent=p.name;
  $('category').textContent=(p.estimated?'Estimated position':p.group)+' · ~'+Math.round(length)+' m';
  for(let el of $('list').querySelectorAll('button')){
    el.classList.toggle('active',el.dataset.name===p.name);
    if(scroll&&el.dataset.name===p.name)el.scrollIntoView({block:'nearest'})
  }
  if(recenter&&zoom>1){cx=p.ax;cz=p.az}
  draw()
 }
 const normalize=v=>v.toLowerCase().replace(/[^a-z0-9]/g,'');
 const aliases={'Visvesvaraya':'vesvaswariya vishveshwarya visveswaraya','Ramanujan':'ramanujam','Pasteur':'pasture pasteure','RTB':'library rtb','Ground':'cricket','BPD Block':'running track athletics football','CV Raman':'cv ramn','Pencil Towers':'pencils pencil canteen'};
 function populate(){
  let name=normalize($('search').value);$('list').replaceChildren();
  for(const [group,color] of Object.entries(palette)){
   let filtered=spots.filter(s=>s.group===group&&normalize(s.name+' '+s.title+' '+(aliases[s.title]||'')).includes(name));
   if(!filtered.length)continue;
   let title=document.createElement('small');title.textContent=group;$('list').append(title);
   for(let p of filtered){
    let el=document.createElement('button');el.dataset.name=p.name;el.style.setProperty('--c',color);
    el.innerHTML='<i></i>'+p.name+(discovered.has(p.name)?'<span>✓</span>':'');el.onclick=()=>select(p,false,true);$('list').append(el)
   }
  }
  let empty=!$('list').children.length;
  if(empty)$('list').textContent='No matching places';
  $('travel').disabled=$('route').disabled=empty;
 }
 $('search').oninput=()=>{populate();let e=$('list').querySelector('button');if(e)e.click()};
 function magnify(t,x=vw*.5,y=vh*.5){
  let [u,v]=project(x,y),old=zoom;zoom=clamp(t,1,4);cx=u-(u-cx)*old/zoom;cz=v-(v-cz)*old/zoom;draw()
 }
 $('fit').onclick=()=>{center();draw()};
 $('zin').onclick=()=>magnify(zoom*1.55,...screen(selected.ax,selected.az));
 $('zout').onclick=()=>magnify(zoom/1.55);
 big.onwheel=e=>{e.preventDefault();magnify(zoom*(e.deltaY<0?1.15:1/1.15),e.offsetX,e.offsetY)};
 big.onpointerdown=e=>{big.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,cx,cz,id:e.pointerId};big.classList.add('moving')};
 big.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;cx=drag.cx-(e.clientX-drag.x)/fac;cz=drag.cz-(e.clientY-drag.y)/fac;draw()};
 big.onpointerup=e=>{
  big.classList.remove('moving');if(!drag||e.pointerId!==drag.id)return;
  let moving=Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5;drag=null;if(moving)return;
  let u=e.offsetX,v=e.offsetY;const [x,z]=project(u,v);
  let hit=buttons.slice().reverse().find(t=>Math.abs(u-t.u)<t.w*.5&&Math.abs(v-t.v)<t.h*.5);
  const dist=p=>Math.hypot(x-p.ax,z-p.az);
  let closest=hit?.s||spots.reduce((a,b)=>dist(a)<dist(b)?a:b);
  $('search').value='';populate();select(closest,true)
 };
 big.onpointercancel=()=>{big.classList.remove('moving');drag=null};
 new ResizeObserver(()=>{if(selected)draw()}).observe(big);
 return {radar,selection:()=>selected,show(){
   $('search').value='';$('count').textContent=discovered.size+' / '+spots.length+' places discovered';
   center();populate();select(poi||nearest||spots[0],true)
 }}
}
export function gauges(){
 const dial=$('rpm').getContext('2d'),compass=$('compass').getContext('2d');
 let last=-100,oldHeading=-100;
 function speed(v,brake){
  const k=Math.round(Math.abs(v)*3.6);
  const gear=brake?'P':k<1?'N':v<0?'R':'D';
  if($('gear').textContent!==gear)$('gear').textContent=gear;
  if(k===last)return;last=k;
  $('speed').innerHTML='<i>'+'0'.repeat(Math.max(0,3-String(k).length))+'</i>'+k;
  const c=dial;c.clearRect(0,0,500,500);
  function arc(r,a,b,w,color){c.beginPath();c.arc(250,250,r,2.465+4.495*a,2.465+4.495*b);c.strokeStyle=color;c.lineWidth=w;c.stroke()}
  arc(214,0,1,17,'#0713217f');arc(214,0,.82,9,'#ffffffc9');arc(214,.83,1,9,'#ff714e');
  for(let i=0;i<=50;i++)arc(i%5?192:186,i/50-.0018,i/50+.0018,i%5?10:23,i>41?'#ff7854':'#ffffffcb');
  arc(214,0,.023+k/130,15,'#ffcb2c');
  arc(199,.015+k/130,.024+k/130,54,'#ffca29')
 }
 function heading(yaw){
  if(Math.abs(yaw-oldHeading)<.004)return;oldHeading=yaw;
  const c=compass;c.clearRect(0,0,540,96);c.textAlign='center';c.font='800 27px Sans';
  let deg=-yaw*360/tau;
  for(let j=Math.round(deg/7.5)-11;j<Math.round(deg/7.5)+12;j++){
   let x=270+(j*7.5-deg)*3.48;
   c.globalAlpha=Math.max(0,1-Math.pow(Math.abs(x-270)/270,2));c.fillStyle='#fff';
   if(j%6===0)c.fillText(['N','NE','E','SE','S','SW','W','NW'][((j/6)%8+8)%8],x,33);
   c.fillRect(x-1,47,j%6?2:4,j%3?8:15)
  }
  c.globalAlpha=1;c.fillStyle='#ffcb2c';c.beginPath();c.moveTo(260,86);c.lineTo(280,86);c.lineTo(270,69);c.fill()
 }
 return {speed,heading}
}
