import * as T from './three.js';
export function skyNoise(){
 const grid=new Float32Array(512*512);let rand=1937;
 for(let i=0;i<grid.length;i++){rand=rand*16807%2147483647;grid[i]=rand/2147483647}
 function noise(x,y,f){
  const a=x*f/512,b=y*f/512,u=a|0,v=b|0,ax=a-u,by=b-v,tx=ax*ax*(3-2*ax),ty=by*by*(3-2*by);
  let r=v*512,s=(v+1)%f*512,h=(u+1)%f;
  return (grid[r+u]*(1-tx)+grid[r+h]*tx)*(1-ty)+(grid[s+u]*(1-tx)+grid[s+h]*tx)*ty
 }
 const data=new Uint8ClampedArray(512*512*4);
 for(let y=0,i=0;y<512;y++)for(let x=0;x<512;x++,i+=4){
  let d=0;for(let j=0;j<6;j++)d+=noise(x,y,8<<j)*Math.pow(.52,j);
  data[i]=data[i+1]=data[i+2]=(d-1.01)*470;data[i+3]=255
 }
 return data
}
export async function software(canvas){
 const ctx=canvas.getContext('2d',{alpha:false});
 const {instance:{exports:r}}=await WebAssembly.instantiate(await(await fetch('./scene.wasm')).arrayBuffer());
 const buffer=()=>r.memory.buffer;
 let next=r.base(),frame,cam,scx=9000,scz=9000;
 const map=new WeakMap(),meshData=new WeakMap(),frustum=new T.Frustum(),comb=new T.Matrix4(),sphere=new T.Sphere();
 new Uint8Array(buffer(),r.skybuf(),512*512*4).set(skyNoise());
 function reserve(bytes){
   const p=next;next+=(bytes+15)&-16;
   if(next>buffer().byteLength){r.memory.grow(Math.ceil((next-buffer().byteLength)/65536)+64);frame=null;}
   return p
 }
 function upload(o){
   const g=o.geometry,m=o.material,c=m.color;
   let q=meshData.get(o),key=c.r*5+c.g*7+c.b*11;
   if(q&&q.key===key)return q;
   const {position:p,normal:n,color:a,uv:t}=g.attributes,idx=g.index,num=idx?idx.count:p.count;
   if(!q){
     let v=reserve(p.count*44),i=reserve(num*4),tex=0,w=0,h=0;
     if(m.map&&m.map.image){
       let pic=m.map.image;
       w=pic.width;h=pic.height;
       if(!map.has(pic)){
         let data=pic.getContext('2d').getImageData(0,0,w,h).data;
         tex=reserve(data.length);new Uint8Array(buffer(),tex,data.length).set(data);map.set(pic,tex);
       }
       tex=map.get(pic)
     }
     let ia=new Uint32Array(buffer(),i,num);
     if(idx)ia.set(idx.array);else for(let j=0;j<num;j++)ia[j]=j;
     q={v,i,tex,w,h,num,count:p.count,flags:(m.side===T.DoubleSide?1:0)+(m.isMeshBasicMaterial?2:0)};
     meshData.set(o,q)
   }
   q.key=key;
   let f=new Float32Array(buffer(),q.v,p.count*11);
   const col=new T.Color();
   for(let j=0,k=0;j<p.count;j++){
     f[k++]=p.getX(j);f[k++]=p.getY(j);f[k++]=p.getZ(j);
     f[k++]=n?n.getX(j):0;f[k++]=n?n.getY(j):1;f[k++]=n?n.getZ(j):0;
     if(a)col.fromBufferAttribute(a,j).multiply(c);else col.copy(c);
     col.convertLinearToSRGB();
     f[k++]=col.r*255;f[k++]=col.g*255;f[k++]=col.b*255;
     f[k++]=t?t.getX(j):0;f[k++]=t?1-t.getY(j):0;
   }
   return q
 }
 function renderOne(o){
   const q=upload(o),m=o.material;
   new Float32Array(buffer(),r.matrix()+64,16).set(o.matrixWorld.elements);
   r.draw(q.v,q.count,q.i,q.num,q.tex,q.w,q.h,q.flags,m.opacity,m.metalness||0)
 }
 return {isCPU:true,render(scene,camera,target,day,twilight){
   scene.updateMatrixWorld();camera.updateMatrixWorld();
   frustum.setFromProjectionMatrix(comb.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   const list=[],transparent=[],bake=Math.hypot(target.x-scx,target.z-scz)>29;
   if(bake){scx=target.x;scz=target.z;r.bake(scx,scz)}
   scene.traverseVisible(o=>{
     if(!o.isMesh)return;
     const g=o.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
     sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
     let d=sphere.center.distanceTo(camera.position)-sphere.radius;
     if(bake&&o.userData.fixed&&o.castShadow&&Math.abs(sphere.center.x-scx)<104+sphere.radius&&Math.abs(sphere.center.z-scz)<104+sphere.radius)renderOne(o);
     if(d>(o.userData.range||camera.far)||!frustum.intersectsSphere(sphere))return;
     o.sortDepth=d;(o.material.transparent?transparent:list).push(o)
   });
   let w=canvas.width,h=canvas.height;
   r.start(w,h,h*.5*camera.projectionMatrix.elements[5],day,twilight);
   new Float32Array(buffer(),r.matrix(),16).set(camera.matrixWorld.elements);
   new Float32Array(buffer(),r.matrix()+128,16).set(camera.matrixWorldInverse.elements);
   list.sort((a,b)=>a.sortDepth-b.sortDepth).forEach(renderOne);
   transparent.sort((a,b)=>b.sortDepth-a.sortDepth).forEach(renderOne);
   r.finish();
   if(!frame||frame.width!==w||frame.height!==h) frame=new ImageData(new Uint8ClampedArray(buffer(),r.out(),w*h*4),w,h);
   ctx.putImageData(frame,0,0)
 }}
}
