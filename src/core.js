// ================= CORE: match simulation (no DOM; also runs in Node for tests) =================
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[(Math.random()*a.length)|0];
const gauss=()=>{let u=0,v=0;while(!u)u=Math.random();while(!v)v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(6.283185*v)};
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a)),hyp=Math.hypot,sgn=v=>v<0?-1:1;
const easeOut=t=>1-(1-t)**3,easeIO=t=>t<.5?4*t*t*t:1-((-2*t+2)**3)/2;

// pitch, metres. x along the pitch (goals at x=+-HL), z across (z>0 = far touchline), y up
// Rush pitch: 63.7 x 46.6 m, boxes scaled down, full-size goals. THIRD = the dotted offside lines
const HL=31.85,HW=23.3,GW=3.66,GH=2.44,BOXD=12,BOXW=13.5,SIXD=4,SIXW=6.8,PENX=9,CR=6,BR=.11,GRAV=9.81,THIRD=HL/3,WALLD=6;
const DT=1/240;
// ball rolling: dv/dt = -(RC0 + RC1 v)
// rolling resistance and bounce change with the match conditions (setConditions)
let RC0=1.0,RC1=.12,RCC=RC0/RC1,BOUNCE=.5,TOUCH_ADJ=0;

// ================= CONFIG: drop real squads in here later =================
// ratings 1..99
const CONFIG={
  // the five who start for each club, by name, in slot order (GK, defender, midfielder, left, right)
  rush:{fcb:['Joan García','Koundé','Pedri','Raphinha','Lamine Yamal'],rma:['Courtois','Konaté','Bellingham','Vinícius','Mbappé']},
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
// Rush: a keeper and four outfielders. Coordinates are team-relative: rx -1 = own goal line, +1 = opponent's;
// rz + = the team's left. d = defending shape, a = attacking shape, line: 0 GK, 1 defence, 2 midfield, 3 attack
const SLOTS=[
  {pos:'GK', d:[-.97,0],   a:[-.93,0],  line:0},
  {pos:'DEF',d:[-.68,-.06],a:[-.3,-.05],line:1},
  {pos:'MID',d:[-.46,.12], a:[.05,.1],  line:2},
  {pos:'LW', d:[-.28,.42], a:[.42,.56], line:3},
  {pos:'RW', d:[-.28,-.42],a:[.42,-.56],line:3}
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
  kick:null,ver:0,drag:0,spin:0,inNet:false,dead:false,height:0}}

function mkPlayer(team,slot,c){
  const r=k=>clamp((c[k]??60)/100,.05,.99);
  return {team,slot,cfg:c,name:c.n,num:c.num,isGK:slot===0,
    r:{pac:r('pac'),dri:r('dri'),pas:r('pas'),sho:r('sho'),def:r('def'),sta:r('sta'),gk:r('gk')},
    x:0,z:0,vx:0,vz:0,spd:0,dir:0,face:0,stam:1,
    mx:0,mz:0,sprint:false,jockey:false,shield:false,
    state:'move',stT:0,stDur:0,kick:null,tk:null,dive:null,charge:null,queued:null,
    touchT:0,touchCD:0,kickCD:0,stumbleCD:0,yellow:0,off:false,sinT:0,human:false,cutT:-9,
    ai:{tx:0,tz:0,run:null,role:'',next:0,hold:0,decT:0,reactT:0},anim:{}};
}

function setupMatch(t0,t1,opts){
  M.T=0;M.events.length=0;M.half=1;M.clock=0;M.halfLen=opts.halfLen||300;M.diff=opts.diff??1;
  M.humanTeam=opts.human??-1;M.demo=!!opts.demo;M.ball=newBall();M.setp=null;M.so=null;M.pensOnDraw=!!opts.pens;M.extra=false;M.golden=false;M.forfeit=null;M.buzzer=false;M.fullLen=M.halfLen;
  M.teams=[t0,t1].map((cfg,i)=>({idx:i,cfg,dir:i?-1:1,score:0,human:M.humanTeam===i,ctrl:null,players:[],presser:null,cover:null,aiT:0,poss:0,lineX:0}));
  M.players=[];
  for(const tm of M.teams){
    cfgPlayers(tm.cfg).forEach((c,s)=>{const p=mkPlayer(tm,s,c);tm.players.push(p);M.players.push(p)});
  }
  M.shots=[];M.curShot=null;M.stopT=0;M.addT=0;M.added=false;M.etHalf=0;
  M.stats={saves2:[0,0],offs:[0,0],poss:[0,0],shots:[0,0],onT:[0,0],passA:[0,0],passC:[0,0],tackles:[0,0],fouls:[0,0],yellows:[0,0],blues:[0,0],corners:[0,0]};
  launchSetup();
}
function cfgPlayers(cfg){return CONFIG.rush[cfg.id].map(n=>cfg.players.find(p=>p.n===n))}
const other=tm=>M.teams[1-tm.idx];
const goalX=tm=>tm.dir*HL;           // goal this team attacks
const ownGoalX=tm=>-tm.dir*HL;
const relX=(tm,x)=>x*tm.dir/HL;       // -1 own goal .. +1 attacking goal
const active=tm=>tm.players.filter(p=>!p.off);

// ================= speeds and movement =================
function topSpeed(p){
  const st=.84+.16*p.stam,own=M.ball.owner===p||p._own;
  let v=p.sprint?7.7+2.5*p.r.pac:5+1.1*p.r.pac;
  if(own)v*=p.sprint?.9+.04*p.r.dri:.94;
  if(p.jockey)v=Math.min(v,p.sprint?5.4:4);
  if(p.shield)v=Math.min(v,2.9);
  if(p.state==='charge')v=Math.min(v,6.4);
  if(p.isGK&&!p.human)v=Math.min(v,p.sprint?7.8:5.2);
  if(vsYou(p.team))v*=DIFFS[M.diff].pace;
  return v*st;
}
// momentum model: the velocity is pulled toward what the player wants, limited by how hard he can
// push off (forward), brake and grip sideways. Curved runs, planted cuts and heavy sprints come from this.
function movePlayer(p,dt){
  let mx=p.mx,mz=p.mz;
  if(M.ball.owner===p||p._own){
    const mz2=HW-1.2-Math.abs(p.z);if(mz2<1&&sgn(mz)===sgn(p.z))mz*=clamp(mz2,0,1);
    if(Math.abs(p.z)>GW+1){const mx2=HL-1.2-Math.abs(p.x);if(mx2<1&&sgn(mx)===sgn(p.x))mx*=clamp(mx2,0,1)}
    // keep the stick's strength so he runs along the line
    const m0=hyp(p.mx,p.mz),m1=hyp(mx,mz);if(m1>.05&&m1<m0){mx*=m0/m1;mz*=m0/m1}
  }
  let mag=hyp(mx,mz);if(mag>1){mx/=mag;mz/=mag;mag=1}
  const top=topSpeed(p),agil=p.r.dri*.6+p.r.pac*.4;
  const wx=mag>.08?mx*top:0,wz=mag>.08?mz*top:0,sp=hyp(p.vx,p.vz);
  let hx,hz;if(sp>.25){hx=p.vx/sp;hz=p.vz/sp}else{const l=mag||1;hx=mag>.08?mx/l:Math.sin(p.dir);hz=mag>.08?mz/l:Math.cos(p.dir)}
  const dx=wx-p.vx,dz=wz-p.vz,al=dx*hx+dz*hz,la=dx*hz-dz*hx;
  const af=(9+5.5*p.r.pac)*(1-.55*Math.min(1,sp/Math.max(top,1))),A=(al>0?Math.max(2.6,af):16+6*agil)*dt,L=(15+10*agil)*dt;
  const k=Math.max(1,hyp(al/A,la/L));
  p.vx+=dx/k;p.vz+=dz/k;p.spd=hyp(p.vx,p.vz);
  if(p.spd>.3)p.dir=Math.atan2(p.vx,p.vz);else if(mag>.08)p.dir=Math.atan2(mx,mz);
  p.x=clamp(p.x+p.vx*dt,-HL-5,HL+5);p.z=clamp(p.z+p.vz*dt,-HW-4,HW+3);
  // stamina: drains while sprinting, slow recovery otherwise
  if(p.sprint&&p.spd>5)p.stam=Math.max(0,p.stam-dt*(.0085*(1.25-p.r.sta)));
  else p.stam=Math.min(1,p.stam+dt*(p.spd<2?.004:.0012));
}
function faceTo(p,ax,az,rate,dt){
  const d=wrapA(Math.atan2(ax,az)-p.face);
  p.face+=clamp(d*Math.min(1,15*dt),-rate*dt,rate*dt); // eases into the turn instead of stopping dead
}
// steer AI/assisted movement toward a point; sets mx/mz with arrival braking
function steer(p,tx,tz,urgency=1,stopR=.6){
  const dx=tx-p.x,dz=tz-p.z,d=hyp(dx,dz);
  if(d<stopR*.5){p.mx=p.mz=0;p.sprint=false;return d}
  const pace=p.ai.pace||1;
  // walk when close, jog when a few metres off, run only when far or urgent
  const want=clamp(d/(urgency>.9?1.6:4.5),.16,1)*Math.min(1,urgency*pace);
  p.mx=dx/d*want;p.mz=dz/d*want;
  p.sprint=urgency>.82&&d>4&&p.stam>.15;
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
    if(s>0){const ns=Math.max(0,s-(RC0+(b.owner?b.drag:0)+RC1*s)*dt);b.vx*=ns/s;b.vz*=ns/s}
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
        if(d<BR+.06&&b.y<GH+.06){const nx=dx/d,nz=dz/d,vn=b.vx*nx+b.vz*nz;if(vn<0){b.vx-=1.7*vn*nx;b.vz-=1.7*vn*nz;if(live){ev('post',{v:-vn});endShot('post')}}b.x=gx+nx*(BR+.061);b.z=pz2+nz*(BR+.061)}
      }
      if(Math.abs(b.z)<GW){const dx=b.x-gx,dy=b.y-GH,d=hyp(dx,dy);
        if(d<BR+.06){const nx=dx/d,ny=dy/d,vn=b.vx*nx+b.vy*ny;if(vn<0){b.vx-=1.7*vn*nx;b.vy-=1.7*vn*ny;if(live){ev('post',{v:-vn});endShot('post')}}b.x=gx+nx*(BR+.061);b.y=GH+ny*(BR+.061)}}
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
  b.owner=null;b.drag=0;b.lastTouch=p;b.intended=extra&&extra.to||null;M.lastTouchTeam=p.team.idx;
  b.kick={p,team:p.team,type,t:M.T,to:extra&&extra.to,target:extra&&extra.target,offside:null};
  // offside snapshot: attackers past the second-last defender when the ball is played forward
  if(['pass','through','loft','lthrough','cross','header'].includes(type))b.kick.offside=offsideSet(p);
  p.kickCD=.32;p.touchCD=.2;
  if(['pass','through','loft','lthrough','cross'].includes(type)){M.stats.passA[p.team.idx]++;b.kick.pass=true}
  if(['shot','finesse','chip','power','fkshot','pen'].includes(type)||extra&&extra.shot){
    M.stats.shots[p.team.idx]++;b.kick.shot=true;
    const onT=shotOnTarget(p.team);b.kick.onTarget=onT;if(onT)M.stats.onT[p.team.idx]++;
    logShot(p,hyp(vx,vy,vz));
  }
  ev('kick',{p,kind:type,power:hyp(vx,vy,vz)});
}
// shot log for the end screen: where it was struck from, where it crossed the line, and what became of it.
// u runs across the goal as the shooter sees it: -GW = left post, +GW = right post
function shotCross(tm){
  const s=Math.sign(goalX(tm));for(const q of predict())if(s*q.x>=HL)return {u:-q.z*tm.dir,y:Math.max(0,q.y)};
  return null;
}
function logShot(p,v){
  const c=shotCross(p.team);
  M.curShot={tm:p.team.idx,p,fx:M.ball.x*p.team.dir,fu:-M.ball.z*p.team.dir,u:c?c.u:null,y:c?c.y:0,v,res:c?'off':'short',so:!!M.so,t:M.clock+(M.extra?M.fullLen:0)};
  M.shots.push(M.curShot);
}
function endShot(res){const c=M.curShot;if(c){c.res=res;if(res==='post'){c.u=-M.ball.z*M.teams[c.tm].dir;c.y=M.ball.y}if(res!=='saved'&&res!=='post')M.curShot=null}}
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
  // Rush: offside only exists past the dotted line, a third of the way in from the goal
  const line=Math.max(xs[1]??0,THIRD);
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
  const hard=Math.max(0,vr-(intended?31:21)+TOUCH_ADJ)/14;
  const fail=hard*(1.25-p.r.dri*.55-(intended?.25:0))*(p.isGK?.5:1);
  if(Math.random()<fail){
    const a=Math.atan2(b.vx,b.vz)+rnd(-1.2,1.2),s=vr*rnd(.25,.45);
    setBallVel(Math.sin(a)*s,rnd(0,1.5),Math.cos(a)*s);b.lastTouch=p;b.owner=null;p.kickCD=.25;
    ev('touch',{p,heavy:1});takePossCredit(p);return true;
  }
  takePossCredit(p);
  b.owner=p;b.lastTouch=p;b.intended=null;b.kick=null;M.lastTouchTeam=p.team.idx;p.touchT=0;p.touchCD=0;p.recvAt=M.T;
  // first touch sets the ball up in the direction the player wants to go
  firstTouch(p);
  ev('control',{p});
  if(p.team.human&&M.humanTeam===p.team.idx)setCtrl(p.team,p);
  return true;
}
function takePossCredit(p){
  const k=M.ball.kick,cs=M.curShot;
  if(cs){if(cs.res==='off'||cs.res==='short')cs.res=p.team.idx===cs.tm||cs.res==='short'?'short':'blocked';M.curShot=null}
  if(k&&k.pass&&k.team===p.team&&k.p!==p&&!k.counted){M.stats.passC[p.team.idx]++;k.counted=true}
  if(k&&k.team!==p.team&&M.state==='play'&&p.team.human)autoSwitch(p.team,p);
}
function firstTouch(p){
  // take it in the direction he wants to go, or kill it dead when he is not asking to move
  const im=hyp(p.mx,p.mz),b=M.ball;b.drag=3;
  if(im<.25){const f=.45;touchTo(p,p.x+p.vx*.2+Math.sin(p.face)*f,p.z+p.vz*.2+Math.cos(p.face)*f,.24);p.touchT=.3;return}
  const fx=p.mx/im,fz=p.mz/im,tau=.34,g=simAhead(p,tau);
  touchTo(p,g.x+fx*.7,g.z+fz*.7,tau);
}
// send the ball so it is at (tx,tz) after tau seconds, dribbling drag included
function touchTo(p,tx,tz,tau){
  // the dribbler keeps the ball in: touches never aim over a line (except into the goal mouth)
  tz=clamp(tz,-HW+.5,HW-.5);if(Math.abs(tz)>GW+.6)tx=clamp(tx,-HL+.5,HL-.5);
  const b=M.ball,dx=tx-b.x,dz=tz-b.z,d=hyp(dx,dz);
  p.touchT=tau;p.touchCD=.09;
  if(d<.02){setBallVel(p.vx*.98,0,p.vz*.98);return}
  const Kc=(RC0+b.drag)/RC1,e=Math.exp(-RC1*tau),v0=clamp((d+Kc*tau)*RC1/(1-e)-Kc,0,17);
  setBallVel(dx/d*v0,0,dz/d*v0);b.y=BR;
}
const _sim={};
function simAhead(p,t){
  const q=Object.assign(_sim,p);q._own=true;const h=1/60;
  for(let k=0;k<t;k+=h)movePlayer(q,h);
  return q;
}
// ---- dribbling ----
// The ball is only ever moved by a foot that can reach it. Each touch pushes it to where the next
// foot will land; between touches it rolls free. Walking and jogging: a touch every step, close to
// the feet. Sprinting: a longer push every few steps, so defenders get a chance.
const FOOT=1.02;
function dribble(p,dt){
  const b=M.ball;p.touchT-=dt;
  if(p.state!=='move'&&p.state!=='charge')return;
  if(b.y>.6)return;
  const sp=p.spd,im=hyp(p.mx,p.mz),want=im>.15;
  const hx=want?p.mx/im:Math.sin(p.face),hz=want?p.mz/im:Math.cos(p.face);
  const dx=b.x-p.x,dz=b.z-p.z,d=hyp(dx,dz);
  if(d>6){b.owner=null;return}
  let nd=99,no=null;for(const o of M.players)if(o.team!==p.team&&!o.off){const q=hyp(o.x-p.x,o.z-p.z);if(q<nd){nd=q;no=o}}
  // shielding: the ball sits on the far side of the body from the nearest opponent
  if(p.shield&&no&&nd<5){
    const ux=(p.x-no.x)/nd,uz=(p.z-no.z)/nd,tx=p.x+p.vx*.2+ux*.62,tz=p.z+p.vz*.2+uz*.62;
    if(p.touchCD<=0&&d<FOOT+.2&&(p.touchT<=0||hyp(b.x-tx,b.z-tz)>.35)){b.drag=5;touchTo(p,tx,tz,.22);ev('touch',{p,soft:1})}
    return;
  }
  // standing: the sole on top of the ball
  if(!want&&sp<1){
    if(d>.62&&d<FOOT&&p.touchCD<=0){b.drag=5;touchTo(p,p.x+hx*.45,p.z+hz*.45,.22);ev('touch',{p,soft:1})}
    else if(d<=.62){const k=Math.pow(.004,dt);b.vx=lerp(p.vx,b.vx,k);b.vz=lerp(p.vz,b.vz,k)}
    return;
  }
  const bs=hyp(b.vx,b.vz),cos=bs>.4?(b.vx*hx+b.vz*hz)/bs:1;
  const cut=want?cos<.8:bs>2.2;             // the stick asks for a new direction, or to stop
  if((p.touchT>0&&!cut)||p.touchCD>0||d>(cut?1.22:FOOT))return;
  const tight=clamp((nd-1.3)/3,0,1),fast=p.sprint&&sp>5.5&&cos>.6;
  const steps=1.75+.31*Math.max(sp,2);
  const tau=want?(fast?lerp(2,3,tight)/steps:clamp(1/steps,.24,.36)):.22;
  b.drag=want?(fast?7:4):6;
  const g=simAhead(p,tau),gm=g.spd>.8;
  // slightly to one side, on the foot that will meet it
  p.foot=p.foot===1?-1:1;const off=want&&!cut?.1*p.foot:0;
  const ux=gm?Math.sin(g.dir):hx,uz=gm?Math.cos(g.dir):hz,lead=want?(fast?.74:.6)+.08*(1-p.r.dri):.45;
  touchTo(p,g.x+ux*lead+uz*off,g.z+uz*lead-ux*off,tau);
  if(cut&&sp>2.5)p.cutT=M.T;
  ev('touch',{p,soft:sp<3,cut:cut&&sp>2.5});
}
// the man on the ball gets to the ball first: if he wants to turn while it is still rolling ahead of
// him he drives onto it, reaches out a leg and drags it back with him
function chaseOwnBall(p){
  const b=M.ball;if(b.owner!==p||p.shield||b.y>.6)return;
  const im=hyp(p.mx,p.mz),dx=b.x-p.x,dz=b.z-p.z,d=hyp(dx,dz);if(d<FOOT)return;
  const bs=hyp(b.vx,b.vz)||1,turn=im<.15||(b.vx*p.mx+b.vz*p.mz)/(bs*im)<.8;
  if(!turn&&d<1.75)return;
  if(turn&&d<1.6)b.drag=16;
  const cx=dx+b.vx*.1,cz=dz+b.vz*.1,l=hyp(cx,cz)||1;p.mx=cx/l;p.mz=cz/l;
}
