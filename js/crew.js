"use strict";
/* ---------- the crew ---------- */
const P={jacket:mat(0x3b4038,{rough:.6,wear:0,metal:.05}), drill:mat(0x5c6252,{rough:.85,wear:0,metal:0}),
  cloth:mat(0x343930,{rough:.88,wear:0,metal:0}), boot:mat(0x151718,{rough:.55,wear:0,metal:0}),
  hair:mat(0x3a2a1c,{rough:.8,wear:0,metal:0}), wool:mat(0x222e3d,{rough:.95,wear:0,metal:0}),
  white:mat(0xe7e3d6,{rough:.7,wear:0,metal:0}), lip:mat(0x9a6a55,{rough:.6,wear:0,metal:0})};
const UP=V3(0,1,0);
function limb(a,b,r1,r2,m,parent){         /* a tapered, round-ended segment */
  const d=b.clone().sub(a), o=add(new THREE.CylinderGeometry(r2,r1,d.length(),10,1,true),m,0,0,0,parent);
  o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(UP,d.normalize());
  add(new THREE.SphereGeometry(r1,10,8),m,a.x,a.y,a.z,parent);add(new THREE.SphereGeometry(r2,10,8),m,b.x,b.y,b.z,parent);
}
function ball(r,m,x,y,z,parent,sx,sy,sz){const o=add(new THREE.SphereGeometry(r,16,12),m,x,y,z,parent);o.scale.set(sx||1,sy||1,sz||1);return o;}
function elbow(s,h,a,b,pole){              /* two-bone reach: where the elbow goes */
  const d=h.clone().sub(s), len=Math.min(d.length(),a+b-.002); d.normalize();
  const along=(a*a-b*b+len*len)/(2*len), out=Math.sqrt(Math.max(0,a*a-along*along));
  const n=pole.clone().addScaledVector(d,-pole.dot(d)).normalize();
  return s.clone().addScaledVector(d,along).addScaledVector(n,out);
}
/* pose: stand | sit, hands: binoculars | rail | mug | rest | lean; the figure faces +x */
const STAND=.94, SIT={hip:.13,thigh:1.62,knee:-1.1};
function sailor(x,y,z,face,o){
  o=o||{};
  const g=new THREE.Group(); g.position.set(x,y,z); g.rotation.y=face; g.userData.live=true; (o.parent||boat).add(g);
  const sit=o.pose==="sit", hip=sit?SIT.hip:STAND, coat=o.coat||P.jacket;
  const joint=(px,py,pz,parent)=>{const j=new THREE.Group();j.userData.live=true;j.position.set(px,py,pz);parent.add(j);return j;};
  const legs=[-1,1].map(s=>{                         /* hip and knee turn, so they can sit, walk and climb */
    const thigh=joint(0,hip,s*.095,g), knee=joint(0,-.42,s*.02,thigh), ankle=V3(0,-.41,s*.01);
    limb(V3(0,0,0),knee.position.clone(),.095,.07,P.cloth,thigh);limb(V3(0,0,0),ankle,.07,.052,P.cloth,knee);
    limb(ankle,ankle.clone().add(V3(0,-.04,0)),.062,.06,P.boot,knee);
    limb(ankle.clone().add(V3(-.015,-.05,0)),ankle.clone().add(V3(.13,-.06,0)),.058,.05,P.boot,knee);
    if(sit){thigh.rotation.z=SIT.thigh;knee.rotation.z=SIT.knee;}
    bake(knee);bake(thigh);
    return {thigh,knee};
  });
  const up=new THREE.Group();up.userData.live=true;g.add(up);
  const lathe=add(new THREE.LatheGeometry([[0,0],[.15,.01],[.16,.1],[.148,.2],[.174,.32],[.205,.43],[.208,.5],[.155,.565],[.062,.605]].map(q=>new THREE.Vector2(q[0],q[1])),18),coat,0,hip-.04,0,up);
  lathe.scale.set(.74,1,1.08);
  add(new THREE.CylinderGeometry(.163,.163,.055,18,1,true),P.boot,0,hip+.07,0,up).scale.set(.76,1,1.09);  /* belt */
  limb(V3(.005,hip+.55,0),V3(.012,hip+.64,0),.056,.048,M.skin,up);
  add(new THREE.TorusGeometry(.068,.024,8,16),coat,.004,hip+.56,0,up).rotation.x=Math.PI/2;                  /* collar */
  const held=joint(0,0,0,up);                        /* arms as posed on watch */
  const at=(px,py,pz)=>V3(px,hip+py,pz);
  const HANDS={
    binoculars:[at(.2,.7,-.062),at(.2,.7,.062)], mug:[at(.14,.02,-.25),at(.27,.34,.1)],
    rail:[at(.33,.3,-.17),at(.33,.3,.17)], rest:[at(.04,-.12,-.27),at(.04,-.12,.27)],
    lean:[at(-.27,-.07,-.22),at(-.27,-.07,.22)], knees:[at(.27,.09,-.13),at(.27,.09,.13)]
  }[o.hands||"rest"];
  [-1,1].forEach((s,i)=>{
    const sh=at(0,.465,s*.175), hand=HANDS[i], pole=V3(o.hands==="lean"?-1:-.15,-1,s*(o.hands==="binoculars"?.7:.45));
    const el=elbow(sh,hand,.31,.29,pole);
    limb(sh,el,.059,.048,coat,held);limb(el,hand,.052,.038,coat,held);
    ball(.042,M.skin,hand.x,hand.y,hand.z,held,1.1,.8,.9);
    ball(.02,M.skin,hand.x+.025,hand.y+.022,hand.z-s*.022,held);
  });
  if(o.hands==="binoculars"){
    [-1,1].forEach(s=>{
      limb(at(.15,.73,s*.037),at(.28,.73,s*.043),.028,.038,M.dark,held);
    });
    add(new THREE.BoxGeometry(.05,.025,.09),M.dark,.2,hip+.73,0,held);
  }
  if(o.hands==="mug"){
    add(new THREE.CylinderGeometry(.047,.043,.1,14),P.white,.3,hip+.37,.075,held);
    add(new THREE.TorusGeometry(.028,.008,6,12),P.white,.3,hip+.37,.128,held).rotation.y=Math.PI/2;
  }
  bake(held);
  const free=[-1,1].map(s=>{                         /* arms that swing and reach for rungs */
    const arm=joint(0,hip+.465,s*.185,up), el=V3(-.01,-.29,s*.045), hand=V3(.06,-.55,s*.05);
    limb(V3(0,0,0),el,.059,.048,coat,arm);limb(el,hand,.052,.038,coat,arm);
    ball(.042,M.skin,hand.x,hand.y,hand.z,arm,1.1,.8,.9);
    bake(arm);arm.visible=false;return arm;
  });
  const head=new THREE.Group();head.userData.live=true;head.position.set(.012,hip+.71,0);up.add(head);
  ball(.102,M.skin,0,.008,0,head,1,1.14,.9);
  ball(.07,M.skin,.028,-.05,0,head,1,.85,.95);                                  /* jaw */
  ball(.022,M.skin,.102,-.008,0,head,.9,1.25,.75);                              /* nose */
  [-1,1].forEach(s=>{ball(.022,M.skin,-.006,0,s*.092,head,.8,1.2,.5);ball(.009,M.dark,.092,.022,s*.033,head);
    ball(.016,P.hair,.088,.047,s*.034,head,.6,.3,1.5);});
  ball(.012,P.lip,.093,-.045,0,head,.6,.55,2.1);
  ball(.105,P.hair,-.016,.022,0,head,1,1.08,.92);
  if(o.beard)ball(.066,P.hair,.038,-.068,0,head,1,.82,1.08);
  if(o.cap==="peaked"){
    add(new THREE.CylinderGeometry(.122,.108,.06,20),o.white?P.white:P.cloth,-.004,.128,0,head).rotation.z=.08;
    add(new THREE.CylinderGeometry(.109,.107,.038,20),P.boot,0,.088,0,head);
    add(new THREE.CylinderGeometry(.075,.075,.012,18,1,false,0,Math.PI),P.boot,.085,.075,0,head).rotation.z=-.2;
  }else{
    add(new THREE.SphereGeometry(.113,18,10,0,TAU,0,Math.PI/2),o.cap==="drill"?P.drill:P.wool,-.006,.045,0,head).scale.set(1,.92,.95);
    add(new THREE.CylinderGeometry(.114,.114,.035,18,1,true),o.cap==="drill"?P.drill:P.wool,-.006,.052,0,head).scale.set(1,1,.95);
  }
  bake(head);bake(up);bake(g);
  return {g,up,head,legs,held,free,hip,sit,home:V3(x,y,z),face,seed:rand(0,9),sweep:o.sweep||0,look:o.look||0,offset:o.offset||0};
}
const deckFloor=YT+FLOOR;
const crew=[
  sailor(3.95,deckFloor,.62,-.12,{cap:"peaked",white:true,beard:true,hands:"rail",sweep:.18,look:.7}),
  sailor(3.0,deckFloor,-.78,.95,{hands:"binoculars",sweep:.5}),
  sailor(2.65,deckFloor,.45,-2.0,{coat:P.drill,hands:"binoculars",sweep:.45}),
  sailor(1.15,deckFloor,-.42,2.9,{cap:"peaked",hands:"mug",sweep:.3,look:.8})
];
const idlers=[
  sailor(11.6,deckY(11.6)+.03,deckHalf(11.6)-.14,-Math.PI/2+.2,{pose:"sit",hands:"mug",coat:P.drill,cap:"drill",look:.8,offset:.4}),
  sailor(12.9,deckY(12.9)+.03,deckHalf(12.9)-.14,-Math.PI/2-.15,{pose:"sit",hands:"lean",look:.7,offset:-.4}),
  sailor(-8.4,deckY(-8.4)+.05,-.7,Math.PI/2+.5,{coat:P.drill,cap:"drill",hands:"rest",sweep:.25,look:.6})
];

/* two more hands who only come up to take the fuel hose: they wait below, out of sight */
const hands=[1,-1].map(k=>sailor(k>0?30:31.6,deckY(k>0?30:31.6)+.03,k*.55,k*-.5,{coat:P.drill,cap:"drill",hands:"rail",sweep:.3,look:.5}));

/* ---------- the way below ---------- */
/* One hatch in the bridge floor. Each of the crew has a route to it, timed so that they go down one at a time
   inside the CLEAR seconds the boat allows, the captain last. Surfacing plays the same routes backwards. */
const HATCH=V3(2.72,deckFloor,-.1);
const hatchLid=(function(){
  add(new THREE.CircleGeometry(.34,28),M.dark,HATCH.x,HATCH.y+.012,HATCH.z).rotation.x=-Math.PI/2;
  add(new THREE.TorusGeometry(.36,.035,8,32),M.rail,HATCH.x,HATCH.y+.03,HATCH.z).rotation.x=Math.PI/2;
  const hinge=new THREE.Group();hinge.userData.live=true;hinge.position.set(HATCH.x+.39,HATCH.y+.07,HATCH.z);boat.add(hinge);
  add(new THREE.CylinderGeometry(.37,.37,.055,28),M.tower,-.39,0,0,hinge);
  add(new THREE.TorusGeometry(.14,.018,8,20),M.dark,-.39,.055,0,hinge).rotation.x=Math.PI/2;      /* hand wheel */
  return hinge;
})();
(function routes(){
  const at=(x,z,y)=>V3(x,y===undefined?deckFloor:y,z), deck=(x,z)=>V3(x,deckY(x)+.03,z);
  /* a route is a list of legs of the journey: kind, start, end, seconds, and metres walked before it */
  const route=(c,by,build)=>{
    const list=[];let here=c.home.clone(), walked=0;
    const go=(kind,to,sec)=>{const d=here.distanceTo(to);list.push({kind,a:here,b:to,sec,d,walked});if(kind==="walk")walked+=d;here=to;};
    build(go,(to,pace)=>go("walk",to,here.distanceTo(to)/pace));
    go("hatch",at(HATCH.x,HATCH.z,deckFloor-1.9),1.3);
    const total=list.reduce((n,l)=>n+l.sec,0);
    c.route={list,total,by,rate:Math.max(1,total/by),t:null,was:0,back:false};
  };
  const watch=(c,by,via)=>route(c,by,(go,walk)=>{if(via)walk(at(via[0],via[1]),1.4);walk(HATCH.clone(),1.4);});
  watch(crew[3],2.35,[1.9,-.55]);watch(crew[2],3.7);watch(crew[1],5.05,[2.72,-.62]);watch(crew[0],CLEAR,[2.95,.45]);
  /* from the deck: along it, up the side ladder, over the rim and in */
  const ladder=(c,by,pace,via)=>route(c,by,(go,walk)=>{
    const s=Math.sign(c.home.z), foot=2.6, out=towerHalf(foot)+.28;
    if(c.sit)go("stand",deck(c.home.x,c.home.z-s*.3),.9);
    via.forEach(([x,z])=>walk(deck(x,s*z),pace));
    walk(deck(foot,s*out),pace);
    go("climb",at(foot,s*out,YT+RIM+.06),1.75);
    go("over",at(foot,s*1.0,YT+RIM+.06),.35);go("over",at(foot,s*.82),.35);
    walk(HATCH.clone(),2.2);
  });
  ladder(idlers[2],8.1,3,[[-5,1.2],[-2,1.45],[0,1.55]]);
  ladder(idlers[0],9.4,2.3,[[8.6,1.25],[6,1.45],[4,1.66]]);
  ladder(idlers[1],10.7,2.3,[[11.4,1.35],[8.6,1.25],[6,1.45],[4,1.66]]);
  idlers.forEach((c,i)=>{c.route.wait=[.3,1.4,0][i];});
  hands.forEach((c,i)=>ladder(c,40+i*2,2.6,[[26,.6],[18,1],[11.4,1.35],[8.6,1.25],[6,1.45],[4,1.66]]));
})();
const bearing=(a,b)=>Math.atan2(-(b.z-a.z),b.x-a.x);       /* which way to face to walk from a to b */
const turnTo=(a,b,k)=>a+(((b-a)%TAU+TAU*1.5)%TAU-Math.PI)*k;
/* puts one figure where it is `t` seconds along its route; 0 is its post, the end is out of sight below */
function place(c,t){
  const R=c.route;
  if(t<R.was-1e-5)R.back=true;else if(t>R.was+1e-5)R.back=false;
  R.was=t;
  const moving=t>1e-4;
  c.g.visible=t<R.total-1e-4;c.held.visible=!moving;c.free.forEach(a=>{a.visible=moving;a.rotation.set(0,0,0);});
  let hip=c.hip, thigh=[c.sit?SIT.thigh:0,c.sit?SIT.thigh:0], knee=[c.sit?SIT.knee:0,c.sit?SIT.knee:0];
  if(!moving){
    c.g.position.copy(c.home);c.g.rotation.y=c.face;
    if(c.duck){const b=c.duck;hip=c.hip-.3*b;thigh=[b,b];knee=[-1.75*b,-1.75*b];}   /* crouching from a wave */
  }
  else{
    let i=0, left=t;while(i<R.list.length-1&&left>R.list[i].sec){left-=R.list[i].sec;i++;}
    const L=R.list[i], u=clamp(left/L.sec,0,1), turn=R.back?Math.PI:0, last=i?R.list[i-1]:null;
    c.g.position.lerpVectors(L.a,L.b,u);
    const before=!last||last.kind==="stand"?c.face:last.kind==="climb"?Math.sign(last.a.z)*Math.PI/2:bearing(last.a,last.b)+turn;
    let face=bearing(L.a,L.b)+turn;
    hip=STAND;thigh=[0,0];knee=[0,0];
    const swing=(k,n)=>Math.sin(k+n*Math.PI);
    if(L.kind==="stand"){
      const e=smooth(0,1,u), next=R.list[i+1];
      hip=lerp(c.hip,STAND,e);thigh=[SIT.thigh*(1-e),SIT.thigh*(1-e)];knee=[SIT.knee*(1-e),SIT.knee*(1-e)];
      face=turnTo(c.face,bearing(next.a,next.b)+turn,e);
    }else if(L.kind==="walk"){
      const k=(L.walked+L.d*u)*Math.PI/.65;
      [0,1].forEach(n=>{thigh[n]=swing(k,n)*.48;knee[n]=-Math.max(0,Math.cos(k+n*Math.PI)*(R.back?-1:1))*.9;c.free[n].rotation.z=-swing(k,n)*.42;});
      face=turnTo(before,face,clamp((R.back?1-u:u)*L.sec*4+(R.back?.999:0),0,1));
    }else if(L.kind==="climb"||L.kind==="hatch"){
      const k=c.g.position.y*Math.PI/.45, down=L.kind==="hatch", rise=down?smooth(0,.25,u):1;
      [0,1].forEach(n=>{thigh[n]=(.75+swing(k,n)*.45)*rise;knee[n]=(-1.2-swing(k,n)*.4)*rise;c.free[n].rotation.z=(2.45+swing(k,1-n)*.35)*rise;});
      face=down?turnTo(before,0,smooth(0,.3,u)):Math.sign(L.a.z)*Math.PI/2;
    }else{                                                     /* over the rim */
      c.g.position.y+=Math.sin(u*Math.PI)*.18;
      thigh=[1.1*Math.sin(u*Math.PI),.45];knee=[-1.3*Math.sin(u*Math.PI),-.5];c.free.forEach(a=>{a.rotation.z=.9;});
    }
    c.g.rotation.y=face;
    c.up.rotation.y=0;c.head.rotation.y=0;
  }
  c.up.position.y+=hip-c.hip;
  c.legs.forEach((leg,n)=>{leg.thigh.position.y=hip;leg.thigh.rotation.z=thigh[n];leg.knee.rotation.z=knee[n];});
}
function moveCrew(dt,calmDeck){
  const gone=sub.below*CLEAR;                                  /* seconds since the alarm, or left to the end of coming up */
  const drill=c=>clamp((gone-(c.route.by-c.route.total/c.route.rate))*c.route.rate,0,c.route.total);
  crew.forEach(c=>{c.duck=c.sit?0:rough.brace;place(c,drill(c));});
  idlers.forEach(c=>{                                          /* those on deck also go in when the weather turns */
    const R=c.route, away=calmDeck?-R.wait:R.total;
    R.t=R.t===null?away:R.t+clamp(away-R.t,-dt,dt);
    place(c,Math.max(0,R.t,drill(c)));
  });
  crew.forEach(c=>{const lean=(c.duck||0)*.25;c.up.rotation.z=-lean;c.up.position.x=-lean*(c.hip-.3*(c.duck||0));});  /* bent at the waist */
  hatchLid.rotation.z=-1.85*(1-Math.max(smooth(.975,1,sub.below),rough.lid));
}

/* lights and glows */
function dotTexture(){
  const c=document.createElement("canvas");c.width=c.height=64;
  const x=c.getContext("2d"), g=x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.35,"rgba(255,255,255,.55)");g.addColorStop(1,"rgba(255,255,255,0)");
  x.fillStyle=g;x.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(c);
}
const soft=dotTexture();
/* a lit lamp seen through a lens: a hot centre, light that thins out unevenly, and a few faint rays */
function glowTexture(shape){
  const N=256, c=document.createElement("canvas");c.width=c.height=N;
  const x=c.getContext("2d"), img=x.createImageData(N,N);
  const rays=[[.21,1],[1.78,1],[.93,.4],[2.55,.4]];             /* angle, strength */
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const u=(i+.5)/N*2-1, v=(j+.5)/N*2-1, r=Math.hypot(u,v), edge=Math.max(0,1-r*r);
    let a=shape(r)*edge*edge;
    if(shape.rays)rays.forEach(([t,k])=>{
      const off=(u*Math.sin(t)-v*Math.cos(t))/(.004+r*.012);
      a+=k*.3*Math.exp(-off*off)*Math.pow(Math.max(0,1-r),2.4);
    });
    a+=(Math.random()-.5)*(a>.004?.008:0);                      /* dither, so the fade has no rings */
    const n=(j*N+i)*4;img.data[n]=img.data[n+1]=img.data[n+2]=255;img.data[n+3]=clamp(a,0,1)*255;
  }
  x.putImageData(img,0,0);
  return new THREE.CanvasTexture(c);
}
const haloShape=r=>.62/(1+Math.pow(r/.08,2))+.17*Math.pow(Math.max(0,1-r),2);haloShape.rays=true;
const haloTex=glowTexture(haloShape), coreTex=glowTexture(r=>Math.exp(-Math.pow(r/.34,2.6)));
const lamps=[];
function lamp(x,y,z,color,size,on=boat){          /* on: what the lamp is fitted to */
  const tint=new THREE.Color(color);
  const sprite=map=>{
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending}));
    s.position.set(x,y,z);on.add(s);return s;
  };
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(.085,12,9),new THREE.MeshBasicMaterial({color}));
  bulb.position.set(x,y,z);on.add(bulb);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,.1,10),new THREE.MeshStandardMaterial({color:0x1a2024,roughness:.6,metalness:.5}));
  base.position.set(x,y-.11,z);on.add(base);
  lamps.push({tint,size,bulb,halo:sprite(haloTex),core:sprite(coreTex),hot:tint.clone().lerp(new THREE.Color(0xffffff),.6),seed:lamps.length*2.3});
}
lamp(3.55,YT+8.2,0,0xfff1d0,1.5,hoist.attack);lamp(3.2,YT+1.95,-1.54,0xff4534,1);lamp(3.2,YT+1.95,1.54,0x35e08a,1);
lamp(-29.5,deckY(-29.5)+1.5,0,0xfff1d0,.9);
const deckLight=new THREE.PointLight(0xffb45e,0,26,2);deckLight.position.set(2.9,6,0);boat.add(deckLight);

const sun=new THREE.DirectionalLight(0xffffff,1), amb=new THREE.HemisphereLight(0xbfd8e6,0x17303a,.6);
const fill=new THREE.DirectionalLight(0xc4d6e6,.3);
scene.add(sun,amb,fill);
