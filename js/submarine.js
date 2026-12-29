"use strict";
/* ---------- the Petrel ---------- */
const boat=new THREE.Group(); scene.add(boat);
const uBoatInv={value:new THREE.Matrix4()}, uWet={value:0}, uClipY={value:-1e5};
function mat(color,extra){
  const o=Object.assign({color,rough:.56,metal:.16,wear:.25,boot:0},extra), wear=o.wear, rough=o.rough, metal=o.metal, boot=o.boot;
  delete o.wear;delete o.rough;delete o.metal;delete o.boot;
  const m=new THREE.MeshStandardMaterial(Object.assign(o,{roughness:rough,metalness:metal}));
  m.onBeforeCompile=sh=>{
    "uZenith uHorizon uSunCol uCloudCol uSunDir uMoonDir uNight uCloud uOver uTime uFog uRip uHDR uUnder uLight uEye uMurk".split(" ").forEach(k=>sh.uniforms[k]=U[k]);
    Object.assign(sh.uniforms,{uBoatInv,uWet,uClipY,uWear:{value:wear},uBoot:{value:boot}});
    sh.vertexShader="uniform mat4 uBoatInv;\nvarying vec3 vWorld,vShip;\n"+sh.vertexShader.replace("#include <worldpos_vertex>",
      "#include <worldpos_vertex>\nvec4 wp4=modelMatrix*vec4(transformed,1.);vWorld=wp4.xyz;vShip=(uBoatInv*wp4).xyz;");
    sh.fragmentShader="uniform float uWet,uClipY,uWear,uBoot;\nvarying vec3 vWorld,vShip;\n"+SKY_GLSL+"\n"+sh.fragmentShader
    .replace("#include <color_fragment>",`#include <color_fragment>
      if(vWorld.y<uClipY)discard;                          /* nothing below the surface is mirrored */
      float n1=texture2D(uRip,vShip.xy*vec2(.045,.11)+vShip.z*.013).b;
      float n2=texture2D(uRip,vShip.xz*.19+vShip.y*.07).b;
      float run=texture2D(uRip,vec2((vShip.x+vShip.z)*.61,vShip.y*.03)).b;
      diffuseColor.rgb*=1.+uWear*((n1-.5)*.13+(n2-.5)*.07);
      float rust=uWear*smoothstep(.7,1.,run)*smoothstep(.55,1.,n2)*(1.-smoothstep(.2,2.3,vShip.y))*.2;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.17,.09),clamp(rust,0.,.75));
      float wx1=max(fwidth(vShip.x),1e-4), wy1=max(fwidth(vShip.y),1e-4);   /* plate seams, fading with distance */
      float sx=(1.-smoothstep(.012,.012+wx1*1.4,abs(fract(vShip.x/2.4+.5)-.5)*2.4))*clamp(.05/wx1,0.,1.);
      float sy=(1.-smoothstep(.01,.01+wy1*1.4,abs(fract(vShip.y/.92+.5)-.5)*.92))*clamp(.04/wy1,0.,1.);
      diffuseColor.rgb*=1.-.17*uWear*max(sx,sy);
      float salt=exp(-pow((vShip.y-.85-(n2-.5)*.3)/.13,2.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.64,.62),salt*uWear*(.04+.14*n1));
      float wet=clamp(1.-smoothstep(.25,.9+uWet*1.4,vShip.y+(n1-.5)*.3)+uWet*.75,0.,1.);
      diffuseColor.rgb*=1.-.24*wet;
      if(uBoot>0.&&vShip.y<.05)diffuseColor.rgb*=vec3(.3,.33,.36);      /* dark paint below the waterline */`)
    .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      roughnessFactor=clamp(mix(roughnessFactor+(n2-.5)*.08*uWear,.2,wet),.06,1.);`)
    .replace("#include <tonemapping_fragment>",`{
      vec3 Nw=inverseTransformDirection(normal,viewMatrix), Vw=normalize(cameraPosition-vWorld), Rw=reflect(-Vw,Nw);
      float gloss=1.-roughnessFactor;
      vec3 env=Rw.y>0.?sky(normalize(vec3(Rw.x,max(Rw.y,.02),Rw.z))):mix(uHorizon*.42,vec3(.015,.06,.08),min(-Rw.y*3.,1.));
      env=mix(mix(uHorizon,uZenith,.4),min(env,vec3(3.)),gloss);
      float F=.04+.96*pow(1.-max(dot(Nw,Vw),0.),5.);
      if(uUnder<.5)gl_FragColor.rgb+=env*(F*gloss*gloss*.95+.035*gloss);
      else{
        float k1=texture2D(uRip,vWorld.xz*.045+vec2(uTime*.021,uTime*.013)).b, k2=texture2D(uRip,vWorld.zx*.057-vec2(uTime*.017,0.)).b;
        float net=pow(1.-min(abs(k1-k2)*2.4,1.),5.)*max(Nw.y,0.)*exp(min(vWorld.y,0.)*.045)*uLight*(1.-uOver);   /* sunlight focused by the waves */
        vec3 c=gl_FragColor.rgb*sunlit(vWorld.y)*(1.15+net*2.4);
        c+=waterGlow(Nw,vWorld.y)*diffuseColor.rgb*.75+waterGlow(Rw,vWorld.y)*F*gloss*.5;
        gl_FragColor.rgb=mix(waterGlow(-Vw,cameraPosition.y),c,exp(-length(cameraPosition-vWorld)*uMurk));
      }
    }
    #include <tonemapping_fragment>`)
    .replace("#include <fog_fragment>","if(uUnder<.5){\n#include <fog_fragment>\n}");
  };
  return m;
}
const M={
  hull:mat(0x727c82,{side:THREE.DoubleSide,wear:.85,rough:.64,metal:.14,boot:1}), tower:mat(0x808a90,{side:THREE.DoubleSide,wear:.8,rough:.55,metal:.22}), trim:mat(0x586268), fin:mat(0x283036,{side:THREE.DoubleSide,wear:.5}),
  dark:mat(0x1d282e,{rough:.42,metal:.4}), deck:mat(0x454e55,{side:THREE.DoubleSide,wear:.7,rough:.7}), rail:mat(0x8d9a9c,{rough:.36,metal:.55}), screw:mat(0x9a9c90,{rough:.3,metal:.62,wear:.55}), cream:mat(0xe4dcc8,{wear:0}),
  oil:mat(0xe2ae2c,{rough:.38,wear:0,metal:0}), skin:mat(0xc99a78,{rough:.7,wear:0,metal:0}), navy:mat(0x243447,{rough:.82,wear:0,metal:0})
};
function add(geo,m,x,y,z,parent){const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);(parent||boat).add(o);return o;}
function bar(a,b,r,m,parent){
  const d=b.clone().sub(a), o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),6),m);
  o.position.copy(a).addScaledVector(d,.5);
  o.quaternion.setFromUnitVectors(V3(0,1,0),d.normalize());
  (parent||boat).add(o); return o;
}
/* Type XXI: 76.7 m long, 6.6 m in the beam. Proportions are read off the US Navy side and plan drawing
   and the Portsmouth Naval Shipyard design study, then checked against photographs of the class. */
const HL=38.35;
function curve(pts){                       /* smooth curve through measured points, without overshoot */
  const n=pts.length, d=[], m=[];
  for(let i=0;i<n-1;i++)d[i]=(pts[i+1][1]-pts[i][1])/(pts[i+1][0]-pts[i][0]);
  for(let i=0;i<n;i++)m[i]=i===0?d[0]:i===n-1?d[n-2]:d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2;
  for(let i=0;i<n-1;i++){
    if(!d[i]){m[i]=m[i+1]=0;continue;}
    const a=m[i]/d[i], b=m[i+1]/d[i], s=a*a+b*b;
    if(s>9){const t=3/Math.sqrt(s);m[i]=t*a*d[i];m[i+1]=t*b*d[i];}
  }
  return x=>{
    if(x<=pts[0][0])return pts[0][1];
    if(x>=pts[n-1][0])return pts[n-1][1];
    let i=0;while(x>pts[i+1][0])i++;
    const h=pts[i+1][0]-pts[i][0], t=(x-pts[i][0])/h, t2=t*t, t3=t2*t;
    return (2*t3-3*t2+1)*pts[i][1]+(t3-2*t2+t)*h*m[i]+(3*t2-2*t3)*pts[i+1][1]+(t3-t2)*h*m[i+1];
  };
}
/* widest half beam, half width of the deck, deck height and keel depth, stern to bow */
const hullHalf=curve([[-38.35,.04],[-36,.5],[-32,1.1],[-27.4,1.69],[-22.8,2.2],[-16.9,2.68],[-7.6,3.22],[0,3.3],[10,3.3],[18,3],[23,2.5],[27.3,1.86],[33.1,1.05],[36.6,.6],[37.9,.3],[38.35,.03]]);
const deckHalf=curve([[-38.35,.02],[-35.6,.16],[-27.4,.47],[-22.8,.7],[-16.9,.99],[-7.6,1.6],[0,1.75],[10,1.75],[18,1.45],[23,1.12],[27.3,.74],[33.1,.42],[36.6,.24],[38.35,.02]]);
const deckY=curve([[-38.35,-.35],[-37.3,.15],[-35.4,.5],[-31,.85],[-27,1.12],[-22,1.5],[-10,1.7],[16,1.7],[30,1.8],[36.6,1.78],[37.7,1.52],[38.35,.6]]);
const keelY=curve([[-38.35,-.9],[-37,-1.7],[-33,-2.7],[-27,-4.6],[-20,-6],[-10,-6.25],[26,-6.25],[30,-6],[33,-5.4],[35,-4.5],[36.6,-3.4],[37.8,-1.8],[38.35,.4]]);
/* half section from deck edge to keel: a narrow deck, sloping shoulders, a crease and a full flank */
function section(x){
  const w=hullHalf(x), dw=Math.min(deckHalf(x),w), top=deckY(x), D=Math.max(.02,top-keelY(x));
  return [[dw,0],[lerp(dw,w,.42),.035],[lerp(dw,w,.74),.085],[lerp(dw,w,.93),.15],[w*.995,.23],[w,.33],[w*.95,.49],[w*.79,.66],[w*.54,.83],[w*.2,.965],[0,1]]
    .map(([z,f])=>[z,top-D*f]);
}
function sideZ(x,y){                       /* where the skin is at a given height */
  const p=section(x);
  if(y>=p[0][1])return p[0][0];
  for(let k=0;k<p.length-1;k++)if(y>=p[k+1][1])return lerp(p[k][0],p[k+1][0],(p[k][1]-y)/Math.max(1e-4,p[k][1]-p[k+1][1]));
  return 0;
}
function mesh(pos,idx,m,parent){
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx); g.computeVertexNormals();
  return add(g,m,0,0,0,parent);
}
function strip(rows,m,parent){             /* joins equal-length rows of points into a surface */
  const n=rows[0].length, pos=[], idx=[];
  rows.forEach(r=>r.forEach(q=>pos.push(q[0],q[1],q[2])));
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++){
    const a=i*n+j, b=a+n; idx.push(a,a+1,b, a+1,b+1,b);
  }
  return mesh(pos,idx,m,parent);
}
/* merges the fixed parts of a group by material, so detail costs few draw calls */
function bake(root){
  root.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(root.matrixWorld).invert(), by=new Map(), old=[];
  (function walk(o){
    o.children.forEach(c=>{
      if(c.userData.live)return;
      if(c.isMesh){
        const g=c.geometry.index?c.geometry.toNonIndexed():c.geometry.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,c.matrixWorld));
        if(!by.has(c.material))by.set(c.material,{p:[],n:[]});
        const b=by.get(c.material), P=g.attributes.position.array, N=g.attributes.normal.array;
        for(let i=0;i<P.length;i++){b.p.push(P[i]);b.n.push(N[i]);}
        old.push(c);
      }
      walk(c);
    });
  })(root);
  old.forEach(c=>c.parent.remove(c));
  by.forEach((b,m)=>{
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(b.p,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(b.n,3));
    add(g,m,0,0,0,root);
  });
}

(function hull(){
  const NS=190, rows=[], deckRows=[];
  for(let i=0;i<=NS;i++){
    /* stations crowd toward both ends so the rounded bow stays smooth */
    const x=-HL*Math.cos(Math.PI*i/NS)*.6+(-HL+2*HL*i/NS)*.4;
    const half=section(x); half.splice(3,0,half[3]);          /* doubled point keeps the crease sharp */
    const ring=half.map(q=>[x,q[1],q[0]]).concat(half.slice(0,-1).reverse().map(q=>[x,q[1],-q[0]]));
    rows.push(ring);
    const w=half[0][0], y=deckY(x);
    deckRows.push([[x,y+.02,w],[x,y+.07,w*.5],[x,y+.08,0],[x,y+.07,-w*.5],[x,y+.02,-w]]);
  }
  strip(rows,M.hull);
  strip(deckRows,M.deck);
  for(let x=-34;x<=34;x+=2.4)add(new THREE.BoxGeometry(.035,.012,deckHalf(x)*1.9),M.dark,x,deckY(x)+.082,0);
})();

/* openings in the skin, set flush to its curve */
function opening(x,y,w,h,s,m){
  const z=sideZ(x,y), o=add(new THREE.BoxGeometry(w,h,.08),m||M.dark,x,y,s*(z+.004));
  o.rotation.order="YXZ";
  o.rotation.y=-s*Math.atan(sideZ(x+.5,y)-sideZ(x-.5,y));
  o.rotation.x=-s*Math.atan((sideZ(x,y-.08)-sideZ(x,y+.08))/.16);
  return o;
}
[-1,1].forEach(s=>{
  for(let x=-15.5;x<=12.5;x+=1.3)opening(x,deckY(x)-.66,1,.2,s);             /* long row of flooding slots */
  for(let i=0;i<7;i++)for(let j=0;j<2;j++)opening(-21.6+i*.6,deckY(-20)-.5-j*.34,.34,.18,s);
  for(let i=0;i<4;i++)opening(-28+i*.8,deckY(-27)-.38,.5,.13,s);
  for(let i=0;i<6;i++)for(let j=0;j<4;j++)opening(21.4+i*.55,.2+j*.27,.24,.15,s);   /* vent grid behind the bow planes */
  for(let x=13.8;x<=20;x+=.9)opening(x,deckY(x)-.34,.34,.11,s);
  for(let x=29;x<=36.2;x+=.55)opening(x,deckY(x)-.4,.3,.11,s);               /* bow drain slots */
  for(let x=30.8;x<=35;x+=.48)opening(x,.92,.3,.1,s);
  for(let x=30.9;x<=34.4;x+=.7){opening(x,.36,.72,.68,s,M.trim);}            /* torpedo tube doors */
  opening(32.65,.73,4.2,.06,s);opening(32.65,.02,4.2,.06,s);
  [30.6,34.8].forEach(x=>opening(x,.37,.06,.72,s));
  opening(27.2,deckY(27)-.42,2.5,.32,s);                                     /* bow plane, swung in */
  opening(27.2,deckY(27)-.4,2.3,.1,s,M.hull);
});

/* deck fittings, placed from the plan view */
[[19.2,2.6,.85],[-20.3,5.4,.8]].forEach(([x,len,w])=>{                        /* long loading hatches */
  add(new THREE.BoxGeometry(len,.09,w+.14),M.dark,x,deckY(x)+.09,0);
  for(let i=0;i<Math.round(len/.9);i++){
    const n=Math.round(len/.9);
    add(new THREE.BoxGeometry(len/n-.07,.11,w-.08),M.deck,x-len/2+(i+.5)*len/n,deckY(x)+.095,0);
  }
});
[[24.6,.4],[-12,.55],[13,.3],[-26,.34]].forEach(([x,r])=>{
  add(new THREE.CylinderGeometry(r,r,.14,20),M.tower,x,deckY(x)+.13,0);
  add(new THREE.TorusGeometry(r*.55,.03,6,18),M.dark,x,deckY(x)+.21,0).rotation.x=Math.PI/2;
});
[-30,-24,22,33].forEach(x=>[-1,1].forEach(s=>{
  const z=s*deckHalf(x)*.6;
  [-.15,.15].forEach(dx=>add(new THREE.CylinderGeometry(.07,.09,.24,8),M.dark,x+dx,deckY(x)+.18,z));
}));
/* slatted deck: panels of fore-and-aft slots either side of the centreline */
(function slats(){
  const taken=[[19.2,1.5],[-20.3,2.9],[24.6,.6],[-12,.75],[13,.5],[-26,.55],[22,.45],[-24,.45]];
  [[-30,-7.2],[9,31.6]].forEach(([from,to])=>{
    for(let x=from+.6;x<to;x+=1.25){
      if(taken.some(([c,r])=>Math.abs(x-c)<r+.55))continue;
      const edge=deckHalf(x)*.76, n=Math.floor((edge-.14)/.17);
      for(let i=0;i<=n;i++)[-1,1].forEach(s=>{
        add(new THREE.BoxGeometry(1.05,.016,.065),M.dark,x,deckY(x)+.078-.035*Math.pow((.16+i*.17)/deckHalf(x),2),s*(.16+i*.17));
      });
    }
  });
})();
/* guard rails: stanchions every 6.2 m carrying a wire down each side */
(function rails(){
  const at=[-32.2,-26,-19.8,-13.6,-7.4,-1.2,5,11.2,17.4,23.6,29.8,35.9];
  const wire=new THREE.LineBasicMaterial({color:0x20272b});
  [-1,1].forEach(s=>{
    const foot=x=>V3(x,deckY(x)+.04,s*Math.max(deckHalf(x)-.24,deckHalf(x)*.7));
    const tops=at.map(x=>{const a=foot(x), b=a.clone().add(V3(0,.9,0));bar(a,b,.028,M.dark);return b;});
    tops.unshift(foot(-35.8));tops.push(foot(37.3));
    const pts=[];
    for(let i=0;i<tops.length-1;i++)for(let k=0;k<=8;k++){
      const t=k/8;pts.push(tops[i].clone().lerp(tops[i+1],t).add(V3(0,-.05*4*t*(1-t),0)));
    }
    boat.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),wire));
  });
})();
/* stern planes, their guards and the rudder, mostly under water */
[-1,1].forEach(s=>{
  const P=[[-36.4,s*.3],[-35.4,s*3.3],[-33.2,s*3.3],[-28.4,s*1.4],[-33,s*.6]], pos=[], idx=[];
  P.forEach(([x,z])=>pos.push(x,-2.2,z));
  for(let i=1;i<P.length-1;i++)idx.push(0,i,i+1);
  mesh(pos,idx,M.fin);
});
add(new THREE.BoxGeometry(2.4,2.2,.16),M.fin,-37,-1.9,0);

/* the tower: a long fairing with a rounded upright front, a straight sloping tail
   and a raised bridge between two flat-topped gun turrets */
const YT=1.68;
const towerHalf=curve([[-6.68,.03],[-6,.3],[-5.5,.62],[-5,.76],[-4.5,.86],[-3.5,.93],[-3,1.06],[-2,1.17],[-1,1.23],[0,1.29],[1,1.31],[2,1.38],[3,1.41],[4,1.4],[5,1.34],[5.5,1.24],[6,1.13],[6.5,.96],[7,.76],[7.5,.53],[8,.36],[8.42,.24]]);
const towerTop=curve([[-6.68,.03],[-5.3,1.33],[-3.95,2.56],[-3.6,2.63],[7.8,2.63],[8.42,2.48]]);
const WELL=[.5,4.7], FLOOR=2.15, RIM=3.33;
const bridgeHalf=curve([[-.4,.9],[.45,1.29],[4.7,1.3],[5.6,.9]]);
function prism(outline,y0,y1){             /* a flat-topped block with softened edges, from its plan outline */
  const sh=new THREE.Shape(outline.map(([x,z])=>new THREE.Vector2(x,-z))), r=.05;
  const g=new THREE.ExtrudeGeometry(sh,{depth:y1-y0-2*r,bevelThickness:r,bevelSize:r,bevelOffset:-r,bevelSegments:2,curveSegments:16});
  g.rotateX(-Math.PI/2);
  return add(g,M.tower,0,YT+y0+r,0);
}
(function tower(){
  const SEC=[[1,0],[1,.66],[.985,.85],[.94,.945],[.82,.99],[.45,1],[0,1]], xs=[];
  for(let i=0;i<=120;i++){const x=-6.68+15.1*i/120;if(x<WELL[0]-.02||x>WELL[1]+.02)xs.push(x);}
  for(let x=WELL[0];x<=WELL[1]+.001;x+=(WELL[1]-WELL[0])/20)xs.push(x);
  xs.push(WELL[0]-.012,WELL[1]+.012,8.5);
  xs.sort((a,b)=>a-b);
  const inWell=x=>x>=WELL[0]-.001&&x<=WELL[1]+.001;
  strip(xs.map(x=>{
    const w=x>8.43?.01:towerHalf(x), h=inWell(x)?FLOOR:towerTop(Math.min(x,8.42));
    const half=SEC.map(q=>[x,YT+q[1]*h,(inWell(x)&&q[0]?1:q[0])*w]);
    return half.concat(half.slice(0,-1).reverse().map(q=>[q[0],q[1],-q[2]]));
  }),M.tower);
  /* solid ends of the bridge, then the walls round its open well */
  [[-.4,WELL[0]],[WELL[1],5.6]].forEach(([x0,x1])=>{
    const side=[0,.25,.5,.75,1].map(t=>lerp(x0,x1,t)).map(x=>[x,bridgeHalf(x)]);
    prism(side.concat(side.slice().reverse().map(([x,z])=>[x,-z])),2.45,RIM);
  });
  [-1,1].forEach(s=>{
    const wall=[], n=20;
    for(let i=0;i<=n;i++){
      const x=lerp(WELL[0],WELL[1],i/n), w=towerHalf(x), u=bridgeHalf(x);
      wall.push([[x,YT+FLOOR,s*w],[x,YT+2.66,s*w],[x,YT+RIM,s*u],[x,YT+RIM,s*(u-.13)],[x,YT+FLOOR,s*(u-.15)]]);
    }
    strip(wall,M.tower);
    for(let i=0;i<n;i++){const a=lerp(WELL[0],WELL[1],i/n), b=lerp(WELL[0],WELL[1],(i+1)/n);
      bar(V3(a,YT+RIM+.01,s*(bridgeHalf(a)-.06)),V3(b,YT+RIM+.01,s*(bridgeHalf(b)-.06)),.055,M.dark);}

    const yaw=x=>-s*Math.atan((towerHalf(x+.2)-towerHalf(x-.2))/.4);
    const on=(x,y,w,h,m,out)=>{                                /* a plate or hole flush with the tower side */
      const o=add(new THREE.BoxGeometry(w,h,.05),m||M.dark,x,YT+y,s*(towerHalf(x)+(out||0)));
      o.rotation.y=yaw(x);return o;
    };
    const skin=(x,y,out)=>V3(x,YT+y,s*(towerHalf(x)+out));
    /* rubbing strake */
    for(let x=-4.9;x<8.35;x+=.45)bar(skin(x,1.55,.02),skin(Math.min(8.42,x+.45),1.55,.02),.035,M.tower);
    /* three braced panels */
    [-3.72,1.18,5.54].forEach(x=>{
      on(x,.7,.6,1.18,M.trim,.002);
      const c=[skin(x-.3,.11,.045),skin(x+.3,.11,.045),skin(x+.3,1.29,.045),skin(x-.3,1.29,.045)];
      c.forEach((q,i)=>bar(q,c[(i+1)%4],.026,M.rail));
      bar(c[0],c[2],.02,M.rail);bar(c[1],c[3],.02,M.rail);
    });
    /* central ladder */
    for(let i=0;i<7;i++){const y=.42+i*.445;
      bar(skin(1.92,y,.09),skin(3.3,y,.09),.028,M.rail);
      [1.95,3.27].forEach(x=>bar(skin(x,y,0),skin(x,y,.09),.022,M.rail));
    }
    /* rows of small openings */
    for(let x=-5.1;x<=7.2;x+=.54){
      if([-3.72,1.18,5.54].some(c=>Math.abs(x-c)<.45)||(x>1.75&&x<3.45))continue;
      on(x,.3,.2,.08);
      if(towerTop(x)>1.45)on(x,1.14,.2,.08);
    }
    for(let x=-4.02;x<=-2.9;x+=.52)on(x,2.2,.2,.08);
    on(-4.02,1.78,.2,.08);
  });
})();
/* D-shaped turrets, flat end outward, each with its twin 2 cm guns */
[[-1.66,-1],[6.74,1]].forEach(([end,dir])=>{
  const w=.71, inner=end-dir*(1.42-w), o=[[end,w],[inner,w]];
  for(let i=1;i<12;i++){const a=Math.PI/2-i/12*Math.PI;o.push([inner-dir*w*Math.cos(a),w*Math.sin(a)]);}
  o.push([inner,-w],[end,-w]);
  prism(o,2.55,3.36);
  add(new THREE.BoxGeometry(.06,.34,.66),M.dark,end,YT+2.95,0);
  [-.17,.17].forEach(z=>{
    const a=V3(end,YT+2.95,z), b=V3(end+dir*.86,YT+3.0,z);
    bar(a,b,.034,M.dark); bar(a,a.clone().lerp(b,.28),.058,M.dark); bar(b,b.clone().lerp(a,-.08),.05,M.dark);
  });
});
/* periscopes, twin-trunk snorkel, radar mattress, aerials */
const hoist={};
["attack","night","snorkel","aerials"].forEach(k=>{const g=new THREE.Group();g.userData.live=true;boat.add(g);hoist[k]=g;});
let mount=hoist.night;                       /* the group the next parts belong to */
function mast(x,z,base,top,r,m){bar(V3(x,YT+base,z),V3(x,YT+top,z),r,m||M.dark,mount);}
[[1.89,5.3,7.0],[3.55,5.6,7.8]].forEach(([x,neck,top],i)=>{mount=i?hoist.attack:hoist.night;                    /* two periscopes */
  mast(x,0,FLOOR,neck,.135,M.tower); mast(x,0,neck,top,.065,M.rail); mast(x,0,top,top+.3,.045);
  add(new THREE.SphereGeometry(.06,10,8),M.dark,x,YT+top+.32,0,mount);
});
mount=hoist.snorkel;
[1.3,1.8].forEach(x=>{                                                        /* snorkel trunks, to starboard */
  mast(x,.95,.4,5.15,.13,M.tower);
  for(let y=3.5;y<5;y+=.34)mast(x,.95,y,y+.04,.15,M.rail);
});
add(new THREE.BoxGeometry(.78,.34,.34),M.dark,1.55,YT+5.28,.95,mount);
mast(1.8,.95,5.4,6.0,.14,M.tower);
add(new THREE.CylinderGeometry(.17,.17,.12,14),M.dark,1.8,YT+6.05,.95,mount);
add(new THREE.SphereGeometry(.09,10,8),M.rail,1.45,YT+5.55,.95,mount);
mount=hoist.aerials;
mast(.8,-.92,1.4,4.0,.05,M.rail);                                            /* radar mattress */
for(let i=0;i<=3;i++)bar(V3(.8,YT+4.0+i*.23,-1.32),V3(.8,YT+4.0+i*.23,-.52),.018,M.dark,mount);
for(let i=0;i<=5;i++)bar(V3(.8,YT+4.0,-1.32+i*.16),V3(.8,YT+4.69,-1.32+i*.16),.01,M.dark,mount);
mast(4.95,-.72,2.9,4.75,.022,M.rail);                                        /* rod aerial */
mast(4.8,.85,2.9,3.75,.04,M.rail);
add(new THREE.TorusGeometry(.19,.024,6,24),M.rail,4.8,YT+3.92,.85,mount);          /* direction-finding loop */
/* wire aerials from below the gun positions to the bow and a low tripod aft */
(function aerials(){
  const apex=V3(-29.5,deckY(-29.5)+1.35,0);
  [[-.5,0],[.3,.38],[.3,-.38]].forEach(([dx,z])=>bar(V3(apex.x+dx,deckY(apex.x+dx),z),apex,.035,M.dark));
  const run=(a,b,sag)=>{
    const pts=[];for(let i=0;i<=24;i++){const t=i/24;pts.push(a.clone().lerp(b,t).add(V3(0,-sag*4*t*(1-t),0)));}
    const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0x20272b}));
    boat.add(l);
  };
  run(V3(8.48,YT+2.3,0),V3(37.3,deckY(37.3)+.1,0),.25);
  run(V3(-4.2,YT+2.36,0),apex,.2);
  run(apex,V3(-36.6,deckY(-36.6)+.05,0),.06);
})();
bake(boat);Object.values(hoist).forEach(bake);
