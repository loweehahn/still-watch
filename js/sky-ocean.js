"use strict";
/* ---------- ripple texture: tileable slopes and foam noise ---------- */
function rippleTexture() {
  const N = 256,
    hs = new Float32Array(N * N),
    comps = [];
  for (let i = 0; i < 48; i++) {
    const a = rand(0, TAU),
      f = rand(3, 28);
    comps.push([
      Math.round(Math.cos(a) * f),
      Math.round(Math.sin(a) * f),
      rand(0, TAU),
      1 / Math.pow(f, 1.25),
    ]);
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let v = 0;
      for (const c of comps) v += c[3] * Math.sin((TAU * (c[0] * x + c[1] * y)) / N + c[2]);
      hs[y * N + x] = v;
    }
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4,
        h = hs[y * N + x];
      d[i] = clamp(128 + (hs[y * N + ((x + 1) % N)] - h) * 900, 0, 255);
      d[i + 1] = clamp(128 + (hs[((y + 1) % N) * N + x] - h) * 900, 0, 255);
      d[i + 2] = clamp(128 + h * 260, 0, 255);
      d[i + 3] = 255;
    }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
const ripples = rippleTexture();

/* ---------- shared sky ---------- */
const U = {
  uZenith: { value: C(0) },
  uHorizon: { value: C(0) },
  uSunCol: { value: C(0) },
  uCloudCol: { value: C(0) },
  uSunDir: { value: V3(0, 1, 0) },
  uMoonDir: { value: V3(0, -1, 0) },
  uNight: { value: 0 },
  uMoon: { value: 0 },
  uPhase: { value: 0 },
  uCloud: { value: 0.4 },
  uOver: { value: 0 },
  uFog: { value: 0.0006 },
  uTime: { value: 0 },
  uSea: { value: 1 },
  uDist: { value: 0 },
  uRun: { value: 0 },
  uSpeed: { value: 0 },
  uRain: { value: 0 },
  uWaves: { value: waveUniform },
  uRip: { value: ripples },
  uDay: { value: 1 },
  uUnder: { value: 0 },
  uLight: { value: 1 },
  uEye: { value: 1 },
  uMurk: { value: 0.016 },
  uTop: { value: 1 },
  uMast: { value: 0 },
  uSink: { value: 0 },
  uHDR: { value: 1 },
  uMirror: { value: null },
  uMirrorMat: { value: new THREE.Matrix4() },
  uMirrorOn: { value: 0 },
};
const SKY_GLSL = `
uniform vec3 uZenith,uHorizon,uSunCol,uCloudCol,uSunDir,uMoonDir;
uniform float uNight,uCloud,uOver,uTime,uFog,uHDR,uUnder,uLight,uEye,uMurk,uMoon,uPhase;
uniform sampler2D uRip;
/* daylight left at a depth: red goes first, blue last. uEye is the watcher's sight adjusting to the gloom */
vec3 sunlit(float y){return exp(min(y,0.)*vec3(.085,.021,.0125))*uEye*mix(.3,1.,uLight);}
vec3 waterGlow(vec3 d,float y){
  vec3 top=mix(vec3(.008,.06,.105),vec3(.06,.52,.68)*(1.-uOver*.35),uLight);
  float up=d.y*.5+.5;
  vec3 r=uSunDir/1.333;r.y=sqrt(max(1.-dot(r.xz,r.xz),.02));
  float toSun=max(dot(d,r),0.)*step(0.,uSunDir.y);
  vec3 c=top*exp(min(y,0.)*vec3(.085,.021,.0125))*uEye*(.3+.95*up*up);
  c+=vec3(.25,.75,.8)*sunlit(y)*(pow(toSun,5.)*.16+pow(toSun,40.)*.2)*(1.-uOver)*uLight;
  return c+vec3(.001,.005,.011);
}
float clouds(vec3 d){
  vec2 p=d.xz/(d.y+.16);
  float n=texture2D(uRip,p*.055+vec2(uTime*.0011,0.)).b*.55
        +texture2D(uRip,p*.16+vec2(uTime*.0023,.31)).b*.3
        +texture2D(uRip,p*.47+vec2(.7,uTime*.0031)).b*.15;
  return smoothstep(.72-uCloud*.36,.86-uCloud*.2,n)*smoothstep(0.,.14,d.y);
}
vec3 sky(vec3 d){
  float h=max(d.y,0.);
  vec3 col=mix(uHorizon,uZenith,pow(h,.55));
  float s=max(dot(d,uSunDir),0.);
  float clear=1.-uOver;
  col+=uSunCol*(pow(s,6.)*.22+pow(s,80.)*.35)*clear*smoothstep(-.15,.05,uSunDir.y);
  col+=uSunCol*smoothstep(.99955,.99975,s)*mix(2.2,9.,uHDR)*clear;
  /* the moon, lit from the side its phase calls for, with its grey seas */
  float m=max(dot(d,uMoonDir),0.), turn=uPhase*6.2831853, full=.5-.5*cos(turn);
  float up=smoothstep(-.02,.03,uMoonDir.y), seen=mix(.35,1.,uNight)*clear*up;
  col+=vec3(.75,.82,.92)*(pow(m,300.)*.22+pow(m,24.)*.04)*full*full*uNight*clear*up;
  vec3 mx=normalize(cross(uMoonDir,vec3(0.,1.,0.))), my=cross(mx,uMoonDir);
  vec2 q=vec2(dot(d,mx),dot(d,my))/.022;
  float r2=dot(q,q), seas=texture2D(uRip,q*.13+.37).b;
  if(m>.9&&r2<1.){
    vec3 n=vec3(q,sqrt(1.-r2));
    float face=smoothstep(-.04,.14,dot(n,vec3(sin(turn),0.,-cos(turn))));
    vec3 disc=vec3(.86,.89,.93)*(1.-.4*smoothstep(.45,.72,seas))*(.75+.25*n.z)*mix(1.,1.6,uHDR*uNight);
    float edge=1.-smoothstep(.86,1.,r2);
    col+=vec3(.012,.016,.026)*(1.-face)*edge*seen*uNight;      /* the dark side, just to be made out */
    col=mix(col,disc,face*edge*seen);
  }
  float c=clouds(d);
  float toward=clouds(normalize(d+(uSunDir-d)*.07));      /* cloud between here and the sun */
  float rim=clamp(c-toward,0.,1.);
  vec3 cc=uCloudCol*(1.06-.3*toward*(1.-uOver*.6))+uSunCol*(rim*.4+pow(s,5.)*.45*(1.-c*.45)+pow(s,24.)*rim*1.6*uHDR)*clear;
  cc+=vec3(.22,.27,.36)*pow(m,14.)*(1.-c*.6)*uMoon*uNight;    /* silver round the cloud by the moon */
  col=mix(col,cc,c*.9);
  return col;
}`;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x88a0ad, 0.0006);
const camera = new THREE.PerspectiveCamera(52, 1, 0.3, 6000);

const dome = new THREE.Mesh(
  new THREE.SphereGeometry(4000, 48, 24),
  new THREE.ShaderMaterial({
    uniforms: U,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:
      SKY_GLSL +
      `
  varying vec3 vDir;
  float hash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
  void main(){
    vec3 d=normalize(vDir);
    if(uUnder>.5){gl_FragColor=vec4(waterGlow(d,cameraPosition.y),1.);return;}
    vec3 col=sky(d);
    vec3 cell=floor(d*260.);
    float st=step(.9965,hash(cell));
    float tw=.6+.4*sin(uTime*${beat(2)}+hash(cell+1.)*40.);
    col+=st*tw*uNight*(1.-.7*uMoon)*step(dot(d,uMoonDir),.99975)*(1.-uOver)*(1.-clouds(d))*smoothstep(.02,.2,d.y)*.8;
    col=mix(col,uHorizon,clamp(uFog*90.-.1,0.,1.)*(1.-smoothstep(0.,.5,d.y)));
    gl_FragColor=vec4(col,1.);
  }`,
  }),
);
dome.frustumCulled = false;
scene.add(dome);

/* ---------- ocean ---------- */
Object.assign(U, {
  uDispA: { value: texDisp },
  uNrmA: { value: texNrmA },
  uNrmB: { value: texNrmB },
  uFoam: { value: texFoam },
  uBreak: { value: new THREE.Vector3(999, 0, 0) },
});
/* shared by both ocean shaders: hull outline and the waves the boat makes */
const WAKE_GLSL = `
uniform vec4 uWaves[3];
uniform float uSea,uDist,uSpeed,uTop,uMast;
uniform vec3 uBreak;
float sq(float a){return a*a;}
float breakD(vec2 p){return p.x-(uBreak.x-.004*p.y*p.y+1.6*sin(p.y*.23+uBreak.z)+.7*sin(p.y*.61+uBreak.z*2.));}
float breakH(vec2 p){
  if(uBreak.y<.001)return 0.;
  float d=breakD(p),w=d<0.?3.4:9.;
  return uBreak.y*(.8+.2*sin(p.y*.17+uBreak.z*3.))*exp(-d*d/(w*w))*exp(-p.y*p.y/2500.);
}
float hullW(float x){float u=min(abs(x/38.35),1.);return 3.25*max(0.,1.-pow(u,x>0.?2.6:1.9));}
float kelvin(vec2 p,float src,float kk){
  float s=src-p.x;if(s<=0.)return 0.;
  float az=abs(p.y),wedge=.354*s+2.;
  float arm=exp(-sq((az-.33*s-1.2)/(1.6+.06*s)));
  float diverging=cos(kk*1.5*(s*.58+az*.81));
  float across=cos(kk*s)*(1.-smoothstep(.45*wedge,wedge,az));
  return (arm*diverging+across*.35)*smoothstep(0.,9.,s)/sqrt(1.+s/28.)*exp(-s/280.);
}
float wakeH(vec2 p){
  float u=clamp(uSpeed/14.,0.,1.)*uTop;if(u<.01)return 0.;
  float U=uSpeed*.514,kk=9.8/max(U*U,7.);
  float d=abs(p.y)-hullW(p.x);
  float clear=abs(p.x)<38.?smoothstep(0.,3.5,d):1.;
  float h=(kelvin(p,39.,kk)+kelvin(p,-32.,kk)*.6)*.75*u*u*clear;
  h+=1.25*u*u*exp(-sq((d-.9)/.9))*exp(-sq((p.x-32.5)/4.5));
  return h;
}`;
function oceanGeometry(n, half) {
  const g = new THREE.PlaneGeometry(2, 2, n, n),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i);
    const f = (t) => Math.sign(t) * (Math.abs(t) * 0.055 + Math.pow(Math.abs(t), 3.3) * 0.945) * half;
    p.setXYZ(i, f(u), 0, -f(v));
  }
  return g;
}
const fine = Math.min(screen.width, screen.height) > 700;
const ocean = new THREE.Mesh(
  oceanGeometry(fine ? 380 : 240, 3600),
  new THREE.ShaderMaterial({
    uniforms: U,
    side: THREE.DoubleSide,
    vertexShader:
      WAKE_GLSL +
      `
  uniform sampler2D uDispA;
  varying vec3 vPos;varying vec2 vBase;
  void main(){
    vec3 p=position;float r=length(p.xz);
    float far=1.-smoothstep(500.,1600.,r), near=1.-smoothstep(260.,900.,r);
    vec3 d=(texture2D(uDispA,vec2(p.x+uDist,p.z)/256.+.5/128.).rgb-.50196)*2.0079*4.;
    float h=0.;
    for(int i=0;i<3;i++){vec4 w=uWaves[i];float s=sin(w.x*p.x+w.y*p.z-w.w)*.5+.5;h+=w.z*(2.*pow(s,1.4)-.83);}
    vBase=p.xz;
    p.y=(h*uSea+wakeH(p.xz)+breakH(p.xz))*far+d.r*near;
    p.x+=d.g*near;p.z+=d.b*near;
    vPos=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
    fragmentShader:
      SKY_GLSL +
      WAKE_GLSL +
      `
  uniform sampler2D uNrmA,uNrmB,uFoam,uMirror;
  uniform mat4 uMirrorMat;
  uniform float uRain,uDay,uMirrorOn;
  varying vec3 vPos;varying vec2 vBase;
  vec2 slopeOf(vec4 t){return (t.rg-.50196)*2.0079*1.5;}
  void main(){
    vec3 toEye=cameraPosition-vPos;float dist=length(toEye);vec3 V=toEye/dist;
    vec2 q=vPos.xz, wp=vec2(vBase.x+uDist,vBase.y);
    float spd=clamp(uSpeed/14.,0.,1.)*uTop, moving=smoothstep(.01,.2,spd);
    float az=abs(q.y), d=az-hullW(q.x), alongside=(1.-smoothstep(36.5,39.,abs(q.x)))*uTop;
    float broad=texture2D(uFoam,wp/64.).g, ragged=texture2D(uFoam,wp.yx/16.).g;

    /* where the screws have churned the water */
    float behind=-q.x-31.;
    float width=2.6+sqrt(max(behind,0.))*1.25;
    float zr=q.y+(broad-.5)*width*.9+(ragged-.5)*2.4;
    float trail=smoothstep(-6.,5.,behind)*moving;
    float core=exp(-sq(sq(zr/width)))*trail*exp(-max(behind,0.)/(70.+320.*spd));
    float edges=exp(-sq((abs(zr)-width*.85)/(width*.2)))*trail*exp(-max(behind,0.)/(60.+200.*spd));

    /* slopes: swell, two sizes of wind wave, then fine ripples */
    float far=1.-smoothstep(500.,1600.,length(vBase));
    vec2 slope=vec2(0.);
    for(int i=0;i<3;i++){
      vec4 w=uWaves[i];float a=w.x*vBase.x+w.y*vBase.y-w.w;float s=sin(a)*.5+.5;
      slope+=w.xy*w.z*1.4*pow(s,.4)*cos(a);
    }
    slope*=uSea*far;
    vec4 A=texture2D(uNrmA,wp/256.+.5/128.);
    vec4 B=texture2D(uNrmB,wp/32.+.5/64.);
    float gust=.45+1.1*texture2D(uFoam,wp/512.+vec2(uTime*.004,0.)).g;  /* cat's paws */
    float slick=1.-.7*core;
    slope+=slopeOf(A)*(1.-smoothstep(900.,2600.,dist)*.5);
    slope+=slopeOf(texture2D(uNrmA,wp.yx/1024.+.37)).yx*.3;
    slope+=slopeOf(B)*gust*slick;
    vec2 m=texture2D(uRip,wp/8.+vec2(-uTime*.05,uTime*.035)).rg-.5;
    slope+=m*(.06+.1*min(uSea,1.2)+uRain*.3)*(1.-smoothstep(20.,160.,dist))*slick;
    if((spd>.01||uBreak.y>.01)&&length(vBase)<520.){
      float h0=wakeH(vBase)+breakH(vBase);
      vec2 qx=vBase+vec2(.7,0.),qz=vBase+vec2(0.,.7);
      slope+=vec2(wakeH(qx)+breakH(qx)-h0,wakeH(qz)+breakH(qz)-h0)/.7;
    }
    slope+=(vec2(broad,ragged)-.5)*core*.5;
    vec3 N=normalize(vec3(-slope.x,1.,-slope.y));

    if(uUnder>.5){                                    /* the surface seen from below */
      vec3 I=-V, Nd=-N;if(dot(Nd,V)<.02)Nd=normalize(Nd+V*(.04-dot(Nd,V)));
      vec3 T2=refract(I,Nd,1.333);
      vec3 inside=waterGlow(reflect(I,Nd),-1.5)*.9;         /* total reflection outside the bright window */
      vec3 c=inside;
      if(dot(T2,T2)>.01){
        float ct=max(dot(T2,-Nd),0.), F=.02+.98*pow(1.-ct,5.);
        T2.y=max(T2.y,.01);c=mix(sky(normalize(T2))*vec3(.72,.95,1.),inside,F);
      }
      float white=max(max(A.b*.8,B.b*.4),max(core,exp(-max(d,0.)/2.)*alongside*.5))*(.5+ragged);
      c=mix(c,(uHorizon*.55+.1*uLight),clamp(white,0.,.75));
      gl_FragColor=vec4(mix(waterGlow(I,cameraPosition.y),c*min(uEye,1.6),exp(-dist*uMurk)),1.);
      return;
    }
    float nv=max(dot(N,V),0.);
    float fres=.02+.98*pow(1.-nv,5.);
    fres*=1.-.32*smoothstep(40.,900.,dist);          /* distant wave faces darken the horizon */
    vec3 R=reflect(-V,N);R.y=abs(R.y);
    vec3 refl=sky(R);
    vec3 deep=mix(vec3(.01,.03,.052),vec3(.01,.1,.132),uDay)*(1.-uOver*.15)*(.82+.36*texture2D(uFoam,wp/1024.).g);
    float through=clamp(vPos.y*.4+.2,0.,1.)*pow(clamp(dot(V,-uSunDir)*.5+.62,0.,1.),3.);
    vec3 body=deep+vec3(.0,.15,.13)*through*uDay*(1.-uOver*.7);
    body+=vec3(.0,.028,.034)*nv*uDay*(1.-uOver*.6);
    float peak=smoothstep(.1,1.7,vPos.y)*far;                 /* thin crests glow green */
    body+=vec3(.004,.085,.072)*peak*(.3+.7*pow(clamp(dot(V,-uSunDir)*.5+.55,0.,1.),2.))*uDay*(1.-uOver*.65);
    vec3 col=mix(body,refl,clamp(fres,0.,1.));

    vec3 L=uSunDir.y>-.04?uSunDir:uMoonDir;
    vec3 lc=uSunDir.y>-.04?uSunCol:vec3(.55,.66,.85)*uMoon*1.7;
    float tight=mix(900.,90.,smoothstep(10.,700.,dist))/(1.+uSea*.35);
    col+=lc*min(pow(max(dot(R,L),0.),tight)*tight*.0042,mix(1.3,5.,uHDR))*(1.-uOver)*smoothstep(-.02,.06,L.y);
    if(uMirrorOn>.5&&dist<450.){
      vec4 mp=uMirrorMat*vec4(vPos.x,0.,vPos.z,1.);
      if(mp.w>0.){
        vec2 muv=mp.xy/mp.w+N.xz*vec2(.045,.085);
        if(muv.x>0.&&muv.x<1.&&muv.y>0.&&muv.y<1.){
          vec4 img=texture2D(uMirror,muv);
          col=mix(col,img.rgb*vec3(.82,.9,.93),min(img.a,1.)*clamp(fres*2.4+.12,0.,.72));
        }
      }
    }

    /* how much foam lies here */
    vec4 f1=texture2D(uFoam,wp/16.+vec2(uTime*.006,0.));
    vec4 f2=texture2D(uFoam,wp.yx/8.-vec2(uTime*.011,0.));
    float streak=texture2D(uFoam,vec2(wp.x/128.,wp.y/8.)).g;
    float cover=max(A.b*.9,B.b*.55)*(.6+.8*broad)*(1.-smoothstep(500.,1500.,dist));
    float age=smoothstep(0.,110.,behind);
    float churn=core*(.16+.5*spd)*(.35+1.3*streak)*(1.-.45*age)+edges*(.15+.4*spd)*(.4+ragged);
    churn+=exp(-sq((q.x+37.)/5.))*exp(-sq(q.y/2.8))*spd*.6;            /* boil over the screws */
    float aft=clamp((38.-q.x)/76.,0.,1.);
    float reach=.35+spd*(1.+2.4*aft)*(.6+ragged);
    float wash=exp(-max(d,0.)/reach)*alongside*(.34+.55*spd)*(.6+.8*ragged)*max(moving,.35);
    float sb=39.-q.x;
    float roll=sb>0.?exp(-sq((az-hullW(q.x)-.7-sb*.3)/(.55+sb*.045)))*exp(-sb/(10.+38.*spd))*spd*1.25:0.;
    float mx=4.2-q.x;                                 /* feather behind a periscope or snorkel */
    float feather=mx>0.?uMast*clamp(uSpeed/6.,0.,1.)*(exp(-sq((az-.2*mx-.1)/(.18+.05*mx)))*exp(-mx/9.)+exp(-sq(q.y/(.35+.03*mx)))*exp(-mx/16.)*.8):0.;
    float bd=breakD(q);
    float crest=smoothstep(.3,2.,uBreak.y)*exp(-sq((bd+.2)/(bd<-.2?2.6:8.)))*exp(-sq(q.y/45.))*(.62+.8*ragged);
    cover=clamp(max(max(cover,crest),max(churn,max(max(wash,roll),feather))),0.,1.);

    /* lacy where thin, solid where freshly broken */
    float clumps=texture2D(uFoam,wp/64.+vec2(0.,uTime*.002)).r;
    float pattern=f1.r*.4+f2.r*.22+clumps*.26+f2.b*.12;
    float foam=smoothstep(1.-cover,1.-cover+.24,pattern)*smoothstep(.02,.16,cover);
    foam=max(foam,smoothstep(.86,1.3,cover)*(.4+.6*f1.r));
    float aerated=clamp(core*.55+max(wash,roll)*.45+max(A.b,B.b*.5)*.3,0.,.8);
    col=mix(col,mix(vec3(.02,.07,.09),vec3(.09,.32,.34),uDay)*(1.-uOver*.3),aerated*(.55+.45*f1.g));

    float hug=exp(-max(d,0.)/1.6)*alongside*smoothstep(-.9,0.,d);   /* not on water above the deck */
    col*=1.-.38*hug*(1.-foam);                       /* shade close under the hull */

    float lit=max(dot(N,uSunDir),0.)*(1.-uOver*.8);
    vec3 foamCol=mix(uHorizon,uZenith,.35)*.62+uSunCol*(.18+.5*lit)*smoothstep(-.05,.1,uSunDir.y)+.045+.12*uDay;
    foamCol*=.68+.2*f2.b+.18*pattern;
    col=mix(col,min(foamCol,vec3(.95)),foam*.9);

    float f=1.-exp(-pow(dist*uFog,1.6));
    f=max(f,smoothstep(1500.,3400.,dist));
    vec3 farSky=sky(normalize(vec3(-V.x,.002,-V.z)));
    col=mix(col,mix(farSky,uHorizon,clamp(uFog*90.-.1,0.,1.)),f);
    gl_FragColor=vec4(col,1.);
  }`,
  }),
);
ocean.frustumCulled = false;
scene.add(ocean);
