// ================= CORE 2: actions, tackles, keepers, ball interactions =================
const WINDUP={pass:.11,through:.12,loft:.17,lthrough:.17,cross:.18,shot:.17,finesse:.2,chip:.16,power:.42,clear:.15,fkshot:.22,pen:.24,throw:.32,gkthrow:.3,gkkick:.3,header:.0};
const isShot=k=>['shot','finesse','chip','power','fkshot','pen'].includes(k);

function canAct(p){return !p.off&&(p.state==='move'||p.state==='charge')}
// press = start charging (backswing pose shows at once); release = strike
function beginCharge(p,kind){
  if(!canAct(p))return;
  p.charge={kind,t0:M.T,mods:{}};p.state='charge';p.stT=0;
}
// a tap is already a firm ball; holding adds power quickly
function chargePower(p){return p.charge?clamp(.28+(M.T-p.charge.t0)/.8,0,1):0}
function releaseCharge(p,aim){
  if(!p.charge)return;
  const c=p.charge,power=chargePower(p);p.charge=null;if(p.state==='charge')p.state='move';
  doAction(p,{kind:c.kind,power,aim,mods:c.mods},false);
}
// queue a first-time action if the ball is on its way to this player
function ballComingTo(p){
  const b=M.ball;if(b.owner)return false;
  if(b.intended===p)return true;
  const pts=predict();
  for(let i=0;i<pts.length;i+=3){const q=pts[i];if(q.t>1.3)break;if(hyp(q.x-p.x,q.z-p.z)<1.6+q.t*3&&q.y<2.4)return true}
  return false;
}
function doAction(p,a,firstTime){
  const b=M.ball;
  if(b.owner===p||firstTime||(!b.owner&&!b.held&&hyp(b.x-p.x,b.z-p.z)<(yours(p)?1.9:1.4)&&b.y<2.2)){
    startKick(p,a,firstTime);
  }else if(!b.owner&&ballComingTo(p)){
    p.queued=Object.assign({},a,{until:M.T+1.4});
  }
}
function startKick(p,a,firstTime){
  const kind=a.kind;
  p.kick=Object.assign({},a,{tC:firstTime?0:(WINDUP[kind]??.15),done:false,first:firstTime});
  if(kind==='power')p.kick.tC=WINDUP.power;
  p.state='kick';p.stT=0;p.stDur=p.kick.tC+(isShot(kind)||kind==='clear'?.32:.2);p.charge=null;
  if(firstTime){p.kick.done=true;executeKick(p,p.kick)}
}
function aimDir(p,a){
  let ax=a.aim?a.aim.x:0,az=a.aim?a.aim.z:0;
  if(hyp(ax,az)<.2){ax=Math.sin(p.face);az=Math.cos(p.face);return {x:ax,z:az,neutral:true}}
  const l=hyp(ax,az);return {x:ax/l,z:az/l,neutral:false};
}
const inCrossZone=(p)=>relX(p.team,p.x)>.5&&Math.abs(p.z)>BOXW-2;
const inBox=(tm,x,z)=>Math.abs(z)<BOXW&&x*tm.dir<-(HL-BOXD);   // tm's own box
// pick the best teammate around the stick direction
function pickReceiver(p,dir,kind){
  const tm=p.team,op=other(tm);let best=null,bs=-1e9,near0=0;
  const cone=kind==='through'?.62:kind==='loft'?.55:.5,wide=dir.neutral?1.9:1;
  for(const q of active(tm)){
    if(q===p)continue;
    const dx=q.x-p.x,dz=q.z-p.z,d=hyp(dx,dz);if(d<2.5||d>(kind==='ground'?42:65))continue;
    if(q.isGK&&(relX(tm,p.x)>-.3||kind==='loft'||!p.human&&M.T<(tm.noBack||0)))continue;
    const ang=Math.acos(clamp((dx*dir.x+dz*dir.z)/d,-1,1));
    if(ang>cone*wide*1.7)continue;
    if(q.ai.onetwo>M.T)near0=1;else near0=0;
    let s=near0*.9-ang*(dir.neutral?1.2:3.8)-Math.abs(d-(kind==='loft'?28:15))*.025;
    if(kind==='through'){s+=relX(tm,q.x)*1.5+Math.max(0,(q.vx*tm.dir))*.12}
    // openness of the receiver and the lane
    let near=99;for(const o of active(op))near=Math.min(near,hyp(o.x-q.x,o.z-q.z));
    s+=Math.min(near,8)*.09;
    if(kind==='ground')s-=laneRisk(p.x,p.z,q.x,q.z,op,14)*1.4;
    if(s>bs){bs=s;best=q}
  }
  return best;
}
// how exposed a ground pass lane is: opponents who can reach the line before the ball
function laneRisk(x0,z0,x1,z1,op,speed){
  const dx=x1-x0,dz=z1-z0,L=hyp(dx,dz)||1;let risk=0;
  for(const o of active(op)){
    const t=clamp(((o.x-x0)*dx+(o.z-z0)*dz)/(L*L),0,1),cx=x0+dx*t,cz=z0+dz*t;
    const dd=hyp(o.x-cx,o.z-cz),tb=t*L/speed,to=Math.max(0,dd-.7)/6.5+.18;
    if(to<tb+.05)risk=Math.max(risk,clamp(1-(to-tb)/.4,0,1)*(t<.98?1:.5));
  }
  return risk;
}
// one-two: the passer keeps running into space and asks for the ball back
function startOneTwo(p){
  const tm=p.team,sp=p.spd>2?{x:p.vx/p.spd,z:p.vz/p.spd}:{x:tm.dir,z:0};
  let rx=sp.x*.5+tm.dir,rz=sp.z*.6;const l=hyp(rx,rz)||1;
  p.ai.run={x:clamp(p.x+rx/l*15,-HL+4,HL-4),z:clamp(p.z+rz/l*15,-HW+3,HW-3),until:M.T+2.6};p.ai.onetwo=M.T+2.6;
  ev('onetwo',{p});
}
function errAngle(p,base){
  // human players are never handicapped by difficulty; CPU passing accuracy is
  const cpu=!p.team.human||M.demo;
  return gauss()*base*(cpu?DIFFS[M.diff].passErr:1);
}
function executeKick(p,k){
  const b=M.ball,tm=p.team,d=hyp(b.x-p.x,b.z-p.z);
  const reachOK=d<(yours(p)?1.95:1.55)&&b.y<(k.kind==='header'?2.8:1.35);
  if(!reachOK&&!['gkthrow','gkkick'].includes(k.kind)){k.miss=true;ev('whiff',{p});return}
  const dir=aimDir(p,k);let pw=k.power??.5;
  if(k.oneTwo&&(k.kind==='pass'||k.kind==='through'))startOneTwo(p);
  const sx=b.x,sz=b.z;
  const lead=(q,t)=>({x:clamp(q.x+q.vx*t*.9,-HL+1,HL-1),z:clamp(q.z+q.vz*t*.9,-HW+1,HW-1)});
  switch(k.kind){
    case 'pass':{
      const q=k.to||pickReceiver(p,dir,'ground');
      let tx,tz,v0=0,va=17+11*pw;
      if(q){
        // meet his run: solve where he will be when the ball gets there
        tx=q.x;tz=q.z;
        for(let i=0;i<4;i++){const L=hyp(tx-sx,tz-sz),v=clamp(va-(L<9?(9-L)*.9:0),11,30);v0=Math.min(rollSpeed(L,v),40);({x:tx,z:tz}=lead(q,rollTime(v0,v)))}
      }else{const L=12+18*pw;tx=sx+dir.x*L;tz=sz+dir.z*L;v0=rollSpeed(L,va*.7)}
      const e=errAngle(p,.018+(1-p.r.pas)*.05+(pw>.9?.04:0)),a=Math.atan2(tx-sx,tz-sz)+e;
      kickBall(p,Math.sin(a)*v0,0,Math.cos(a)*v0,'pass',{to:q,target:{x:tx,z:tz}});
      if(q)q.ai.recvT=M.T;
      break;}
    case 'through':case 'lthrough':{
      const q=k.to||pickReceiver(p,dir,'through');
      let tx,tz,v0=26;const va=13+8*pw,loft=k.kind==='lthrough';
      if(q){
        // into the space in front of the runner: the ball and his sprint arrive together
        let rx=q.vx,rz=q.vz;const rs=hyp(rx,rz);
        const gx=goalX(tm)-q.x,gz=-q.z*.4,gl=hyp(gx,gz)||1,sg=rs<2?0:.6;
        rx=(rs?rx/rs:0)*sg+gx/gl*(1-sg);rz=(rs?rz/rs:0)*sg+gz/gl*(1-sg);
        if(!dir.neutral){rx+=dir.x*.35;rz+=dir.z*.35}
        const l=hyp(rx,rz)||1;rx/=l;rz/=l;
        const vr=sprintTop(q);let t=.6;tx=q.x;tz=q.z;
        for(let i=0;i<6;i++){
          // a ball rolling along his path can lead him; one cutting across it has to meet him exactly
          const bl=hyp(tx-sx,tz-sz)||1,lead2=(.5+2.4*pw)*clamp(((tx-sx)*rx+(tz-sz)*rz)/bl,-.1,1)**2;
          const run=Math.max(1.5,vr*t-(vr-Math.max(0,q.vx*rx+q.vz*rz))*Math.min(t,.7)*.6)*.97+lead2;
          tx=clamp(q.x+rx*run,-HL+2,HL-2);tz=clamp(q.z+rz*run,-HW+1.5,HW-1.5);
          const L=hyp(tx-sx,tz-sz);v0=Math.min(rollSpeed(L,va),38);t=loft?.62+L*.02:rollTime(v0,va);
        }
        q.ai.run={x:tx,z:tz,until:M.T+2.5,through:true};q.ai.recvT=M.T;
      }else{const L=14+16*pw;tx=clamp(sx+dir.x*L,-HL+1.5,HL-1.5);tz=clamp(sz+dir.z*L,-HW+1.5,HW-1.5);v0=rollSpeed(hyp(tx-sx,tz-sz),10)}
      const L=hyp(tx-sx,tz-sz),e=errAngle(p,.022+(1-p.r.pas)*.055),a=Math.atan2(tx-sx,tz-sz)+e;
      if(!loft)kickBall(p,Math.sin(a)*v0,0,Math.cos(a)*v0,'through',{to:q,target:{x:tx,z:tz}});
      else{const T=.62+L*.02,vh=L/T,vy=GRAV*T/2;kickBall(p,Math.sin(a)*vh,vy,Math.cos(a)*vh,'lthrough',{to:q,target:{x:tx,z:tz}})}
      break;}
    case 'loft':case 'cross':{
      let q=null,tx,tz,ty=BR,cross=k.kind==='cross'||(k.kind==='loft'&&inCrossZone(p));
      if(cross){
        // into the box: best attacker arriving, otherwise near/far post area
        const gx=goalX(tm);let bs=-1e9;
        for(const r of active(tm)){if(r===p||r.isGK)continue;const inb=Math.abs(r.z)<BOXW&&r.x*tm.dir>HL-BOXD-4;if(!inb)continue;
          const s=-hyp(r.x-(gx-tm.dir*8),r.z*.6)*.2+Math.random()*.4+(dir.neutral?0:-Math.abs(Math.atan2(r.x-p.x,r.z-p.z)-Math.atan2(dir.x,dir.z))*.5);
          if(s>bs){bs=s;q=r}}
        if(q){tx=q.x+q.vx*.6+tm.dir*.8;tz=q.z+q.vz*.6;ty=1.55}
        else{tx=gx-tm.dir*rnd(4,7);tz=-sgn(p.z)*rnd(0,4);ty=1.2}
        if(q)q.ai.run={x:tx,z:tz,until:M.T+2.5};
      }else{
        q=k.to||pickReceiver(p,dir,'loft');
        if(q){const d0=hyp(q.x-sx,q.z-sz);({x:tx,z:tz}=lead(q,1+d0*.03));ty=.5}
        else{const L=16+20*pw;tx=sx+dir.x*L;tz=sz+dir.z*L}
      }
      tx=clamp(tx,-HL+.5,HL-.5);tz=clamp(tz,-HW+.5,HW-.5);
      const L=hyp(tx-sx,tz-sz),T=(cross?.8:.62)+L*(cross?.018:.02)+pw*.12;
      const e=errAngle(p,.03+(1-p.r.pas)*.06),a=Math.atan2(tx-sx,tz-sz)+e;
      const vh=L/T*(1+gauss()*.03),vy=(ty-b.y+.5*GRAV*T*T)/T;
      kickBall(p,Math.sin(a)*vh,vy,Math.cos(a)*vh,cross?'cross':'loft',{to:q,target:{x:tx,z:tz}});
      if(cross)M.lastCross=M.T;
      break;}
    case 'shot':case 'finesse':case 'chip':case 'power':case 'fkshot':case 'pen':
      shoot(p,k);break;
    case 'clear':{
      const ax=tm.dir,az=sgn(p.z||rnd(-1,1))*.6,l=hyp(ax,az);
      const T=1.4+pw*.5,L=22+12*pw,vh=L/T,vy=GRAV*T/2;
      kickBall(p,ax/l*vh,vy,az/l*vh,'clear');break;}
    case 'header':{
      // aimed header: at goal (B) or a pass (A); otherwise a clearance / knock-down
      const kd=k.hkind||'clear';
      if(kd==='shot'){
        const gx=goalX(tm),tz=clamp((dir.neutral?-sgn(p.z):sgn(dir.z))*rnd(1.2,3)+gauss()*1.2*(1.3-p.r.sho),-GW-1,GW+1);
        const L=hyp(gx-sx,tz-sz),v=13+6*pw,T=L/v,vy=(rnd(.3,1.6)-b.y+.5*GRAV*T*T)/T;
        kickBall(p,(gx-sx)/L*v,vy,(tz-sz)/L*v,'shot');
      }else if(kd==='pass'){
        const q=pickReceiver(p,dir,'loft');const tx=q?q.x:sx+dir.x*10,tz=q?q.z:sz+dir.z*10;
        const L=hyp(tx-sx,tz-sz),T=.5+L*.03,vy=(1-b.y+.5*GRAV*T*T)/T;
        kickBall(p,(tx-sx)/T,vy,(tz-sz)/T,'header',{to:q});
      }else{
        const away=sgn(tm.dir),a=Math.atan2(away,sgn(p.z)*.5+gauss()*.4);
        kickBall(p,Math.sin(a)*12,5,Math.cos(a)*12,'header');
      }
      break;}
  }
}
// shots: aim across the goal with the stick; power sets pace and height; timed finishing tightens or loosens the error
function shoot(p,k){
  const b=M.ball,tm=p.team,gx=goalX(tm),sx=b.x,sz=b.z;
  const dir=aimDir(p,k),pw=k.power??.6,kind=k.kind;M.shotT=M.T;
  // aim point across the goal mouth
  let az;
  if(k.aimZ!=null)az=k.aimZ;
  else{
    const toGoal=Math.atan2(gx-sx,-sz),stickA=Math.atan2(dir.x,dir.z);
    const rel=dir.neutral?0:clamp(wrapA(stickA-toGoal),-1.2,1.2);
    // default: far post; stick steers across the goal
    az=dir.neutral?-sgn(sz||1)*(GW*.55):clamp(-sz*.15+Math.sin(rel)*GW*1.4*sgn(tm.dir),-GW+.35,GW-.35);
  }
  const dist=hyp(gx-sx,az-sz);
  let ty=k.aimY!=null?k.aimY:.35+pw*1.25;
  // pressure from nearby defenders and a bad body angle add error
  let press=0;for(const o of active(other(tm)))if(!o.isGK)press+=Math.max(0,2.2-hyp(o.x-p.x,o.z-p.z));
  const bodyOff=Math.abs(wrapA(p.face-Math.atan2(gx-sx,-sz)));
  let sig=(.046+(1-p.r.sho)*.12)*(1+press*.35)*(1+Math.max(0,bodyOff-1.2)*.6)*(1+dist*.012);
  if(kind==='power')sig*=1.35;if(kind==='finesse')sig*=.82;if(kind==='pen')sig*=.7;
  if(pw>.9)ty+=(pw-.9)*rnd(4,14);
  if(k.timed==='green')sig*=.4;else if(k.timed==='red')sig*=1.9;
  const cpu=!tm.human||M.demo;if(cpu)sig*=DIFFS[M.diff].passErr*.85;
  az+=gauss()*sig*dist;ty=clamp(ty+gauss()*sig*dist*.6,.15,4);
  let v=(21+15*pw)*(.84+.24*p.r.sho);
  if(kind==='finesse')v*=.76;if(kind==='power')v=Math.min(42,v*1.22);if(kind==='pen')v=20+12*pw;
  if(kind==='chip'){
    // lob the keeper: dips under the bar
    const T=.85+dist*.03,vh=dist/T,vy=(Math.min(ty,2)+.3-b.y+.5*GRAV*T*T)/T;
    kickBall(p,(gx-sx)/dist*vh,vy,(az-sz)/dist*vh,'chip');return;
  }
  if(kind==='finesse'||kind==='fkshot'){
    // aim outside the post and curl it back in
    const T=dist/v,side=sgn(az-sz||1),bend=kind==='fkshot'?2.6:1.6;
    const aimz=az+side*bend,L2=hyp(gx-sx,aimz-sz);
    const vy=(ty-b.y+.5*GRAV*T*T)/T;
    kickBall(p,(gx-sx)/L2*v,vy,(aimz-sz)/L2*v,kind);
    const bb=M.ball;bb.curlT=T;const ax=-side*2*bend/(T*T);bb.az=ax;bb.ax=0;bb.ver++;
    M.stats.onT[tm.idx]-=bb.kick.onTarget?1:0;bb.kick.onTarget=shotOnTarget(tm);M.stats.onT[tm.idx]+=bb.kick.onTarget?1:0;
    if(M.curShot){const c=shotCross(tm);M.curShot.u=c?c.u:null;M.curShot.y=c?c.y:0;M.curShot.res=c?'off':'short'}
    return;
  }
  const T=dist/v,vy=(ty-b.y+.5*GRAV*T*T)/T;
  kickBall(p,(gx-sx)/dist*v,vy,(az-sz)/dist*v,kind);
}

// ================= defending =================
// Standing tackle: a lunge that puts a foot where the ball is about to be. If the foot gets there he
// wins it; if the dribbler has moved it or has his body in the way, he does not. No dice.
function standTackle(p){
  if(!canAct(p))return;
  const b=M.ball,c=b.owner,mine=yours(p),t=.13;
  let tx=b.x+b.vx*t,tz=b.z+b.vz*t;
  // CPU defenders misjudge it more on the easy levels
  if(vsYou(p.team)){const e=.42*(1-D(p.team).tackle)+.08;tx+=gauss()*e;tz+=gauss()*e}
  let dx=tx-p.x,dz=tz-p.z,d=hyp(dx,dz),fx=Math.sin(p.face),fz=Math.cos(p.face);
  const max=mine?2.35:2.2;
  if(d<max&&d>.15){fx=dx/d;fz=dz/d}else d=Math.min(d,1.6);
  p.state='tackle';p.stT=0;p.stDur=.46;p.face=Math.atan2(fx,fz);
  p.tk={done:false,fx,fz,v:clamp((Math.min(d,max)-.7)/.15,1.2,mine?9.5:9),c};
  if(c&&c.team!==p.team&&(!c.human||M.demo))evade(c,p);
  ev('tackle_start',{p});
}
// a good dribbler sees the leg coming and moves the ball; how often depends on the man and the difficulty
function evade(c,p){
  const see=clamp((c.r.dri-.55)*1.5*(1.1-D(c.team).react),.03,.6);
  if(Math.random()>see||!c.ai.cd)return;
  const a=Math.atan2(c.x-p.x,c.z-p.z),g=Math.atan2(goalX(c.team)-c.x,-c.z*.6),s=wrapA(g-a)>=0?1:-1;
  c.ai.cd={a:a+s*rnd(1.2,1.9)+(0),free:4};c.ai.dirT=.35;c.ai.decT=Math.max(c.ai.decT,.3);c.touchCD=0;c.touchT=0;
}
function slideTackle(p,dir){
  if(!canAct(p))return;
  let fx=Math.sin(p.face),fz=Math.cos(p.face);
  if(dir&&hyp(dir.x,dir.z)>.3){const l=hyp(dir.x,dir.z);fx=dir.x/l;fz=dir.z/l}
  // slide assist: lock onto the ball when it is close and roughly where you aimed
  if(yours(p)){const b=M.ball,tx=b.x+b.vx*.3-p.x,tz=b.z+b.vz*.3-p.z,d=hyp(tx,tz);
    if(d<5.5&&d>.2&&b.y<.8&&(tx*fx+tz*fz)/d>Math.cos(1)){fx=tx/d;fz=tz/d}}
  p.state='slide';p.stT=0;p.stDur=.95;p.tk={done:false,fx,fz,v:clamp(p.spd+1.5,7,9.5)};
  p.face=Math.atan2(fx,fz);p.dir=p.face;
  ev('slide',{p});
}
function tackleStep(p,dt){
  const tk=p.tk,b=M.ball;
  if(p.state==='tackle'){
    const lu=p.stT<.17?tk.v:Math.max(0,tk.v*.45*(1-(p.stT-.17)/.2));
    p.vx=tk.fx*lu;p.vz=tk.fz*lu;p.x+=p.vx*dt;p.z+=p.vz*dt;p.spd=lu;p.dir=p.face;
    if(!tk.done&&p.stT>.05&&p.stT<.3){
      const r=lerp(.45,.85,Math.min(1,p.stT/.12)),fx=p.x+tk.fx*r,fz=p.z+tk.fz*r,db=hyp(b.x-fx,b.z-fz),c=b.owner;
      const reach=yours(p)?.46:.36*(vsYou(p.team)?D(p.team).reach:1);
      // is his body between me and the ball?
      let block=false;
      if(c&&c.team!==p.team){const ax=b.x-p.x,az=b.z-p.z,l2=ax*ax+az*az||1,u=((c.x-p.x)*ax+(c.z-p.z)*az)/l2;
        block=u>0&&u<1&&hyp(p.x+ax*u-c.x,p.z+az*u-c.z)<(c.shield?.42:.24)}
      if(db<reach&&b.y<.7&&!block){
        tk.done=true;
        if(c&&c.team!==p.team)winTackle(p,c);else if(!c)winLoose(p);
      }else if(c&&c.team!==p.team&&hyp(c.x-fx,c.z-fz)<.3&&p.stT>.1){
        // got the man, not the ball
        tk.done=true;
        const behind=(Math.sin(c.face)*(p.x-c.x)+Math.cos(c.face)*(p.z-c.z))<-.35;
        if(behind&&tk.v>5){stumble(c,.5,true);foul(p,c,false)}else ev('tackle_fail',{p});
      }
    }
    if(!tk.done&&p.stT>=.3){tk.done=true;ev('tackle_fail',{p})}
  }else{ // slide
    const v=tk.v*Math.max(0,1-p.stT/.75);
    p.vx=tk.fx*v;p.vz=tk.fz*v;p.spd=v;
    p.x=clamp(p.x+p.vx*dt,-HL-4,HL+4);p.z=clamp(p.z+p.vz*dt,-HW-3,HW+3);
    if(!tk.done&&p.stT>.05&&p.stT<.7){
      const fx=p.x+tk.fx*.85,fz=p.z+tk.fz*.85,db=hyp(b.x-fx,b.z-fz),c=b.owner;
      if(db<(yours(p)?.78:.62)&&b.y<.6){
        tk.done=true;
        // knock it away in the slide direction
        const s=rnd(4,7),a=Math.atan2(tk.fx,tk.fz)+rnd(-.4,.4);
        setBallVel(Math.sin(a)*s,rnd(0,1),Math.cos(a)*s);b.owner=null;b.lastTouch=p;M.lastTouchTeam=p.team.idx;
        if(c&&c.team!==p.team){M.stats.tackles[p.team.idx]++;stumble(c,.5);ev('tackle_win',{p,slide:1})}
        else ev('touch',{p});
      }else{
        for(const o of active(other(p.team))){
          if(o.state==='fall'||o.isGK&&o.state==='gkhold')continue;
          if(hyp(o.x-fx,o.z-fz)<.42&&!tk.done){
            tk.done=true;
            const behind=(Math.sin(o.face)*(p.x-o.x)+Math.cos(o.face)*(p.z-o.z))<-.2;
            const hasBall=M.ball.owner===o||hyp(M.ball.x-o.x,M.ball.z-o.z)<2;
            stumble(o,.9,true);
            if(hasBall)foul(p,o,behind||Math.random()<.4);
          }
        }
      }
    }
  }
}
function winTackle(p,c){
  const b=M.ball,tk=p.tk;M.stats.tackles[p.team.idx]++;
  // a ball away from the dribbler's feet, or a much better defender, is won clean; otherwise it breaks loose
  const open=hyp(b.x-c.x,b.z-c.z),clean=open*.9+p.r.def-c.r.dri*.75>.72;
  b.owner=null;b.drag=0;
  if(clean){stumble(c,.38);p.state='move';p.tk=null;p.spd*=.6;p.vx*=.6;p.vz*=.6;receive(p)}
  else{const a=Math.atan2(tk.fx,tk.fz)+rnd(-.5,.5),s=rnd(3,5.5);setBallVel(Math.sin(a)*s,0,Math.cos(a)*s);b.lastTouch=p;b.kick=null;b.intended=null;M.lastTouchTeam=p.team.idx;c.touchCD=.3;p.touchCD=.12;stumble(c,.22)}
  if(p.state==='tackle')p.stDur=Math.min(p.stDur,p.stT+.1);
  ev('tackle_win',{p,clean});
  if(p.team.human)autoSwitch(p.team,p);
}
function winLoose(p){const b=M.ball;b.owner=null;receive(p)}
function stumble(p,t,fall){
  if(p.isGK&&p.state==='gkhold')return;
  p.state=fall?'fall':'stumble';p.stT=0;p.stDur=fall?.95:t;p.charge=null;p.kick=null;p.queued=null;
  if(M.ball.owner===p)M.ball.owner=null;
}

// ================= keepers =================
const GKF=.75; // overall keeper level (1 = as before): about 10-16% fewer shots saved, measured in test/gkrate.mjs
function gkInBox(p){return inBox(p.team,p.x,p.z)&&Math.abs(p.x)<HL+.5}
function gkCatch(p){
  const b=M.ball;
  b.owner=null;b.held=p;b.lastTouch=p;b.kick=null;b.intended=null;M.lastTouchTeam=p.team.idx;
  setBallVel(0,0,0);
  if(M.curShot&&M.curShot.tm!==p.team.idx)endShot('saved');M.curShot=null;
  p.state='gkhold';p.stT=0;p.stDur=0;p.dive=null;p.gkWait=rnd(1.2,2.4);
  ev('catch',{p});
  if(p.team.human)setCtrl(p.team,p);
}
function gkParry(p,strong){
  const b=M.ball,s=hyp(b.vx,b.vy,b.vz);
  const out=-sgn(p.team.dir)*-1;void out;
  // push it wide and away from goal
  const sideZ=sgn(b.z||rnd(-1,1)),awayX=p.team.dir;
  const k=strong?.45:.3;
  // strong shots are often turned behind for a corner
  if(Math.random()<(strong?.6:.35))setBallVel(-awayX*s*rnd(.2,.35),rnd(2,4.5),(Math.abs(b.z)<GW-.6?sideZ*(GW+1.2-Math.abs(b.z))/.22:sideZ*s*.4));
  else setBallVel(awayX*s*rnd(.15,.35),rnd(1,4),sideZ*s*k+rnd(-2,2));
  b.lastTouch=p;b.owner=null;M.lastTouchTeam=p.team.idx;p.kickCD=.5;
  ev('parry',{p});
}
// keeper reaction to a ball heading for goal
function gkThink(p,dt){
  const b=M.ball,tm=p.team,gx=ownGoalX(tm),s=sgn(gx);
  if(p.state==='dive'){
    const dv=p.dive;
    const u=Math.min(1,p.stT/dv.dur);
    p.x=lerp(dv.x0,dv.x1,easeOut(u));p.z=lerp(dv.z0,dv.z1,easeOut(u));
    if(Math.abs(p.x)>HL-.15)p.x=sgn(p.x)*(HL-.15);
    if(!dv.done&&!b.owner&&!b.held){
      // hands reach: a capsule from the body toward the dive side
      const hx=p.x,hz=p.z,hy=lerp(1.1,dv.y,easeOut(u));
      const dz=b.z-hz,dy=b.y-hy,dx=b.x-hx;
      if(Math.abs(dx)<.55&&Math.abs(dz)<.9*GKF&&Math.abs(dy)<.9*GKF){
        dv.done=true;
        const sp=hyp(b.vx,b.vy,b.vz);
        const catchOK=sp<(20*p.r.gk+3)*GKF&&Math.abs(dz)<.6*GKF&&Math.random()<.85;
        M.stats.saves=(M.stats.saves||0)+1;M.stats.saves2[tm.idx]++;ev('save',{p});endShot('saved');
        if(catchOK){gkCatch(p);return true}else gkParry(p,sp>24);
      }
    }
    if(p.stT>=p.stDur){p.state='fall';p.stT=0;p.stDur=.7}
    return true;
  }
  return false;
}
function gkReact(p){
  // called each step for both keepers when the ball is moving toward their goal
  const b=M.ball,tm=p.team,gx=ownGoalX(tm),s=sgn(gx);
  if(b.owner||b.held||p.state!=='move'||!b.kick)return;
  if(b.kick.team===tm)return;
  if(s*b.vx<3)return;
  // where and when does it reach the keeper's plane
  const pts=predict();let hit=null;
  for(const q of pts){if(s*q.x>=s*p.x-.1){hit=q;break}if(q.t>2)break}
  if(!hit)return;
  const lineHit=pts.find(q=>s*q.x>=HL)||hit;
  const onTarget=Math.abs(lineHit.z)<GW+.4&&lineHit.y<GH+.3;
  const nearKeeper=hyp(hit.z-p.z,hit.y-1)<1.3;
  if(!onTarget&&!nearKeeper)return;
  const cpu=!tm.human||M.demo;
  const react=(.2-p.r.gk*.08)/GKF*(cpu?DIFFS[M.diff].react/.22*.6+.4:1);
  if(!p.ai.shotSeen||p.ai.shotSeen.ver!==b.ver){p.ai.shotSeen={ver:b.ver,t:M.T};return}
  if(M.T-p.ai.shotSeen.t<react)return;
  const tLeft=hit.t-(M.T-p.ai.shotSeen.t)*0;
  const dz=hit.z-p.z,dy=hit.y;
  const reachTime=Math.max(.12,tLeft-.04);
  const skill=GKF*(cpu?DIFFS[M.diff].keeper:1)*(.75+.5*p.r.gk);
  if(Math.abs(dz)<.7&&dy<1.9){
    // straight at him: step into line, catch at body height
    p.state='dive';p.stT=0;p.stDur=Math.max(.2,reachTime);
    p.dive={x0:p.x,z0:p.z,x1:p.x,z1:hit.z,y:clamp(dy,.4,2),dur:Math.max(.15,reachTime),side:sgn(dz),low:dy<.6,done:false,set:true};
    return;
  }
  const maxReach=(.85+2.3*skill*Math.min(1,reachTime/.75))*(dy>1.8?.85:1)*(dy<.5?.92:1);
  const side=sgn(dz),reach=Math.min(Math.abs(dz),maxReach);
  p.state='dive';p.stT=0;p.stDur=Math.max(.35,reachTime+.25);
  p.dive={x0:p.x,z0:p.z,x1:p.x-s*.2,z1:p.z+side*Math.max(0,reach-.55),y:clamp(dy,.25,2.3),dur:Math.max(.18,reachTime),side,low:dy<.7,done:false};
  ev('dive',{p});
}
// keeper position: on the line between ball and goal centre, coming off his line as the ball nears
function gkPosition(p){
  const b=M.ball,tm=p.team,gx=ownGoalX(tm),s=sgn(gx);
  const bx=b.held?b.x:b.x,bz=b.z;
  const dist=hyp(bx-gx,bz);
  const out=clamp(.8+(26-dist)*.11,.8,dist<14?3.6:2.4);
  const ang=Math.atan2(bz,-(bx-gx)*s);
  let tx=gx-s*Math.cos(ang)*out,tz=Math.sin(ang)*out*1.1;
  tz=clamp(tz,-GW+.4,GW-.4);
  return {x:tx,z:tz};
}
