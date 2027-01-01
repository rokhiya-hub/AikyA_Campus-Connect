/** Outdoor sports areas. X points east, Z points south. */
export function buildSports({ box, cyl, line, zone, block, label, T, addGeo }) {
  // Stored in the supplied image's own X,Z coordinates. Most markings are
  // drawn with the long axis local X and turned north at the point of use.
  const world = {box, cyl, line, zone, block, label, addGeo};
  function northAt(x,z){
    box = (u,y,v,w,h,d,c,angle=0)=>world.box(x+v,y,z-u,d,h,w,c,angle);
    cyl = (u,y,v,...r)=>world.cyl(x+v,y,z-u,...r);
    line = (u,y,v,a,b,c,...r)=>world.line(x+v,y,z-u,x+c,b,z-a,...r);
    zone = (u,v,w,d,...r)=>world.zone(x+v,z-u,d,w,...r);
    block = (u,v,w,d)=>world.block(x+v,z-u,d,w);
    label = (u,y,v,w,h,text,bg,fg,angle=0)=>world.label(x+v,y,z-u,w,h,text,bg,fg,angle+Math.PI/2);
    addGeo = (g,color)=>world.addGeo(g.rotateY(Math.PI/2).translate(x,0,z),color);
  }
  function restore(){ ({box,cyl,line,zone,block,label,addGeo}=world) }
  const white = 0xfff8de, navy = 0x163355, blue = 0x156cad, sky = 0x7ec8e0,
        steel = 0x47637a, orange = 0xff7a2d,
        concrete = 0xb6bbb7, net = 0xb6d4cc, pi = Math.PI, tau = pi * 2;

  // Horizontal meshes avoid hundreds of individual boxes and gaps on curves.
  function flatMesh(points, indices, y, color) {
    const xyz = [], uv = [];
    for (const [x, z] of points) {
      xyz.push(x, y, z);
      uv.push(x, z);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    addGeo(geo, color);
  }
  function arcPoints(x, z, a, b, start, end, segments, straight) {
    const pts = [];
    for (let i=0; i<=segments; i++) {
      const t = start + (end-start)*i/segments;
      pts.push([x + a*Math.cos(t) + straight, z + b*Math.sin(t)]);
    }
    return pts;
  }
  function outline(x,z,a,b,straight=0) {
    if (!straight) return arcPoints(x,z,a,b,0,tau,96,0);
    const loop = [
      ...arcPoints(x,z,a,b,-pi/2,pi/2,44,straight),
      ...arcPoints(x,z,a,b,pi/2,3*pi/2,44,-straight)
    ];
    loop.push(loop[0]);
    return loop;
  }
  function fill(x,z,a,b,y,color,straight=0) {
    const p = [[x,z],...outline(x,z,a,b,straight)], ix = [];
    for(let i=1; i<p.length-1; i++) ix.push(0,i+1,i);
    flatMesh(p,ix,y,color);
  }
  function strip(outer,inner,y,color) {
    const n=outer.length, ix=[];
    for(let i=0; i<n-1; i++) ix.push(i,n+i,i+1, i+1,n+i,n+i+1);
    flatMesh([...outer,...inner],ix,y,color);
  }
  function ring(x,z,a,b,y,color,w=.16,straight=0) {
    strip(outline(x,z,a,b,straight),outline(x,z,a-w,b-w,straight),y,color);
  }
  function arc(x,z,r,start,end,y,color,w=.15) {
    strip(arcPoints(x,z,r,r,start,end,40,0),arcPoints(x,z,r-w,r-w,start,end,40,0),y,color);
  }
  function paint(x,z,w,d,y=.086,color=white) {
    box(x,y-.006,z,w,.012,d,color);
  }
  function rect(x,z,w,d,y=.086,col=white,t=.16) {
    for(const s of [-1,1]){
      paint(x,z+s*(d-t)/2,w,t,y,col);
      paint(x+s*(w-t)/2,z,t,d-2*t,y,col);
    }
  }
  function flood(x,z,side) {
    block(x,z,1.35,1.35);
    box(x,.48,z,1.32,.96,1.32,concrete);
    cyl(x,7.55,z,.14,.28,14.7,steel);
    cyl(x,1.15,z,.35,.37,.32,navy);
    for(const s of [-1,1]) line(x,13,z,x+s*1.95,15.12,z,.095,steel);
    box(x,15.46,z,4.6,2.05,.3,navy);
    for(let i=-2;i<=2;i++) for(let h=0;h<2;h++) {
      box(x+.86*i,15.01+.9*h,z+.20*side,.76,.76,.17,steel);
      box(x+.86*i,15.01+.9*h,z+.30*side,.65,.65,.045,0xfff9ce);
    }
  }
  function stand(x,z,w,name,seatColor) {
    const bays = Math.round(w/8);
    block(x,z,w,8);
    box(x,.36,z,w,.72,8,concrete);
    box(x,2.15,z-3.68,w,4.3,.54,navy);
    for(let r=0;r<6;r++) {
      const h=.43*r, p=z+2.9-r*1.05;
      box(x,.49+h/2,p,w,.64+h,1.06,concrete);
      for(let j=0;j<bays;j++) {
        const sx=x-w/2+(j+.5)*w/bays, sw=w/bays-1.08;
        const c=(r===2 || r===3) ? white : (j%2 ? blue : seatColor);
        box(sx,1.00+h,p,sw,.28,.63,c);
        box(sx,1.26+h,p-.27,sw,.48,.11,c);
      }
    }
    for(let i=0;i<=bays;i++) {
      const sx=x-w/2+.22+(w-.44)*i/bays;
      box(sx,3.52,z-3.3,.26,6.96,.26,steel);
      line(sx,4.2,z-3.3,sx,6.86,z+2.82,.13,steel);
      box(sx,7.04,z,.2,.25,9,steel);
    }
    box(x,7.31,z,w+.75,.34,9.22,0xe7edef);
    box(x,6.94,z+4.52,w+.75,.8,.26,navy);
    box(x,7.47,z+4.59,w+.75,.14,.14,orange);
    box(x,6.93,z+4.67,Math.min(w*.8,24),1.56,.13,navy);
    label(x,6.93,z+4.75,Math.min(w*.78,23),1.42,name,navy,white);
    for(const s of [-1,1]) {
      const sx=x+s*(w/2-.13);
      line(sx,1.8,z+3.6,sx,4.18,z-2.98,.062,steel);
      for(let i=0;i<4;i++) box(sx,.92+i*.55,z+3.5-i*2.15,.09,1.8+i*.4,.09,steel);
    }
  }
  function sign(x,z,w,title,shade=navy) {
    box(x,1.42,z,w,1.5,.2,shade);
    for(const s of [-1,1]) box(x+w*.4*s,.65,z,.17,1.3,.17,steel);
    label(x,1.42,z+.114,w-.14,1.36,title,shade,white);
    block(x,z,w,.29);
  }
  function bench(x,z,w,color) {
    block(x,z,w,1);
    box(x,.61,z,w,.2,.79,color);
    box(x,.96,z-.36,w,.57,.14,color);
    for(const s of [-1,1]) box(x+s*w*.39,.28,z,.24,.56,.7,steel);
  }

  // East side of campus. The six-lane track spans about (604,201) to
  // (686,351) in the image, with its long straight sides running north-south.
  {
    const x=0,z=0, half=34.5, r=32.25, lane=1.32;
    zone(632.5,267,113,202,0x89ab55,'sport');
    paint(632.5,267,113,202,.042,0x8cb550);
    northAt(645,276);
    zone(x,z,149,81,0xc25740,'sport');
    zone(x,z,95,56,0x61ad5b,'sport');
    ring(x,z,40.74,40.74,.054,0xc3a07d,.42,half);
    ring(x,z,40.32,40.32,.054,0xb44639,.15,half);
    for(let i=0;i<6;i++) {
      const a=r+i*lane, b=a+lane;
      strip(outline(x,z,b,b,half),outline(x,z,a,a,half),.054,i%2 ? 0xc85540 : 0xd8624c);
    }
    fill(x,z,r,r,.054,0x549846,half);
    for(let i=0;i<7;i++) {
      const a=r+i*lane;
      ring(x,z,a,a,.071,white,(i===0 || i===6) ? .18 : .103,half);
    }
    // Finish stripe, staggered starts and relay markers.
    paint(x+29,z+r+3.98,.23,7.95,.077);
    for(let i=0;i<6;i++){
      paint(x-30+i*4.1,z+r+lane*(i+.5),.16,lane-.1,.077);
      paint(x+16-i*4.1,z-r-lane*(i+.5),.24,lane-.1,.077,0xffdb64);
    }
    for(let i=0;i<14;i++)
      paint(x-45.5+7*i,z,7,54,.069,i%2 ? 0x58aa54 : 0x67b85f);
    rect(x,z,92,53,.089);
    paint(x,z,.17,52.6,.086);
    ring(x,z,8.74,8.74,.091,white,.18);
    fill(x,z,.29,.29,.094,white);
    for(const s of [-1,1]){
      const end=x+s*46;
      for(const [depth,width] of [[15.6,35.8],[5.2,17.4]]){
        paint(end-s*depth,z,.17,width,.088);
        for(const j of [-1,1]) paint(end-s*depth/2,z+j*(width/2-.085),depth-.18,.17,.087);
      }
      fill(end-s*10.8,z,.225,.225,.092,white);
      const angle=Math.acos(4.8/8.3), dir=s===-1 ? 0 : pi;
      arc(end-s*10.8,z,8.3,dir-angle,dir+angle,.09,white,.17);
      for(const j of [-1,1]){
        const cx=end-.12*s,cz=z+j*26.38;
        const t= Math.atan2(-j,-s);
        arc(cx,cz,1.1,t-pi/4,t+pi/4,.091,white,.14);
        cyl(cx,1.03,cz,.04,.04,1.92,white,7);
        box(cx+.31*s,1.78,cz,.61,.38,.045,orange);
      }
      // Goal net with sloped roof and return mesh.
      const back=end+2.24*s;
      for(const j of [-1,1]){
        const gz=z+j*3.66;
        cyl(end,1.29,gz,.083,.083,2.46,white,8);
        line(end,2.51,gz,back,1.94,gz,.054,white);
        line(back,.09,gz,back,1.94,gz,.05,white);
        for(let i=1;i<=4;i++) {
          const a=i/5;
          line(end+2.24*s*a,.1,gz,end+2.24*s*a,2.51-.57*a,gz,.015,net,4);
          line(end,.1+2.41*a,gz,back,.1+1.84*a,gz,.015,net,4);
        }
      }
      line(end,2.51,z-3.66,end,2.51,z+3.66,.08,white,8);
      for(let i=1;i<=5;i++) line(back,.1+1.84*i/5,z-3.66,back,.1+1.84*i/5,z+3.66,.017,net,4);
      for(let i=1;i<19;i++){
        const gz=z-3.66+i*7.32/19;
        line(back,.1,gz,back,1.94,gz,.014,net,4);
        line(end,2.51,gz,back,1.94,gz,.014,net,4);
      }
    }
    restore();
    // Roofed stand on the north edge, open entry off the south drive.
    stand(643,184,48,'BPD BLOCK',orange);
    for(const x of [602,687]){
      flood(x,209,1);
      flood(x,344,-1);
    }
    for(const x of [612,677])bench(x,356,10,blue);
    sign(601,364,12,'BPD BLOCK');
    // One practice wicket next to the west straight.
    wickets(588,275);
    for(const side of [-1,1]){
      const x=588+side*3.95;
      for(let i=0;i<4;i++) {
        const z=261+i*5;
        cyl(x,2.1,z,.074,.074,4.2,navy,6);
      }
      for(let i=0;i<=9;i++)box(x,.17+i*.435,268.5,.036,.034,15,0x2a6452);
      for(let i=0;i<=24;i++)box(x,2.1,261+i*.625,.029,4,.026,0x2a6452);
      block(x,268.5,.22,15);
    }
    for(let i=0;i<=9;i++)box(588,.17+i*.435,261,7.9,.034,.036,0x2a6452);
    for(let i=0;i<=13;i++)box(584.1+i*.6,2.1,261,.029,4,.026,0x2a6452);
    box(588,4.14,261,8.08,.12,.12,navy);
    block(588,261,8,.22);
    sign(588,249,13,'CRICKET NETS',0x126b60);
  }

  function wickets(x,z) {
    paint(x,z,5.1,27,.063,0xc99661);
    paint(x,z,3.05,24,.079,0xe3c58d);
    for(const s of [-1,1]){
      const end=z+s*10.06;
      paint(x,end,2.64,.085,.102);
      paint(x,end-1.22*s,3.68,.093,.102);
      for(const j of [-1,1])paint(x+1.32*j,end-.03*s,.085,2.39,.099);
      for(let j=-1;j<=1;j++){
        cyl(x+.102*j,.462,end,.023,.023,.743,0xffca3b,8);
        cyl(x+.102*j,.629,end,.024,.024,.116,0x2454b6,8);
      }
      for(const j of [-1,1])line(x,.837,end,x+j*.114,.837,end,.019,white,6);
    }
  }

  // The smaller Ground is a clay rectangle, with the lower-right corner
  // trimmed to clear the diagonal avenue toward the Girls' Hostel junction.
  {
    flatMesh([[201,492],[319,492],[319,531],[307,547],[201,547]],
      [0,2,1,0,3,2,0,4,3],.045,0xc38b56);
    zone(260,511.5,118,39,0xc38b56,'sport');
    zone(254,539,106,16,0xc38b56,'sport');
    fill(264,520,28.9,23.5,.05,0xd5a069);
    ring(264,520,27.45,22.2,.066,white,.14);
    wickets(264,520);
    for(const side of [-1,1]){
      bench(264+14*side,495,8,blue);
    }
    sign(264,494,14,'GROUND');
    for(const x of [205,315])flood(x,496,1);
    flood(205,543,-1);
  }

  function fence(x,z,w) {
    // Open ends keep courts accessible.
    block(x,z,w,.2);
    box(x,.2,z,w,.33,.16,navy);
    const pieces=Math.ceil(w/3);
    for(let i=0;i<=pieces;i++)
      cyl(x-w/2+w*i/pieces,1.36,z,.058,.068,2.72,navy,7);
    for(let i=0;i<6;i++) box(x,.59+.414*i,z,w,.044,.048,steel);
  }
  // Basketball.
  {
    northAt(305,519);
    const x=0,z=0;
    zone(x,z,35,19,0xd07552,'sport');
    box(x,.035,z,35,.078,19,0xeaa374);
    paint(x,z,28,15,.081,0xd4694e);
    rect(x,z,28,15,.105,white,.115);
    fill(x,z,1.81,1.81,.089,0xed8343);
    ring(x,z,1.88,1.88,.104,white,.12);
    paint(x,z,.115,14.72,.101);
    for(const s of [-1,1]){
      const end=x+s*13.95, hoopX=end-s*1.575, post=end+s*1.59;
      paint(end-s*2.94,z,5.66,4.9,.089,0x9e4836);
      for(const j of [-1,1]){
        paint(end-s*2.99,z+2.43*j,5.74,.115,.102);
        paint(end-s*1.59,z+6.62*j,2.91,.12,.102);
      }
      paint(end-s*5.8,z,.11,4.91,.104);
      ring(end-s*5.8,z,1.86,1.86,.107,white,.114);
      const dir=s<0 ? 0 : pi;
      arc(hoopX,z,6.82,dir-1.36,dir+1.36,.106,white,.12);
      arc(hoopX,z,1.28,dir-pi/2,dir+pi/2,.105,white,.1);
      block(post,z,.84,1.08);
      box(post,.26,z,.88,.52,1.1,navy);
      box(post,1.79,z,.21,3.28,.21,steel);
      box(post,.99,z,.41,1.89,.44,navy);
      const bx=hoopX+s*.38;
      line(post,1.98,z,bx,3.47,z,.108,steel);
      line(post,3.32,z,bx,3.47,z,.083,steel);
      box(bx,3.52,z,.1,1.12,1.82,sky);
      for(const j of [-1,1]) {
        box(bx,3.52+.55*j,z,.13,.08,1.85,white);
        box(bx,3.52,z+.89*j,.13,1.1,.07,white);
        box(bx-s*.066,3.35+.21*j,z,.04,.044,.65,white);
        box(bx-s*.066,3.35,z+.31*j,.04,.43,.044,white);
      }
      box(bx-s*.11,3.12,z,.24,.064,.1,orange);
      for(let i=0;i<16;i++) {
        const a=tau*i/16,b=tau*(i+1)/16;
        line(hoopX+.245*Math.cos(a),3.12,z+.245*Math.sin(a),
             hoopX+.245*Math.cos(b),3.12,z+.245*Math.sin(b),.026,orange,6);
        if(i%2===0)
          line(hoopX+.233*Math.cos(a),3.1,z+.233*Math.sin(a),
               hoopX+.14*Math.cos(b),2.72,z+.14*Math.sin(b),.014,white,4);
      }

    }
    fence(x,z-9.7,34);
    restore();
    sign(303,498,10,'BASKETBALL');
  }

  // Volleyball.
  {
    northAt(222,520);
    const x=0,z=0;
    zone(x,z,37,22,0x998657,'sport');
    box(x,.035,z,37,.078,22,0x9c855c);
    paint(x,z,18,9,.084,0xd79b55);
    rect(x,z,18,9,.102,white,.119);
    for(const offset of [-3,0,3]) paint(x+offset,z,.105,8.73,.103);
    for(const s of [-1,1]){
      const p=z+s*5.33;
      cyl(x,1.42,p,.081,.081,2.84,navy,8);
      cyl(x,.77,p,.155,.155,1.47,orange,10);
      cyl(x,2.88,z+s*4.5,.022,.022,.76,0xe0482b,6);
      bench(x+10*s,z+9.5,6,navy);
    }
    for(let i=0;i<=10;i++) box(x,1.53+.1*i,z,.019,.019,10.54,navy);
    for(let i=-34;i<=34;i++) box(x,2.03,z+.15*i,.017,.99,.016,navy);
    box(x,2.54,z,.052,.084,10.64,white);
    box(x,1.52,z,.04,.061,10.64,white);
    fence(x,z-11.2,35);
    restore();
    sign(222,498,10,'VOLLEYBALL');
  }
}
