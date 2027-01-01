import {MAP} from './layout.js';
// Use the same map coordinates as the 3D world, including the approach
// beyond the lower edge of the photograph. Each blocked cell covers its
// footprint, so a short obstacle cannot disappear between edge samples.
export function makeRouter(world) {
  const S=2,X=0,Z=0,W=1+Math.ceil(MAP.w/S),H=1+Math.ceil(MAP.bottom/S),N=W*H;
  const cost=new Float32Array(N).fill(4.25);
  const ix=x=>Math.round((x-X)/S), iz=z=>Math.round((z-Z)/S);
  const cell=p=>iz(p.z)*W+ix(p.x);
  const point=i=>({x:X+(i%W)*S,z:Z+Math.floor(i/W)*S});
  function raster(x0,z0,x1,z1,fn) {
    const l=Math.max(ix(x0),1),r=Math.min(ix(x1),W-2);
    const t=Math.max(iz(z0),1),b=Math.min(iz(z1),H-2);
    for(let k=t;k<=b;k++) for(let j=l;j<=r;j++)
      fn(X+j*S,Z+k*S,k*W+j);
  }
  // Keep a blocked one-cell border around the usable world.
  for(let i=0;i<N;i++) if(i<W||i>=N-W||i%W===0||i%W===W-1)cost[i]=0;
  for(const r of world.roads) {
    const u=r.X-r.x,v=r.Z-r.z,l=u*u+v*v,h=r.w/2,pad=h+3;
    raster(Math.min(r.x,r.X)-pad,Math.min(r.z,r.Z)-pad,
           Math.max(r.x,r.X)+pad,Math.max(r.z,r.Z)+pad,(x,z,i)=>{
      const a=x-r.x,b=z-r.z,f=Math.min(1,Math.max(0,(a*u+b*v)/l));
      const d=Math.hypot(a-u*f,b-v*f);
      if(d<=pad)cost[i]=Math.min(cost[i],d>h?2.6:1+.23*(d/h)**2);
    });
  }
  for(const c of world.circles||[]){
    const mid=(c.r+c.internal)*.5;
    raster(c.x-c.r,c.z-c.r,c.x+c.r,c.z+c.r,(x,z,i)=>{
      const d=Math.hypot(x-c.x,z-c.z);
      if(d<=c.r)cost[i]=1+.016*(d-mid)**2;
    });
  }
  // Prefer broad aisles rather than routing through gaps between coaches.
  for(const lot of [...(world.zones||[]),...(world.polygons||[])]){
    if(lot.kind!=='parking')continue;
    const p=lot.points||lot.pts;
    if(p?.length){
      const xs=p.map(a=>a.x??a[0]),zs=p.map(a=>a.z??a[1]);
      raster(Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs),(x,z,i)=>{
        let inside=false;
        for(let a=0,b=xs.length-1;a<xs.length;b=a++){
          if((zs[a]>z)!==(zs[b]>z)&&x<(xs[b]-xs[a])*(z-zs[a])/(zs[b]-zs[a])+xs[a])inside=!inside;
        }
        if(inside)cost[i]=Math.min(1.75,cost[i]);
      });
    }else if(lot.w&&lot.d){
      raster(lot.x-lot.w/2,lot.z-lot.d/2,lot.x+lot.w/2,lot.z+lot.d/2,(x,z,i)=>{cost[i]=Math.min(cost[i],1.75)});
    }
  }
  const obstacles=world.colliders;
  for(const b of obstacles){
    const a=b.r||b.w*.5,h=b.r||b.d*.5,pad=3.5;
    raster(b.x-a-pad,b.z-h-pad,b.x+a+pad,b.z+h+pad,(x,z,i)=>{
      const dx=Math.max(0,Math.abs(x-b.x)-S*.5),dz=Math.max(0,Math.abs(z-b.z)-S*.5);
      const gap=b.r?Math.sqrt(dx*dx+dz*dz)-b.r:Math.max(dx-a,dz-h);
      if(gap<=1.08)cost[i]=0;
      else if(gap<pad&&cost[i])cost[i]=Math.max(cost[i],1+1.4*((pad-gap)/(pad-1.08))**2);
    });
  }

  // Short connectors may start in a cell discarded for vehicle clearance.
  // Test against the actual geometry before snapping to a neighbouring cell.
  function connects(p,q,pad=1.0) {
    const dx=q.x-p.x,dz=q.z-p.z;
    for(const b of obstacles) {
      const a=p.x-b.x,e=p.z-b.z;
      if(b.r) {
        const t=Math.min(1,Math.max(0,-(a*dx+e*dz)/(dx*dx+dz*dz||1)));
        if((a+t*dx)**2+(e+t*dz)**2<(b.r+pad)**2&&t>0)return false;
      }else{
        const w=b.w/2+pad,h=b.d/2+pad;
        if(Math.abs(a)<w&&Math.abs(e)<h)continue;
        if(!dx&&Math.abs(a)>=w||!dz&&Math.abs(e)>=h)continue;
        const x0=dx?(-w-a)/dx:-Infinity,x1=dx?(w-a)/dx:Infinity;
        const z0=dz?(-h-e)/dz:-Infinity,z1=dz?(h-e)/dz:Infinity;
        if(Math.max(Math.min(x0,x1),Math.min(z0,z1),0)<Math.min(Math.max(x0,x1),Math.max(z0,z1),1))return false;
      }
    }
    return true;
  }
  function anchor(p,pad=1.0){
    const id=cell(p);
    if(cost[id])return id;
    let closest=-1,dist=Infinity;
    for(let r=1;r<=40&&S*(r-.5)<dist;r++){
      for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++){
        if(Math.abs(x)!==r&&Math.abs(z)!==r)continue;
        const u=x+ix(p.x),v=z+iz(p.z);
        if(u<1||v<1||u>W-2||v>H-2)continue;
        const i=u+W*v;
        if(!cost[i])continue;
        const q=point(i),d=Math.hypot(q.x-p.x,q.z-p.z);
        if(d<dist&&connects(p,q,pad)){closest=i;dist=d}
      }
    }
    return closest<0&&pad?anchor(p,0):closest;
  }

  // Indexed binary heap with decrease-key. Arrays are reused between calls.
  const g=new Float64Array(N),f=new Float64Array(N),prev=new Int32Array(N);
  const heap=new Int32Array(N),index=new Int32Array(N);
  let size=0;
  function push(i) {
    let k=index[i];
    if(k<0)k=size++;
    while(k>0) {
      const parent=(k-1)>>1,j=heap[parent];
      if(f[i]>=f[j])break;
      heap[k]=j;index[j]=k;k=parent;
    }
    heap[k]=i;index[i]=k;
  }
  function pop(){
    const i=heap[0],tail=heap[--size];
    let k=0;
    while(2*k+1<size) {
      let c=k*2+1;
      if(c+1<size&&f[heap[c+1]]<f[heap[c]])c++;
      if(f[tail]<=f[heap[c]])break;
      const j=heap[c];heap[k]=j;index[j]=k;k=c;
    }
    heap[k]=tail;index[tail]=k;index[i]=-2;
    return i;
  }
  const steps=[1,-1,W,-W,1+W,-1+W,1-W,-1-W];
  function search(start,end){
    const ex=end%W,ez=Math.floor(end/W);
    g.fill(Infinity);index.fill(-1);size=0;
    g[start]=f[start]=0;push(start);
    while(size){
      const i=pop();
      if(i===end)return true;
      for(let k=0;k<8;k++){
        const j=i+steps[k];
        if(!cost[j]||index[j]===-2)continue;
        if(k>3 && (!cost[i+steps[k%2]]||!cost[i+(k<6?W:-W)]))continue;
        const d=g[i]+S*.5*(cost[i]+cost[j])*(k>3?Math.SQRT2:1);
        if(d>=g[j])continue;
        const x=Math.abs(j%W-ex),z=Math.abs(Math.floor(j/W)-ez);
        g[j]=d;prev[j]=i;
        f[j]=d+S*(Math.max(x,z)+(Math.SQRT2-1)*Math.min(x,z));
        push(j);
      }
    }
    return false;
  }

  // Integrate the actual cost from grid boundary to grid boundary. A direct
  // chord across a grass verge or a roundabout island must not replace a bend.
  function segment(a,b) {
    const dx=b.x-a.x,dz=b.z-a.z;
    let i=cell(a);
    const j=cell(b),sx=Math.sign(dx),sz=Math.sign(dz)*W;
    const stepX=dx?S/Math.abs(dx):Infinity,stepZ=dz?S/Math.abs(dz):Infinity;
    let tx=dx?(X+(ix(a.x)+sx*.5)*S-a.x)/dx:Infinity;
    let tz=dz?(Z+(iz(a.z)+Math.sign(dz)*.5)*S-a.z)/dz:Infinity;
    let total=0,t=0;
    while(i!==j) {
      if(!cost[i])return Infinity;
      const stop=Math.min(tx,tz,1);
      total+=cost[i]*(stop-t);t=stop;
      if(t>=1)break;
      if(Math.abs(tx-tz)<1e-9){
        if(!cost[i+sx]||!cost[i+sz])return Infinity;
        i+=sx+sz;tx+=stepX;tz+=stepZ;
      }else if(tx<tz){i+=sx;tx+=stepX}
      else {i+=sz;tz+=stepZ}
    }
    return (total+(1-t)*cost[i])*Math.hypot(dx,dz);
  }
  return function route(from,to){
    const a={x:from.x,z:from.z},b={x:to.x,z:to.z};
    const start=anchor(a),end=anchor(b);
    if(start<0||end<0)return [a,b];
    if(start===end)return cell(a)===start&&cell(b)===end||connects(a,b)?[a,b]:[a,point(start),b];
    if(!search(start,end))return [a,b];
    const path=[];
    let lastStep=0;
    for(let j=end;j!==start;j=prev[j]){
      const step=j-prev[j];
      if(step!==lastStep)path.push(point(j));
      lastStep=step;
    }
    path.push(point(start));path.reverse();
    const extraA=cell(a)!==start,extraB=cell(b)!==end;
    if(!extraA)path.unshift(a);
    if(!extraB)path.push(b);
    const length=[0],out=extraA?[a]:[];
    for(let i=1;i<path.length;i++)length.push(length[i-1]+segment(path[i-1],path[i]));
    for(let i=0;i<path.length-1;){
      out.push(path[i]);
      let j=path.length-1;
      while(j>i+1){
        const d=segment(path[i],path[j]);
        if(Number.isFinite(d)&&d<=(length[j]-length[i])*1.035+.12)break;
        j--;
      }
      i=j;
    }
    out.push(path[path.length-1]);
    if(extraB)out.push(b);
    return out;
  };
}
