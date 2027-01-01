import * as T from './three.js';

// One untextured draw per moving part. Local forward is -Z, hips are the gait origin.
const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, flatShading: true });
const palette = [
  [0xffac21,0xfff1d4,0x1b304c,0x182537],[0x128c94,0x0c6976,0x253d5f,0x713c34],
  [0xbf4458,0xf4bc9f,0x413a5d,0x352b44],[0x2e5caa,0xe8eef4,0x332f39,0x25324b],
  [0x8460ba,0xd9c6ff,0x293552,0x27394b],[0xf07d3c,0xf3b64f,0x2e465a,0x243342],
  [0x28866a,0xddedcb,0x253243,0x192940],[0x6e3d4b,0x984143,0x354b69,0x172638],
  [0xd65a80,0xf8d3bf,0x343d58,0x52374b],[0xf4ede6,0x54607b,0x223f63,0x394d59]
];
const up = new T.Vector3(0,1,0);
const tau = Math.PI*2;
const clamp = x=>Math.max(0,Math.min(1,x));
const group = (parent,x,y,z) => {
  const g = new T.Group();
  g.position.set(x,y,z);
  parent.add(g);
  return g;
};

// Each section describes height, half-width, half-depth, optional offset Z and X.
// Flat front faces leave space for tiny clothing details and expressions.
function part(parent, name) {
  const v=[], c=[];
  function add(col, n, rows, transform, bevel) {
    const rgb = new T.Color(col);
    const rings=rows.map(([y,w,d,z=0,x=0])=>{
      const points=[];
      for(let i=0;i<n;i++){
        const a=tau*(i+0.5)/n, k=Math.cos(Math.PI/n);
        let dx=Math.sin(a)/k, dz=-Math.cos(a)/k;
        if(bevel!==undefined && n===8){
          if(Math.abs(dx)<0.6)dx=Math.sign(dx)*bevel;
          if(Math.abs(dz)<0.6)dz=Math.sign(dz)*bevel;
        }
        const point = new T.Vector3(x+w*dx,y,z+d*dz);
        if(transform)transform(point);
        points.push(point);
      }
      return points;
    });
    function tri(a,b,d){
      v.push(a.x,a.y,a.z,b.x,b.y,b.z,d.x,d.y,d.z);
      for(let j=0;j<3;j++) c.push(rgb.r,rgb.g,rgb.b);
    }
    const lo=rings[0], hi=rings[rings.length-1];
    for(let j=1;j<n-1;j++){
      tri(lo[0],lo[j],lo[j+1]);
      tri(hi[0],hi[j+1],hi[j]);
    }
    for(let j=1;j<rings.length;j++) {
      const a=rings[j-1], b=rings[j];
      for(let i=0;i<n;i++){
        const next=(i+1)%n;
        tri(a[i],b[i],b[next]);tri(a[i],b[next],a[next]);
      }
    }
  }
  const box=(col,x,y,z,w,h,d)=>add(col,4,[[y-h/2,w/2,d/2,z,x],[y+h/2,w/2,d/2,z,x]]);
  const strip=(col,a,b,w,d)=>{
    const p=new T.Vector3(...a),axis=new T.Vector3(...b).sub(p);
    const len=axis.length(),q=new T.Quaternion().setFromUnitVectors(up,axis.normalize());
    add(col,4,[[0,w/2,d/2],[len,w/2,d/2]],v=>v.applyQuaternion(q).add(p));
  };
  const finish=()=>{
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,cloth);
    mesh.name=name;
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  };
  return {add,box,strip,finish};
}

export function makeStudent(index=0) {
  const root = new T.Group(), hero=index===0, girl=index%2===0;
  root.name=hero?'Campus explorer':'Student '+index;
  const [jacket,sleeve,denim,bag]=palette[index%palette.length];
  const skin=[0xbb714a,0x99573b,0xcc8454,0xa86042,0x85442b,0xe09b6c][index%6];
  const hair=[0x241a21,0x191923,0x2c1b19,0x211b1a][index%4];
  const cream=0xfff8ea,ink=0x131b29, piping=0x3b5166, gold=0xffcb50;
  const pack=hero||index%3!==0;
  const hips=group(root,0,0.93,0), torso=group(hips,0,0,0),neck=group(torso,0,0.49,0);
  const body=part(torso,'Jacket and bag'), head=part(neck,'Head');
  const shoulder=girl?0.197:0.212;
  const width=girl?0.164:0.177;
  body.add(denim,8,[[-0.075,0.14,0.08],[-0.041,0.165,0.105],[0.04,0.15,0.10]]);
  body.add(jacket,8,[[-0.019,0.163,0.114],[0.051,0.176,0.122],[0.177,girl?0.146:0.163,0.10],
    [0.322,width,0.125,-0.009],[0.43,width+0.008,0.105],[0.474,0.076,0.069]]);
  body.add(skin,6,[[0.449,0.056,0.057],[0.536,0.061,0.063]]);
  body.add(sleeve,8,[[0.427,0.092,0.094],[0.477,0.078,0.081]]);
  if(hero){
    body.add(ink,8,[[-0.029,0.165,0.117],[0.014,0.172,0.121]]);
    body.add(gold,8,[[-0.016,0.171,0.121],[-0.007,0.172,0.122]]);
    body.strip(cream,[0,0.177,-0.107],[0,0.327,-0.138],0.014,0.013);
    body.strip(cream,[0,0.327,-0.138],[0,0.463,-0.093],0.014,0.013);
    body.strip(cream,[0,-0.01,-0.12],[0,0.176,-0.107],0.014,0.013);
    for(let k=0;k<5;k++)
      body.box(ink,0,0.043+0.084*k,[-0.13,-0.121,-0.123,-0.141,-0.129][k],0.012,0.013,0.008);
    for(const s of [-1,1]){
      body.strip(ink,[0.056*s,0.064,-0.119],[0.108*s,0.13,-0.101],0.012,0.014);
      body.strip(ink,[0.044+s*0.021,0.32,-0.14],[0.044,0.38,-0.131],0.012,0.009);
    }
    body.box(ink,0.044,0.341,-0.14,0.031,0.008,0.008);
  } else if(index%3===1){
    for(const s of [-1,1]) body.strip(ink,[0,0.253,-0.129],[s*0.078,0.453,-0.099],0.011,0.01);
    body.box(cream,0,0.213,-0.125,0.06,0.081,0.014);
    body.box(0x3474bb,0,0.239,-0.134,0.059,0.015,0.002);
  }
  if(pack){
    for(const s of [-1,1]){
      body.strip(bag,[s*0.133,0.086,-0.068],[s*0.115,0.337,-0.12],0.046,0.033);
      body.strip(bag,[s*0.115,0.334,-0.12],[s*0.118,0.471,-0.039],0.046,0.036);
      body.strip(bag,[s*0.118,0.468,-0.038],[s*0.108,0.414,0.149],0.048,0.034);
    }
    body.add(bag,8,[[0.035,0.126,0.063,0.163],[0.072,0.146,0.088,0.167],
      [0.351,0.142,0.084,0.16],[0.417,0.102,0.057,0.147]],null,0.74);
    body.box(piping,0,0.144,0.26,0.221,0.139,0.042);
    body.box(ink,0,0.187,0.283,0.214,0.011,0.012);
    if(hero){
      body.box(0xd49c5d,0,0.151,0.288,0.049,0.035,0.008);
      body.box(ink,0,0.152,0.295,0.028,0.006,0.002);
      body.box(gold,0.081,0.175,0.296,0.012,0.033,0.005);
      body.box(0x64778f,0,0.327,0.25,0.206,0.008,0.009);
      body.box(gold,-0.072,0.311,0.258,0.012,0.032,0.01);
      body.box(cream,-0.036,0.269,0.252,0.04,0.039,0.007);
      body.box(0xf99031,-0.036,0.268,0.258,0.023,0.021,0.005);
      body.add(0x6bcad1,6,[[0.142,0.032,0.033,0.156,0.154],[0.271,0.032,0.033,0.156,0.154],[0.288,0.019,0.02,0.156,0.154]]);
      body.box(ink,0.154,0.295,0.156,0.039,0.024,0.04);
      body.box(piping,0.154,0.128,0.156,0.072,0.11,0.108);
      for(const s of [-1,1]){
        body.box(piping,s*0.12,0.293,-0.123,0.045,0.027,0.02);
        body.strip(piping,[s*0.137,0.068,0.203],[s*0.149,0.352,0.175],0.012,0.014);
      }
    }
  }
  body.finish();
  // Hairline sweeps backwards above the forehead.
  head.add(skin,8,[[0.006,0.047,0.058,-0.036],[0.058,0.095,0.096,-0.019],
    [0.122,0.116,0.115,-0.012],[0.226,0.112,0.116],[0.283,0.083,0.092]]);
  for(const s of [-1,1]){
    head.box(skin,s*0.114,0.112,0.001,0.027,0.057,0.043);
    head.box(0x251820,s*0.044,0.131,-0.129,0.019,0.023,0.009);
    head.box(hair,s*0.044,0.158,-0.127,0.034,0.008,0.006);
    if(hero){
      head.box(cream,s*0.044+0.003,0.137,-0.134,0.005,0.005,0.003);
      head.box(gold,s*0.121,0.087,-0.021,0.016,0.022,0.012);
      head.strip(hair,[s*0.093,0.208,-0.093],[s*0.114,0.11,-0.045],0.022,0.04);
    }
  }
  head.box(skin,0,0.1,-0.13,0.023,0.029,0.022);
  head.box(0x773f39,0,0.061,-0.117,0.041,0.008,0.006);
  head.add(hair,8,[[0.076,0.096,0.049,0.067],[0.159,0.125,0.09,0.044],
    [0.218,0.128,0.135,0.003],[0.299,0.105,0.114,0.009],[0.34,0.059,0.063,0.013]]);
  if(hero){
    head.strip(hair,[-0.087,0.201,-0.105],[0.05,0.269,-0.132],0.042,0.026);
    head.add(hair,6,[[0.147,0.051,0.046,0.129],[0.225,0.063,0.066,0.13],[0.258,0.047,0.059,0.13]]);
    head.box(gold,0,0.202,0.185,0.089,0.094,0.03);
  } else if(!girl){
    head.strip(hair,[-0.07,0.298,-0.096],[0.095,0.245,-0.117],0.058,0.047);
  }
  head.finish();
  let pony;
  if(girl){
    pony=group(neck,0,hero?0.214:0.166,hero?0.19:0.108);
    const m=part(pony,'Ponytail');
    m.add(hair,6,[[-0.274,0.024,0.019,0.123],[-0.199,0.054,0.049,0.111],
      [-0.071,0.068,0.066,0.062],[0.013,0.046,0.04,0.016]]);
    if(hero)m.add(0x382626,5,[[-0.244,0.01,0.009,0.139,-0.015],[-0.143,0.021,0.021,0.149,-0.024],[0.004,0.014,0.012,0.045,-0.023]]);
    m.finish();
  }
  const sides=[-1,1].map(s=>{
    const arm=group(torso,s*shoulder,0.415,0), elbow=group(arm,0,-0.273,0);
    const top=part(arm,'Sleeve'), fore=part(elbow,'Arm');
    top.add(sleeve,6,[[-0.292,0.057,0.06],[-0.057,0.074,0.076],...(hero?[[0.012,0.064,0.063]]:[]),[0.043,0.042,0.051]]);
    if(hero){
      top.add(jacket,6,[[-0.142,0.07,0.073],[-0.119,0.073,0.074]]);
      top.add(ink,6,[[-0.17,0.069,0.071],[-0.155,0.07,0.072]]);
    }
    top.finish();
    fore.add(hero||girl?sleeve:skin,6,[[-0.251,0.042,0.043],...(hero?[[-0.153,0.052,0.054]]:[]),
      [-0.047,0.061,0.066],[0.021,0.055,0.057]]);
    if(hero){
      fore.add(ink,6,[[-0.266,0.045,0.044],[-0.22,0.047,0.047]]);
      fore.add(jacket,6,[[-0.25,0.047,0.048],[-0.242,0.048,0.049]]);
      fore.box(skin,-s*0.026,-0.301,-0.029,0.035,0.05,0.041);
    }
    fore.add(skin,6,[[-0.366,0.024,0.027],[-0.326,0.039,0.043],[-0.245,0.034,0.036]]);
    fore.finish();
    const thigh=group(hips,s*0.088,0,0), knee=group(thigh,0,-0.42,0), ankle=group(knee,0,-0.41,0);
    const leg=part(thigh,'Jeans'),shin=part(knee,'Shin'),shoe=part(ankle,'Sneaker');
    leg.add(denim,hero?8:6,[[-0.449,0.059,0.064],[-0.38,0.065,0.072],[-0.128,0.083,0.091],[0.028,0.079,0.091]]);
    leg.finish();
    shin.add(denim,hero?8:6,[[-0.394,0.045,0.047],[-0.14,0.064,0.064,0.009],[-0.007,0.062,0.066],[0.03,0.054,0.059]]);
    if(hero){
      shin.add(0x425775,8,[[-0.377,0.053,0.054],[-0.338,0.052,0.055]]);
      shin.add(cream,6,[[-0.415,0.041,0.042],[-0.375,0.04,0.041]]);
    }
    shin.finish();
    shoe.add(cream,8,[[-0.10,0.062,0.131,-0.057],[-0.068,0.065,0.134,-0.057]],null,0.72);
    shoe.add(hero?cream:ink,8,[[-0.068,0.063,0.131,-0.057],[-0.027,0.06,0.121,-0.05],[0.017,0.052,0.058,0.003]],null,0.65);
    if(hero){
      shoe.box(jacket,0,-0.036,0.07,0.081,0.052,0.011);
      shoe.strip(jacket,[s*0.061,-0.054,-0.101],[s*0.062,-0.024,0.016],0.007,0.024);
      for(let n=0;n<3;n++)shoe.box(piping,0,-0.014+0.009*n,-0.114+0.021*n,0.066,0.006,0.012);
    }
    shoe.finish();
    return {s,arm,elbow,thigh,knee,ankle};
  });

  let phase=index*2.136,lastDistance=0;
  root.userData.walk=(distance,speed,t)=>{
    const moving=clamp(Math.abs(speed)/1.35),run=clamp((Math.abs(speed)-2.25)/3.2);
    phase=(phase+(distance-lastDistance)*tau/(1.32+run*1.34))%tau;
    lastDistance=distance;
    const swing=Math.cos(phase)*moving,breath=Math.sin(t*2.9+index);
    hips.position.y=0.93-moving*(0.015+0.046*run)-(0.061+run*0.017)*swing*swing;
    hips.position.x=0.022*Math.sin(phase)*moving;
    torso.rotation.x=-0.039*moving-0.215*run+0.009*breath;
    torso.rotation.z=0.033*Math.sin(phase)*moving+0.009*breath;
    torso.rotation.y=swing*(0.11+run*0.095);
    neck.rotation.x=-torso.rotation.x*0.72+0.015*breath;
    neck.rotation.y=-torso.rotation.y*0.55+Math.sin(1.25*t+index)*0.062*(1-moving);
    if(pony){
      pony.rotation.x=0.034*breath-moving*(0.115+0.35*run+0.13*Math.sin(phase*2));
      pony.rotation.z=0.16*swing;
    }
    for(const {s,arm,elbow,thigh,knee,ankle} of sides){
      const q=s*swing, lift=Math.max(0,s*Math.sin(phase))*moving;
      // Two-link IK keeps the planted shoe on the ground while the other clears it.
      const z=q*(0.287+0.097*run), dy=hips.position.y-0.1-lift*(0.085+0.198*run);
      const len=Math.min(0.83,Math.hypot(z,dy));
      const a=Math.acos(Math.min(1,(0.42**2+len**2-0.41**2)/(0.84*len)));
      const bend=Math.acos(Math.min(1,(len**2-0.42**2-0.41**2)/(2*0.42*0.41)));
      thigh.rotation.x=Math.atan2(-z,dy)+a;
      knee.rotation.x=-bend;
      ankle.rotation.x=bend-thigh.rotation.x-lift*(0.18+run*0.42);
      ankle.rotation.y=-s*0.05;
      arm.rotation.z=s*(0.104+0.049*run+0.01*breath);
      arm.rotation.x=-0.07+q*(0.394+0.325*run)-0.31*run+0.022*breath;
      elbow.rotation.x=0.14+0.17*moving+1.02*run+0.106*q;
    }
  };
  root.userData.walk(0,0,0);
  return root;
}
