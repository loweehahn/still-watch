"use strict";
/* ---------- wildlife ---------- */
/* indexed or flat triangles with a colour at every corner */
function tinted(pos,col,idx){
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
  if(idx)g.setIndex(idx);
  g.computeVertexNormals();return g;
}
function paint(g,color){                     /* one flat colour, as vertex colours */
  const n=g.attributes.position.count, a=new Float32Array(n*3), c=C(color);
  for(let i=0;i<n;i++)a.set([c.r,c.g,c.b],i*3);
  g.setAttribute("color",new THREE.BufferAttribute(a,3));return g;
}
const gullMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,emissive:0x14171a});
const gullPart=(g,color,x,y,z,parent)=>add(paint(g,color),gullMat,x,y,z,parent);
function gullBody(g){
  const b=gullPart(new THREE.LatheGeometry([[.002,-.3],[.028,-.27],[.066,-.19],[.1,-.07],[.108,.04],[.092,.14],[.058,.22],[.056,.26],[.07,.31],[.064,.36],[.036,.4],[.002,.42]].map(q=>new THREE.Vector2(q[0],q[1])),14),0xd5d9d4,0,0,0,g);
  b.rotation.z=-Math.PI/2;b.scale.z=.92;
  const beak=gullPart(new THREE.ConeGeometry(.024,.12,8),0xe6b22c,.465,-.008,0,g);beak.rotation.z=-Math.PI/2;
  gullPart(new THREE.SphereGeometry(.009,6,5),0xc0392b,.47,-.022,0,g);      /* red spot on the bill */
  [-1,1].forEach(s=>gullPart(new THREE.SphereGeometry(.012,6,5),0x17191a,.36,.022,s*.052,g));
  const tail=gullPart(tintedFan([[-.22,.005,0],[-.5,.012,-.11],[-.53,.012,0],[-.5,.012,.11]]),0xd5d9d4,0,0,0,g);
  return g;
}
function tintedFan(pts){
  const pos=[];for(let i=1;i<pts.length-1;i++)pos.push(...pts[0],...pts[i],...pts[i+1]);
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g;
}
/* one wing segment: rows of leading edge, mid chord and trailing edge along the span */
function wingPanel(rows,s){
  const pos=[], col=[], idx=[], grey=C(0x56646f), white=C(0xc9ceca), black=C(0x07080a);
  [0,-.012].forEach(drop=>{                  /* grey above, white beneath */
    const base=pos.length/3;
    rows.forEach(([z,lead,trail,tip])=>{
      pos.push(lead*1.15,.004+drop,s*z, (lead+trail)*.62,.022*(1-tip)+drop,s*z, trail*1.3,drop,s*z);
      [tip?black:white,tip?black:drop?white:grey,tip?black:white].forEach(c=>col.push(c.r,c.g,c.b));
    });
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<2;j++){
      const a=base+i*3+j, b=a+3; (s>0)!==(drop<0)?idx.push(a,a+1,b,a+1,b+1,b):idx.push(a,b,a+1,a+1,b,b+1);
    }
  });
  return tinted(pos,col,idx);
}
function gullMesh(){
  const g=new THREE.Group(), wings=[];g.rotation.order="YXZ";
  gullBody(g);
  [-1,1].forEach(s=>{
    const inner=new THREE.Group();inner.position.set(0,.04,s*.07);g.add(inner);
    add(wingPanel([[0,.13,-.15,0],[.14,.155,-.14,0],[.28,.17,-.125,0],[.4,.165,-.12,0]],s),gullMat,0,0,0,inner);
    const outer=new THREE.Group();outer.position.set(0,0,s*.4);inner.add(outer);
    add(wingPanel([[0,.165,-.12,0],[.15,.125,-.12,0],[.29,.065,-.13,0],[.33,.045,-.135,1],[.44,-.02,-.14,1],[.54,-.11,-.145,1]],s),gullMat,0,0,0,outer);
    wings.push({inner,outer,s});
  });
  return {g,wings};
}
const gulls=Array.from({length:6},(_,i)=>{
  const b=gullMesh();b.g.scale.setScalar(1.3);scene.add(b.g);
  return Object.assign(b,{a:rand(0,TAU),r:rand(18,45),h:rand(11,22),s:rand(.12,.22),seed:i*1.7});
});
/* one gull standing on the foredeck in quiet weather */
const perched=(function(){
  const g=new THREE.Group(), body=new THREE.Group();body.position.y=.27;body.rotation.z=.2;g.add(body);
  gullBody(body);
  [-1,1].forEach(s=>{
    const w=gullPart(new THREE.SphereGeometry(.1,14,10),0x66747f,-.07,.022,s*.078,body);w.scale.set(2.3,.72,.34);w.rotation.z=.05;
    const tip=gullPart(new THREE.ConeGeometry(.026,.25,8),0x1c2024,-.34,.03,s*.045,body);tip.rotation.z=Math.PI/2+.04;
    gullPart(new THREE.CylinderGeometry(.009,.009,.2,6),0xe39a5c,.0,.1,s*.04,g);
    gullPart(new THREE.BoxGeometry(.075,.012,.045),0xe39a5c,.028,.006,s*.04,g);
  });
  g.position.set(30.5,deckY(30.5)+.08,.2);g.scale.setScalar(1.3);g.rotation.y=-.6;boat.add(g);
  return {g,body};
})();

/* dolphins: a lofted body with countershading, a curved back fin, flippers and flat flukes */
const dolphinMat=mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide,rough:.24,metal:.08,wear:0});
function dolphinShape(){
  const pos=[], col=[];
  const back=C(0x2e3d47), flank=C(0x7e949f), belly=C(0xf0f2ee), mix=C(0);
  const shade=cs=>cs>.05?mix.copy(flank).lerp(back,smooth(.1,.55,cs)):mix.copy(belly).lerp(flank,smooth(-.42,.02,cs));
  const tri=(a,b,c)=>[a,b,c].forEach(v=>{pos.push(v[0],v[1],v[2]);col.push(v[3].r,v[3].g,v[3].b);});
  /* x, half height, half width, centre height: beak, melon, shoulders, tail stock */
  const L=[[1.27,.008,.01,-.078],[1.22,.03,.038,-.077],[1.08,.042,.052,-.07],[.98,.052,.064,-.062],[.9,.104,.098,-.024],[.76,.172,.146,.004],[.52,.232,.19,.014],[.18,.265,.212,0],[-.18,.25,.195,0],[-.52,.19,.14,.008],[-.82,.115,.076,.018],[-1.04,.07,.036,.028],[-1.2,.045,.022,.034]];
  const N=20, rings=L.map(([x,ry,rz,yc])=>Array.from({length:N},(_,j)=>{
    const a=j/N*TAU, cs=Math.cos(a), c=shade(x>.95?cs*.6+.1:cs).clone();
    return [x,yc+ry*cs,rz*Math.sin(a),c];
  }));
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<N;j++){
    const a=rings[i][j], b=rings[i][(j+1)%N], c=rings[i+1][j], d=rings[i+1][(j+1)%N];
    tri(a,c,b);tri(b,c,d);
  }
  const flat=(outline,place,c)=>{             /* a thin curved blade from an outline */
    const pts=new THREE.SplineCurve(outline.map(q=>new THREE.Vector2(q[0],q[1]))).getPoints(28);
    THREE.ShapeUtils.triangulateShape(pts,[]).forEach(f=>tri(...f.map(i=>place(pts[i].x,pts[i].y).concat([c]))));
  };
  flat([[.14,.24],[.02,.42],[-.13,.55],[-.27,.59],[-.19,.48],[-.18,.37],[-.27,.24]],(x,y)=>[x,y,0],back);
  [-1,1].forEach(s=>flat([[.56,0],[.42,.12],[.2,.34],[.06,.45],[.14,.28],[.24,.1],[.3,0]],(x,o)=>[x,-.13-o*.55,s*(.15+o*.75)],back));
  flat([[-1.12,0],[-1.22,.14],[-1.36,.3],[-1.52,.4],[-1.43,.22],[-1.39,.07],[-1.34,0],[-1.39,-.07],[-1.43,-.22],[-1.52,-.4],[-1.36,-.3],[-1.22,-.14]],(x,z)=>[x,.034,z],back);
  [-1,1].forEach(s=>{const e=new THREE.OctahedronGeometry(.022,1).toNonIndexed().attributes.position;
    for(let i=0;i<e.count;i+=3)tri(...[0,1,2].map(k=>[.86+e.getX(i+k),.0+e.getY(i+k),s*.116+e.getZ(i+k)*.6,C(0x0d1114)]));
    /* mouth line */
    tri([1.2,-.079,s*.043,back],[.9,-.062,s*.093,back],[1.2,-.09,s*.042,back]);});
  return rounded(tinted(pos,col));
}
function rounded(g){                        /* shares the shading normal between coincident corners */
  const p=g.attributes.position.array, n=g.attributes.normal.array, sum=new Map(), key=[];
  for(let i=0;i<p.length;i+=3){
    const k=p[i].toFixed(3)+" "+p[i+1].toFixed(3)+" "+p[i+2].toFixed(3), v=sum.get(k)||[0,0,0];
    v[0]+=n[i];v[1]+=n[i+1];v[2]+=n[i+2];sum.set(k,v);key.push(k);
  }
  key.forEach((k,j)=>{const v=sum.get(k), l=Math.hypot(v[0],v[1],v[2])||1;n.set([v[0]/l,v[1]/l,v[2]/l],j*3);});
  return g;
}
function dolphin(){
  const g=new THREE.Group(), geo=dolphinShape();
  add(geo,dolphinMat,0,0,0,g).frustumCulled=false;
  g.visible=false;scene.add(g);
  return {g,t:-1,x:0,z:0,geo,base:geo.attributes.position.array.slice()};
}
/* arches the spine through a leap and beats the tail */
function flex(d,arch,beat){
  const a=d.geo.attributes.position, p=a.array, b=d.base;
  for(let i=0;i<p.length;i+=3){
    const x=b[i], tail=Math.max(0,-.35-x);
    p[i+1]=b[i+1]-arch*.11*x*x+beat*tail*tail;
  }
  a.needsUpdate=true;
}
const pod=[dolphin(),dolphin(),dolphin()];
pod.forEach((d,i)=>d.g.scale.setScalar([1.12,.98,.82][i]));
let nextPod=14;
