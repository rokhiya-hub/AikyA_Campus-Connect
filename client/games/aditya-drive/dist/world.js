import {MAP,routes,paths,blocks,poi,plots} from './layout.js';
import * as T from './three.js';

export function campus(scene){
const pi=Math.PI,{sin,cos}=Math,roads=[],zones=[],colliders=[],spots=[],walks=[],circles=[],chunks=new Map(),primitives={},mats={};
let seed=21213;const courtyards=[],polygons=[],buses=[];
function polygon(points,c,kind){polygons.push({points,c,kind})}
function inside([x,z],points){
 let odd=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  let a=points[i],b=points[j];
  if((a[1]>z)!==(b[1]>z)&&x<a[0]+(z-a[1])*(b[0]-a[0])/(b[1]-a[1]))odd=!odd
 }
 return odd
}
const random=()=>((seed=seed*16807%2147483647)/2147483647),choice=a=>a[Math.floor(random()*a.length)],vec=(...p)=>new T.Vector3(...p);
const white=0xfff8e7,steel=0x344958,gold=0xffba20,navy=0x142e54,black=0x253038,green=0x658b2a;
function place(name,group,ax,az,x,z,bearing,title,estimated=false){
 spots.push({name,group,ax,az,x,z,bearing,title,estimated})
}
for(const entry of poi)place(...entry);
function material(c){return '#'+new T.Color(c).getHexString()}
function canvasTex(w,h,draw){
 let v=document.createElement('canvas');v.width=w;v.height=h;draw(v.getContext('2d'),w,h);
 const t=new T.CanvasTexture(v);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
 t.wrapS=t.wrapT=T.RepeatWrapping;return t
}
function surface(c,basic=false){return new (basic?T.MeshBasicMaterial:T.MeshLambertMaterial)({map:c,side:T.DoubleSide})}
function mesh(g,m,cast=true,range=0){
 let obj=new T.Mesh(g,m);obj.castShadow=cast;obj.receiveShadow=true;obj.userData={fixed:true,range};scene.add(obj);obj.updateMatrix();obj.matrixAutoUpdate=false;return obj
}
const baseMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
const pos=vec(),scl=vec(),axis=vec(0,1,0),rot=new T.Quaternion(),matrix=new T.Matrix4(),norm=new T.Matrix3(),col=new T.Color(),pt=vec();
function addGeo(g,c,x=0,y=0,z=0,w=1,h=1,d=1,q=0){
 const a=g.attributes;
 let gx=x||a.position.getX(0),gz=z||a.position.getZ(0),key=Math.floor(gx/49)+','+Math.floor(gz/49);
 let b=chunks.get(key);
 if(b&&b.p.length/3+a.position.count>=61000){flush(b);chunks.delete(key);b=null}
 if(!b){b={p:[],n:[],c:[],i:[]};chunks.set(key,b)}
 if(!a.normal)g.computeVertexNormals();
 const o=b.p.length/3;
 if(typeof q==='number')q=rot.setFromAxisAngle(axis,q);
 matrix.compose(pos.set(x,y,z),q,scl.set(w,h,d));norm.getNormalMatrix(matrix);col.set(c);
 for(let i=0;i<a.position.count;i++){
   pt.fromBufferAttribute(a.position,i).applyMatrix4(matrix);
   b.p.push(pt.x,pt.y,pt.z);
   pt.fromBufferAttribute(a.normal,i).applyNormalMatrix(norm);
   b.n.push(pt.x,pt.y,pt.z);b.c.push(col.r,col.g,col.b)
 }
 if(g.index){for(const i of g.index.array)b.i.push(i+o)}
 else for(let i=0;i<a.position.count;i++)b.i.push(o+i)
}
function flush(b){
 let g=new T.BufferGeometry();for(const [key,data] of [['position',b.p],['normal',b.n],['color',b.c]])g.setAttribute(key,new T.Float32BufferAttribute(data,3));
 g.setIndex(b.i);mesh(g,baseMat,true,295)
}
const unitBox=new T.BoxGeometry(),ico=new T.IcosahedronGeometry(1,0);
function box(x,y,z,w,h,d,c,yaw=0){addGeo(unitBox,c,x,y,z,w,h,d,yaw)}
function lump(x,y,z,w,h,d,c,yaw=0){addGeo(ico,c,x,y,z,w,h,d,yaw)}
function cylinder(a,b,n){let k=a+'/'+b+'/'+n;return primitives[k]??=new T.CylinderGeometry(a,b,1,n)}
function cyl(x,y,z,a,b,h,c,n=12){addGeo(cylinder(a,b,n),c,x,y,z,1,h,1)}
function panel(x,y,z,w,h,mat,yaw=0){let g=new T.PlaneGeometry(w,h).rotateY(yaw).translate(x,y,z);mesh(g,mat,false,190)}
function label(x,y,z,w,h,text,bg,fg,yaw=0){
 const key=text+bg+fg;
 if(!mats[key])mats[key]=surface(canvasTex(768,Math.min(512,Math.round(768*h/w)),(ctx,W,H)=>{
  ctx.fillStyle=material(bg);ctx.fillRect(0,0,W,H);
  ctx.fillStyle=material(fg);ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.round(H*.62)+'px Arial';ctx.fillText(text,W/2,H*.53,W*.94)
 }),true);
 panel(x,y,z,w,h,mats[key],yaw)
}
function ground(x,z,w,d,y,m,repeat=1,yaw=0){
 const g=new T.PlaneGeometry(w,d).rotateX(-pi/2).rotateY(yaw).translate(x,y,z),a=g.attributes.uv;
 for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*w/repeat,a.getY(i)*d/repeat);
 mesh(g,m,false)
}
function pattern(kind){
 const isGrass=kind==='grass',side=kind==='side';
 return surface(canvasTex(512,512,(ctx,w,h)=>{
  ctx.fillStyle=side?'#d4916a':isGrass?'#85ac45':'#53575e';ctx.fillRect(0,0,w,h);
  if(side){
   for(let j=0;j<16;j++)for(let i=-1;i<8;i++){
    ctx.fillStyle=choice(['#d39874','#ce8164','#d5845e','#d68461','#e8ad85']);ctx.fillRect(i*64+j%2*32,j*32,62,30)
   }
  }else if(!isGrass){
    for(let i=0;i<45;i++){
     ctx.fillStyle='rgba(16,18,22,.018)';ctx.fillRect(random()*512,0,3+random()*23,512)
    }
  }
  let p=ctx.getImageData(0,0,w,h);
  for(let i=0;i<p.data.length;i+=4){
    let v=(random()+random()-1)*(isGrass?25:18);
    p.data[i]+=v;p.data[i+1]+=v;p.data[i+2]+=v
  }
  ctx.putImageData(p,0,0)
 }))
}
const grass=pattern('grass'),asphalt=pattern('road'),tile=pattern('side');
for(let x=-300;x<MAP.w+300;x+=150)for(let z=-300;z<MAP.bottom+300;z+=150)ground(x+75,z+75,150,150,0,grass,8);
for(let [w,...path] of routes)for(let i=1;i<path.length;i++){
 const [x,z]=path[i-1],[X,Z]=path[i],dx=X-x,dz=Z-z,dist=Math.hypot(dx,dz);
 roads.push({x,z,X,Z,w,dist,dx,dz,ux:dz/dist,uz:-dx/dist})
}
function distance(o,x,z){
 let p=Math.max(0,Math.min(1,((x-o.x)*o.dx+(z-o.z)*o.dz)/(o.dist*o.dist)));
 return Math.hypot(x-o.x-o.dx*p,z-o.z-o.dz*p)
}
function inRoad(x,z,pad=0){return roads.some(o=>distance(o,x,z)<o.w*.5+pad)||circles.some(t=>Math.hypot(x-t.x,z-t.z)<t.r+pad)}
for(const o of roads){
 const {x,z,X,Z,w,dist,dx,dz,ux,uz}=o,yaw=Math.atan2(dx,dz);
 const pt=(s,t)=>[x+dx*s/dist+ux*t,z+dz*s/dist+uz*t];
 const strip=(s,t,h,B,D,c,H=.009)=>{let [a,b]=pt(s,t);box(a,h,b,B,H,D,c,yaw)};
 ground((x+X)/2,(z+Z)/2,w,dist+1.5,.038+(roads.indexOf(o)%6)*.00085,asphalt,8,yaw);
 const junction=(a,b,pad=0)=>roads.some(v=>v!==o&&distance(v,a,b)<v.w*.5+pad)||circles.some(t=>Math.hypot(a-t.x,b-t.z)<t.r+pad);
 if(w>=7.5)for(let s=3;s<dist-1.7;s+=6.5){
  if(!junction(...pt(s,0),.5))strip(s,0,.055,.155,3.15,0xfff8df)
 }
 for(const k of [-1,1]){
  for(let s=1.1;s<dist;s+=2.2){
   let [a,b]=pt(s,(w*.5+.15)*k);
   if(junction(a,b,1.25)||spots.some(v=>Math.hypot(a-v.x,b-v.z)<5.6))continue;
   strip(s,(w*.5+.13)*k,.079,.3,2.202,Math.round((s-1.1)/2.2)%2?white:black,.15);
   strip(s,(w*.5-.35)*k,.054,.105,2.21,0xffe8ac)
  }
  let [a,b]=pt(dist/2,(w*.5+1.23)*k);
  ground(a,b,2.23,dist,.031,tile,4.5,yaw);
  if(dist>36&&w>7.1){
   let [u,v]=pt(9,(w*.5+1.22)*k),[q,r]=pt(dist-9,(w*.5+1.22)*k);
   walks.push({x:u,z:v,X:q,Z:r})
  }
 }
}
function tree(x,z,h=7){
 let color=choice([0x37732e,0x51902e,0x639e29,0x317043,0x487d2b,0x86a92d,0x3a7521]);
 let w=h*(.34+random()*.17);
 cyl(x,h*.32,z,.18,.32,h*.67,0x735337,6);
 lump(x,h*.72,z,w,h*.4,w,color);
 for(let i=0;i<4;i++){
  let a=i*1.57+random(),u=x+cos(a)*w*.69,v=z+sin(a)*w*.69;
  lump(u,h*(.68+random()*.25),v,w*.75,w*.62,w*.7,i%2?color:choice([0x458138,0x4e8622,0x70a729]),a)
 }
 colliders.push({x,z,r:.25,small:true})
}
function shapeFor([outer, ...holes]){
 const coords=ring=>ring.map(([x,z])=>new T.Vector2(x,-z));
 const shape=new T.Shape(coords(outer));
 shape.holes=holes.map(ring=>new T.Path(coords(ring)));
 return shape;
}

for(const path of paths){
 for(let i=1;i<path.length;i++){
  const [x,z]=path[i-1],[X,Z]=path[i],length=Math.hypot(X-x,Z-z);
  ground((x+X)/2,(z+Z)/2,2.1,length+.4,.028,tile,4.5,Math.atan2(X-x,Z-z));
  walks.push({x,z,X,Z});
 }
}
for(const {polygon:rings,kind} of plots){
 const color={parking:0xb29b75,sport:0x65904e,garden:0x7da860}[kind];
 polygon(rings[0],color,kind);
 addGeo(new T.ShapeGeometry(shapeFor(rings)).rotateX(-pi/2).translate(0,.019,0),color);
}
for(const building of blocks){
 const {name,hostel,floors,polygons:rings,colliders:footprint}=building;
 const height=floors*3.4;
 const wall=hostel?0xe6c6a8:0xf1e5cd, roof=hostel?0x8c7569:0x75888b;
 colliders.push(...footprint);
 for(const ringset of rings){
  const shape=shapeFor(ringset);
  const volume=new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}).rotateX(-pi/2);
  addGeo(volume,wall);
  addGeo(new T.ShapeGeometry(shape).rotateX(-pi/2).translate(0,height+.07,0),roof);
  polygons.push({points:ringset[0],holes:ringset.slice(1),c:hostel?0xe1bfa0:0xeae6d8,kind:hostel?'hostel':'building'});
  let sign;
  for(const ring of ringset){
   ring.forEach(([x,z],i)=>{
    const [X,Z]=ring[(i+1)%ring.length],length=Math.hypot(X-x,Z-z);
    if(length<1) return;
    const yaw=Math.atan2(z-Z,X-x);
    const columns=Math.floor(length/4.2);
    for(let floor=0;floor<floors;floor++){
     const y=floor*3.4+1.8;
     for(let j=0;j<columns;j++){
      const t=(j+.5)/columns;
      box(x+(X-x)*t,y,z+(Z-z)*t,2.15,1.37,.17,hostel?0x586a73:0x395e6e,yaw);
     }
     box((x+X)/2,y-1.35,(z+Z)/2,length,.19,.28,0xe3ded0,yaw);
    }
    if(ring===ringset[0]&&(!sign||length>sign.length))sign={x:(x+X)/2,z:(z+Z)/2,length,yaw};
   });
  }
  if(name&&sign.length>5){
   const w=Math.min(sign.length*.72,Math.max(5,name.length*.56)),y=Math.min(4.7,height-.9);
   box(sign.x,y,sign.z,w,1.25,.31,0x254656,sign.yaw);
   for(const side of [-1,1]) label(sign.x+side*.17*sin(sign.yaw),y,sign.z+side*.17*cos(sign.yaw),w,1.2,name,0x254656,white,sign.yaw+(side<0?pi:0));
  }
 }
}
for(const plot of plots.filter(plot=>plot.kind==='garden')){
 const ring=plot.polygon[0],xs=ring.map(([x])=>x),zs=ring.map(([,z])=>z);
 for(let x=Math.min(...xs)+5;x<Math.max(...xs)-4;x+=10)
  for(let z=Math.min(...zs)+5;z<Math.max(...zs)-4;z+=10){
   if(!inside([x,z],ring)||inRoad(x,z,3)||spots.some(s=>Math.hypot(s.x-x,s.z-z)<8)||
      colliders.some(b=>!b.r&&Math.abs(x-b.x)<b.w/2+3&&Math.abs(z-b.z)<b.d/2+3))continue;
   tree(x,z,5+random()*3);
  }
}
for(let b of chunks.values())flush(b);chunks.clear();
return {roads,zones,spots,colliders,circles,walks,inRoad,courtyards,polygons,buses}
}
