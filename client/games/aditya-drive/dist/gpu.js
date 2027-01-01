import * as T from './three.js';
import { skyNoise } from './render.js';

function makeSky(direction, horizon) {
  // Tileable cloud density shared with the software renderer.
  const noise = new T.DataTexture(new Uint8Array(skyNoise().buffer),512,512);
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  noise.magFilter=T.LinearFilter;
  noise.minFilter=T.LinearMipmapLinearFilter;
  noise.generateMipmaps=true;
  noise.needsUpdate=true;
  const uniforms={
    densityMap:{value:noise}, sunDirection:{value:direction},
    horizonColor:{value:horizon}, skyColor:{value:new T.Color()},
    daylight:{value:1}, sunset:{value:0}, wind:{value:0}
  };
  const material=new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, fog:false, toneMapped:false, uniforms,
    vertexShader:`
      varying vec3 skyDirection;
      void main(){
        skyDirection=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      varying vec3 skyDirection;
      uniform sampler2D densityMap;
      uniform vec3 sunDirection, horizonColor, skyColor;
      uniform float daylight, sunset, wind;

      float starHash(vec3 p){
        p=fract(p*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      void main(){
        vec3 ray=normalize(skyDirection);
        float h=clamp(ray.y,0.0,1.0);
        float f=1.0-clamp(h*2.05,0.0,1.0);
        vec3 sky=mix(skyColor,horizonColor,f*f);
        sky*=1.0-.19*smoothstep(.46,1.0,h);
        float sun=max(0.0,dot(ray,sunDirection));
        vec3 sunlight=mix(vec3(1.,.92,.72),vec3(1.,.53,.23),sunset);
        sky+=sunlight*(.14*sun*sun+.35*pow(sun,17.0)+.62*pow(sun,145.0))*daylight;
        float disc=1.0-smoothstep(.011,.015,length(ray-sunDirection));
        sky+=sunlight*disc*daylight*2.;
        // Tiny pinpoints above the campus after sunset.
        if(daylight<.46 && h>.02){
          vec3 cells=ray*262.;
          float key=starHash(floor(cells));
          float core=1.0-smoothstep(.04,.37,length(fract(cells)-.5));
          float brightness=smoothstep(.983,1.,key)*core;
          sky+=vec3(.70,.84,1.)*brightness*smoothstep(.025,.28,h)*(1.-smoothstep(.02,.46,daylight));
        }

        // Two slowly drifting cloud layers projected onto the sky.
        vec2 uv=ray.xz*(.205/max(.065,h+.025))+vec2(wind,.23*wind);
        float base=texture2D(densityMap,uv).r;
        float detail=texture2D(densityMap,uv*2.72+vec2(-wind*1.3,.58)).r;
        float high=texture2D(densityMap,uv*.53+vec2(.18,wind*.44)).r;
        float mass=clamp(base*.92+detail*.17,0.,1.);
        float cover=(.90*smoothstep(.07,.85,mass)+.14*high)*smoothstep(.012,.19,h);
        vec3 shade=mix(vec3(.045,.066,.135),vec3(.68,.82,.96),daylight);
        vec3 light=mix(vec3(.13,.19,.32),vec3(1.,1.,.995),daylight);
        vec3 clouds=mix(shade,light,smoothstep(.15,.87,mass+.24*detail));
        clouds=mix(clouds,vec3(1.,.59,.38),.49*sunset);
        clouds+=sunlight*daylight*pow(sun,8.)*(.17+.31*detail);
        gl_FragColor=vec4(mix(sky,clouds,min(.986,cover)),1.);
        #include <colorspace_fragment>
      }`
  });
  // Draw at the far plane after opaque geometry so hidden fragments are skipped.
  const dome=new T.Mesh(new T.SphereGeometry(1,32,18),material);
  dome.name='Surampalem sky';
  dome.frustumCulled=false;
  dome.renderOrder=1e6;
  return {dome,uniforms};
}

export function hardware(canvas,context) {
  const renderer=new T.WebGLRenderer({canvas,context,alpha:false,antialias:true});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.NoToneMapping;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const hemi=new T.HemisphereLight(0xf2faff,0xffe5cb,1.75);
  const sun=new T.DirectionalLight(0xfff1d7,2.1);
  const direction=new T.Vector3(-.8,1,.48).normalize();
  const right=new T.Vector3().crossVectors(sun.up,direction).normalize();
  const up=new T.Vector3().crossVectors(direction,right).normalize();
  const shadow=sun.shadow;
  sun.castShadow=true;
  shadow.mapSize.set(2048,2048);
  Object.assign(shadow.camera,{left:-60,right:60,top:60,bottom:-60,near:1,far:260});
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias=.032;
  shadow.bias=-.000095;
  shadow.intensity=.91;
  const spacing=120/shadow.mapSize.x;
  const fog=new T.Fog(0xd4e7f8,24,445);
  const {dome,uniforms}=makeSky(direction,fog.color);
  const rig=new T.Group();
  rig.name='Outdoor light and sky';
  rig.add(dome,hemi,sun,sun.target);
  const daySky=new T.Color(0xeaf7ff),dayEarth=new T.Color(0xffe4c4);
  const nightSky=new T.Color(0x8db7ff),nightEarth=new T.Color(0x786d9c);
  const moonlit=new T.Color(0x9dbffc),afternoon=new T.Color(0xfff1d5);
  const evening=new T.Color(0xff9a5d),rose=new T.Color(0xffb784);
  const sphere=new T.Sphere(),hidden=[];
  const size=new T.Vector2();
  const clamp=T.MathUtils.clamp;
  function atmos(c,r,g,b){
    c.setRGB(clamp(r/255,0,1),clamp(g/255,0,1),clamp(b/255,0,1),T.SRGBColorSpace);
  }
  function render(scene,camera,target,day=1,twilight=0) {
    renderer.getSize(size);
    if(size.x!==canvas.width || size.y!==canvas.height)
      renderer.setSize(canvas.width,canvas.height,false);
    if(rig.parent!==scene) scene.add(rig);
    scene.fog=fog;
    const d=clamp((day-.08)/.92,0,1),t=clamp(twilight,0,1);
    atmos(fog.color,47+165*day+76*t,66+165*day+9*t,107+141*day-50*t);
    atmos(uniforms.skyColor.value,9+54*day+58*t,18+142*day-6*t,55+174*day-18*t);
    uniforms.daylight.value=d;
    uniforms.sunset.value=t;
    uniforms.wind.value=performance.now()*.0000013;
    fog.far=Math.min(445,camera.far*1.17);
    hemi.color.lerpColors(nightSky,daySky,d).lerp(rose,.23*t);
    hemi.groundColor.lerpColors(nightEarth,dayEarth,d).lerp(rose,.48*t);
    hemi.intensity=.89+.86*d;
    sun.color.lerpColors(moonlit,afternoon,d).lerp(evening,.84*t);
    sun.intensity=.64+1.46*d+.38*t;

    // Snap in light space so a moving observer does not cause shadow shimmer.
    const anchor=sun.target.position.set(target.x,2,target.z);
    for(const axis of [right,up]) {
      const p=anchor.dot(axis);
      anchor.addScaledVector(axis,Math.round(p/spacing)*spacing-p);
    }
    sun.position.copy(anchor).addScaledVector(direction,130);

    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    scene.traverseVisible(o=>{
      if(!o.isMesh || !o.userData.range) return;
      const g=o.geometry;
      if(!g.boundingSphere)g.computeBoundingSphere();
      sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      if(sphere.center.distanceTo(camera.position)>o.userData.range+sphere.radius){
        hidden.push(o);
        o.visible=false;
      }
    });
    try {
      renderer.render(scene,camera);
    } finally {
      for(const o of hidden)o.visible=true;
      hidden.length=0;
    }
  }
  return {isCPU:false,render};
}
