import * as T from "./three.js";

// The body is lofted through a series of transverse sections. All distances
// are in metres. The local forward axis is -Z and the wheel axles are on X.
export function makeCar() {
  const car = new T.Group(), V = T.Vector3, pi = Math.PI, sides = [-1, 1];
  car.name = "Monsoon GT";
  const paint = (color, specular=0x25282c, shininess=48, emissive=0x000000) =>
    new T.MeshPhongMaterial({color, specular, shininess, emissive, side:T.DoubleSide});
  const flat = color=>new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false});
  const gold=paint(0xffab04,0x59616c,86,0x3e1a00);
  const glass=paint(0x071122,0x899eae,96);
  const metal=paint(0xb4c4cd,0xddeaff,48), titanium=paint(0x505463,0x646774,56);
  const carbon=paint(0x171a22,0x252b32,32), black=paint(0x080b11,0x090b10,33);
  const tire=paint(0x18191d,0x0f0f10,9), groove=paint(0x09090d,0x09090a,12);
  const tail=flat(0xff1831), stop=flat(0x8d0015), ruby=flat(0x800411), beam=flat(0xc0e5fa);
  const dark=flat(0x06070c), amber=flat(0xff7c13);
  const nightMix={value:1};
  // Analytic clear coat picks up sky and horizon reflections as the camera orbits.
  for (const surface of [gold, glass, titanium]) {
    const kind=surface===glass?'window':surface===gold?'paint':'trim';
    surface.customProgramCacheKey=()=> 'clearcoat_'+kind;
    surface.onBeforeCompile = shader=>{
      shader.uniforms.skyPower=nightMix;
      shader.fragmentShader='uniform float skyPower;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
          vec3 viewDir = normalize(vViewPosition);
          vec3 refDir = inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
          float silhouette = refDir.y - 0.040*sin(refDir.x*34.+refDir.z*24.)
                                         - 0.025*sin(refDir.x*87.+refDir.z*108.);
          float grazing = pow(1.-max(0.,dot(normal,viewDir)), 3.);
          float skyline = smoothstep(.015,.12,silhouette);
          vec3 reflection = mix(vec3(.028,.041,.050),
                                 mix(vec3(.90,.95,1.),vec3(.13,.36,.68),
                                 smoothstep(.05,.93,refDir.y)),skyline);
          reflection += vec3(.32,.35,.38)*smoothstep(.94,1.,refDir.z*.42+refDir.y*.91);
          outgoingLight += reflection * skyPower * (${kind==='window'?'.15+.62':kind==='paint'?'.044+.39':'.064+.29'}*grazing);
          #include <opaque_fragment>`);
    };
  }

  // Batch all fixed parts per material. Moving wheels have their own local batches.
  const batches=new Map();
  function add(m,g){
    if(!g.attributes.normal) g.computeVertexNormals();
    let b=batches.get(m);
    if(!b) batches.set(m,b={p:[], n:[], i:[], uv:[]});
    const offset=b.p.length/3, a=g.attributes;
    b.p.push(...a.position.array); b.n.push(...a.normal.array);
    if(m.map && a.uv)b.uv.push(...a.uv.array);
    if(g.index)for(const i of g.index.array)b.i.push(i+offset);
    else for(let i=0;i<a.position.count;i++)b.i.push(offset+i);
    g.dispose();
  }
  function finish(group){
    for(const [m,b] of batches){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));
      if(b.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
      g.setIndex(b.i);
      const mesh=new T.Mesh(g,m);
      mesh.castShadow=!m.isMeshBasicMaterial;
      group.add(mesh);
    }
    batches.clear();
  }
  function grid(m,rows,flip=false){
    const g=new T.BufferGeometry(), w=rows[0].length, indices=[];
    g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3));
    for(let j=0;j<rows.length-1;j++)for(let i=0;i<w-1;i++){
      const a=j*w+i,b=a+1,c=a+w,d=c+1;
      if(flip)indices.push(a,b,c,b,d,c);else indices.push(a,c,b,b,c,d);
    }
    g.setIndex(indices);add(m,g);
  }
  function box(m,x,y,z,w,h,d,rz=0,rx=0,ry=0){
    add(m,new T.BoxGeometry(w,h,d).rotateZ(rz).rotateX(rx).rotateY(ry).translate(x,y,z));
  }
  function pipe(m,points,r,closed=false,n=6) {
    const curve = new T.CatmullRomCurve3(points.map(p=>new V(...p)),closed,'catmullrom',.22);
    add(m,new T.TubeGeometry(curve,Math.max(points.length*2,6),r,n,closed));
  }
  function disk(m,x,y,z,r,l,axis='z',steps=32) {
    const g=new T.CylinderGeometry(r,r,l,steps);
    if(axis==='z')g.rotateX(pi/2);
    if(axis==='x')g.rotateZ(pi/2);
    add(m,g.translate(x,y,z));
  }
  function ring(m,x,y,z,r,thick,axis='z') {
    const g=new T.TorusGeometry(r,thick,8,40);
    if(axis==='x')g.rotateY(pi/2);
    add(m,g.translate(x,y,z));
  }
  function plane(m,x,y,z,w,h,ry=0) {
    add(m,new T.PlaneGeometry(w,h).rotateY(ry).translate(x,y,z));
  }
  const axles=[-1.395,1.405], R=.357;
  // z, half-width, centre height, crest of the fender
  const stations=[
    [-2.215,.939,.571,.654],[-2.17,.973,.61,.684],[-2.02,.998,.652,.737],
    [-1.85,1.012,.69,.775],[-1.55,1.019,.74,.845],[-1.35,1.018,.77,.853],
    [-1.08,1.002,.793,.84],[-.90,.989,.796,.832],[-.40,.962,.79,.829],
    [.15,.956,.799,.845],[.51,.966,.807,.861],[.86,.994,.818,.91],
    [1.18,1.026,.826,.953],[1.48,1.037,.83,.962],[1.79,1.028,.839,.948],
    [1.98,1.011,.855,.926],[2.12,.992,.881,.902],[2.205,.98,.886,.889]
  ];
  function section(z){
    let i=1;while(i<stations.length-1&&stations[i][0]<z)i++;
    const a=stations[i-1],b=stations[i],t=(z-a[0])/(b[0]-a[0]);
    return a.map((v,j)=>v+(b[j]-v)*t);
  }
  const zs=stations.map(s=>s[0]);
  for (const axle of axles) for(let i=0;i<=22;i++)zs.push(axle-.407*Math.cos(i*pi/22));
  zs.sort((a,b)=>a-b);
  function hull(z,s) {
    const [,w,y,f]=section(z), dz=Math.min(...axles.map(a=>Math.abs(a-z)));
    const arch=dz<=.407001 ? R+Math.sqrt(Math.max(0,.407**2-dz**2)) : .187;
    // At the wheel wells, pull up the lowest three rocker lines into the wheel arches.
    const cut=dz<=.407001 || (dz<.425 && dz>.407);
    const edge=cut?Math.max(R,arch):.187;
    const relief=Math.max(edge+.027,f-.105);
    const vert=(u,h)=>[s*u*w,h,z+u*u*(z<0?.154:-.119)*Math.max(0,(Math.abs(z)-1.855)/.36)];
    return [vert(0,y),vert(.37,y-.011),vert(.55,y-.025),vert(.69,f-.031),
      vert(.778,f-.004),vert(.852,f),vert(.908,f-.012),vert(.956,f-.044),
      vert(.985,Math.max(f-.084,relief+.007)),vert(1,relief),
      vert(.998,edge+(relief-edge)*.68),
      vert(cut?.998:.965,edge+(relief-edge)*.33),
      vert(cut?.998:.975,edge)];
  }
  for(const s of sides){
    // Duplicate the axle boundary to create a vertical return behind the tires.
    const rows=zs.map(z=>hull(z,s));
    for(const axle of axles)for(const end of sides){
      const bound=axle+end*.407;
      const i=rows.findIndex(r=>Math.abs(r[0][2]-bound)<.00001);
      rows.splice(i+(end===1?1:0),0,hull(bound+end*.0005,s).map((p,j)=>
        j>=10 ? [p[0],j===12?.183:j===11?.254:p[1],p[2]]:p));
    }
    grid(gold,rows,s<0);
    for(const z of [zs[0],zs[zs.length-1]]){
      const rim=hull(z,s).slice(0,10);
      grid(gold,[rim,rim.map(([x,y,d])=>[x,.182,d])],s*z<0);
    }
    // Wheel wells, lip trim, and rocker panel.
    for(const a of axles){
      const arc=Array.from({length:27},(_,i)=>{
        const z=a-.406*Math.cos(i*pi/26);
        return [s*section(z)[1]*.998,R+.406*Math.sin(i*pi/26),z];
      });
      arc.unshift([arc[0][0],.173,a-.406]);
      arc.push([arc.at(-1)[0],.173,a+.406]);
      grid(black,[arc,arc.map(([x,y,z])=>[s*.668,y,z])]);
      pipe(carbon,arc,.009);
      disk(black,s*.66,R,a,.391,.03,'x');
    }
    grid(carbon,[[-.98,.989],[-.88,1.015],[.72,1.01],[.948,1.047],[.993,1.02]].map(([z,x])=>[
      [s*.846,.128,z],[s*x,.122,z],[s*x,.157,z],[s*(x-.02),.212,z],[s*.832,.23,z]
    ]),s<0);
    // Swept air intakes and the deep shadow below the sculpted rear haunch.
    grid(black,[[.24,.309,.306],[.68,.59,.266],[.886,.694,.31],[.931,.69,.44]].map(([z,a,b])=>
      [[s*(section(z)[1]+.005),a,z],[s*(section(z)[1]-.011),b,z]]),s<0);
    pipe(gold,[[s*.958,.299,.22],[s*.995,.56,.63],[s*1.006,.694,.887]],.016);
    pipe(carbon,[[s*.889,.827,-.872],[s*.975,.784,-.862],[s*.994,.682,-.862],[s*.993,.566,-.858],[s*.963,.313,-.712],[s*.953,.252,-.663],
      [s*.945,.226,-.53],[s*.951,.226,.29],[s*.981,.541,.574],[s*.989,.736,.58],[s*.883,.856,.585]],.0048);
    box(carbon,s*.982,.72,.384,.02,.026,.171,.01,-.069);
  }
  box(black,0,.153,0,1.61,.084,4.17);

  // Tapered cockpit shell. The main glass and pillars share exact boundary vertices.
  // Each section specifies ridge height, crown width, shoulder width, and sill.
  const cab=[
    [-1.157,.807,.495,.735,.803],[-1.041,.885,.526,.756,.807],[-.861,1.014,.546,.778,.812],
    [-.583,1.208,.571,.782,.814],[-.483,1.267,.574,.781,.814],[-.405,1.296,.576,.778,.815],
    [-.32,1.313,.579,.775,.817],[-.16,1.324,.582,.772,.821],[.12,1.329,.583,.767,.833],
    [.36,1.318,.578,.76,.853],[.48,1.305,.57,.753,.864],[.563,1.285,.563,.738,.877],
    [.67,1.255,.555,.72,.886],[.831,1.196,.533,.693,.895],[1.077,1.102,.503,.651,.895],
    [1.399,.985,.479,.615,.886],[1.638,.893,.456,.594,.871],[1.73,.849,.43,.567,.84]
  ];
  for (const s of sides){
    const top=[],post=[],window=[];
    for(const [z,y,w,b,base] of cab){
      const spread=Math.min(.049,(y-base)*.39), low=Math.min(.034,(y-base)*.36);
      top.push([[0,y,z],[s*w*.55,y-spread*.17,z],[s*w*.92,y-spread*.58,z],[s*w,y-spread,z]]);
      post.push([[s*w,y-spread,z],[s*(w+.028),y-spread*1.33,z],[s*(w+.051),y-spread*1.91,z]]);
      window.push([[s*(w+.051),y-spread*1.91,z],
        [s*(w*.36+b*.64+.019),(y-spread*1.91)*.36+base*.64,z],
        [s*b,base+low,z],[s*(b+.025),base-.04,z]]);
    }
    grid(glass,top.slice(0,6),s<0);
    grid(gold,top.slice(5,12),s<0);
    grid(glass,top.slice(11),s<0);
    grid(gold,post,s<0);
    grid(glass,window.slice(0,11),s<0);
    grid(gold,window.slice(10),s<0);
    pipe(black,window.slice(0,11).map(a=>a[2]),.012);
    pipe(carbon,window.slice(0,11).map(a=>a[0]),.012);
    pipe(carbon,window[9].slice(0,3),.02);
    pipe(black,top[11],.012);
    for(let i=0;i<5;i++){
      const z=.907+i*.149, x=.72-i*.014;
      const y=section(z)[3]+.009;
      box(carbon,s*x,y,z,.112,.014,.068,s*.12,-.053,.21*s);
    }
    // Mirrors on swept stems, with a glass insert and side indicator.
    pipe(carbon,[[s*.767,.879,-.737],[s*.934,.938,-.701],[s*1.026,.953,-.661]],.026);
    add(carbon,new T.SphereGeometry(1,16,8).scale(.149,.071,.088).translate(s*1.005,.975,-.66));
    add(gold,new T.SphereGeometry(1,16,8,0,pi*2,0,pi*.5).scale(.149,.052,.091).translate(s*1.006,.995,-.661));
    add(titanium,new T.SphereGeometry(1,16,8).scale(.122,.042,.028).translate(s*1.008,.977,-.597));
    box(amber,s*1.15,.986,-.663,.008,.012,.058);
  }

  // Three chamfered vents set over the base of the rear window.
  for(let i=0;i<3;i++){
    const z=1.186+i*.169,y=1.071-i*.062;
    const width=.501-i*.012;
    const slat=[-1,-.923,-.51,0,.51,.923,1].map(a=>{
      const h=y-a*a*.032, x=a*width;
      return [[x,h+.021,z-.043],[x,h+.027,z-.036],[x,h+.016,z+.058],
              [x,h+.008,z+.061],[x,h-.013,z-.038]];
    });
    grid(carbon,slat,true);
    pipe(titanium,slat.map(r=>r[2]),.003);
  }

  // Rear light tunnel, segmented LED blades, and inset lower valance.
  function band(m,side,profile,depth=0,front=false){
    const sign=front?-1:1;
    grid(m,profile.map(([x,a,b])=>{
      const z=sign*((front?2.22:2.213)-(front?.175:.126)*x*x+depth);
      return [[side*x,a,z],[side*x,b,z]];
    }),side===sign);
  }
  for(const s of sides){
    const back=(m,shape,d=0)=>band(m,s,shape,d);
    back(carbon,[[0,.812,.583],[.245,.813,.588],[.56,.825,.603],[.779,.837,.616],[.91,.831,.671],[.966,.784,.727]],.004);
    back(dark,[[0,.784,.615],[.24,.787,.616],[.58,.806,.625],[.812,.812,.652],[.938,.79,.708]],.01);
    back(ruby,[[.223,.761,.702],[.55,.801,.672],[.80,.819,.677],[.928,.804,.729]],.017);
    back(tail,[[.218,.764,.736],[.554,.803,.761],[.8,.822,.781],[.925,.813,.779]],.022);
    back(tail,[[.853,.790,.722],[.913,.8,.748],[.926,.796,.767]],.026);
    for(let i=0;i<4;i++){
      const x=.388+i*.115;
      back(tail,[[x,.718+i*.006,.682+i*.004],[x+.072,.72+i*.006,.684+i*.004],[x+.105,.722+i*.006,.716+i*.004]],.025);
    }
    back(stop,[[.234,.659,.637],[.58,.677,.65],[.79,.683,.661]],.027);
    back(carbon,[[0,.355,.116],[.366,.359,.119],[.453,.462,.122],[.725,.502,.129],[.897,.532,.139],[.958,.493,.201]],.005);
    back(dark,[[0,.329,.16],[.367,.329,.154],[.491,.431,.157],[.811,.469,.165],[.913,.469,.248]],.016);
    back(ruby,[[.692,.555,.531],[.885,.597,.578],[.926,.602,.595]],.013);
    back(tail,[[.724,.551,.543],[.88,.588,.577]],.017);
    // Rear louvers and two pairs of exhaust tips with concentric dark baffles.
    for(let j=0;j<3;j++)box(titanium,s*(.121+j*.043),.695,2.224-.00075*j*j,.012,.067,.009,-.51*s);
    for(const x of [.612,.793]){
      const z=2.278-.126*x*x;
      disk(titanium,s*x,.312,z-.085,.085,.16);
      disk(dark,s*x,.312,z-.004,.072,.01);
      ring(metal,s*x,.312,z,.075,.009);
      ring(carbon,s*x,.312,z+.002,.057,.005);
    }
    for(const x of [.105,.297,.49,.905]){
      const d=2.31-x*x*.12;
      grid(carbon,[[[s*(x-.012),.114,1.763],[s*(x-.012),.064,d-.062],[s*(x-.012),.216,d]],
                   [[s*(x+.012),.114,1.763],[s*(x+.012),.064,d-.062],[s*(x+.012),.216,d]]]);
      grid(titanium,[[[s*(x-.012),.064,d-.062],[s*(x-.012),.216,d]],
                     [[s*(x+.012),.064,d-.062],[s*(x+.012),.216,d]]]);
      for (const e of [-1,1]){
        const xx=s*x+e*.012;
        grid(carbon,[[[xx,.111,1.763],[xx,.064,d-.062]],
                     [[xx,.202,1.763],[xx,.216,d]]]);
      }
    }
    // Splitter, cooling inlet, and headlight surround.
    const front=(m,shape,d=0)=>band(m,s,shape,d,true);
    front(carbon,[[0,.473,.128],[.46,.448,.131],[.559,.401,.135],[.67,.435,.151],[.891,.485,.169],[.934,.429,.198]],.003);
    front(dark,[[0,.432,.192],[.351,.426,.188],[.449,.41,.289]],.009);
    front(dark,[[.54,.375,.219],[.866,.43,.202],[.888,.41,.278]],.009);
    for(let i=0;i<2;i++){
      const y=.26+i*.061;
      front(titanium,[[.581,y+.011,y],[.85,y+.031,y+.018]],.018);
    }
    front(black,[[.394,.548,.524],[.691,.609,.475],[.887,.624,.527],[.927,.609,.594]],.006);
    front(beam,[[.445,.547,.533],[.686,.596,.564],[.906,.617,.593]],.017);
    for(let i=0;i<3;i++){
      const x=.636+i*.079;
      front(beam,[[x,.545+i*.008,.505+i*.007],[x+.042,.549+i*.008,.522+i*.007]],.02);
    }
    grid(carbon,[[0,-2.284],[.45,-2.263],[.905,-2.13],[1.002,-2.049],[1.008,-1.844]].map(([x,z])=>
      [[s*x,.146,z+.401],[s*x,.115,z],[s*x,.164,z],[s*x,.17,z+.4]]));
    // Twin heat extractors on the sloping bonnet.
    grid(carbon,[[-1.842,.283,.442],[-1.752,.257,.465],[-1.369,.304,.514],[-1.293,.346,.52]].map(([z,a,b])=>{
      const y=section(z)[2];
      return [[s*a,y-.002,z],[s*b,y-.016,z]];
    }),s<0);
    for(let i=0;i<4;i++){
      const z=-1.731+i*.091;
      box(black,s*(.373+i*.014),section(z)[2]+.003,z,.177,.013,.042,-s*.065,-.154);
    }
    // Swept wing brackets.
    box(carbon,s*.558,.939,2.027,.061,.19,.107,0,.23);
    box(carbon,s*.935,.994,2.051,.033,.111,.256,0,.14);
  }
  const wing=[-.939,-.89,-.67,-.39,0,.39,.67,.89,.939].map(x=>{
    const y=1.001+.024*x*x,z=2.162-.123*x*x;
    return [[x,y-.015,z-.199],[x,y+.004,z-.164],[x,y+.023,z-.021],
      [x,y+.019,z],[x,y-.013,z-.004],[x,y-.029,z-.172],[x,y-.015,z-.199]];
  });
  grid(carbon,wing,true);
  pipe(titanium,wing.map(row=>row[2]),.005);
  box(stop,0,.994,2.169,.486,.021,.008);
  // Small brushed aluminium badge.
  for(const s of sides){
    grid(metal,[[[0,.721,2.244],[0,.652,2.244]],[[.088*s,.766,2.244],[.045*s,.687,2.244]],[[.103*s,.767,2.244],[.093*s,.747,2.244]]]);
  }
  box(carbon,0,.467,2.222,.612,.173,.041);
  box(metal,0,.467,2.243,.565,.135,.014);
  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=164;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f6f8f8';ctx.fillRect(0,0,768,164);
  ctx.fillStyle='#153b9c';ctx.fillRect(0,0,68,164);
  ctx.fillStyle='#ffffff';ctx.font='bold 31px Arial';ctx.fillText('IND',6,134);
  ctx.beginPath();ctx.arc(34,48,14,0,2*pi);ctx.fill();
  ctx.font='900 112px Arial, sans-serif';ctx.textAlign='center';
  ctx.fillStyle='#101117';ctx.fillText('AP 05 AU 0001',415,120,668);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const tag=flat(0xffffff);tag.map=texture;
  plane(tag,0,.467,2.253,.551,.122);
  box(carbon,0,.295,-2.244,.566,.145,.028);
  plane(tag,0,.295,-2.263,.538,.122,pi);
  finish(car);

  // Revolved tire and machined alloy wheel. Share the finished buffers at all four corners.
  function lathe(mat,profile,steps=32){
    grid(mat,Array.from({length:steps+1},(_,i)=>{
      const a=2*pi*i/steps;
      return profile.map(([x,r])=>[x,r*Math.cos(a),r*Math.sin(a)]);
    }));
  }
  lathe(tire,[[-.148,.249],[-.152,.302],[-.14,.334],[-.106,R],[-.068,R],
    [-.061,R-.006],[-.055,R],[.055,R],[.061,R-.006],[.068,R],[.106,R],[.14,.334],[.152,.302],[.148,.249]]);
  lathe(groove,[[.15,.316],[.153,.307],[.151,.302]]);
  lathe(titanium,[[.15,.262],[.143,.25],[.092,.25],[.081,.258],[-.145,.255]]);
  lathe(metal,[[.145,.254],[.154,.256],[.153,.263],[.147,.265]]);
  disk(groove,.076,0,0,.254,.044,'x',32);
  disk(titanium,.104,0,0,.207,.022,'x',32);
  const rad=(x,r,a)=>[x,r*Math.cos(a),r*Math.sin(a)];
  for(let i=0;i<10;i++){
    const a=i*pi/5;
    grid(carbon,[[rad(.142,.048,a-.25),rad(.147,.227,a+.015),rad(.155,.251,a+.021)],
      [rad(.142,.048,a+.18),rad(.153,.227,a+.196),rad(.155,.251,a+.222)]]);
    grid(metal,[[rad(.145,.048,a-.214),rad(.153,.226,a+.052),rad(.156,.25,a+.043)],
      [rad(.145,.048,a-.075),rad(.153,.226,a+.091),rad(.156,.25,a+.108)]]);
    disk(groove,.116,.17*Math.cos(a),.17*Math.sin(a),.01,.002,'x',5);
  }
  disk(carbon,.135,0,0,.061,.036,'x',16);
  disk(gold,.155,0,0,.033,.006,'x',14);
  const wheel=new T.Group();finish(wheel);
  const wheels=[];
  for(const a of axles)for(const s of sides){
    const joint=new T.Group(),rotor=wheel.clone();
    joint.position.set(s*(a>0?.868:.848),R,a);
    rotor.rotation.y=s<0?pi:0;
    const hub=new T.Group();hub.add(rotor);joint.add(hub);
    car.add(joint);
    wheels.push({joint,hub,front:a<0});
  }

  // Gradient contact patch keeps the wheels grounded independent of shadow maps.
  const shadowCanvas=document.createElement('canvas');
  shadowCanvas.width=256;shadowCanvas.height=512;
  const sc=shadowCanvas.getContext('2d');
  sc.filter='blur(11px)';
  sc.fillStyle='#100e18';sc.fillRect(34,56,188,397);
  const shadowMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),color:0x242235,
    transparent:true,opacity:.59,depthWrite:false});
  const shadow=new T.Mesh(new T.PlaneGeometry(2.99,5.65),shadowMat);
  shadow.rotation.x=-pi/2;shadow.position.y=.13;car.add(shadow);

  gold.metalness=.414;glass.metalness=.5;titanium.metalness=.58;metal.metalness=.8;
  let phase=0,lastBrake,lastNight;
  car.userData.drive=(distanceDelta=0,steer=0,braking=false,night=false)=>{
    phase=(phase-distanceDelta/R)%(2*pi);
    for(const w of wheels){
      if(w.front)w.joint.rotation.y=steer;
      w.hub.rotation.x=phase;
    }
    if(lastBrake!==braking||lastNight!==night){
      tail.color.set(braking?0xff7167:0xff172a);
      stop.color.set(braking?0xff1923:night?0xe6102a:0x90051b);
      beam.color.set(night?0xffffff:0xc3eaff);
      tag.color.set(night?0xc8d0df:0xffffff);
      nightMix.value=night?.155:1;
      lastBrake=braking;lastNight=night;
    }
  };
  return car;
}
