// ================= CORE 3: control, AI, rules, match flow =================
const sprintTop=p=>(8.1+2.6*p.r.pac)*(.84+.16*p.stam)*(vsYou(p.team)?DIFFS[M.diff].pace:1);
// earliest point on the ball path this player can reach
function intercept(p,react=0,maxH=2.0){
  const pts=predict(),v=sprintTop(p);
  for(let i=0;i<pts.length;i+=2){
    const q=pts[i];if(q.y>maxH)continue;
    const d=Math.max(0,hyp(q.x-p.x,q.z-p.z)-.45),t=react+d/v+Math.min(.3,d*.05);
    if(t<=q.t)return {t:q.t,x:q.x,z:q.z};
  }
  const L=pts[pts.length-1];return {t:L.t+hyp(L.x-p.x,L.z-p.z)/v,x:L.x,z:L.z};
}
function setCtrl(tm,p){
  if(!tm.human||!p||p.off)return;
  if(tm.ctrl&&tm.ctrl!==p){tm.ctrl.human=false;if(tm.ctrl.charge&&tm.ctrl.state==='charge'){tm.ctrl.charge=null;tm.ctrl.state='move'}}
  tm.ctrl=p;p.human=true;p.mx=p.mz=0;tm.switchT=M.T;ev('switch',{p});
}
// when the man you control does not have the ball, control follows the play:
// to the receiver of your pass, and otherwise to whichever teammate is nearest the ball
function autoFollow(tm){
  const b=M.ball,c=tm.ctrl;if(!c||b.owner===c||b.held===c)return;
  if(b.owner&&b.owner.team===tm){setCtrl(tm,b.owner);return}
  if(b.held)return;
  if(!b.owner&&b.intended&&b.intended.team===tm&&b.intended!==c&&b.kick&&b.kick.team===tm){setCtrl(tm,b.intended);return}
  if(['kick','charge','tackle','slide','dive'].includes(c.state)||c.queued)return;
  if(M.T-(tm.switchT||0)<.7||M.T-(tm.manualT||-9)<1.5)return;
  const car=b.owner;let best=null,bd=1e9;
  const dOf=q=>car?hyp(q.x-car.x,q.z-car.z):intercept(q,0).t*7;
  for(const q of active(tm)){if(q.isGK)continue;const d=dOf(q);if(d<bd){bd=d;best=q}}
  if(best&&best!==c&&(c.isGK||dOf(c)-bd>3))setCtrl(tm,best);
}
function autoSwitch(tm,p){if(tm.human)setCtrl(tm,p)}
// LB: best defender = quickest to get goal-side of the ball
function bestDefender(tm,exclude){
  const b=M.ball;let best=null,bs=1e9;
  for(const q of active(tm)){
    if(q===exclude||q.isGK)continue;
    const it=intercept(q,0);
    const goalSide=(q.x-b.x)*-tm.dir>0?0:.6;
    const s=it.t+goalSide+hyp(q.x-b.x,q.z-b.z)*.015;
    if(s<bs){bs=s;best=q}
  }
  return best;
}

// ================= human input =================
// inp: {sx,sz (stick, world axes), held:{A,B,X,Y,LB,RB,LT,RT}, down:{}, up:{}}
const INP={sx:0,sz:0,held:{},down:{},up:{},tap:null};
function humanControl(p,dt){
  const tm=p.team,b=M.ball,h=INP.held,dn=INP.down,up=INP.up;
  const stick={x:INP.sx,z:INP.sz},sm=hyp(stick.x,stick.z);
  const attacking=b.owner?b.owner.team===tm:(b.held?b.held.team===tm:M.lastTouchTeam===tm.idx&&(!b.kick||b.kick.team===tm));
  const hasBall=b.owner===p;
  p.sprint=!!h.RT&&sm>.2&&p.stam>.02;p.jockey=false;p.shield=false;
  // the keeper hands control back once the ball has gone
  if(p.isGK&&p.state==='move'&&b.held!==p&&M.state==='play'&&!(b.owner===p)&&hyp(b.x-p.x,b.z-p.z)>4){const q=bestDefender(tm,p);if(q){setCtrl(tm,q);return}}
  // keeper holding the ball
  if(p.state==='gkhold'){
    p.mx=p.mz=0;
    if(up.A||up.X||up.Y){const kind=up.X?'gkkick':'gkthrow';gkDistribute(p,kind,stick,chargePowerRaw(p))}
    if(dn.A||dn.X||dn.Y)p.gkCharge=M.T;
    return;
  }
  // timed finishing: second B press while the shot is being struck
  if(p.state==='kick'&&p.kick&&isShot(p.kick.kind)&&dn.B&&!p.kick.timed){
    const d=p.stT-p.kick.tC;
    p.kick.timed=Math.abs(d)<=.055?'green':Math.abs(d)<=.12?'amber':'red';
    ev('timed',{p,grade:p.kick.timed});
  }
  if(p.state==='kick'&&p.kick&&!p.kick.done&&sm>.2)p.kick.aim={x:stick.x,z:stick.z};
  if(!canAct(p)){p.mx=p.mz=0;return}
  p.mx=stick.x;p.mz=stick.z;
  // ball assist: near a loose ball, bend the stick onto it (like aim assist), or step to it if you are not steering
  if(!b.owner&&!b.held&&b.y<1.6&&b.intended!==p){const it=intercept(p,0),dx=it.x-p.x,dz=it.z-p.z,d=hyp(dx,dz);
    if(d<4.5&&d>.25){const w=clamp(1-d/4.5,.25,.85);
      if(sm>.2){const dot=(stick.x*dx+stick.z*dz)/(sm*d);if(dot>.35){const nx=lerp(stick.x/sm,dx/d,w),nz=lerp(stick.z/sm,dz/d,w),nl=hyp(nx,nz)||1;p.mx=nx/nl*sm;p.mz=nz/nl*sm}}
      else if(d<2.2){p.mx=dx/d*.7;p.mz=dz/d*.7}}}
  // a pass is on its way to him and you are not steering: he moves onto the ball by himself
  if(sm<.2&&!b.owner&&!b.held&&b.intended===p){const it=intercept(p,0);const d=steer(p,it.x,it.z,1,.25);if(d<.8){p.mx*=.4;p.mz*=.4}p.sprint=false}
  // aerial ball: headers
  const air=!b.owner&&!b.held&&b.y>1.2;
  if(attacking||hasBall||(!b.owner&&!b.held)){
    if(hasBall&&h.LT){p.shield=true}
    // charge starts
    if(dn.A&&!p.charge)beginOrQueue(p,air?'header':'pass',{hkind:'pass'});
    if(dn.B&&!p.charge){
      const kind=h.LB&&h.RB?'power':h.RB?'finesse':h.LB?'chip':'shot';
      beginOrQueue(p,air?'header':kind,{hkind:'shot'});
    }
    if(dn.X&&!p.charge&&(hasBall||!attacking||ballComingTo(p))&&(hasBall||M.lastTouchTeam===tm.idx||ballComingTo(p)))beginOrQueue(p,inCrossZone(p)?'cross':'loft',{});
    if(dn.Y&&!p.charge&&(hasBall||ballComingTo(p)))beginOrQueue(p,h.LB?'lthrough':'through',{});
    if(dn.LB&&!h.B&&!h.Y&&!h.A&&hasBall)callRun(p);
    if(p.charge){
      if(p.charge.kind==='header'){
        // headers fire as soon as the ball arrives
      }
      const btn={pass:'A',shot:'B',finesse:'B',chip:'B',power:'B',loft:'X',cross:'X',through:'Y',lthrough:'Y'}[p.charge.kind];
      if(btn&&(up[btn]||!h[btn]))releaseOrQueue(p,stick);
    }
    // defending a loose ball still allows tackles
    if(!attacking&&!hasBall)defendButtons(p,stick,h,dn);
  }else{
    defendButtons(p,stick,h,dn);
  }
}
function chargePowerRaw(p){return clamp(.3+(M.T-(p.gkCharge||M.T))/.8,0,1)}
function beginOrQueue(p,kind,extra){
  if(kind==='header'){p.queued={kind:'header',hkind:extra.hkind,power:.7,until:M.T+1.2,aim:{x:INP.sx,z:INP.sz}};p.headerWant=M.T;return}
  beginCharge(p,kind);if(p.charge)Object.assign(p.charge.mods,extra);
}
function releaseOrQueue(p,stick){
  const b=M.ball,c=p.charge;if(!c)return;
  const near=b.owner===p||(!b.owner&&!b.held&&hyp(b.x-p.x,b.z-p.z)<1.9&&b.y<1.3);
  if(near){releaseCharge(p,stick);return}
  const power=chargePower(p);p.charge=null;p.state='move';
  if(ballComingTo(p))p.queued={kind:c.kind,power,aim:{x:stick.x,z:stick.z},until:M.T+1.6};
}
function defendButtons(p,stick,h,dn){
  const tm=p.team,b=M.ball,car=b.owner;
  if(h.LT){p.jockey=true;p.sprint=!!h.RT;
    if(car){const a=Math.atan2(car.x-p.x,car.z-p.z);p.face=a}}
  if(h.A&&car&&car.team!==tm){ // contain: auto-position goal side, facing the carrier
    const gx=ownGoalX(tm),dx=gx-car.x,dz=-car.z,l=hyp(dx,dz)||1,cd=1.7;
    const tx=car.x+dx/l*cd+car.vx*.25,tz=car.z+dz/l*cd+car.vz*.25;
    const d=hyp(tx-p.x,tz-p.z);
    p.mx=clamp((tx-p.x)/1.2,-1,1);p.mz=clamp((tz-p.z)/1.2,-1,1);p.sprint=d>4;p.jockey=d<3;
    p.face=Math.atan2(car.x-p.x,car.z-p.z);
  }
  if(h.RB&&car&&car.team!==tm){const q=bestDefender(tm,p);if(q){q.ai.press2=M.T+.15}}
  if(dn.B)standTackle(p);
  if(dn.X)slideTackle(p,hyp(stick.x,stick.z)>.3?stick:null);
  if(dn.LB){const q=bestDefender(tm,p);if(q){setCtrl(tm,q);tm.manualT=M.T}}
  if(h.Y){const gk=tm.players[0];if(!gk.off)gk.ai.rush=M.T+.15}
}
function callRun(p){
  const tm=p.team;let best=null,bs=-1e9;
  for(const q of active(tm)){if(q===p||q.isGK)continue;const s=relX(tm,q.x)*2-hyp(q.x-p.x,q.z-p.z)*.02+(SLOTS[q.slot].line===3?.5:0);if(s>bs){bs=s;best=q}}
  if(best){const tx=best.x+tm.dir*14,tz=best.z*.7;best.ai.run={x:clamp(tx,-HL+6,HL-6),z:tz,until:M.T+2.6,called:true};ev('callrun',{p:best})}
}

// ================= AI =================
const cpu=tm=>!tm.human||M.demo;
const D=tm=>tm.forceD!=null?DIFFS[tm.forceD]:cpu(tm)?DIFFS[M.diff]:DIFFS[2]; // your teammates play at Pro level
function teamThink(tm){
  const b=M.ball,op=other(tm),ps=active(tm);
  const own=b.owner?b.owner.team===tm:b.held?b.held.team===tm:null;
  // phase: attack if we have it; loose ball: whoever touched last (with hysteresis)
  const attack=own!=null?own:(M.lastTouchTeam===tm.idx);
  tm.attack=attack;
  const brx=relX(tm,b.x),bz=clamp(b.z/HW,-1,1);
  // defensive line (rel x), shared by the back four so they step up together
  // the block follows the ball, but less than one to one
  let line=attack?clamp(brx*.72-.36,-.78,.28):clamp(brx*.8-.3,-.86,.02);
  // ball near our box: the back line drops to protect the six-yard area
  if(!attack&&brx<-.42)line=lerp(-.8,-.88,clamp((-.42-brx)/.3,0,1));
  tm.lineX=line;
  // opponent second-last defender (for staying onside)
  const xs=active(op).map(o=>o.x*tm.dir).sort((a,c)=>c-a);
  tm.offLine=Math.max(xs[1]??0,0);
  for(const p of ps){
    if(p.isGK)continue;
    const s=SLOTS[p.slot],base=attack?s.a:s.d,ref=attack?SLOTS[2].a[0]:SLOTS[2].d[0];
    let rx=line+(base[0]-ref)*(attack?.9:.78);
    let rz=base[1]*(attack?.86:.7)+bz*(attack?.18:.32);
    if(s.line===3&&attack)rx=Math.min(rx,tm.offLine/HL-.012);
    rx=clamp(rx,-.94,.94);
    p.ai.rtx=rx*HL*tm.dir;p.ai.rtz=clamp(rz*HW,-HW+2,HW-2);
    if(p.ai.tx==null){p.ai.tx=p.ai.rtx;p.ai.tz=p.ai.rtz}
    p.ai.box=false;
  }
  // final third: get bodies into the box so the man on the ball has someone to find
  if(attack&&brx>.12){
    const d=tm.dir,gx=goalX(tm),sb=sgn(b.z||1),car=b.owner||b.held;
    const lim=Math.max(tm.offLine-.45,d*b.x);
    const bySlot=pos=>ps.find(q=>SLOTS[q.slot].pos===pos);
    const farW=bySlot(sb<0?'LW':'RW'),nearW=bySlot(sb<0?'RW':'LW'),farCM=bySlot(sb<0?'LCM':'RCM');
    const k=clamp((brx-.12)/.3,0,1);
    const put=(q,x,z)=>{if(!q||q===car||q.off)return;
      const rx=Math.min(d*x,lim)*d;q.ai.rtx=lerp(q.ai.rtx,rx,k);q.ai.rtz=lerp(q.ai.rtz,z,k);q.ai.box=k>.4};
    put(bySlot('ST'),gx-d*11,-sb*1.5);
    put(farW,gx-d*6.5,-sb*4.5);
    put(nearW,gx-d*13,sb*(HW-9));
    put(farCM,gx-d*17.5,-sb*5);
  }
  // roles
  tm.presser=null;tm.cover=null;
  if(!attack){
    const car=b.owner||b.held;
    const cand=ps.filter(p=>!p.isGK&&!p.human).map(p=>({p,t:car?hyp(car.x-p.x,car.z-p.z)/sprintTop(p)+((p.x-b.x)*tm.dir>0?.6:0):intercept(p,0).t}));
    cand.sort((a,c)=>a.t-c.t);
    if(cand[0])tm.presser=cand[0].p;
    if(cand[1])tm.cover=cand[1].p;
    // markers: defenders pick up nearby attackers in their zone
    const marked=new Set();
    for(const p of ps){
      p.ai.mark=null;
      if(p.isGK||p===tm.presser||p===tm.cover)continue;
      let best=null,bd=1e9;
      for(const o of active(op)){if(o.isGK||marked.has(o)||o===car)continue;const d=hyp(o.x-p.ai.tx,o.z-p.ai.tz);if(d<bd&&d<(SLOTS[p.slot].line===1?11:8)){bd=d;best=o}}
      if(best){marked.add(best);p.ai.mark=best}
    }
  }
}
// each player reads the shape at his own speed and with his own small offset,
// so the team never slides across the pitch as one block
function smoothShape(dt){
  for(const p of M.players){
    const a=p.ai;if(p.off||p.isGK||a.rtx==null)continue;
    if(a.k==null){a.k=rnd(.5,1.7);a.pace=rnd(.82,1.05);a.offT=0}
    if(M.T>a.offT){const ln=SLOTS[p.slot].line;a.ox=rnd(-3,3)*(ln===1?.25:1);a.oz=rnd(-2.5,2.5);a.offT=M.T+rnd(2.5,7)}
    const u=Math.min(1,dt*(a.box?5:a.k)),of=a.box?.3:1;
    a.tx+=(a.rtx+a.ox*of-a.tx)*u;a.tz+=(clamp(a.rtz+a.oz*of,-HW+1.5,HW-1.5)-a.tz)*u;
  }
}
function aiPlayer(p,dt){
  const tm=p.team,b=M.ball,d=D(tm),car=b.owner||b.held;
  p.jockey=false;p.shield=false;p.sprint=false;
  if(p.state==='gkhold'){p.mx=p.mz=0;p.gkWait-=dt;if(p.gkWait<=0)gkAIDistribute(p);return}
  if(!canAct(p)){p.mx=p.mz=0;return}
  if(p.isGK){aiKeeper(p,dt);return}
  if(b.owner===p){aiCarrier(p,dt);return}
  // reaction delay: CPU players respond to a new ball path late
  if(p.ai.seenVer!==b.ver){if(!p.ai.verT||p.ai.pendVer!==b.ver){p.ai.pendVer=b.ver;p.ai.verT=M.T}if(M.T-p.ai.verT>=d.react*(.5+Math.random()*.2))p.ai.seenVer=b.ver}
  if(b.intended===p)p.ai.seenVer=b.ver; // the man the pass is meant for reads it at once
  const fresh=p.ai.seenVer===b.ver;
  // loose ball: closest player chases the intercept
  if(!car){
    if(b.intended===p||tm.chaser===p){
      const it=intercept(p,0);
      if(b.intended===p&&!fresh){steer(p,p.ai.lastIt?.x??p.x,p.ai.lastIt?.z??p.z,.9,.2);return}
      p.ai.lastIt=it;
      // receiver checks toward the ball rather than waiting
      const dd=steer(p,it.x,it.z,1,.25);
      if(dd<.8){p.mx*=.4;p.mz*=.4}
      faceTo(p,b.x-p.x,b.z-p.z,8,dt);
      // headers
      if(b.y>(b.intended===p?1.75:1.3)&&b.y<2.8&&hyp(b.x-p.x,b.z-p.z)<1.5&&!p.queued){
        const inOppBox=relX(tm,p.x)>.62&&Math.abs(p.z)<BOXW;
        p.queued={kind:'header',hkind:inOppBox?'shot':(tm.attack?'pass':'clear'),power:.75,until:M.T+.6};
      }
      return;
    }
  }
  if(tm.attack)aiSupport(p,dt);else aiDefend(p,dt);
}
function aiSupport(p,dt){
  const tm=p.team,b=M.ball,car=b.owner;
  let tx=p.ai.tx,tz=p.ai.tz,urg=.7;
  const s=SLOTS[p.slot];
  // called / planned runs
  // drop stale runs that would pull him backwards
  if(p.ai.run&&tm.dir*(p.ai.run.x-p.x)<-2)p.ai.run=null;
  if(p.ai.run&&p.ai.run.until>M.T){
    tx=p.ai.run.x;tz=p.ai.run.z;urg=1;
    // stay onside until the ball is played
    if(car&&!p.ai.run.through){const lim=(tm.offLine-.3)*tm.dir;if(tm.dir*tx>tm.dir*lim&&tm.dir*p.x>=tm.dir*lim-.5)tx=Math.min(tx*tm.dir,lim*tm.dir+0)*tm.dir}
    if(hyp(tx-p.x,tz-p.z)<1.2)p.ai.run=null;
  }else if(car&&car!==p){
    const dc=hyp(car.x-p.x,car.z-p.z);
    // support angles: two closest offer short options at an angle, not in a line
    if(p.ai.box)urg=.95;
    else if(tm.support&&tm.support.includes(p)){
      const k=tm.support.indexOf(p),side=k?1:-1,fwd=k?.4:-.25;
      tx=car.x+tm.dir*9*fwd*1.6+side*0;tz=clamp(car.z+side*10,-HW+2,HW-2);
      if(Math.abs(car.z)>HW-10){tz=car.z-sgn(car.z)*9;tx=car.x+tm.dir*(k?6:-6)}
      urg=.8;
    }
    // overlapping full-back on the ball side in the final third
    if((s.pos==='LB'||s.pos==='RB')&&sgn(p.ai.tz)===sgn(car.z)&&relX(tm,car.x)>.15&&dc<25){tx=car.x+tm.dir*12;tz=sgn(car.z)*(HW-4);urg=.95}
    // forwards: runs in behind on the shoulder of the last defender
    if(s.line===3&&!p.ai.run&&Math.random()<.004&&relX(tm,car.x)>-.2){
      p.ai.run={x:clamp(tm.dir*(tm.offLine+12),-HL+6,HL-6),z:clamp(p.z*.7+rnd(-6,6),-BOXW,BOXW),until:M.T+2.5};
    }
    if(s.line===3)tx=tm.dir*Math.min(tx*tm.dir,tm.offLine-.4);
  }
  // spread out from teammates
  for(const q of active(tm)){if(q===p)continue;const dx=tx-q.x,dz=tz-q.z,dd=hyp(dx,dz);if(dd<6&&dd>.01){tx+=dx/dd*(6-dd)*.5;tz+=dz/dd*(6-dd)*.5}}
  tx=clamp(tx,-HL+1,HL-1);tz=clamp(tz,-HW+1,HW-1);
  steer(p,tx,tz,urg,.8);
  if(hyp(p.mx,p.mz)<.15)faceTo(p,b.x-p.x,b.z-p.z,5,dt);
}
function aiDefend(p,dt){
  const tm=p.team,b=M.ball,d=D(tm),car=b.owner||b.held;
  const gx=ownGoalX(tm);
  const pressNow=p===tm.presser||(p.ai.press2&&p.ai.press2>M.T);
  if(car&&pressNow){
    const dc=hyp(car.x-p.x,car.z-p.z);
    // close down, then hold a goal-side contain distance, then time a tackle
    const dx=gx-car.x,dz=-car.z*.7,l=hyp(dx,dz)||1;
    const press=d.press;
    const cd=lerp(2.4,1.1,press);
    const tx=car.x+dx/l*cd+car.vx*.3,tz=car.z+dz/l*cd+car.vz*.3;
    steer(p,tx,tz,dc>8?1:.85+press*.15,.3);
    if(dc<4){p.jockey=dc<2.5&&car.spd<4;p.face=Math.atan2(car.x-p.x,car.z-p.z)}
    p.sprint=dc>3.5&&p.stam>.1;
    if(b.owner===car&&dc<1.9&&canAct(p)){
      const loose=hyp(b.x-car.x,b.z-car.z)>.55;
      const rate=(loose?4:1.5)*d.tackle*press;
      if(Math.random()<rate*dt*(cpu(tm)?1:1.1))standTackle(p);
    }
    // late slide on a runaway carrier from the side
    if(b.owner===car&&dc<3&&dc>1.6&&car.spd>6&&Math.random()<.15*dt*press){
      const bx=b.x-p.x,bz=b.z-p.z;slideTackle(p,{x:bx,z:bz});
    }
    return;
  }
  if(p===tm.cover&&car){
    // cover: between ball and goal, a few metres behind the presser
    const dx=gx-car.x,dz=-car.z,l=hyp(dx,dz)||1;
    steer(p,car.x+dx/l*7,car.z+dz/l*7*.8,.9,.6);faceTo(p,b.x-p.x,b.z-p.z,6,dt);return;
  }
  if(p.ai.mark){
    const o=p.ai.mark,dx=gx-o.x,dz=-o.z*.5,l=hyp(dx,dz)||1;
    const md=D(tm).mark||1.6;let tx=o.x+dx/l*md,tz=o.z+dz/l*md;
    // defenders keep the line, so do not chase runners beyond it unless they are dangerous
    if(SLOTS[p.slot].line===1){const lim=tm.lineX*HL*tm.dir;if((tx-lim)*tm.dir>0&&relX(other(tm),o.x)<.6)tx=lim}
    steer(p,lerp(tx,p.ai.tx,.25),lerp(tz,p.ai.tz,.25),.85,.5);faceTo(p,b.x-p.x,b.z-p.z,6,dt);return;
  }
  // track back toward the shape, urgently if behind the ball
  const behind=(p.x-b.x)*tm.dir>0;
  steer(p,p.ai.tx,p.ai.tz,behind?.95:.7,.8);
  if(hyp(p.mx,p.mz)<.15)faceTo(p,b.x-p.x,b.z-p.z,5,dt);
}
// ---- the man on the ball ----
function aiCarrier(p,dt){
  const tm=p.team,op=other(tm),d=D(tm),b=M.ball,gx=goalX(tm);
  const toGx=gx-p.x,toGz=-p.z,dist=hyp(toGx,toGz);
  // pressure
  let near=99,nearO=null;for(const o of active(op)){const dd=hyp(o.x-p.x,o.z-p.z);if(dd<near){near=dd;nearO=o}}
  p.ai.decT-=dt;
  if(p.ai.holdT==null)p.ai.holdT=0;p.ai.holdT+=dt;
  // decide
  if(p.ai.decT<=0&&p.ai.holdT>.25){
    p.ai.decT=d.decide*(.7+Math.random()*.6)*(near<3?.6:1);
    const opt=bestOption(p,near);
    if(opt&&opt.kind!=='dribble'){p.ai.holdT=0;p.ai.plan=null;doAction(p,opt.act,false);return}
    p.ai.plan=opt;
  }
  // dribble: toward goal, bending away from defenders, avoiding touchlines
  let vx=toGx/dist,vz=toGz/dist*.8;
  if(relX(tm,p.x)<.3)vz*=.3;
  for(const o of active(op)){
    const dx=p.x-o.x,dz=p.z-o.z,dd=hyp(dx,dz);
    if(dd<8&&dd>.01){const ahead=(-dx*vx-dz*vz)/dd;if(ahead>-.3){const w=(8-dd)/8*1.6;vx+=dx/dd*w*.6;vz+=dz/dd*w}}
  }
  if(Math.abs(p.z)>HW-5)vz-=sgn(p.z)*.8;
  const l=hyp(vx,vz)||1;
  const space=near>5;
  p.mx=vx/l;p.mz=vz/l;p.sprint=space&&p.stam>.2&&near<12&&relX(tm,p.x)>-.4;
  if(near<2.2&&nearO&&Math.random()<.5){p.shield=dist>25}
}
function bestOption(p,near){
  const tm=p.team,op=other(tm),d=D(tm),b=M.ball,gx=goalX(tm);
  const noise=()=>gauss()*d.noise;
  const opts=[];
  const dist=hyp(gx-p.x,p.z),ang=Math.abs(Math.atan2(p.z,(gx-p.x)*tm.dir));
  // shot
  if(dist<(p.r.sho>.8?27:22)&&ang<1.1){
    const gk=op.players[0];let block=0;
    for(const o of active(op)){if(o.isGK)continue;block+=laneRisk(p.x,p.z,gx,0,{players:[o]},25)*.5}
    const s=2.6-dist*.085-ang*.8-block+p.r.sho*.6+noise()+(near<2?.2:0);
    const aimZ=-sgn(gk.z-p.z*.1||rnd(-1,1))*GW*rnd(.55,.8);
    const kind=dist<16&&Math.abs(p.z)>4&&Math.random()<.5?'finesse':(dist>18&&Math.random()<.3?'finesse':'shot');
    opts.push({kind:'shot',s,act:{kind,power:clamp(.45+dist*.015+rnd(0,.15),.4,.9),aimZ,aim:null}});
  }
  // crosses from wide in the final third
  if(inCrossZone(p)){
    const inBoxN=active(tm).filter(q=>q!==p&&!q.isGK&&Math.abs(q.z)<BOXW&&q.x*tm.dir>HL-BOXD-3).length;
    opts.push({kind:'cross',s:.6+inBoxN*.35+noise(),act:{kind:'cross',power:.6}});
  }
  // passes
  for(const q of active(tm)){
    if(q===p)continue;
    const dx=q.x-p.x,dz=q.z-p.z,dd=hyp(dx,dz);if(dd<5||dd>45)continue;
    if(q.isGK&&relX(tm,p.x)>-.5)continue;
    let o2=99;for(const o of active(op))o2=Math.min(o2,hyp(o.x-q.x,o.z-q.z));
    const prog=(q.x-p.x)*tm.dir;
    const risk=laneRisk(p.x,p.z,q.x,q.z,op,15);
    let s=prog*.045+Math.min(o2,9)*.09-risk*4-dd*.012+noise()+(q.ai.run?.3:0)-.25;
    if(relX(tm,q.x)<-.6)s-=.5;
    const loft=dd>28||risk>.6;
    if(loft){s=prog*.04+Math.min(o2,9)*.1-1-dd*.008+noise()}
    opts.push({kind:'pass',s,act:{kind:loft?'loft':'pass',power:clamp(.3+dd*.012,.25,.85),to:q}});
    // through ball to a runner behind the line
    if(q.ai.run&&prog>4&&SLOTS[q.slot].line>=2){
      const ts=.4+prog*.03+noise()-laneRisk(p.x,p.z,q.x+tm.dir*8,q.z,op,15)*1.5;
      opts.push({kind:'through',s:ts,act:{kind:'through',power:.55,to:q}});
    }
  }
  // keep dribbling
  let ahead=99;for(const o of active(op)){const dx=(o.x-p.x)*tm.dir;if(dx>-1&&dx<12&&Math.abs(o.z-p.z)<4)ahead=Math.min(ahead,hyp(o.x-p.x,o.z-p.z))}
  opts.push({kind:'dribble',s:(ahead>8?.9:ahead>4?.25:-.4)+(near>4?.3:-.6)+noise()+p.r.dri*.3});
  // clear when in danger at the back
  if(relX(tm,p.x)<-.65&&near<2.5)opts.push({kind:'clear',s:.6+noise(),act:{kind:'clear',power:.8}});
  opts.sort((a,c)=>c.s-a.s);
  return opts[0];
}
// ---- keepers ----
function aiKeeper(p,dt){
  const tm=p.team,b=M.ball;
  if(p.human)return;
  const pos=gkPosition(p);let tx=pos.x,tz=pos.z,urg=.8;
  const car=b.owner,inBoxBall=inBox(tm,b.x,b.z);
  // rush out: called by the user, or a loose ball in the box he reaches first, or a one-on-one
  const rush=(p.ai.rush&&p.ai.rush>M.T)||(car&&car.team!==tm&&inBoxBall&&hyp(car.x-ownGoalX(tm),car.z)<14);
  if(!car&&!b.held&&inBoxBall&&b.y<2.2){
    const it=intercept(p,.05),opp=active(other(tm)).map(o=>intercept(o,.1).t);
    if(it.t<Math.min(...opp)-.1&&inBox(tm,it.x,it.z)){tx=it.x;tz=it.z;urg=1}
  }else if(rush&&car){tx=car.x+(ownGoalX(tm)-car.x)*.08;tz=car.z;urg=1}
  steer(p,tx,tz,urg,.2);p.sprint=urg>=1;
  faceTo(p,b.x-p.x,b.z-p.z,8,dt);
  if(car&&car.team!==tm&&hyp(car.x-p.x,car.z-p.z)<1.3&&Math.random()<dt*2.5&&canAct(p)){
    // smother at the feet
    p.state='dive';p.stT=0;p.stDur=.6;p.dive={x0:p.x,z0:p.z,x1:b.x,z1:b.z,y:.25,dur:.25,side:sgn(b.z-p.z),low:true,done:false};
  }
}
function gkAIDistribute(p){
  const tm=p.team,op=other(tm);
  let best=null,bs=-1e9;
  for(const q of active(tm)){if(q===p)continue;let o2=99;for(const o of active(op))o2=Math.min(o2,hyp(o.x-q.x,o.z-q.z));const dd=hyp(q.x-p.x,q.z-p.z);const s=Math.min(o2,10)*.2-Math.abs(dd-25)*.03+(dd<35&&o2>6?1:0);if(s>bs){bs=s;best=q}}
  const dd=best?hyp(best.x-p.x,best.z-p.z):50;
  gkDistribute(p,dd<32&&bs>1?'gkthrow':'gkkick',best?{x:best.x-p.x,z:best.z-p.z}:{x:tm.dir,z:0},dd<32?.5:.85,best);
}
function gkDistribute(p,kind,aim,power,to){
  const b=M.ball,tm=p.team;
  b.held=null;b.x=p.x+tm.dir*.5;b.z=p.z;b.y=kind==='gkthrow'?1.6:.6;
  let ax=aim.x,az=aim.z;if(hyp(ax,az)<.2){ax=tm.dir;az=0}
  const l=hyp(ax,az);ax/=l;az/=l;
  if(!to){to=pickReceiver(p,{x:ax,z:az,neutral:false},kind==='gkthrow'?'ground':'loft')}
  let tx,tz;
  if(to){tx=to.x+to.vx*.6;tz=to.z+to.vz*.6}else{const L=kind==='gkthrow'?20:55;tx=p.x+ax*L;tz=p.z+az*L}
  tx=clamp(tx,-HL+2,HL-2);tz=clamp(tz,-HW+2,HW-2);
  const L=hyp(tx-b.x,tz-b.z),T=kind==='gkthrow'?.35+L*.025:1.1+L*.03;
  const vy=(1-b.y+.5*GRAV*T*T)/T;
  kickBall(p,(tx-b.x)/L*L/T,vy,(tz-b.z)/L*L/T,kind,{to});
  p.state='kick';p.kick={kind,done:true,tC:0};p.stT=0;p.stDur=.45;p.kickCD=.6;
  if(to)to.ai.recvT=M.T;
}

// ================= player state machine =================
function stepPlayer(p,dt){
  if(M.ball.held===p&&p.state!=='gkhold'&&M.state==='play'){p.state='gkhold';p.gkWait=p.gkWait>0?p.gkWait:1.2}
  p.stT+=dt;p.kickCD-=dt;p.touchCD-=dt;
  const b=M.ball;
  switch(p.state){
    case 'move':case 'charge':
      movePlayer(p,dt);
      if(p.spd>.3&&!p.jockey&&!(p.shield&&b.owner===p))faceTo(p,Math.sin(p.dir),Math.cos(p.dir),p.spd>4?7:12,dt);
      if(p.shield&&b.owner===p){const op=other(p.team);let n=null,nd=9;for(const o of active(op)){const d=hyp(o.x-p.x,o.z-p.z);if(d<nd){nd=d;n=o}}if(n)faceTo(p,p.x-n.x,p.z-n.z,8,dt)}
      if(p.charge&&p.charge.kind!=='power'&&b.owner===p){/* can move while charging */}
      break;
    case 'kick':{
      const k=p.kick;p.spd=Math.max(0,p.spd-14*dt);p.vx=Math.sin(p.dir)*p.spd;p.vz=Math.cos(p.dir)*p.spd;p.x+=p.vx*dt;p.z+=p.vz*dt;
      // keep the ball in front of the kicking foot during the wind-up
      if(b.owner===p&&!k.done){const fx=Math.sin(p.face),fz=Math.cos(p.face);const tx=p.x+fx*.55,tz=p.z+fz*.55;b.vx=(tx-b.x)*8;b.vz=(tz-b.z)*8}
      // loose ball: your player steps onto it during the wind-up so the strike connects
      if(!k.done&&!b.owner&&!b.held&&yours(p)&&b.y<1.3){const dx=b.x-p.x,dz=b.z-p.z,d=hyp(dx,dz);if(d>.55&&d<2.4){const st=Math.min(d-.55,6*dt);p.x+=dx/d*st;p.z+=dz/d*st;p.face=Math.atan2(dx,dz)}}
      if(k.aim&&!k.done){const a=aimDir(p,k);if(!a.neutral&&!isShot(k.kind))faceTo(p,a.x,a.z,9,dt)}
      if(isShot(k.kind)&&!k.done&&b.owner===p){const gx=goalX(p.team);faceTo(p,gx-p.x,-p.z*.5,6,dt)}
      const humanShot=p.human&&isShot(k.kind)&&!k.timed;
      if(!k.done&&p.stT>=k.tC&&(!humanShot||p.stT>=k.tC+.055)){k.done=true;executeKick(p,k)}
      if(p.stT>=p.stDur){p.state='move';p.kick=null}
      break;}
    case 'tackle':case 'slide':
      tackleStep(p,dt);if(p.stT>=p.stDur){p.state=p.state==='slide'?'getup':'move';p.stT=0;p.stDur=.55;p.tk=null}
      break;
    case 'getup':case 'stumble':case 'fall':
      p.spd=Math.max(0,p.spd-12*dt);p.vx=Math.sin(p.dir)*p.spd;p.vz=Math.cos(p.dir)*p.spd;p.x+=p.vx*dt;p.z+=p.vz*dt;
      if(p.stT>=p.stDur){if(p.state==='fall'){p.state='getup';p.stT=0;p.stDur=.6}else p.state='move'}
      break;
    case 'dive':gkThink(p,dt);p.vx=p.vz=0;p.spd=0;break;
    case 'gkhold':p.spd=0;p.vx=p.vz=0;break;
    case 'celebrate':case 'deject':case 'set':
      movePlayer(p,dt);if(p.spd>.3)faceTo(p,Math.sin(p.dir),Math.cos(p.dir),8,dt);break;
  }
}
function separate(){
  const ps=M.players;
  for(let i=0;i<ps.length;i++){const a=ps[i];if(a.off)continue;
    for(let j=i+1;j<ps.length;j++){const c=ps[j];if(c.off)continue;
      const dx=c.x-a.x,dz=c.z-a.z,d2=dx*dx+dz*dz;
      if(d2<.5&&d2>1e-6){const d=Math.sqrt(d2),o=(.707-d)*.5,nx=dx/d,nz=dz/d;
        const fa=a.state==='dive'||a.state==='gkhold'?0:1,fc=c.state==='dive'||c.state==='gkhold'?0:1;
        a.x-=nx*o*fa;a.z-=nz*o*fa;c.x+=nx*o*fc;c.z+=nz*o*fc}}}
}
// shoulder-to-shoulder: strength decides
function shoulder(dt){
  const b=M.ball,c=b.owner;if(!c||c.state!=='move')return;
  for(const o of active(other(c.team))){
    if(o.state!=='move'||o.isGK)continue;
    const dx=o.x-c.x,dz=o.z-c.z,d=hyp(dx,dz);
    if(d>.95||c.spd<3.5||o.spd<3.5)continue;
    const side=Math.abs(dx*Math.cos(c.dir)-dz*Math.sin(c.dir))/d;
    const level=(dx*Math.sin(c.dir)+dz*Math.cos(c.dir))/d;
    if(side<.6||level<-.25)continue; // must be alongside, not chasing from behind
    o.ai.shT=(o.ai.shT||0)+dt;
    if(o.ai.shT<.6)continue;o.ai.shT=0;
    // strength from stamina and build (CONFIG may give a 'str' rating); defending skill is not strength
    const str=q=>q.r.sta*.6+((q.cfg.str??65)/100)*.4;
    const pw=clamp(.26+(str(o)-str(c))*1.5-(c.shield?.12:0),.08,.6)*(cpu(o.team)?D(o.team).tackle:1);
    ev('shoulder',{p:o,c});
    if(Math.random()<pw){stumble(c,.4);b.owner=null;receive(o);M.stats.tackles[o.team.idx]++}
    else{o.spd*=.6;o.ai.shT=-.3}
  }
}
// any loose ball near a foot gets controlled; dribble touches can be poked away
function ballContacts(){
  const b=M.ball;if(b.held||M.state!=='play'&&M.state!=='setp'||b.dead||M.so)return;
  if(M.state==='setp')return;
  const c=b.owner;
  if(c){
    // an opponent reaching a loose dribble touch first takes it
    const dc=hyp(b.x-c.x,b.z-c.z);
    // only a heavy touch (well away from his feet) can be nicked by an opponent running onto it
    if(dc>1.3&&c.state!=='kick'){
      for(const o of active(other(c.team))){
        if(!canAct(o)||o.touchCD>0||o.isGK&&o.state==='dive'||o.spd<1.5)continue;
        const fx=o.x+Math.sin(o.face)*.35,fz=o.z+Math.cos(o.face)*.35;
        if(hyp(b.x-fx,b.z-fz)<(o.human&&yours(o)?.7:.42)&&b.y<.5&&hyp(b.x-o.x,b.z-o.z)<dc-.3){b.owner=null;M.ball.kick={team:c.team,p:c};receive(o);ev('poke',{p:o});return}
      }
    }
    return;
  }
  const sp=hyp(b.vx,b.vz);let best=null,bd=1e9;
  for(const p of M.players){
    if(p.off||p.touchCD>0)continue;
    if(p.kickCD>0&&b.lastTouch===p)continue;
    if(!(p.state==='move'||p.state==='charge'||(p.state==='kick'&&p.kick&&p.kick.done)))continue;
    const d=hyp(b.x-p.x,b.z-p.z);
    // keeper hands in his own box
    if(p.isGK&&inBox(p.team,b.x,b.z)&&b.y<2.5&&d<1.0&&(b.lastTouch==null||b.lastTouch.team!==p.team||b.kick&&b.kick.type==='header')){gkCatch(p);return}
    let reach=(b.intended===p?.85:sp<4?.62:.5)*(vsYou(p.team)?DIFFS[M.diff].reach:1);
    if(yours(p))reach=Math.max(reach,p.human?1.05:.85);
    if(b.y<1.0&&d<reach&&d<bd){bd=d;best=p}
    // aerial: queued header
    if(b.y>=1.0&&b.y<2.8&&d<(yours(p)?1.2:.85)&&p.queued&&p.queued.kind==='header'&&p.queued.until>M.T){const q=p.queued;p.queued=null;startKick(p,q,true);return}
    if(b.y>=1.0&&b.y<1.55&&d<.6&&p.state==='move'){best=p;bd=d}
  }
  if(best){if(best.state==='kick'){best.state='move';best.kick=null}receive(best)}
}
// ================= rules =================
function foul(p,victim,hard){
  if(M.state!=='play')return;
  M.stats.fouls[p.team.idx]++;
  ev('foul',{p,victim});
  if(hard||Math.random()<.18){p.yellow++;M.stats.yellows[p.team.idx]++;ev('yellow',{p});if(p.yellow>=2){p.off=true;ev('red',{p});p.x=0;p.z=-HW-6}}
  const vx=victim.x,vz=victim.z,tm=victim.team;
  if(inBox(p.team,vx,vz))setPiece('penalty',tm,ownGoalX(p.team)+p.team.dir*PENX*-1*-1,0);
  else setPiece('freekick',tm,vx,vz);
}
function callOffside(p){ev('offside',{p});setPiece('freekick',other(p.team),p.x,p.z,{offside:true})}
function checkOut(){
  const b=M.ball;if(M.state!=='play')return;
  if(M.so){
    if(b.x>HL+BR*.5&&Math.abs(b.z)<GW&&b.y<GH)soResult(true);
    else if(Math.abs(b.x)>HL+.15||Math.abs(b.z)>HW+.15)soResult(false,b.lastTouch&&b.lastTouch.isGK?'saved':'wide');
    return;
  }
  for(const tm of M.teams){
    const gx=goalX(tm),s=sgn(gx);
    if(s*b.x>HL+BR*.5&&Math.abs(b.z)<GW&&b.y<GH){goal(tm);return}
  }
  if(Math.abs(b.x)>HL+.15){
    const s=sgn(b.x),defTm=M.teams.find(t=>sgn(ownGoalX(t))===s);
    if(M.lastTouchTeam===defTm.idx){M.stats.corners[1-defTm.idx]++;setPiece('corner',other(defTm),s*(HL-.4),sgn(b.z)*(HW-.4))}
    else setPiece('goalkick',defTm,s*(HL-5.5),sgn(b.z)*5);
    return;
  }
  if(Math.abs(b.z)>HW+.15){const tm=M.teams[1-M.lastTouchTeam]||M.teams[0];setPiece('throwin',tm,clamp(b.x,-HL+1,HL-1),sgn(b.z)*(HW+.3))}
}
function goal(tm){
  tm.score++;M.state='goal';M.goalT=0;M.lastGoal={team:tm.idx,scorer:M.ball.lastTouch&&M.ball.lastTouch.team===tm?M.ball.lastTouch:null,t:M.T,own:M.ball.lastTouch&&M.ball.lastTouch.team!==tm};
  ev('goal',{tm,scorer:M.lastGoal.scorer});
  for(const p of M.players){p.charge=null;p.queued=null;if(p.state==='move'||p.state==='charge'){p.state=p.team===tm?'celebrate':'deject';p.stT=0}}
}
// place players for a restart
function setPiece(type,tm,x,z,opt){
  const b=M.ball;
  M.state='setp';M.setp={type,team:tm,x,z,t:0,taker:null,opt:opt||{},aim:{x:tm.dir,z:0},ready:false};
  ev('setpiece',{kind:type,tm,opt});
  b.owner=null;b.held=null;b.kick=null;b.intended=null;setBallVel(0,0,0);b.inNet=false;
  if(type==='penalty'){x=goalX(tm)-tm.dir*PENX;z=0}
  b.x=x;b.y=type==='throwin'?1.9:BR;b.z=z;M.setp.x=x;M.setp.z=z;
  const op=other(tm);
  for(const p of M.players){p.charge=null;p.queued=null;p.kick=null;p.dive=null;p.tk=null;p.state='move';p.spd=0;p.vx=p.vz=0;p.ai.run=null;p.ai.rush=0}
  teamThink(tm);teamThink(op);
  for(const t of M.teams)for(const p of active(t)){if(!p.isGK){p.ai.tx=p.ai.rtx;p.ai.tz=p.ai.rtz;p.x=p.ai.tx+rnd(-1,1);p.z=p.ai.tz+rnd(-1,1)}}
  for(const t of M.teams){const g=t.players[0];if(!g.off){g.x=ownGoalX(t)+t.dir*1.2;g.z=0}}
  // taker
  let taker=null;
  if(type==='goalkick')taker=tm.players[0];
  else if(type==='penalty'){taker=active(tm).filter(p=>!p.isGK).sort((a,c)=>c.r.sho-a.r.sho)[0]}
  else if(type==='corner'){taker=active(tm).filter(p=>!p.isGK).sort((a,c)=>(c.r.pas-a.r.pas)-(hyp(c.x-x,c.z-z)-hyp(a.x-x,a.z-z))*.004)[0]}
  else{let bd=1e9;for(const p of active(tm)){if(p.isGK&&type!=='freekick')continue;if(p.isGK&&relX(tm,x)>-.7)continue;const d=hyp(p.x-x,p.z-z);if(d<bd){bd=d;taker=p}}}
  M.setp.taker=taker;if(!taker){M.state='play';return}
  const back=type==='throwin'?{x:0,z:sgn(z)*.5}:{x:-tm.dir*.7,z:0};
  taker.x=x+back.x;taker.z=z+back.z;taker.face=type==='throwin'?Math.atan2(0,-sgn(z)):Math.atan2(tm.dir,-z*.02);taker.dir=taker.face;
  // keep everyone else 9.15m away from free kicks and corners
  if(type==='freekick'||type==='corner'||type==='goalkick')for(const p of active(op)){const d=hyp(p.x-x,p.z-z);if(d<9.15&&!p.isGK){const a=Math.atan2(p.x-x,p.z-z);p.x=x+Math.sin(a)*9.4;p.z=z+Math.cos(a)*9.4}}
  if(type==='goalkick')for(const p of active(op)){if(inBox(tm,p.x,p.z)){p.x=ownGoalX(tm)+tm.dir*(BOXD+2)}}
  if(type==='corner'){
    // attackers into the box
    const gx=goalX(tm);let k=0;
    for(const p of active(tm)){if(p===taker||p.isGK||SLOTS[p.slot].line<1)continue;if(SLOTS[p.slot].pos==='LB'||SLOTS[p.slot].pos==='RB'||SLOTS[p.slot].pos==='CDM'){continue}
      p.x=gx-tm.dir*rnd(5,12);p.z=rnd(-8,8);k++}
    for(const p of active(op)){if(p.isGK)continue;if(SLOTS[p.slot].line<=2){p.x=gx-tm.dir*rnd(3,10);p.z=rnd(-7,7)}}
  }
  if(type==='penalty'){
    const gx=goalX(tm);
    for(const p of M.players){if(p.off||p===taker||p.isGK)continue;if(Math.abs(p.x-gx)<BOXD+1||hyp(p.x-x,p.z)<9.5){p.x=gx-tm.dir*(BOXD+rnd(2,6));p.z=rnd(-15,15)}}
    const g=op.players[0];g.x=gx;g.z=0;
  }
  if(type==='freekick'&&!opt?.offside){
    // a wall when close to goal
    const gx=goalX(tm),dg=hyp(gx-x,z);
    if(dg<32&&Math.abs(Math.atan2(z,(gx-x)*tm.dir))<1.1){
      const n=dg<22?4:3,ax=(gx-x)/dg,az=(0-z)/dg;
      const wall=active(op).filter(p=>!p.isGK).sort((a,c)=>hyp(a.x-x,a.z-z)-hyp(c.x-x,c.z-z)).slice(0,n);
      // centre the wall on the near post side of the line to goal
      const nz=-az,nx=ax;void nx;
      wall.forEach((p,i)=>{const off=(i-(n-1)/2)*.62+sgn(z||1)*.5;p.x=x+ax*9.15+(-az)*off*0+(az?0:0);p.z=z+az*9.15+ax*off;p.x=x+ax*9.15-az*off;p.face=Math.atan2(-ax,-az);p.state='move';p.wall=true});
      M.setp.wall=wall;
    }
  }
  for(const p of M.players){if(p!==taker&&!p.isGK){p.face=Math.atan2(b.x-p.x,b.z-p.z);p.dir=p.face}}
  predCache.ver=-1;
  if(tm.human&&taker)setCtrl(tm,taker);
  if(other(tm).human){const q=type==='penalty'?other(tm).players[0]:bestDefender(other(tm));if(q)setCtrl(other(tm),q)}
}
function kickoffSetup(tmIdx){
  const tm=M.teams[tmIdx];
  M.state='setp';
  const b=M.ball;b.owner=null;b.held=null;b.kick=null;b.intended=null;setBallVel(0,0,0);b.x=0;b.y=BR;b.z=0;b.inNet=false;b.dead=false;
  for(const t of M.teams)for(const p of t.players){
    if(p.off)continue;
    const s=SLOTS[p.slot],base=s.d;
    p.x=t.dir*base[0]*HL*.8;p.z=base[1]*HW*.85;
    if(p.isGK)p.x=ownGoalX(t)+t.dir*1;
    p.state='move';p.spd=0;p.vx=p.vz=0;p.face=Math.atan2(t.dir,0);p.dir=p.face;p.charge=null;p.queued=null;p.kick=null;p.ai.run=null;p.wall=false;
  }
  const st=tm.players[9],cm=tm.players[7];
  st.x=-tm.dir*.5;st.z=.4;cm.x=-tm.dir*7;cm.z=-6;
  M.setp={type:'kickoff',team:tm,x:0,z:0,t:0,taker:st,aim:{x:-tm.dir,z:0},opt:{},to:cm};
  ev('setpiece',{kind:'kickoff',tm});
  predCache.ver=-1;
  if(tm.human)setCtrl(tm,st);
  if(other(tm).human)setCtrl(other(tm),other(tm).players[9]);
}
function takeSetPiece(kind,aim,power,extra){
  const sp=M.setp,p=sp.taker,b=M.ball;
  M.state='play';
  b.owner=null;
  if(sp.type==='throwin'){
    let to=extra&&extra.to||pickReceiver(p,aim&&hyp(aim.x,aim.z)>.2?{x:aim.x/hyp(aim.x,aim.z),z:aim.z/hyp(aim.x,aim.z),neutral:false}:{x:p.team.dir*.5,z:-sgn(sp.z),neutral:true},'ground');
    b.z=sgn(sp.z)*(HW-.15);b.x=p.x;b.y=2.1;
    let tx,tz;if(to){tx=to.x;tz=to.z}else{tx=p.x+p.team.dir*8;tz=p.z-sgn(sp.z)*8}
    const L=Math.min(hyp(tx-b.x,tz-b.z),kind==='long'?28:18),dx=(tx-b.x),dz=(tz-b.z),l=hyp(dx,dz)||1,T=.45+L*.035;
    const vy=(.6-b.y+.5*GRAV*T*T)/T;
    kickBall(p,dx/l*L/T,vy,dz/l*L/T,'throw',{to});
    p.state='kick';p.kick={kind:'throw',done:true,tC:0};p.stT=0;p.stDur=.5;p.kickCD=.6;
    return;
  }
  if(sp.type==='goalkick'){
    const gk=p;b.held=null;
    gk.state='move';startKick(gk,{kind:kind==='long'?'loft':'pass',power:kind==='long'?.9:.45,aim,to:extra&&extra.to},true);
    return;
  }
  b.owner=p;p.state='move';
  startKick(p,Object.assign({kind,power,aim},extra||{}),false);
}
// AI choice for a dead ball
function aiSetPiece(){
  const sp=M.setp,p=sp.taker,tm=sp.team,gx=goalX(tm);
  switch(sp.type){
    case 'kickoff':takeSetPiece('pass',null,.3,{to:sp.to});break;
    case 'throwin':takeSetPiece('short',null,.5);break;
    case 'goalkick':{const q=pickReceiver(p,{x:tm.dir,z:0,neutral:true},'ground');takeSetPiece(Math.random()<.45&&q?'short':'long',null,.6,{to:Math.random()<.45?q:null});break}
    case 'corner':takeSetPiece('cross',null,.6);break;
    case 'penalty':{const z=pick([-1,1])*rnd(1.2,3.1);takeSetPiece('pen',null,rnd(.5,.85),{aimZ:z,aimY:rnd(.2,1.6)});M.penAim=z;break}
    case 'freekick':{
      const dg=hyp(gx-sp.x,sp.z);
      if(sp.wall&&dg<30)takeSetPiece('fkshot',null,rnd(.55,.8),{aimZ:-sgn(sp.z||1)*rnd(1.8,3),aimY:rnd(1.6,2.2)});
      else if(relX(tm,sp.x)>.45&&Math.abs(sp.z)>12)takeSetPiece('cross',null,.6);
      else takeSetPiece('pass',null,.45);
      break;}
  }
}
// keeper guess on penalties
function penKeeper(){
  const sp=M.setp;if(!sp||sp.type!=='penalty')return;
}

// ================= main step =================
let thinkT=0;
function step(dt){
  M.T+=dt;
  const b=M.ball;
  if(M.state==='play'&&!M.so){M.clock+=dt;const pt=b.owner?b.owner.team.idx:b.held?b.held.team.idx:M.lastTouchTeam;if(pt>=0)M.stats.poss[pt]+=dt}
  thinkT-=dt;
  smoothShape(dt);
  if(thinkT<=0){thinkT=.1;for(const tm of M.teams){teamThink(tm);
    // chaser for loose balls and the two supporters for the carrier
    tm.chaser=null;
    if(!b.owner&&!b.held){let best=null,bt=1e9;for(const p of active(tm)){if(p.isGK)continue;const t=intercept(p,0).t;if(t<bt){bt=t;best=p}}tm.chaser=best;if(b.intended&&b.intended.team===tm)tm.chaser=b.intended}
    const car=b.owner;tm.support=[];
    if(car&&car.team===tm){tm.support=active(tm).filter(p=>p!==car&&!p.isGK).sort((a,c)=>hyp(a.x-car.x,a.z-car.z)-hyp(c.x-car.x,c.z-car.z)).slice(0,2)}
  }}
  if(M.state==='play'){
    if(!M.demo&&M.humanTeam>=0){const ht=M.teams[M.humanTeam];ht.followT=(ht.followT||0)-dt;if(ht.followT<=0){ht.followT=.1;autoFollow(ht)}}
    if(M.so)soWatch(dt);
    for(const p of M.players){
      if(p.off)continue;
      if(M.so){p.mx=p.mz=0;p.sprint=false;continue}
      if(p.human&&M.humanTeam===p.team.idx&&!M.demo)humanControl(p,dt);
      else aiPlayer(p,dt);
      if(p.queued&&p.queued.until<M.T)p.queued=null;
    }
    for(const tm of M.teams){const g=tm.players[0];if(!g.off&&!g.human)gkReact(g);else if(!g.off&&g.human&&g.state==='move')gkReact(g)}
  }else if(M.state==='setp'){
    const sp=M.setp;sp.t+=dt;
    for(const p of M.players){if(p.off)continue;if(p!==sp.taker){p.mx=p.mz=0;
      if(sp.t>.2&&!p.wall&&!p.isGK){const d=hyp(p.ai.tx-p.x,p.ai.tz-p.z);if(d>1&&!['corner','penalty','kickoff'].includes(sp.type)){steer(p,p.ai.tx,p.ai.tz,.4,.8)}}
      if(p.isGK&&sp.type!=='penalty'&&sp.taker!==p){const pos=gkPosition(p);steer(p,pos.x,pos.z,.6,.3)}
    }else{p.mx=p.mz=0}}
    const human=sp.team.human&&!M.demo;
    if(!human&&sp.t>(sp.type==='kickoff'?1.1:sp.type==='penalty'?2.2:1.6))aiSetPiece();
    if(human&&sp.t>.45)humanSetPiece(sp);
    // the defending keeper of a human team on a penalty: stick picks a side
    if(M.state==='setp'&&sp.type==='penalty'&&other(sp.team).human&&!M.demo){const s=INP.sz;M.penGuess=Math.abs(s)>.4?sgn(s):0}
  }else if(M.state==='sowait'){
    const so=M.so;so.wait-=dt;
    for(const p of M.players){p.mx=p.mz=0;p.sprint=false}
    if(so.wait<=0)soNext();
  }else if(M.state==='goal'){
    M.goalT+=dt;
    for(const p of M.players){if(p.off)continue;
      if(p.state==='celebrate'){const sc=M.lastGoal.scorer;if(sc&&p!==sc){steer(p,sc.x-p.team.dir*2,sc.z,.6,1.5)}else{steer(p,clamp(p.x,-HL+3,HL-3),sgn(p.z||1)*(HW-2),.95,1)}}
      else{p.mx=p.mz=0}
    }
    if(M.autoFlow&&M.goalT>3.2)afterGoal();
  }
  // move players
  for(const p of M.players){if(!p.off){if(M.state==='setp'&&p===M.setp.taker){p.spd=0;p.vx=p.vz=0;continue}stepPlayer(p,dt)}}
  separate();
  // ball
  if(b.held){const k=b.held;b.x=k.x+Math.sin(k.face)*.35;b.z=k.z+Math.cos(k.face)*.35;b.y=1.05;b.vx=b.vy=b.vz=0}
  else if(M.state==='setp'){if(M.setp.type==='throwin'){const t=M.setp.taker;b.x=t.x;b.z=t.z;b.y=2.15}}
  else{
    if(b.owner)dribble(b.owner,dt);
    stepBall(b,dt,true);
    if(M.state==='play'){if(!M.so)shoulder(dt);ballContacts();checkOut()}
  }
  // half / full time
  if(M.state==='play'&&!M.so&&M.clock>=M.halfLen){
    // a level game at the end goes to penalties when the match asks for it
    if(M.half===2&&M.pensOnDraw&&M.teams[0].score===M.teams[1].score){ev('fulltime',{draw:true});startShootout();return}
    M.state=M.half===1?'halftime':'fulltime';ev(M.state);
    if(M.autoFlow&&M.half===1)secondHalf();
  }
}
function afterGoal(){const conceded=M.teams[1-M.lastGoal.team];kickoffSetup(conceded.idx)}
function secondHalf(){
  M.half=2;M.clock=0;
  // swap ends
  for(const tm of M.teams)tm.dir*=-1;
  for(const p of M.players)p.stam=Math.min(1,p.stam+.25);
  kickoffSetup(1);
}
// human set pieces: aim with the stick, A pass, X cross/long, B shot (free kicks, penalties)
function humanSetPiece(sp){
  const dn=INP.down,up=INP.up,h=INP.held,p=sp.taker;
  if(hyp(INP.sx,INP.sz)>.2)sp.aim={x:INP.sx,z:INP.sz};
  const btn=['A','B','X','Y'].find(k=>dn[k]);
  if(btn&&!sp.charge){sp.charge={btn,t0:M.T}}
  if(sp.charge){
    sp.power=clamp(.28+(M.T-sp.charge.t0)/.8,0,1);
    if(up[sp.charge.btn]||!h[sp.charge.btn]){
      const c=sp.charge.btn,pw=sp.power;sp.charge=null;sp.power=0;
      const aim={x:sp.aim.x,z:sp.aim.z};
      switch(sp.type){
        case 'kickoff':takeSetPiece('pass',aim,pw);break;
        case 'throwin':takeSetPiece(c==='X'?'long':'short',aim,pw);break;
        case 'goalkick':takeSetPiece(c==='X'||c==='B'?'long':'short',aim,pw);break;
        case 'corner':takeSetPiece(c==='A'?'pass':'cross',aim,pw);break;
        case 'penalty':{
          // stick up/down aims across the goal, power sets height
          const z=clamp(sp.aim.z*GW*.95*(sp.team.dir>0?1:1),-GW+.3,GW-.3);
          takeSetPiece('pen',aim,pw,{aimZ:z,aimY:.25+pw*2.1});M.penAim=z;break}
        case 'freekick':
          if(c==='B'){const gx=goalX(sp.team),dz=sp.aim.z;takeSetPiece('fkshot',aim,pw,{aimZ:clamp(dz*GW*1.1,-GW+.3,GW-.3),aimY:.6+pw*1.7})}
          else if(c==='X')takeSetPiece(relX(sp.team,sp.x)>.4?'cross':'loft',aim,pw);
          else if(c==='Y')takeSetPiece('through',aim,pw);
          else takeSetPiece('pass',aim,pw);
          break;
      }
    }
  }
}
// penalty keeper: dives to a guessed side as the kick is struck
function penaltyKeeperHook(){
  const b=M.ball,k=b.kick;
  if(!k||k.type!=='pen'||k.gkDone)return;k.gkDone=true;
  const tm=other(k.team),g=tm.players[0];
  // the CPU keeper guesses the right side about half the time (less on the easy levels)
  const right=.5*D(tm).keeper;
  let side=M.penGuess&&tm.human&&!M.demo?M.penGuess:(Math.random()<right?sgn(M.penAim||1):-sgn(M.penAim||1));
  if(Math.random()<.12)side=0;
  const T=.3;
  g.state='dive';g.stT=0;g.stDur=.9;
  g.dive={x0:g.x,z0:g.z,x1:g.x,z1:side*2.6,y:side?rnd(.4,1.5):1,dur:.38,side:side||1,low:Math.random()<.5,done:false};
  void T;
}
const _kickBall=kickBall;
kickBall=function(p,vx,vy,vz,type,extra){_kickBall(p,vx,vy,vz,type,extra);if(type==='pen')penaltyKeeperHook()};
