// Source coordinates match the labelled aerial photograph, with +Z down the page.
// The photographed lots are dirt aprons. The eastern and western aprons have different orientations.
export function buildTransit({box,line,zone,polygon,block,label,T,addGeo}){
  const yellow=0xffb520, butter=0xffd960, navy=0x193758, tyre=0x202632, glass=0x436578;
  const alloy=0xc5caca, white=0xfff3ce, red=0xee4335, paint=0xe4d9b7;
  const floor=.033,pi=Math.PI;
  const surfaces=new Map();
  function surface(col,points){
    let a=surfaces.get(col);
    if (!a) surfaces.set(col,a={p:[],i:[]});
    const k=a.p.length/3;
    for(const p of points)a.p.push(...p);
    for(let j=2;j<points.length;j++)a.i.push(k,k+j-1,k+j);
  }
  function flush(){
    for(const [col,{p,i}] of surfaces) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(p.length/3*2),2));
      g.setIndex(i);g.computeVertexNormals();addGeo(g,col);
    }
    surfaces.clear();
  }
  function lot(points,col){
    if(polygon)polygon(points,col,'parking');
    else{
      const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
      const a=Math.min(...xs),b=Math.max(...xs),h=Math.min(...zs),k=Math.max(...zs);
      zone((a+b)*.5,(h+k)*.5,b-a,k-h,col,'parking');
    }
    surface(col,points.slice().reverse().map(([x,z])=>[x,floor,z]));
  }
  function mark(x,z,w,d,col=paint,y=floor+.01){
    const a=w/2,b=d/2;
    surface(col,[[x-a,y,z-b],[x-a,y,z+b],[x+a,y,z+b],[x+a,y,z-b]]);
  }
  function vehicle(x,z,dir){
    const cs=Math.cos(dir),sn=Math.sin(dir);
    function pos(dx,y,dz){return [x+dx*cs+dz*sn,y+floor,z-dx*sn+dz*cs]}
    function cub(a,b,c,w,h,d,col){box(...pos(a,b,c),w,h,d,col,dir)}
    function rod(a,b,c,d,e,f,r,col,n=6){line(...pos(a,b,c),...pos(d,e,f),r,col,n)}
    function panel(side,a,b,c,w,h,col){
      const p=[[a,b-h/2,c-w/2],[a,b+h/2,c-w/2],[a,b+h/2,c+w/2],[a,b-h/2,c+w/2]];
      if(side<0)p.reverse();
      surface(col,p.map(v=>pos(...v)));
    }
    function hub(side,a,b,c,r,col,n=8){
      const p=[];
      for(let i=0;i<n;i++){
        const t=side*i*2*pi/n;
        p.push(pos(a,b+r*Math.cos(t),c+r*Math.sin(t)));
      }
      surface(col,p);
    }
    function end(side,a,b,c,w,h,col){
      const p=[[a-w/2,b-h/2,c],[a+w/2,b-h/2,c],[a+w/2,b+h/2,c],[a-w/2,b+h/2,c]];
      if(side<0)p.reverse();
      surface(col,p.map(v=>pos(...v)));
    }
    function sign(a,b,c,w,h,text,bg,fg,angle=0){
      label(...pos(a,b,c),w,h,text,bg,fg,dir+angle);
    }
    return {pos,cub,rod,panel,end,hub,sign};
  }
  let serial=0;
  function bus(x,z,dir,showSide=0){
    const {pos,cub,panel,end,hub,sign}=vehicle(x,z,dir);
    const id=serial++,horizontal=Math.abs(Math.sin(dir))>.5;
    block(x,z,horizontal?10.95:2.73,horizontal?2.73:10.95);
    const col=[yellow,0xffbf26,0xffb720,0xfcb01a,0xffbf28][id%5];
    cub(0,.42,0,2.05,.35,10.44,tyre);
    cub(0,1.75,0,2.54,2.64,10.8,col);
    cub(0,3.10,0,2.38,.096,10.56,butter);
    for(const dz of [-2.46,1.62])mark(...(horizontal?[x+Math.sin(dir)*dz,z,.88,1.08]:[x,z+Math.cos(dir)*dz,1.08,.88]),0xf8e59f,floor+3.16);
    for(const s of [-1,1]){
      for(const wheel of [-3.13,3.17]){
        const edge=(k,w)=>pos(s*w,.48+.48*Math.cos(k*pi/4),wheel+.48*Math.sin(k*pi/4));
        // Only the bottom and outer faces can be seen beneath the body panels.
        for(let k=2;k<6;k++){
          const quad=[edge(k,1.33),edge(k+1,1.33),edge(k+1,.88),edge(k,.88)];
          surface(tyre,s===1?quad:quad.reverse());
        }
        hub(s,1.33*s,.48,wheel,.48,tyre);
        hub(s,1.343*s,.48,wheel,.263,alloy,6);
        hub(s,1.351*s,.48,wheel,.123,navy,4);
      }
      panel(s,1.28*s,1.07,0,10.79,.15,navy);
      panel(s,1.28*s,.965,0,10.79,.043,white);
      panel(s,1.28*s,2.225,0,10.51,1.085,0x203949);
      for(let i=0;i<9;i++)panel(s,1.291*s,2.235,-4.66+i*1.166,1.068,.899,i%3?glass:0x4e7083);
      for(const h of [1.94,2.55])panel(s,1.305*s,h,0,10.5,.05,0x203949);
      if(showSide===s)sign(1.32*s,1.399,0,4.61,.398,'ADITYA UNIVERSITY',col,navy,s*pi/2);
      end(s,0,2.177,s*5.414,2.32,1.172,0x1c3648);
      end(s,0,2.198,s*5.424,2.164,.949,glass);
      end(s,0,.523,s*5.412,2.52,.189,navy);
      end(s,0,.562,s*5.430,.448,.154,0xffde33);
      end(1,s*.94,.889,5.417,.41,.204,white);
      end(-1,s*.976,.883,-5.417,.263,.367,red);
    }
    panel(1,1.313,1.537,4.48,1.12,2.205,navy);
    for(const dz of [4.23,4.73])panel(1,1.321,1.935,dz,.43,1.26,glass);
    end(1,0,2.205,5.434,.071,.979,tyre);
    end(1,0,1.061,5.414,1.17,.556,navy);
    for(let i=0;i<3;i++)end(1,0,.938+i*.136,5.425,1.07,.049,alloy);
    if(!(id%3)||showSide)sign(0,2.92,5.425,2.34,.281,'ADITYA UNIVERSITY',navy,white);
    else end(1,0,2.925,5.415,1.97,.221,navy);
  }
  // A parking row follows an observed edge. Gaps interrupt the row for access.
  function row(x,z,dir,n,step,omit=[],drift=0){
    const alongZ=Math.abs(Math.sin(dir))>.5;
    for(let j=0;j<n;j++){
      const X=x+j*(alongZ?drift:step),Z=z+j*(alongZ?step:drift);
      if(!omit.includes(j)){
        const positive=(dir===0||dir===-pi/2)?1:-1;
        const side=j===0||omit.includes(j-1)?-positive:j===n-1||omit.includes(j+1)?positive:0;
        bus(X,Z,dir,side);
      }
      if(alongZ)mark(X,Z-step*.5,11.8,.083);
      else mark(X-step*.5,Z,.083,11.8);
      if(j%7===6)flush();
    }
    flush();
  }
  // Long western lot, below the mango garden.
  lot([[201,395],[388,394],[356,458],[202,465]],0xc39871);
  row(219,401.7,0,40,4.09,[1,6,7,13,20,21,28,32,35],-.028);
  row(246,456,pi,26,4.08,[6,13,19],-.17);
  row(234,416,pi/2,11,3.96,[2,8]);
  row(342,430,pi,5,3.94);
  // A shaded shelter on the left, where the roof stands in the photograph.
  block(208,433,8.1,37);
  for(let j=0;j<5;j++){
    for(const s of [-1,1])box(208+3.5*s,1.73,415+j*9,.156,3.41,.156,navy);
    box(208,3.57,416+j*8.45,8.08,.26,8.43,0xe3cda7);
  }
  label(212.1,3.37,433,11.6,.92,'CAMPUS TRANSPORT',navy,white,pi/2);
  // Eastern bus apron, west of the BPD track. Preserve a central turning area.
  lot([[449,262],[552,262],[552,368],[449,368]],0xcda77e);
  row(455.4,272,pi/2,16,4.06,[2,7,8,13]);
  row(545.6,274,-pi/2,20,4.05,[3,10,11,15]);
  row(485,268.25,0,13,4.12,[2,3,4,5,9]);
  row(486,361.7,pi,12,4.08,[1,6]);
  row(492.6,286,pi/2,6,4.06,[3,4,5]);
  row(511.4,286,-pi/2,6,4.06,[3,4,5]);
  row(492.6,320,pi/2,7,4.06,[4]);
  row(511.4,320,-pi/2,7,4.06,[1]);
  // Smaller southeast coach lot on the other side of the diagonal approach.
  lot([[384,484],[454,483],[455,536],[356,537]],0xbf9468);
  row(391,490.3,0,15,4.02,[5,6,7,12],-.054);
  row(396,512,pi/2,5,4.06);
  row(447.4,508,-pi/2,6,4.06,[3]);
  function scooter(x,z,dir,col){
    const {cub,rod,hub}=vehicle(x,z,dir);
    block(x,z,Math.abs(Math.sin(dir))>.5?1.83:.715,Math.abs(Math.sin(dir))>.5?.715:1.83);
    for(const dz of [-.58,.60]){
      rod(-.082,.258,dz,.082,.258,dz,.258,tyre,8);
      for(const s of [-1,1])hub(s,s*.084,.258,dz,.128,alloy);
    }
    cub(0,.281,-.018,.395,.083,1.084,navy);
    cub(0,.549,-.392,.493,.372,.884,col);
    cub(0,.761,-.395,.469,.129,.864,tyre);
    cub(0,.581,.459,.404,.57,.177,col);
    cub(0,.952,.418,.369,.24,.203,col);
    cub(0,.967,.539,.268,.161,.063,white);
    cub(0,.968,.389,.758,.053,.085,tyre);
    cub(0,.653,-.845,.276,.091,.047,red);
    rod(0,.257,.623,0,.607,.464,.068,alloy,5);
    cub(0,.47,-.846,.227,.12,.04,white);
  }
  lot([[69,414],[94,414],[94,473],[69,473]],0x8c9188);
  const colours=[0xcd4641,0x244261,0xeeefe4,0x2d858a,0x474e68,0xef904e,0xc8d4da];
  for(let i=0;i<12;i++){
    mark(72.4,420+i*1.56,2.75,.084);
    if(i!==3&&i!==8)scooter(72.4,420.78+i*1.56,pi/2,colours[i%7]);
    mark(90.6,448+i*1.56,2.75,.084);
    if(i!==1&&i!==6)scooter(90.6,448.78+i*1.56,-pi/2,colours[(i+4)%7]);
  }
  flush();
}
