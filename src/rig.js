// ================= RIG: hand-keyed poses, procedural feet, two-bone IK =================
const V=(x=0,y=0,z=0)=>({x,y,z});
const vadd=(a,b)=>V(a.x+b.x,a.y+b.y,a.z+b.z),vsub=(a,b)=>V(a.x-b.x,a.y-b.y,a.z-b.z),vmul=(a,s)=>V(a.x*s,a.y*s,a.z*s);
const vdot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,vlen=a=>Math.hypot(a.x,a.y,a.z);
const vnorm=a=>{const l=vlen(a)||1;return V(a.x/l,a.y/l,a.z/l)};
const vlerp=(a,b,t)=>V(lerp(a.x,b.x,t),lerp(a.y,b.y,t),lerp(a.z,b.z,t));
let S=1.6;const NP=20;
const useS=p=>{S=1.6*(p.anim&&p.anim.st?p.anim.st.sc:1)};
// pose: 0-2 right hand (rel. shoulder, torso frame), 3-5 left hand, 6-8 right foot target (rel. ground under pelvis, facing frame),
// 9-11 left foot, 12 twist, 13 lean (+forward), 14 crouch, 15 yaw, 16 roll (+right), 17 right foot weight, 18 left foot weight, 19 lift
function mk(o){
  const a=new Float32Array(NP);
  const s=(i,v,d)=>{v=v||d;a[i]=v[0];a[i+1]=v[1];a[i+2]=v[2]};
  s(0,o.hR,[.05,-.5,.08]);s(3,o.hL,[-.05,-.5,.08]);s(6,o.fR,[.13,.08,0]);s(9,o.fL,[-.13,.08,0]);
  a[12]=o.tw||0;a[13]=o.ln||0;a[14]=o.cr||0;a[15]=o.yaw||0;a[16]=o.roll||0;a[17]=o.wR||0;a[18]=o.wL||0;a[19]=o.lift||0;
  return a;
}
function mirror(q){
  const a=new Float32Array(NP);
  a[0]=-q[3];a[1]=q[4];a[2]=q[5];a[3]=-q[0];a[4]=q[1];a[5]=q[2];
  a[6]=-q[9];a[7]=q[10];a[8]=q[11];a[9]=-q[6];a[10]=q[7];a[11]=q[8];
  a[12]=-q[12];a[13]=q[13];a[14]=q[14];a[15]=-q[15];a[16]=-q[16];a[17]=q[18];a[18]=q[17];a[19]=q[19];
  return a;
}
const IDLE=mk({cr:.03,ln:.04});
// ---- action library (right-footed; mirrored for the left) ----
const A={};
A.passBack=mk({hR:[.2,-.38,-.12],hL:[-.32,-.3,.18],fR:[.12,.3,-.42],fL:[-.2,.05,.12],wR:1,wL:.85,tw:.25,ln:.12,cr:.1});
A.passHit=mk({hR:[.18,-.42,.05],hL:[-.3,-.32,.1],fR:[.02,.1,.4],fL:[-.2,.05,.1],wR:1,wL:.9,tw:-.15,ln:.1,cr:.09});
A.passFol=mk({hR:[.12,-.44,.1],hL:[-.22,-.38,.04],fR:[-.04,.18,.55],fL:[-.2,.05,.08],wR:.9,wL:.8,tw:-.3,ln:.06,cr:.05});
A.longBack=mk({hR:[.3,-.25,-.2],hL:[-.42,-.12,.25],fR:[.15,.45,-.55],fL:[-.24,.05,.2],wR:1,wL:.9,tw:.4,ln:-.02,cr:.13});
A.longHit=mk({hR:[.3,-.3,.05],hL:[-.42,-.15,.1],fR:[.05,.18,.4],fL:[-.24,.05,.15],wR:1,wL:.9,tw:-.1,ln:-.14,cr:.1});
A.longFol=mk({hR:[.25,-.3,.15],hL:[-.3,-.3,-.05],fR:[-.02,.85,.75],fL:[-.24,.05,.12],wR:1,wL:.85,tw:-.4,ln:-.22,cr:.05});
A.shotBack=mk({hR:[.34,-.28,-.18],hL:[-.4,-.2,.22],fR:[.12,.55,-.6],fL:[-.22,.05,.18],wR:1,wL:.95,tw:.45,ln:.18,cr:.12});
A.shotHit=mk({hR:[.38,-.25,.0],hL:[-.42,-.22,.05],fR:[.03,.13,.42],fL:[-.22,.05,.15],wR:1,wL:.95,tw:-.2,ln:.24,cr:.1});
A.shotFol=mk({hR:[.3,-.3,.1],hL:[-.3,-.36,-.12],fR:[.0,.7,.85],fL:[-.2,.12,.18],wR:1,wL:.9,tw:-.5,ln:.12,cr:.02,lift:.03});
A.finFol=mk({hR:[.34,-.3,.05],hL:[-.25,-.36,-.1],fR:[-.38,.45,.6],fL:[-.2,.06,.15],wR:1,wL:.9,tw:-.75,ln:.14,cr:.04});
A.chipFol=mk({hR:[.28,-.3,.0],hL:[-.32,-.3,.05],fR:[.03,.32,.5],fL:[-.22,.05,.15],wR:1,wL:.9,tw:-.12,ln:-.08,cr:.06});
A.powBack=mk({hR:[.4,-.15,-.3],hL:[-.45,-.08,.3],fR:[.12,.7,-.7],fL:[-.22,.05,.15],wR:1,wL:.95,tw:.55,ln:.2,cr:.15});
A.touch=mk({hR:[.12,-.45,-.04],hL:[-.12,-.45,.1],fR:[.06,.1,.32],fL:[-.16,.04,-.05],wR:.85,wL:.4,ln:.08,cr:.07});
A.trap=mk({hR:[.22,-.36,.06],hL:[-.22,-.36,.06],fR:[.08,.22,.22],fL:[-.15,.04,-.02],wR:.9,wL:.5,ln:.05,cr:.1});
A.headCrouch=mk({hR:[.25,-.35,.05],hL:[-.25,-.35,.05],cr:.22,ln:.1});
A.headUp=mk({hR:[.35,.05,.1],hL:[-.35,.05,.1],fR:[.13,.25,-.05],fL:[-.13,.2,.02],wR:.8,wL:.8,ln:-.32,lift:.32});
A.headHit=mk({hR:[.3,-.15,-.1],hL:[-.3,-.15,-.1],fR:[.13,.3,-.1],fL:[-.13,.25,0],wR:.8,wL:.8,ln:.42,lift:.36});
A.headLand=mk({hR:[.2,-.4,.05],hL:[-.2,-.4,.05],cr:.2,ln:.15});
A.throwBack=mk({hR:[.1,.48,-.25],hL:[-.1,.48,-.25],fR:[.14,.05,-.35],fL:[-.14,.05,.2],wR:.7,wL:.7,ln:-.25,cr:.05});
A.throwFol=mk({hR:[.08,.3,.45],hL:[-.08,.3,.45],fR:[.14,.05,-.4],fL:[-.14,.05,.2],wR:.7,wL:.7,ln:.28,cr:.06});
A.tackle=mk({hR:[.3,-.3,-.1],hL:[-.4,-.15,.2],fR:[.12,.06,.78],fL:[-.18,.05,-.25],wR:1,wL:.9,ln:.2,cr:.32,tw:-.1});
A.tackleRec=mk({hR:[.2,-.4,0],hL:[-.25,-.35,.1],fR:[.13,.05,.35],fL:[-.15,.05,-.15],wR:.6,wL:.6,ln:.1,cr:.18});
A.slide=mk({hR:[.4,-.35,-.3],hL:[-.45,-.25,-.1],fR:[.06,.1,1.05],fL:[-.2,.06,.25],wR:1,wL:1,ln:-.95,cr:.25,lift:-.42,roll:-.25,tw:-.25});
A.slideEnd=mk({hR:[.35,-.4,-.25],hL:[-.4,-.35,-.05],fR:[.08,.06,.85],fL:[-.18,.08,.4],wR:1,wL:1,ln:-.7,cr:.25,lift:-.45,roll:-.15});
A.fallDown=mk({hR:[.25,-.1,.45],hL:[-.25,-.1,.45],fR:[.15,.12,-.95],fL:[-.15,.12,-.9],wR:1,wL:1,ln:1.42,lift:-.68,cr:0});
A.kneel=mk({hR:[.15,-.3,.35],hL:[-.25,-.42,.25],fR:[.14,.05,.25],fL:[-.15,.08,-.45],wR:1,wL:1,ln:.45,lift:-.38});
A.stumble=mk({hR:[.4,-.1,.15],hL:[-.45,-.05,.05],fR:[.2,.25,-.25],fL:[-.15,.05,.2],wR:.6,wL:.5,ln:.32,roll:.18,cr:.08});
A.shoulder=mk({hR:[.2,-.4,0],hL:[-.1,-.45,.05],ln:.1,roll:.28,cr:.1});
A.jockey=mk({hR:[.3,-.38,.08],hL:[-.3,-.38,.08],cr:.18,ln:.16});
A.shield=mk({hR:[.38,-.3,-.18],hL:[-.38,-.3,-.18],cr:.14,ln:-.04});
A.gkSet=mk({hR:[.26,-.32,.25],hL:[-.26,-.32,.25],fR:[.24,.05,0],fL:[-.24,.05,0],wR:.6,wL:.6,cr:.26,ln:.2});
A.gkReady=mk({hR:[.24,-.38,.18],hL:[-.24,-.38,.18],cr:.12,ln:.12});
A.gkHold=mk({hR:[.1,-.25,.3],hL:[-.1,-.25,.3],ln:.04,cr:.03});
A.gkCatch=mk({hR:[.1,-.12,.38],hL:[-.1,-.12,.38],ln:.12,cr:.1});
A.gkThrowBack=mk({hR:[.2,.42,-.4],hL:[-.3,-.1,.35],fR:[.15,.05,-.35],fL:[-.14,.05,.35],wR:.8,wL:.8,tw:.6,ln:-.1,cr:.08});
A.gkThrowFol=mk({hR:[.05,.1,.6],hL:[-.3,-.35,-.1],fR:[.15,.15,-.4],fL:[-.14,.05,.35],wR:.8,wL:.8,tw:-.4,ln:.3,cr:.1});
A.gkDiveHi=mk({hR:[.12,.62,.08],hL:[-.12,.62,.08],fR:[.05,.6,-.1],fL:[-.15,.35,-.05],wR:.9,wL:.9,roll:1.15,lift:.25,ln:.05});
A.gkDiveLo=mk({hR:[.15,.5,.22],hL:[-.1,.55,.15],fR:[.05,.25,-.15],fL:[-.12,.1,-.05],wR:.9,wL:.9,roll:1.4,lift:-.25,ln:.12});
A.gkLie=mk({hR:[.15,.4,.2],hL:[-.1,.35,.2],fR:[.02,.1,-.2],fL:[-.12,.08,-.05],wR:1,wL:1,roll:1.5,lift:-.62,ln:.1});
A.gkSmother=mk({hR:[.15,-.05,.5],hL:[-.15,-.05,.5],fR:[.15,.1,-.8],fL:[-.15,.1,-.75],wR:1,wL:1,ln:1.2,lift:-.6});
A.celeb=mk({hR:[.38,.48,.1],hL:[-.38,.48,.1],ln:-.1});
A.celeb2=mk({hR:[.42,.3,-.1],hL:[-.42,.3,-.1],ln:-.22,lift:.05});
A.kneeSlide=mk({hR:[.45,.45,-.05],hL:[-.45,.45,-.05],fR:[.14,.06,-.4],fL:[-.14,.06,-.45],wR:1,wL:1,ln:-.4,lift:-.42});
A.deject=mk({hR:[-.1,.28,.04],hL:[.1,.28,.04],ln:.32,cr:.06});
A.deject2=mk({hR:[.08,-.5,.12],hL:[-.08,-.5,.12],ln:.5,cr:.12});
A.holdBall=mk({hR:[.1,.45,-.08],hL:[-.1,.45,-.08],ln:-.05});

function playAct(p,keys,kind,opt){
  const a=p.anim,T0=RT;
  a.act={kind,keys:[{t:T0,p:Float32Array.from(a.pose)},...keys.map(k=>({t:T0+k[0],p:opt&&opt.mir?mirror(k[1]):k[1]}))],end:T0+keys[keys.length-1][0]+(opt&&opt.hold?1e9:0),aim:opt&&opt.aim};
}
// Catmull-Rom over timed keys
function sampleKeys(keys,t,out){
  const n=keys.length;
  if(t<=keys[0].t){out.set(keys[0].p);return}
  if(t>=keys[n-1].t){out.set(keys[n-1].p);return}
  let i=0;while(i<n-2&&t>=keys[i+1].t)i++;
  const k0=keys[Math.max(0,i-1)],k1=keys[i],k2=keys[i+1],k3=keys[Math.min(n-1,i+2)];
  const dt=k2.t-k1.t,u=(t-k1.t)/dt,u2=u*u,u3=u2*u;
  const h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
  const d0=(k2.t-k0.t)||dt,d1=(k3.t-k1.t)||dt;
  for(let j=0;j<NP;j++){
    const m1=(k2.p[j]-k0.p[j])/d0*dt,m2=(k3.p[j]-k1.p[j])/d1*dt;
    out[j]=h00*k1.p[j]+h10*m1+h01*k2.p[j]+h11*m2;
  }
}
function ik(a,b,l1,l2,pole){
  let d=vsub(b,a),dist=vlen(d);const mx=(l1+l2)*.999;
  if(dist>mx){d=vmul(d,mx/dist);dist=mx}
  if(dist<1e-4)dist=1e-4;
  const dir=vmul(d,1/dist),x=(l1*l1-l2*l2+dist*dist)/(2*dist),h=Math.sqrt(Math.max(0,l1*l1-x*x));
  let pp=vsub(pole,vmul(dir,vdot(pole,dir)));const pl=vlen(pp);
  pp=pl<1e-4?V(0,-1,0):vmul(pp,1/pl);
  return {m:vadd(a,vadd(vmul(dir,x),vmul(pp,h))),e:vadd(a,d)};
}
// ---- per-player animation state ----
const SKINS=['#f1c9a5','#e0ac7e','#c98b5e','#a5693f','#7a4a2e','#5a3420'];
const HAIRS=['#1b1208','#3a2414','#d9a441','#111111','#7a4a2e','#c0582a'];
const hashS=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
const BOOTS=['#14172b','#14172b','#f4f6ff','#c8f031','#ff4d5e','#2f6bff','#ff9f1c'];
// every player gets his own build and running style, so no two players move alike
function styleOf(h){
  let x=h||1;const r=()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296};
  const R=(a,b)=>a+(b-a)*r();
  return {sc:R(.91,1.08),arm:R(.65,1.35),bend:R(.75,1.25),lean:R(-.05,.07),crouch:R(-.01,.05),cad:R(.86,1.14),
    stance:R(.82,1.25),elbow:R(.75,1.4),bob:R(.65,1.4),knee:R(.8,1.3),ph:R(0,6.28),swF:R(.5,1.1),head:R(-.08,.08),asym:R(-.06,.06),wide:R(.9,1.15)};
}
function initAnim(p){
  const h=hashS(p.name+p.num),kit=p.isGK?p.team.cfg.gk:p.team.cfg.kit;
  p.anim={pose:Float32Array.from(IDLE),base:Float32Array.from(IDLE),fadeP:new Float32Array(NP),fade:0,act:null,
    feet:[0,1].map(()=>({x:p.x,z:p.z,sx:0,sz:0,ex:0,ez:0,t:1,dur:.2,lift:0})),bob:0,look:0,lastState:'',lastKick:null,
    skin:SKINS[h%SKINS.length],hair:HAIRS[(h>>4)%HAIRS.length],hairStyle:(h>>8)%4,kit,J:{},touchT:-9,footAim:null,lean:0,roll:0,vx:0,vz:0,px:p.x,pz:p.z,
    st:styleOf(h),boot:BOOTS[(h>>12)%BOOTS.length]};
  useS(p);placeFeet(p);
}
function frameOf(face){const s=Math.sin(face),c=Math.cos(face);return {f:V(s,0,c),r:V(c,0,-s)}}
function footHome(p,i,wide){
  const fr=frameOf(p.face),sd=i?-1:1;
  wide*=p.anim&&p.anim.st?p.anim.st.stance:1;
  return {x:p.x+fr.r.x*sd*.14*S*wide,z:p.z+fr.r.z*sd*.14*S*wide};
}
function placeFeet(p){for(let i=0;i<2;i++){const h=footHome(p,i,1),f=p.anim.feet[i];f.x=f.sx=f.ex=h.x;f.z=f.sz=f.ez=h.z;f.t=1;f.lift=0}}
// procedural stepping: a foot steps when it falls behind where it should be, alternating at speed
function updFeet(p,dt){
  const a=p.anim,sp=Math.hypot(a.vx,a.vz),F=a.feet,st0=a.st;
  const fr0=frameOf(p.face),vf=a.vx*fr0.f.x+a.vz*fr0.f.z,vl=a.vx*fr0.r.x+a.vz*fr0.r.z;
  // ---- running: a real gait cycle. Stance feet stay planted, swing feet arc forward, flight phase at speed
  if(sp>.9&&!p.jockey&&Math.abs(vl)<Math.abs(vf)*1.4+.3){
    a.cycW=Math.min(1,(a.cycW||0)+dt*5);
    const fstep=(1.75+.31*sp)/st0.cad;              // steps per second
    a.gph=((a.gph||0)+dt*fstep/2)%1;
    const k=clamp((sp-1.5)/7,0,1),sig=lerp(.62,.36,k),T=2/fstep,D=sp*sig*T;
    const mx=a.vx/sp,mz=a.vz/sp,rx=mz,rz=-mx;
    const h=(.05+.03*sp)*S*st0.knee,w=.085*S*st0.stance*(1-.35*k);
    for(let i=0;i<2;i++){
      const f=F[i],u=(a.gph+i*.5)%1;let z,y;
      if(u<sig){z=D*(.5-u/sig);y=0}
      else{const s=(u-sig)/(1-sig);z=-D/2+D*easeIO(s);y=h*Math.sin(Math.PI*Math.pow(s,.8))}
      const sd=i?-1:1,cx=p.x+rx*sd*w+mx*z,cz=p.z+rz*sd*w+mz*z,wg=a.cycW;
      f.x=lerp(f.x,cx,wg);f.z=lerp(f.z,cz,wg);f.lift=lerp(f.lift,y,wg);f.t=1;
      f.zl=D>.01?z/(D/2):0;
      if(f.pu!=null&&f.pu>=sig&&u<sig&&sp>6.5&&Math.random()<.5)dust(cx,cz,2,.4);
      f.pu=u;
    }
    const run=Math.min(1,sp/2.2);
    a.swR=clamp(F[1].zl,-1,1)*run;a.swL=clamp(F[0].zl,-1,1)*run;
    const amp=(.012+.0032*sp)*S*st0.bob;
    a.bob=lerp(a.bob,-Math.cos(4*Math.PI*(a.gph-sig/2))*amp-.012*S*k,Math.min(1,dt*25));
    return;
  }
  a.cycW=0;
  // ---- standing, shuffling, side-stepping: procedural steps toward where each foot belongs
  const wide=p.jockey||a.act&&a.act.kind==='gkset'?1.6:(sp>2?.75:1);
  const thr=sp>.6?.1*S:.09*S;
  const lead=sp>.5?clamp(.045+sp*.003,.04,.08):0;
  const err=i=>{const h=footHome(p,i,wide);return [Math.hypot(h.x+a.vx*lead-F[i].x,h.z+a.vz*lead-F[i].z),h]};
  const st=i=>F[i].t<1;
  const start=(i,h)=>{
    const f=F[i];f.dur=clamp(.27-sp*.015,.12,.27)*st0.cad;
    f.sx=f.x;f.sz=f.z;const k=f.dur*(sp>3?1.05:.9);f.ex=h.x+a.vx*k;f.ez=h.z+a.vz*k;f.t=0;
  };
  const e0=err(0),e1=err(1);
  if(!st(0)&&!st(1)){
    const i=e0[0]>=e1[0]?0:1,e=i?e1:e0;if(e[0]>thr)start(i,e[1]);
  }else if(sp>2.8){
    for(let i=0;i<2;i++){const o=1-i;if(!st(i)&&st(o)&&F[o].t>.55){const e=i?e1:e0;if(e[0]>thr)start(i,e[1])}}
  }
  let b=0;
  for(const f of F){
    if(f.t<1){
      f.t=Math.min(1,f.t+dt/f.dur);const u=easeIO(f.t);
      f.x=lerp(f.sx,f.ex,u);f.z=lerp(f.sz,f.ez,u);f.lift=Math.sin(Math.PI*f.t)*(.07+sp*.022)*S*st0.knee;
      b=Math.max(b,Math.sin(Math.PI*f.t));
    }else f.lift=Math.max(0,f.lift-dt*2);
  }
  const rel=((F[0].x-F[1].x)*fr0.f.x+(F[0].z-F[1].z)*fr0.f.z)/(.6*S+sp*.08),sw=clamp(rel,-1,1)*Math.min(1,sp/2.5);
  a.swR=lerp(a.swR||0,-sw,Math.min(1,dt*10));a.swL=lerp(a.swL||0,sw,Math.min(1,dt*10));
  a.bob=lerp(a.bob,(b*(.03+sp*.004)-.012)*S*st0.bob*Math.min(1,sp/3+.2),Math.min(1,dt*20));
}
// procedural base pose: idle / jog / run / sprint with lean, jockey, shield, keeper ready
function basePose(p,out,dt){
  const a=p.anim,sp=Math.hypot(a.vx,a.vz);
  if(p.jockey&&!p.isGK)out.set(A.jockey);
  else if(p.shield)out.set(A.shield);
  else if(p.isGK&&p.state==='move'&&M.ball.owner&&M.ball.owner.team!==p.team&&hyp(M.ball.x-p.x,M.ball.z-p.z)<26)out.set(A.gkSet);
  else if(p.isGK&&sp<1)out.set(A.gkReady);
  else out.set(IDLE);
  const k=clamp(sp/9,0,1);
  const fr=frameOf(p.face);
  const st=a.st;
  // arms: elbows bent and pointing back, hands swing from hip to chest opposite the legs
  if(!p.jockey&&!p.shield){
    const run=Math.min(1,sp/3),amp=(.12+.2*k)*st.arm*run;
    const arm=(o,sg,sw)=>{
      out[o]=sg*(.05+.03*st.elbow)-sg*Math.max(0,sw)*.07*run;
      out[o+1]=lerp(-.5,-.34+.05*k,run*st.bend)+(sw>0?sw*(.1+.13*k):sw*.03)*run+sg*st.asym*.5;
      out[o+2]=.03+.05*run+sw*amp;
    };
    arm(0,1,a.swR||0);arm(3,-1,a.swL||0);
  }
  // idle: weight shifts, breathing, hands on hips for some, nobody frozen in the same pose
  if(sp<.6&&!p.jockey&&!p.isGK){
    const t=RT*st.swF+st.ph;
    out[16]+=Math.sin(t)*.035;out[12]+=Math.sin(t*.7)*.08;out[13]+=Math.sin(t*1.9)*.015;
    if(st.elbow>1.2&&!p.human){out[0]=.24;out[1]=-.22;out[2]=-.02;out[3]=-.24;out[4]=-.22;out[5]=-.02}
  }
  // lean into the run (more when sprinting / accelerating), side-step lean
  const lat=(a.vx*fr.r.x+a.vz*fr.r.z);
  a.lean=lerp(a.lean,(.04+st.lean+k*.24+(p.sprint?.05:0))*(p.jockey?.4:1),Math.min(1,dt*6));
  out[13]+=a.lean;out[14]+=.03*k+st.crouch;
  out[16]=clamp(-lat*.025,-.15,.15);
  out[12]+=(a.swR||0)*.14*Math.max(k,.2);
}
function updAnim(p,dt){
  const a=p.anim;useS(p);
  // smoothed velocity from positions (works for sim and replays)
  if(Math.hypot(p.x-a.px,p.z-a.pz)>2.5){a.px=p.x;a.pz=p.z;a.vx=a.vz=0;placeFeet(p);if(a.act&&a.act.end>1e8)a.act=null}
  const ivx=(p.x-a.px)/Math.max(dt,1e-4),ivz=(p.z-a.pz)/Math.max(dt,1e-4);a.px=p.x;a.pz=p.z;
  if(dt>0){const k=Math.min(1,dt*18);a.vx=lerp(a.vx,clamp(ivx,-12,12),k);a.vz=lerp(a.vz,clamp(ivz,-12,12),k)}
  triggerActions(p);
  const lying=a.act&&['fall','slide','dive','smother'].includes(a.act.kind);
  if(!lying)updFeet(p,dt);
  basePose(p,a.base,dt);
  if(a.act&&RT>=a.act.end){a.fadeP.set(a.pose);a.fade=1;a.act=null}
  if(a.act)sampleKeys(a.act.keys,RT,a.pose);
  else if(a.fade>0){a.fade=Math.max(0,a.fade-dt/.18);const u=easeIO(a.fade);for(let j=0;j<NP;j++)a.pose[j]=lerp(a.base[j],a.fadeP[j],u)}
  else a.pose.set(a.base);
  // charging a kick: show a growing backswing
  if(p.state==='charge'&&p.charge&&!a.act){
    const c=chargePower(p),bk=['shot','finesse','chip','power'].includes(p.charge.kind)?A.shotBack:p.charge.kind==='pass'?A.passBack:A.longBack;
    const w=Math.min(.75,c*.9);for(let j=0;j<NP;j++)a.pose[j]=lerp(a.pose[j],bk[j],w);
  }
  // look toward the ball
  const b=M.ball,want=wrapA(Math.atan2(b.x-p.x,b.z-p.z)-(p.face+a.pose[15]+a.pose[12]*.6));
  a.look=lerp(a.look,clamp(want+a.st.head,-.9,.9),Math.min(1,dt*(3+a.st.swF*4)));
  solve(p);
}
// pick keyed actions from the simulation state
function triggerActions(p){
  const a=p.anim,st=p.state,b=M.ball;
  const changed=st!==a.lastState;a.lastState=st;
  const side=()=>{const fr=frameOf(p.face);return ((b.x-p.x)*fr.r.x+(b.z-p.z)*fr.r.z)<-.12};
  if(st==='kick'&&p.kick&&p.kick!==a.lastKick){
    a.lastKick=p.kick;const k=p.kick,tc=Math.max(.06,k.tC||0),mir=side();
    let keys;
    switch(k.kind){
      case 'pass':case 'through':keys=[[tc*.75,A.passBack],[tc,A.passHit],[tc+.13,A.passFol],[tc+.42,IDLE]];break;
      case 'loft':case 'lthrough':case 'cross':case 'clear':case 'gkkick':keys=[[tc*.75,A.longBack],[tc,A.longHit],[tc+.16,A.longFol],[tc+.55,IDLE]];break;
      case 'shot':case 'pen':case 'fkshot':keys=[[tc*.78,A.shotBack],[tc,A.shotHit],[tc+.15,A.shotFol],[tc+.55,IDLE]];break;
      case 'power':keys=[[tc*.6,A.powBack],[tc*.92,A.powBack],[tc,A.shotHit],[tc+.16,A.shotFol],[tc+.6,IDLE]];break;
      case 'finesse':keys=[[tc*.75,A.shotBack],[tc,A.shotHit],[tc+.15,A.finFol],[tc+.55,IDLE]];break;
      case 'chip':keys=[[tc*.75,A.passBack],[tc,A.passHit],[tc+.12,A.chipFol],[tc+.45,IDLE]];break;
      case 'header':keys=[[.0,A.headUp],[.12,A.headHit],[.36,A.headLand],[.6,IDLE]];break;
      case 'throw':keys=[[.0,A.throwBack],[.18,A.throwFol],[.5,IDLE]];break;
      case 'gkthrow':keys=[[.0,A.gkThrowBack],[.16,A.gkThrowFol],[.5,IDLE]];break;
      default:keys=[[tc,A.passHit],[tc+.3,IDLE]];
    }
    if(k.kind==='header'){playAct(p,keys,'header');a.footAim=null}
    else{playAct(p,keys,'kick',{mir});if(!['throw','gkthrow'].includes(k.kind))a.footAim={foot:mir?1:0,tc:RT+(k.first?0:tc),w:.07}}
    return;
  }
  if(changed){
    switch(st){
      case 'tackle':playAct(p,[[.12,A.tackle],[.3,A.tackle],[.5,A.tackleRec],[.62,IDLE]],'tackle',{mir:side()});break;
      case 'slide':playAct(p,[[.14,A.slide],[.7,A.slide],[1.1,A.slideEnd]],'slide',{hold:true});break;
      case 'getup':playAct(p,[[.25,A.kneel],[.55,IDLE]],'getup');break;
      case 'fall':playAct(p,[[.22,A.stumble],[.45,A.fallDown],[1.2,A.fallDown]],'fall',{hold:true});break;
      case 'stumble':playAct(p,[[.12,A.stumble],[.4,IDLE]],'stumble',{mir:Math.random()<.5});break;
      case 'dive':{
        const dv=p.dive;if(!dv)break;
        const fr=frameOf(p.face),side=((dv.z1-dv.z0)*fr.r.z+(dv.x1-dv.x0)*fr.r.x)<0;
        if(dv.set){playAct(p,[[.08,A.gkSet],[Math.max(.12,dv.dur),A.gkCatch],[dv.dur+.25,A.gkHold]],'catch');break}
        if(dv.y<.35&&Math.abs(dv.z1-dv.z0)<.6){playAct(p,[[.18,A.gkSmother],[1.2,A.gkSmother]],'smother',{hold:true});break}
        const pose=dv.y>1.2?A.gkDiveHi:A.gkDiveLo;
        playAct(p,[[.06,A.gkSet],[Math.max(.14,dv.dur),pose],[dv.dur+.35,A.gkLie]],'dive',{mir:side,hold:true});break;}
      case 'gkhold':playAct(p,[[.1,A.gkCatch],[.35,A.gkHold]],'catch',{hold:true});break;
      case 'celebrate':{
        const kn=Math.random()<.4;
        if(kn&&p===M.lastGoal?.scorer)playAct(p,[[.4,A.celeb],[.7,A.kneeSlide],[2,A.kneeSlide],[2.6,A.celeb]],'celebrate',{hold:true});
        else playAct(p,[[.3,A.celeb],[.6,A.celeb2],[.9,A.celeb],[1.2,A.celeb2],[1.5,A.celeb]],'celebrate',{hold:true});break;}
      case 'deject':playAct(p,[[.5,A.deject],[1.6,A.deject],[2.4,A.deject2]],'deject',{hold:true});break;
      case 'move':if(a.act&&a.act.end>1e8)a.act.end=RT+.01;break;
    }
  }
  // throw-in taker holds the ball over his head
  if(M.state==='setp'&&M.setp&&M.setp.type==='throwin'&&M.setp.taker===p){if(!a.act||a.act.kind!=='hold')playAct(p,[[.2,A.holdBall]],'hold',{hold:true})}
  else if(a.act&&a.act.kind==='hold'&&!(st==='kick'))a.act.end=RT;
}
// called from the event stream
function animTouch(p,first){
  const a=p.anim;if(!a||a.act&&a.act.kind!=='touch')return;
  const fr=frameOf(p.face),b=M.ball,mir=((b.x-p.x)*fr.r.x+(b.z-p.z)*fr.r.z)<-.05;
  const sp=Math.hypot(a.vx,a.vz);
  if(sp>5.5&&!first)return; // at a sprint the stride itself pushes the ball
  playAct(p,[[.07,first?A.trap:A.touch],[first?.3:.2,IDLE]],'touch',{mir});
  a.footAim={foot:mir?1:0,tc:RT+.06,w:.05};
}
function animShoulder(p){const a=p.anim;if(a.act)return;playAct(p,[[.1,A.shoulder],[.3,IDLE]],'shoulder',{mir:Math.random()<.5})}
// world joints
function solve(p){
  const a=p.anim,Q=a.pose,J=a.J,face=p.face+Q[15];
  const fr=frameOf(face),R=fr.r,F=fr.f;
  const tw=Q[12],ln=Q[13],cr=Q[14],roll=Q[16],lift=Q[19];
  const ct=Math.cos(tw),st=Math.sin(tw),cl=Math.cos(ln),sl=Math.sin(ln),cro=Math.cos(roll),sro=Math.sin(roll);
  // local body vector -> world: twist (about up), lean (about right), roll (about forward), then facing
  const rot=(x,y,z,twk=1)=>{
    let X=x,Y=y,Z=z;
    if(twk){const c=twk===1?ct:Math.cos(tw*twk),s=twk===1?st:Math.sin(tw*twk);const x2=X*c+Z*s,z2=-X*s+Z*c;X=x2;Z=z2}
    {const y2=Y*cl-Z*sl,z2=Y*sl+Z*cl;Y=y2;Z=z2}
    {const x2=X*cro+Y*sro,y2=-X*sro+Y*cro;X=x2;Y=y2}
    return V(R.x*X+F.x*Z,Y,R.z*X+F.z*Z);
  };
  const py=Math.max(.12*S,(.95-cr+lift)*S+a.bob);
  // keep a lying body's pelvis to one side so a dive moves the hips across
  J.pel=V(p.x,py,p.z);
  const at=(v,s=S)=>vadd(J.pel,vmul(v,s));
  J.shR=at(rot(.19,.5,0));J.shL=at(rot(-.19,.5,0));
  J.wR=at(rot(.14,.1,0));J.wL=at(rot(-.14,.1,0));
  J.neck=at(rot(0,.57,0));J.head=at(rot(0,.76,0,.6));
  J.hipR=at(rot(.1,0,0,.2));J.hipL=at(rot(-.1,0,0,.2));
  // hands relative to shoulders in the torso frame
  const hand=(sh,o)=>vadd(sh,vmul(rot(Q[o],Q[o+1],Q[o+2]),S));
  const hr=hand(J.shR,0),hl=hand(J.shL,3);
  const a1=ik(J.shR,hr,.3*S,.29*S,rot(.28,-.3,-1)),a2=ik(J.shL,hl,.3*S,.29*S,rot(-.28,-.3,-1));
  J.eR=a1.m;J.hR=a1.e;J.eL=a2.m;J.hL=a2.e;
  // feet: procedural world positions blended with keyed targets (facing frame, relative to the ground under the pelvis)
  const tgt=(o)=>V(p.x+(R.x*Q[o]+F.x*Q[o+2])*S,Q[o+1]*S,p.z+(R.z*Q[o]+F.z*Q[o+2])*S);
  for(let i=0;i<2;i++){
    const f=a.feet[i],w=Q[17+i];
    let an=V(f.x,.08*S+f.lift,f.z);
    if(w>0){const t=tgt(6+i*3);an=vlerp(an,V(t.x,Math.max(.07*S,t.y),t.z),clamp(w,0,1))}
    // contact: pull the kicking foot to the ball
    const fa=a.footAim;
    if(fa&&fa.foot===i){const g=Math.exp(-(((RT-fa.tc)/fa.w)**2));if(g>.02){const bb=M.ball;const bt=V(bb.x-F.x*.12,Math.max(.07*S,bb.y),bb.z-F.z*.12);an=vlerp(an,bt,g*.85)}if(RT>fa.tc+fa.w*3)a.footAim=null}
    const hip=i?J.hipL:J.hipR,o=i?-1:1;
    const r=ik(hip,an,.45*S,.44*S,vadd(rot(o*.12,.1,1,0),V(0,0,0)));
    J[i?'kL':'kR']=r.m;J[i?'aL':'aR']=r.e;
    // toe direction: along the facing, pointed when the foot is up
    const up=clamp((r.e.y-.08*S)/(.5*S),0,1);
    J[i?'tL':'tR']=vadd(r.e,V(F.x*.15*S*(1-up*.3),-.05*S+up*-.04*S,F.z*.15*S*(1-up*.3)));
  }
  const ha=face+tw*.6+a.look;
  J.hf=V(Math.sin(ha),0,Math.cos(ha));J.hr=V(Math.cos(ha),0,-Math.sin(ha));
  J.ff=F;J.fr=R;J.roll=roll;J.ln=ln;
}
