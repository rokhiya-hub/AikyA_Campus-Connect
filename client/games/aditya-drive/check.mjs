import {campus} from './dist/world.js';
import {makeRouter} from './dist/routes.js';
import * as layout from './dist/layout.js';
import * as T from './dist/three.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {HOME,MAP}=layout;
const names = new Set(layout.blocks.map(block => block.name));
for (const name of ['DOTT','CV Raman Bhavan','Bhaskara Bhavan','Bill Gates Bhavan','KL Rao Bhavan','Cotton Bhavan',
 ...Array.from('ABCDEFGH', letter => letter + ' Block')]) assert(names.has(name), 'Missing Explore footprint for '+name);
assert.equal(layout.blocks.find(block => block.name === 'DOTT').floors, 6);
const noop=()=>{};
globalThis.document={createElement:()=>({getContext:()=>new Proxy({getImageData:()=>({data:new Uint8Array(0)})},{get:(a,b)=>a[b]||noop})})};
const scene=new T.Scene(), world=campus(scene);
const {spots,colliders,courtyards}=world;
const zones=[...world.zones,...(world.polygons||[])];
const finite=(...v)=>v.every(Number.isFinite);
const inMap=({x,z})=>finite(x,z)&&x>=0&&x<=MAP.w&&z>=0&&z<=MAP.bottom;
let meshes=0,triangles=0;
scene.traverse(o=>{
 if(!o.isMesh)return;
 const g=o.geometry,n=g.attributes.position.count;
 assert(n>0&&n<65535,'Mesh outside the software renderer vertex budget');
 for(const [name,attr] of Object.entries(g.attributes)){
  assert.equal(attr.count,n,'Incorrect attribute length for '+name);
  assert(attr.array.every(Number.isFinite),'Invalid '+name+' attribute');
 }
 if(g.index)assert(g.index.array.every(i=>i>=0&&i<n),'Invalid mesh index');
 const count=g.index?.count??n;
 assert.equal(count%3,0,'Missing triangle vertices');
 meshes++;triangles+=count/3;
});
assert(meshes&&triangles);
for(const b of colliders)assert(finite(b.x,b.z)&&(b.r>0||b.w>0&&b.d>0),'Invalid collision extent');
for(const zone of zones){
 const pts=zone.points||zone.pts;
 if(pts){
  assert(pts.length>=3&&pts.every(p=>finite(p.x??p[0],p.z??p[1])),'Invalid zone polygon');
 }else assert(finite(zone.x,zone.z,zone.w,zone.d)&&zone.w>0&&zone.d>0,'Invalid zone '+JSON.stringify(zone));
}
for(const r of world.roads)assert(finite(r.x,r.z,r.X,r.Z,r.dist,r.w)&&r.w>0&&r.dist>0,'Invalid road');
const byName=new Map(spots.map(p=>[p.name,p]));
assert.equal(byName.size,spots.length,'Duplicate travel names');
for(const [name,,ax,az,x,z] of layout.poi){
 const dst=byName.get(name);
 assert(dst&&dst.x===x&&dst.z===z,'Missing or displaced travel point '+name);
 assert(ax>=0&&ax<MAP.w&&az>=0&&az<MAP.bottom,'Map anchor outside supplied image '+name);
}
console.log(spots.length,'destinations,',courtyards.length,'courtyards,',zones.length,'map zones,',meshes,'meshes,',triangles,'triangles');
// Use the game's three collision discs to ensure the car fits on arrival.
const errors=[];
for(const p of [HOME,...spots]){
 assert(inMap(p)&&finite(p.bearing??0),'Invalid arrival point '+p.name);
 for(let t of [-1.23,0,1.23]){
  const x=p.x+Math.sin(p.bearing??0)*t,z=p.z+Math.cos(p.bearing??0)*t;
  const hit=colliders.find(b=>b.r?Math.hypot(x-b.x,z-b.z)<b.r+1:Math.abs(x-b.x)<b.w/2+1&&Math.abs(z-b.z)<b.d/2+1);
  if(hit){errors.push(['Blocked spawn',p.name??'HOME',hit.x,hit.z]);break}
 }
}
// Exact segment tests against boxes and circles expanded by one unit. No short
// corner crossing can escape the check, even if it falls between grid samples.
function clips(a,b,c){
 const x=a.x-c.x,z=a.z-c.z,u=b.x-a.x,v=b.z-a.z;
 if(c.r){
  const t=Math.max(0,Math.min(1,-(x*u+z*v)/(u*u+v*v||1)));
  return (x+t*u)**2+(z+t*v)**2<(c.r+1)**2;
 }
 const w=c.w*.5+1,h=c.d*.5+1;
 if(!u&&Math.abs(x)>=w||!v&&Math.abs(z)>=h)return false;
 const nearX=u?(-w-x)/u:-Infinity,farX=u?(w-x)/u:Infinity;
 const nearZ=v?(-h-z)/v:-Infinity,farZ=v?(h-z)/v:Infinity;
 return Math.max(0,Math.min(nearX,farX),Math.min(nearZ,farZ))<Math.min(1,Math.max(nearX,farX),Math.max(nearZ,farZ));
}
const route=makeRouter(world);
let checked=0;
function verify(from,to){
 assert(from&&to,'Unknown checkpoint');
 const pts=route(from,to);
 assert(pts.length>=2&&pts.every(inMap),'Invalid route coordinates to '+to.name);
 assert(pts[0].x===from.x&&pts[0].z===from.z&&pts.at(-1).x===to.x&&pts.at(-1).z===to.z,'Missing route endpoint');
 checked++;
 for(let j=1;j<pts.length;j++){
  const hit=colliders.find(c=>clips(pts[j-1],pts[j],c));
  if(hit){errors.push(['Blocked route',from.name??'HOME',to.name,pts[j-1],pts[j],hit.x,hit.z]);break}
 }
}
for(const target of spots)verify(HOME,target);
let prev=byName.get('Southern Approach');
for(const target of layout.RUN||[]){
 const next=typeof target==='string'?byName.get(target):target;
 verify(prev,next);prev=next;
}
if(process.argv.includes('--all'))for(const a of spots)for(const b of spots)if(a!==b)verify(a,b);
if(errors.length)console.error('First route or spawn conflicts',errors.slice(0,12));
assert.equal(errors.length,0,'Spawn or route clearance failures');
const {instance}=await WebAssembly.instantiate(readFileSync(new URL('./dist/scene.wasm',import.meta.url)));
assert(instance.exports.draw);
console.log(checked,'routes verified with one unit of obstacle clearance. All spawns tested and software renderer loaded.');
