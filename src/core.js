// ================= CORE: match simulation (no DOM; also runs in Node for tests) =================
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[(Math.random()*a.length)|0];
const gauss=()=>{let u=0,v=0;while(!u)u=Math.random();while(!v)v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(6.283185*v)};
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a)),hyp=Math.hypot,sgn=v=>v<0?-1:1;
const easeOut=t=>1-(1-t)**3,easeIO=t=>t<.5?4*t*t*t:1-((-2*t+2)**3)/2;

// pitch, metres. x along the pitch (goals at x=+-HL), z across (z>0 = far touchline), y up
const HL=52.5,HW=34,GW=3.66,GH=2.44,BOXD=16.5,BOXW=20.16,SIXD=5.5,SIXW=9.16,PENX=11,CR=9.15,BR=.11,GRAV=9.81;
const DT=1/240;
// ball rolling: dv/dt = -(RC0 + RC1 v)
// rolling resistance and bounce change with the match conditions (setConditions)
let RC0=1.0,RC1=.12,RCC=RC0/RC1,BOUNCE=.5,TOUCH_ADJ=0;

// ================= CONFIG: drop real squads in here later =================
// ratings 1..99. pos must follow the 4-3-3 slot order below.
const CONFIG={
  formation:'4-3-3',
  teams:[
    {id:'fcb',name:'FC BARCELONA',short:'BAR',call:'Barça',
      kit:{shirt:'#174d9c',stripe:'#a3123a',trim:'#f2c12e',shorts:'#174d9c',socks:'#a3123a',num:'#f2c12e'},
      gk:{shirt:'#f7e23b',trim:'#1b1b2b',shorts:'#1b1b2b',socks:'#f7e23b',num:'#1b1b2b'},
      players:[
        {n:'Joan García',num:1,pos:'GK',pac:50,dri:45,pas:68,sho:25,def:30,sta:70,gk:86},
        {n:'Balde',num:3,pos:'LB',pac:90,dri:80,pas:74,sho:55,def:74,sta:84},
        {n:'Cubarsí',num:5,pos:'LCB',pac:72,dri:70,pas:80,sho:40,def:84,sta:80},
        {n:'Eric García',num:24,pos:'RCB',pac:60,dri:66,pas:78,sho:50,def:80,sta:76},
        {n:'Koundé',num:23,pos:'RB',pac:82,dri:76,pas:74,sho:55,def:84,sta:84},
        {n:'Pedri',num:8,pos:'LCM',pac:74,dri:90,pas:91,sho:76,def:66,sta:86},
        {n:'Rodri',num:16,pos:'CDM',pac:60,dri:80,pas:88,sho:76,def:86,sta:84},
        {n:'De Jong',num:21,pos:'RCM',pac:76,dri:87,pas:88,sho:70,def:74,sta:84},
        {n:'Raphinha',num:11,pos:'LW',pac:88,dri:86,pas:82,sho:85,def:48,sta:86},
        {n:'Gabriel Jesus',num:9,pos:'ST',pac:80,dri:84,pas:74,sho:80,def:45,sta:80},
        {n:'Lamine Yamal',num:10,pos:'RW',pac:88,dri:93,pas:86,sho:82,def:35,sta:80}
      ]},
    {id:'rma',name:'REAL MADRID',short:'RMA',call:'Real Madrid',
      kit:{shirt:'#f4f4f0',trim:'#c9a227',shorts:'#f4f4f0',socks:'#f4f4f0',num:'#1b2558'},
      gk:{shirt:'#ff8a3d',trim:'#1b2558',shorts:'#1b2558',socks:'#ff8a3d',num:'#1b2558'},
      players:[
        {n:'Courtois',num:1,pos:'GK',pac:48,dri:40,pas:64,sho:25,def:30,sta:70,gk:89},
        {n:'Carreras',num:18,pos:'LB',pac:82,dri:76,pas:74,sho:52,def:80,sta:84},
        {n:'Huijsen',num:4,pos:'LCB',pac:70,dri:72,pas:82,sho:48,def:83,sta:78},
        {n:'Konaté',num:16,pos:'RCB',pac:82,dri:62,pas:64,sho:40,def:85,sta:80},
        {n:'Trent',num:12,pos:'RB',pac:74,dri:80,pas:90,sho:72,def:72,sta:80},
        {n:'Bellingham',num:5,pos:'LCM',pac:78,dri:87,pas:82,sho:84,def:74,sta:88},
        {n:'Tchouaméni',num:14,pos:'CDM',pac:70,dri:76,pas:80,sho:70,def:84,sta:85},
        {n:'Valverde',num:8,pos:'RCM',pac:86,dri:82,pas:84,sho:82,def:76,sta:92},
        {n:'Vinícius',num:7,pos:'LW',pac:94,dri:91,pas:80,sho:82,def:30,sta:80},
        {n:'Mbappé',num:10,pos:'ST',pac:96,dri:91,pas:80,sho:92,def:35,sta:82},
        {n:'Rodrygo',num:11,pos:'RW',pac:87,dri:86,pas:78,sho:80,def:38,sta:80}
      ]}
  ]
};
// 4-3-3 slots, in team-relative coordinates: rx -1 = own goal line, +1 = opponent's; rz -1..1 across.
// d = defending shape, a = attacking shape, line: 0 GK, 1 defence, 2 midfield, 3 attack
const SLOTS=[
  {pos:'GK', d:[-.97,0],   a:[-.95,0],   line:0},
  {pos:'LB', d:[-.66,.66], a:[-.12,.82], line:1},
  {pos:'LCB',d:[-.7,.24],  a:[-.42,.28], line:1},
  {pos:'RCB',d:[-.7,-.24], a:[-.42,-.28],line:1},
  {pos:'RB', d:[-.66,-.66],a:[-.12,-.82],line:1},
  {pos:'LCM',d:[-.36,.34], a:[.12,.4],   line:2},
  {pos:'CDM',d:[-.48,0],   a:[-.08,0],   line:2},
  {pos:'RCM',d:[-.36,-.34],a:[.12,-.4],  line:2},
  {pos:'LW', d:[-.12,.66], a:[.55,.82],  line:3},
  {pos:'ST', d:[-.05,0],   a:[.62,0],    line:3},
  {pos:'RW', d:[-.12,-.66],a:[.55,-.82], line:3}
];
// Difficulty only changes the CPU: reaction time, decision quality, passing accuracy, press intensity
// pace and reach only apply to the CPU side in a match against you; your own controls never change
const DIFFS=[
  {name:'BEGINNER',   react:.62,decide:1.0,noise:.95,passErr:3.0, press:.12,tackle:.22,keeper:.68,pace:.85,reach:.7,mark:3.2},
  {name:'AMATEUR',    react:.44,decide:.7, noise:.6, passErr:2.0, press:.32,tackle:.4, keeper:.8, pace:.91,reach:.82,mark:2.5},
  {name:'PRO',        react:.26,decide:.4, noise:.25,passErr:1.15,press:.7, tackle:.7, keeper:.95,pace:.97,reach:.95,mark:1.9},
  {name:'WORLD CLASS',react:.15,decide:.24,noise:.06,passErr:.65, press:1,  tackle:.95,keeper:1.08,pace:1,reach:1,mark:1.5}
];
const vsYou=tm=>M.humanTeam>=0&&!M.demo&&tm.idx!==M.humanTeam;
// your own players get ball assist: a bigger reach and a pull onto loose balls near them (like aim assist)
const yours=p=>M.humanTeam>=0&&!M.demo&&p.team.idx===M.humanTeam;

// ================= match state =================
const M={T:0,state:'idle',teams:[],players:[],ball:null,half:1,clock:0,halfLen:300,diff:1,humanTeam:-1,
  events:[],stats:null,setp:null,restartT:0,goalT:0,lastTouchTeam:-1,demo:false,speedUp:1};
const ev=(type,o)=>{const e=Object.assign({type,t:M.T},o||{});M.events.push(e);return e};

function newBall(){return {x:0,y:BR,z:0,vx:0,vy:0,vz:0,ax:0,az:0,curlT:0,owner:null,lastTouch:null,intended:null,
  kick:null,ver:0,spin:0,inNet:false,dead:false,height:0}}

function mkPlayer(team,slot,c){
  const r=k=>clamp((c[k]??60)/100,.05,.99);
  return {team,slot,cfg:c,name:c.n,num:c.num,isGK:slot===0,
    r:{pac:r('pac'),dri:r('dri'),pas:r('pas'),sho:r('sho'),def:r('def'),sta:r('sta'),gk:r('gk')},
    x:0,z:0,vx:0,vz:0,spd:0,dir:0,face:0,stam:1,
    mx:0,mz:0,sprint:false,jockey:false,shield:false,
    state:'move',stT:0,stDur:0,kick:null,tk:null,dive:null,charge:null,queued:null,
    touchT:0,touchCD:0,kickCD:0,stumbleCD:0,yellow:0,off:false,human:false,
    ai:{tx:0,tz:0,run:null,role:'',next:0,hold:0,decT:0,reactT:0},anim:{}};
}

function setupMatch(t0,t1,opts){
  M.T=0;M.events.length=0;M.half=1;M.clock=0;M.halfLen=opts.halfLen||300;M.diff=opts.diff??1;
  M.humanTeam=opts.human??-1;M.demo=!!opts.demo;M.ball=newBall();M.setp=null;M.so=null;M.pensOnDraw=!!opts.pens;
  M.teams=[t0,t1].map((cfg,i)=>({idx:i,cfg,dir:i?-1:1,score:0,human:M.humanTeam===i,ctrl:null,players:[],presser:null,cover:null,aiT:0,poss:0,lineX:0}));
  M.players=[];
  for(const tm of M.teams){
    cfgPlayers(tm.cfg).forEach((c,s)=>{const p=mkPlayer(tm,s,c);tm.players.push(p);M.players.push(p)});
  }
  M.stats={poss:[0,0],shots:[0,0],onT:[0,0],passA:[0,0],passC:[0,0],tackles:[0,0],fouls:[0,0],yellows:[0,0],corners:[0,0]};
  kickoffSetup(0);
}
function cfgPlayers(cfg){
  // order players by the formation slots (falls back to list order)
  const out=[],used=new Set();
  for(const s of SLOTS){const i=cfg.players.findIndex((p,j)=>!used.has(j)&&p.pos===s.pos);const j=i>=0?i:cfg.players.findIndex((p,k)=>!used.has(k));used.add(j);out.push(cfg.players[j])}
  return out;
}
const other=tm=>M.teams[1-tm.idx];
const goalX=tm=>tm.dir*HL;           // goal this team attacks
const ownGoalX=tm=>-tm.dir*HL;
const relX=(tm,x)=>x*tm.dir/HL;       // -1 own goal .. +1 attacking goal
const active=tm=>tm.players.filter(p=>!p.off);

// ================= speeds and movement =================
function topSpeed(p){
  const st=.84+.16*p.stam;
  let v=p.sprint?8.1+2.6*p.r.pac:5.5+1.3*p.r.pac;
  if(M.ball.owner===p||p._own)v*=p.sprint?.92:.96;
  if(p.jockey)v=Math.min(v,p.sprint?5.2:3.8);
  if(p.shield)v=Math.min(v,3.2);
  if(p.isGK&&!p.human)v=Math.min(v,p.sprint?7.8:5.6);
  if(vsYou(p.team))v*=DIFFS[M.diff].pace;
  return v*st;
}
// heading turns at a rate limited by lateral grip: sprinting players need room, slow players pivot
function movePlayer(p,dt){
  let mx=p.mx,mz=p.mz;
  if(M.ball.owner===p||p._own){
    const mz2=HW-1.2-Math.abs(p.z);if(mz2<1&&sgn(mz)===sgn(p.z))mz*=clamp(mz2,0,1);
    if(Math.abs(p.z)>GW+1){const mx2=HL-1.2-Math.abs(p.x);if(mx2<1&&sgn(mx)===sgn(p.x))mx*=clamp(mx2,0,1)}
    // keep the stick's strength so he runs along the line
    const m0=hyp(p.mx,p.mz),m1=hyp(mx,mz);if(m1>.05&&m1<m0){mx*=m0/m1;mz*=m0/m1}
  }
  let mag=Math.min(1,hyp(mx,mz));
  const top=topSpeed(p),want=mag*top;
  const agil=.55+.45*(p.r.dri*.6+p.r.pac*.4);
  if(mag>.08){
    const da=Math.atan2(mx,mz);
    if(p.spd<.7)p.dir=da;
    else{
      const diff=wrapA(da-p.dir);let wmax=Math.min(15,(11+6*agil)/Math.max(.6,p.spd))*dt;
      if(Math.abs(diff)>2&&p.spd>2.6)wmax*=.2; // plant first, then turn
      if(Math.abs(diff)<=wmax)p.dir=da;else p.dir+=sgn(diff)*wmax;
      // plant: big change of direction at speed means braking first
      if(Math.abs(diff)>.9){const dec=(10+4*agil)*dt;p.spd=Math.max(0,p.spd-dec*(Math.abs(diff)>2?1:.6))}
    }
  }
  const acc=(6+4.2*p.r.pac)*(p.spd<3.5?1.35:1),dec=12+4*agil;
  if(want>p.spd)p.spd=Math.min(want,p.spd+acc*dt);else p.spd=Math.max(want,p.spd-dec*dt);
  p.vx=Math.sin(p.dir)*p.spd;p.vz=Math.cos(p.dir)*p.spd;
  p.x=clamp(p.x+p.vx*dt,-HL-5,HL+5);p.z=clamp(p.z+p.vz*dt,-HW-4,HW+3);
  // stamina: drains while sprinting, slow recovery otherwise
  if(p.sprint&&p.spd>5)p.stam=Math.max(0,p.stam-dt*(.0085*(1.25-p.r.sta)));
  else p.stam=Math.min(1,p.stam+dt*(p.spd<2?.004:.0012));
}
function faceTo(p,ax,az,rate,dt){
  const want=Math.atan2(ax,az),d=wrapA(want-p.face);
  p.face+=clamp(d,-rate*dt,rate*dt);
}
// steer AI/assisted movement toward a point; sets mx/mz with arrival braking
function steer(p,tx,tz,urgency=1,stopR=.6){
  const dx=tx-p.x,dz=tz-p.z,d=hyp(dx,dz);
  if(d<stopR*.5){p.mx=p.mz=0;p.sprint=false;return d}
  const pace=p.ai.pace||1;
  // walk when close, jog when a few metres off, run only when far or urgent
  const want=clamp(d/(urgency>.9?3:7),.16,1)*Math.min(1,urgency*pace);
  p.mx=dx/d*want;p.mz=dz/d*want;
  p.sprint=urgency>.82&&d>6&&p.stam>.15;
  return d;
}

// ================= ball physics =================
function stepBall(b,dt,live){
  if(b.dead)return;
  const air=b.y>BR+.002||b.vy>.05;
  if(air){
    b.vy-=GRAV*dt;
    if(b.curlT>0){b.vx+=b.ax*dt;b.vz+=b.az*dt;b.curlT-=dt}
    const s=hyp(b.vx,b.vy,b.vz),k=.0055*s; // light air drag
    b.vx-=b.vx*k*dt;b.vy-=b.vy*k*dt;b.vz-=b.vz*k*dt;
  }else{
    const s=hyp(b.vx,b.vz);
    if(s>0){const ns=Math.max(0,s-(RC0+RC1*s)*dt);b.vx*=ns/s;b.vz*=ns/s}
    if(b.curlT>0){b.vx+=b.ax*dt*.4;b.vz+=b.az*dt*.4;b.curlT-=dt}
  }
  const px=b.x,pz=b.z;
  b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
  if(b.y<BR){
    b.y=BR;
    if(b.vy<-1.2){b.vy=-b.vy*BOUNCE;b.vx*=.86;b.vz*=.86;if(live)ev('bounce',{v:-b.vy})}
    else b.vy=0;
  }
  // goal frame and nets
  for(const gx of [-HL,HL]){
    const s=sgn(gx);
    // posts and bar (circle-ish collisions)
    if(Math.abs(b.x-gx)<.4){
      for(const pz2 of [-GW,GW]){
        const dx=b.x-gx,dz=b.z-pz2,d=hyp(dx,dz);
        if(d<BR+.06&&b.y<GH+.06){const nx=dx/d,nz=dz/d,vn=b.vx*nx+b.vz*nz;if(vn<0){b.vx-=1.7*vn*nx;b.vz-=1.7*vn*nz;if(live)ev('post',{v:-vn})}b.x=gx+nx*(BR+.061);b.z=pz2+nz*(BR+.061)}
      }
      if(Math.abs(b.z)<GW){const dx=b.x-gx,dy=b.y-GH,d=hyp(dx,dy);
        if(d<BR+.06){const nx=dx/d,ny=dy/d,vn=b.vx*nx+b.vy*ny;if(vn<0){b.vx-=1.7*vn*nx;b.vy-=1.7*vn*ny;if(live)ev('post',{v:-vn})}b.x=gx+nx*(BR+.061);b.y=GH+ny*(BR+.061)}}
    }
    // inside the net: soak up the ball
    if(s*b.x>HL&&Math.abs(b.z)<GW+.05&&b.y<GH){
      b.inNet=true;
      if(s*b.x>HL+1.9){b.x=s*(HL+1.9);b.vx*=-.15;b.vz*=.5;if(live)ev('net',{v:hyp(b.vx,b.vz)})}
      if(Math.abs(b.z)>GW-.02){b.z=sgn(b.z)*(GW-.02);b.vz*=-.2}
      if(b.y>GH-.12&&b.vy>0){b.vy*=-.2;b.y=GH-.12}
      b.vx*=Math.pow(.25,dt);b.vz*=Math.pow(.25,dt);
    }
    // side netting from outside
    if(s*b.x>HL&&s*px<=HL&&!(Math.abs(b.z)<GW&&b.y<GH)&&Math.abs(b.z)<GW+.15&&b.y<GH+.15)void 0;
  }
  void pz;
}
// predicted ball path (cached per ball velocity change)
let predCache={ver:-1,pts:null};
function predict(){
  const b=M.ball;
  if(predCache.ver===b.ver&&predCache.pts&&M.T-predCache.t0<.05)return predCache.pts;
  const s={...b},pts=[];const h=1/60;
  for(let i=0;i<=210;i++){pts.push({t:i*h,x:s.x,y:s.y,z:s.z,vx:s.vx,vz:s.vz});for(let k=0;k<4;k++)stepBall(s,h/4,false)}
  predCache={ver:b.ver,pts,t0:M.T};return pts;
}
const ballAt=t=>{const p=predict();return p[clamp(Math.round(t*60),0,p.length-1)]};
function setBallVel(vx,vy,vz){const b=M.ball;b.vx=vx;b.vy=vy;b.vz=vz;b.ver++;b.curlT=0;b.ax=b.az=0}
// ground ball: initial speed needed to cover distance s and still be moving at va
function rollSpeed(s,va){
  let lo=va,hi=60;
  for(let i=0;i<40;i++){const v0=(lo+hi)/2,d=(v0-va)/RC1-RCC*Math.log((v0+RCC)/(va+RCC))/RC1;if(d<s)lo=v0;else hi=v0}
  return (lo+hi)/2;
}
function rollTime(v0,va){return Math.log((v0+RCC)/(Math.max(0,va)+RCC))/RC1}
// distance a ground ball travels in time t
function rollDist(v0,t){const e=Math.exp(-RC1*t);const tStop=rollTime(v0,0);if(t>=tStop)t=tStop;return (v0+RCC)*(1-Math.exp(-RC1*t))/RC1-RCC*t+0*e}

// ================= touches, kicks and possession =================
function kickBall(p,vx,vy,vz,type,extra){
  const b=M.ball;
  setBallVel(vx,vy,vz);
  b.owner=null;b.lastTouch=p;b.intended=extra&&extra.to||null;M.lastTouchTeam=p.team.idx;
  b.kick={p,team:p.team,type,t:M.T,to:extra&&extra.to,target:extra&&extra.target,offside:null};
  // offside snapshot: attackers past the second-last defender when the ball is played forward
  if(['pass','through','loft','lthrough','cross','header'].includes(type))b.kick.offside=offsideSet(p);
  p.kickCD=.32;p.touchCD=.2;
  if(['pass','through','loft','lthrough','cross'].includes(type)){M.stats.passA[p.team.idx]++;b.kick.pass=true}
  if(['shot','finesse','chip','power','fkshot','pen'].includes(type)){
    M.stats.shots[p.team.idx]++;b.kick.shot=true;
    const onT=shotOnTarget(p.team);b.kick.onTarget=onT;if(onT)M.stats.onT[p.team.idx]++;
  }
  ev('kick',{p,kind:type,power:hyp(vx,vy,vz)});
}
function shotOnTarget(tm){
  // predicted crossing of the goal line between the posts and under the bar
  const gx=goalX(tm),pts=predict();
  for(const q of pts){if(Math.sign(gx)*q.x>=HL){return Math.abs(q.z)<GW-.05&&q.y<GH-.05}}
  return false;
}
function offsideSet(p){
  const tm=p.team,op=other(tm),d=tm.dir;
  // second-last defender (the GK usually counts as one)
  const xs=active(op).map(o=>o.x*d).sort((a,b)=>b-a);
  const line=Math.max(xs[1]??0,0);
  const bx=M.ball.x*d,set=new Set();
  for(const q of active(tm))if(q!==p&&q.x*d>line+.3&&q.x*d>bx+.3&&q.x*d>0)set.add(q);
  return set;
}
// control quality on receiving
function receive(p,first){
  const b=M.ball,vr=hyp(b.vx-p.vx,b.vz-p.vz);
  const kicked=b.kick,intended=b.intended===p;
  // offside check: first touch by a player who was offside when it was played
  if(kicked&&kicked.offside&&kicked.offside.has(p)&&kicked.team===p.team&&M.state==='play'){callOffside(p);return true}
  if(p.queued&&(p.queued.until>M.T)){const q=p.queued;p.queued=null;doAction(p,q,true);return true}
  // heavy touch only on hard balls; a soft pass is always clean
  const hard=Math.max(0,vr-(intended?23:17)-TOUCH_ADJ)/14;
  const fail=hard*(1.25-p.r.dri*.55-(intended?.25:0))*(p.isGK?.5:1);
  if(Math.random()<fail){
    const a=Math.atan2(b.vx,b.vz)+rnd(-1.2,1.2),s=vr*rnd(.25,.45);
    setBallVel(Math.sin(a)*s,rnd(0,1.5),Math.cos(a)*s);b.lastTouch=p;b.owner=null;p.kickCD=.25;
    ev('touch',{p,heavy:1});takePossCredit(p);return true;
  }
  takePossCredit(p);
  b.owner=p;b.lastTouch=p;b.intended=null;b.kick=null;M.lastTouchTeam=p.team.idx;p.touchT=0;p.touchCD=0;
  // first touch sets the ball up in the direction the player wants to go
  firstTouch(p);
  ev('control',{p});
  if(p.team.human&&M.humanTeam===p.team.idx)setCtrl(p.team,p);
  return true;
}
function takePossCredit(p){
  const k=M.ball.kick;
  if(k&&k.pass&&k.team===p.team&&k.p!==p&&!k.counted){M.stats.passC[p.team.idx]++;k.counted=true}
  if(k&&k.team!==p.team&&M.state==='play'&&p.team.human)autoSwitch(p.team,p);
}
function firstTouch(p){
  const b=M.ball;
  let fx=p.mx,fz=p.mz;if(hyp(fx,fz)<.2){fx=Math.sin(p.face);fz=Math.cos(p.face)}
  const l=hyp(fx,fz)||1;fx/=l;fz/=l;
  const sp=Math.max(p.spd,1.2),tau=.32,lead=.55+sp*.06;
  const tx=p.x+fx*(sp*tau+lead),tz=p.z+fz*(sp*tau+lead);
  touchTo(p,tx,tz,tau);
}
function touchTo(p,tx,tz,tau){
  // the dribbler keeps the ball in: touches never aim over a line (except into the goal mouth)
  tz=clamp(tz,-HW+.6,HW-.6);if(Math.abs(tz)>GW+.6)tx=clamp(tx,-HL+.6,HL-.6);
  const b=M.ball,dx=tx-b.x,dz=tz-b.z,d=hyp(dx,dz);
  if(d<.02){setBallVel(p.vx*.98,0,p.vz*.98);return}
  // speed so a rolling ball covers d in tau
  const e=Math.exp(-RC1*tau),v0=clamp((d+RCC*tau)*RC1/(1-e)-RCC,0,20);
  setBallVel(dx/d*v0,0,dz/d*v0);b.y=BR;
  p.touchT=tau;p.touchCD=.07;
}
const _sim={};
function simAhead(p,t){
  const q=Object.assign(_sim,p);q._own=true;const h=1/60;
  const bo=M.ball.owner;
  for(let k=0;k<t;k+=h){q.vx=0;movePlayer(q,h)}
  void bo;return q;
}
// touch-based dribbling. The ball is pushed ahead each touch; it is NOT glued to the foot.
// Rule: the dribbler can always re-touch a ball that is drifting off his line, so turning or
// stopping never loses it. Only another player touching it ends the dribble.
function dribble(p,dt){
  const b=M.ball;
  p.touchT-=dt;
  if(p.state!=='move'&&p.state!=='charge')return;
  if(b.y>.6)return;
  const sp=p.spd,moving=sp>.5||hyp(p.mx,p.mz)>.15;
  let fx=Math.sin(p.dir),fz=Math.cos(p.dir);
  if(!moving){fx=Math.sin(p.face);fz=Math.cos(p.face)}
  // where the player is heading (stick direction for the human, steering for the AI)
  const im=hyp(p.mx,p.mz);
  const hx=im>.15?p.mx/im:fx,hz=im>.15?p.mz/im:fz;
  let nd=99;for(const o of M.players)if(o.team!==p.team&&!o.off)nd=Math.min(nd,hyp(o.x-p.x,o.z-p.z));
  const tight=clamp((nd-1.2)/3,0,1); // 0 = opponent on top of him, 1 = free
  const close=(1.12-.28*p.r.dri)*lerp(.55,1,tight);
  const lead=moving?(.38+sp*(p.sprint?.11:.045))*close+.06:.34;
  const tau=moving?clamp((p.sprint?.38:.28)-.004*sp,.18,.4)*(1.1-.2*p.r.dri)*lerp(.7,1,tight):.35;
  // ideal ball spot right now, and after tau
  const ix=p.x+fx*lead,iz=p.z+fz*lead;
  const dx=b.x-p.x,dz=b.z-p.z,d=hyp(dx,dz),err=hyp(b.x-ix,b.z-iz);
  const ahead=(dx*fx+dz*fz)/(d||1);
  const reach=Math.max(ahead>.3?2.3:1.9,lead+.9);
  const turning=(hx*fx+hz*fz)<.75||(b.vx*hx+b.vz*hz)<hyp(b.vx,b.vz)*.6;
  const need=p.touchT<=0||err>.45||(turning&&err>.25);
  if(need&&p.touchCD<=0&&d<reach){
    // simulate where the player will actually be after tau (turning limits and braking included)
    const g=simAhead(p,tau);
    const gx=Math.sin(g.dir),gz=Math.cos(g.dir),gm=g.spd>.6;
    const l2=gm?(.38+g.spd*(p.sprint?.11:.045))*close+.06:.32;
    const ux=gm?gx:(im>.15?hx:fx),uz=gm?gz:(im>.15?hz:fz);
    touchTo(p,g.x+ux*l2,g.z+uz*l2,tau);
    ev('touch',{p,soft:sp<3});
    p.anim.touchT=M.T;
  }
  // a dribbler standing still keeps the ball under his foot
  if(!moving&&d<.7&&hyp(b.vx,b.vz)<1.2){b.vx*=Math.pow(.02,dt);b.vz*=Math.pow(.02,dt)}
  if(d>7)b.owner=null;
}
