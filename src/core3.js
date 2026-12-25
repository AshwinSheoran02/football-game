// ================= CORE 3: control, AI, rules, match flow =================
const sprintTop=p=>(7.7+2.5*p.r.pac)*(.84+.16*p.stam)*(vsYou(p.team)?DIFFS[M.diff].pace:1);
// earliest point on the ball path this player can reach
function intercept(p,react=0,maxH=2.0){
  const pts=predict(),v=sprintTop(p);
  for(let i=0;i<pts.length;i+=2){
    const q=pts[i];if(q.y>maxH)continue;
    const dx=q.x-p.x,dz=q.z-p.z,l=hyp(dx,dz),d=Math.max(0,l-.45);
    // time lost getting up to speed in that direction, from how he is moving now
    const v0=l>.01?clamp((p.vx*dx+p.vz*dz)/l,-3,v):v,lag=(v-v0)*(v-v0)/(2*v*10),t=react+d/v+Math.min(lag,Math.sqrt(d*.2));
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
  // pass again while your pass is travelling: one-two. The passer runs on and gets it back first time
  if(p.state==='kick'&&p.isGK===false){p.mx=stick.x;p.mz=stick.z;return}
  if(!canAct(p)){p.mx=p.mz=0;return}
  p.mx=stick.x;p.mz=stick.z;
  const incoming=b.intended===p&&!b.owner&&!b.held;
  // your pass is on its way to him: he takes care of meeting it, your stick already sets up the first touch.
  // Pushing hard away from the ball for a moment gives you full control back.
  if(incoming){
    const it=meetPoint(p),dx=it.x-p.x,dz=it.z-p.z,d=hyp(dx,dz);
    const away=sm>.6&&d>.5&&(stick.x*dx+stick.z*dz)/(sm*d)<-.5;p.ai.awayT=away?(p.ai.awayT||0)+dt:0;
    if(p.ai.awayT<.35){const ws=p.sprint;p.want={x:stick.x,z:stick.z};steer(p,it.x,it.z,1,.2);if(d<1.2&&it.t>.25){const k=clamp(d/1.2,.1,1);p.mx*=k;p.mz*=k;p.sprint=false}else if(d>.5&&d/5>it.t-.12){p.sprint=true;p.mx=dx/d;p.mz=dz/d}else p.sprint=ws&&d>2;if(p.spd<4)faceTo(p,b.x-p.x,b.z-p.z,9,dt)}
  }
  // ball assist: near a loose ball, bend the stick onto it (like aim assist), or step to it if you are not steering
  else if(!b.owner&&!b.held&&b.y<1.6){const it=intercept(p,0),dx=it.x-p.x,dz=it.z-p.z,d=hyp(dx,dz);
    if(d<5&&d>.2){const w=clamp(1.1-d/5,.3,.92);
      if(sm>.2){const dot=(stick.x*dx+stick.z*dz)/(sm*d);if(dot>.2){const nx=lerp(stick.x/sm,dx/d,w),nz=lerp(stick.z/sm,dz/d,w),nl=hyp(nx,nz)||1;p.mx=nx/nl*sm;p.mz=nz/nl*sm}}
      else if(d<3){p.mx=dx/d*.8;p.mz=dz/d*.8}}}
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
    // LB alone sends a runner; LB held with a pass is a one-two
    if(dn.LB)p.lbT=M.T;if(p.charge&&h.LB)p.lbT=-9;
    if(up.LB&&hasBall&&M.T-(p.lbT??-9)<.4)callRun(p);
    // tapping pass again while your pass is still on its way: he plays it back first time to the man who passed it
    if(dn.A&&incoming&&b.kick&&b.kick.type==='pass'&&b.kick.p!==p&&b.kick.p.team===tm&&M.T-b.kick.t<.45){
      const q=b.kick.p;if(!q.ai.run)startOneTwo(q);p.charge=null;p.state='move';p.queued={kind:'through',power:.3,to:q,aim:null,until:M.T+1.6};return}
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
  if(INP.held.LB&&c.kind==='pass')c.mods.oneTwo=true;
  const near=b.owner===p||(!b.owner&&!b.held&&b.intended!==p&&hyp(b.x-p.x,b.z-p.z)<1.9&&b.y<1.3);
  if(near){releaseCharge(p,stick);return}
  const power=chargePower(p);p.charge=null;p.state='move';
  if(ballComingTo(p))p.queued={kind:c.kind,power,aim:{x:stick.x,z:stick.z},oneTwo:c.mods.oneTwo,until:M.T+1.6};
}
function defendButtons(p,stick,h,dn){
  const tm=p.team,b=M.ball,car=b.owner;
  if(h.LT){p.jockey=true;p.sprint=!!h.RT;
    if(car){const a=Math.atan2(car.x-p.x,car.z-p.z);p.face=a}}
  if(h.A&&car&&car.team!==tm){ // contain: auto-position goal side, facing the carrier
    const gx=ownGoalX(tm),dx=gx-car.x,dz=-car.z,l=hyp(dx,dz)||1,cd=1.45;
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
  if(best){const tx=best.x+tm.dir*11,tz=best.z*.7;best.ai.run={x:clamp(tx,-HL+4,HL-4),z:tz,until:M.T+2.4,called:true};ev('callrun',{p:best})}
}

// ================= AI: every player thinks for himself =================
// Each outfielder has his own clock. When it ticks he looks at the pitch as he sees it, scores the things
// he could do (show for the ball, run in behind, hold width, cover; or press, mark, cover, drop) and commits
// to the best one until his next look. Ratings and difficulty set how often and how clearly he sees.
const cpu=tm=>!tm.human||M.demo;
const D=tm=>tm.forceD!=null?DIFFS[tm.forceD]:cpu(tm)?DIFFS[M.diff]:DIFFS[2]; // your teammates play at Pro level
function teamThink(tm){
  const b=M.ball,op=other(tm);
  const own=b.owner?b.owner.team===tm:b.held?b.held.team===tm:null;
  tm.attack=own!=null?own:(M.lastTouchTeam===tm.idx);
  const xs=active(op).map(o=>o.x*tm.dir).sort((a,c)=>c-a);
  tm.offLine=Math.max(xs[1]??0,THIRD);
}
// where his role lives right now: the shape slides with the ball
function homeSpot(p){
  const tm=p.team,b=M.ball,s=SLOTS[p.slot],a=tm.attack?s.a:s.d,brx=relX(tm,b.x),bz=clamp(b.z/HW,-1,1);
  const rx=clamp(a[0]+brx*(tm.attack?(s.line===1?.42:.4):.42),-.86,.84),z=a[1]*HW*tm.dir+bz*HW*(tm.attack?.12:.34);
  return {x:rx*HL*tm.dir,z:clamp(z,-HW+2,HW-2)};
}
const aware=p=>clamp((p.r.pas+p.r.dri+p.r.def+p.r.pac)/4,.4,.95);
function thinkGap(p){const d=D(p.team);return lerp(.3,.13,aware(p))+d.decide*.22}
function aiPlayer(p,dt){
  const tm=p.team,b=M.ball,d=D(tm),car=b.owner||b.held;
  p.jockey=false;p.shield=false;
  if(p.state==='gkhold'){p.mx=p.mz=0;p.gkWait-=dt;if(p.gkWait<=0)gkAIDistribute(p);return}
  if(p.state==='kick'&&!p.isGK){aiMoveTo(p,dt);return}
  if(!canAct(p)){p.mx=p.mz=0;return}
  if(p.isGK&&b.owner===p){ // ball at the keeper's feet: a quick pass out
    p.mx=p.mz=0;p.ai.feetT=(p.ai.feetT||0)+dt;let near=99;for(const o of active(other(tm)))near=Math.min(near,hyp(o.x-p.x,o.z-p.z));
    if(p.ai.feetT>(near<5?.1:.7)){p.ai.feetT=0;tm.noBack=M.T+14;const g=gkOutlet(p);doAction(p,!g.long&&near>4?{kind:'pass',power:.5,to:g.q}:{kind:'loft',power:.7,aim:{x:tm.dir,z:0},to:g.q},false)}
    return}
  if(p.isGK){aiKeeper(p,dt);return}
  if(b.owner===p){aiCarrier(p,dt);return}
  // a new ball path is noticed after his reaction time; the man it is meant for reads it at once
  if(p.ai.seenVer!==b.ver){if(p.ai.pendVer!==b.ver&&!(car&&p.ai.pendVer!=null&&M.T-p.ai.verT<.6)){p.ai.pendVer=b.ver;p.ai.verT=M.T}if(M.T-(p.ai.verT||0)>=d.react*.5)p.ai.seenVer=b.ver}
  if(b.intended===p)p.ai.seenVer=b.ver;
  if(!car&&(b.intended===p||wantsLoose(p))){goToBall(p,dt);return}
  p.ai.next-=dt;
  if(p.ai.next<=0||!p.ai.it||p.ai.att!==tm.attack){
    // after a turnover he needs a moment to switch from attacking to defending
    if(p.ai.att!==tm.attack&&p.ai.att!=null&&p.ai.it&&!p.ai.turnT){p.ai.turnT=M.T+d.react*(1.25-aware(p));}
    if(!p.ai.turnT||M.T>=p.ai.turnT){p.ai.turnT=0;p.ai.att=tm.attack;p.ai.it=tm.attack?thinkAttack(p,car):thinkDefend(p,car);p.ai.next=thinkGap(p)*rnd(.8,1.25)}
  }
  aiMoveTo(p,dt);
}
// his own estimate of whether the loose ball is his
function wantsLoose(p){
  const tm=p.team,b=M.ball;if(b.intended&&b.intended.team===tm&&b.intended!==p)return false;
  if(p.ai.seenVer!==b.ver&&p.ai.lastWant!==b.ver)return tm.chaser===p&&p.ai.wasChasing;
  p.ai.lastWant=b.ver;p.ai.wasChasing=tm.chaser===p;return tm.chaser===p;
}
// where to meet the ball: run onto it early if an opponent can get there, otherwise let it come
function meetPoint(p){
  const it=intercept(p,0),k0=M.ball.kick;
  // a ball played into his path: run to where it was aimed as long as he can make it
  if(p.ai.run&&p.ai.run.through){
    const g=k0&&k0.target;if(g&&M.ball.intended===p){
      let c=null,cd=1.6;for(const q of predict()){if(q.y>1.5)continue;const dd=hyp(q.x-g.x,q.z-g.z);if(dd<cd){cd=dd;c=q}}
      if(c&&c.t>.05){const d=hyp(c.x-p.x,c.z-p.z);if((d-.7)/sprintTop(p)<c.t+.12)return {t:c.t,x:c.x,z:c.z}}
    }
    return it;
  }
  if(p.ai.meetV===M.ball.ver&&M.T-p.ai.meetT<.12&&p.ai.meet)return p.ai.meet;
  const pts=predict();let c=it,cd=1e9;
  for(let i=0;i<pts.length;i+=3){const q=pts[i];if(q.t<it.t||q.y>1.4)continue;const s=hyp(q.vx,q.vz);if(s<5)break;const dd=hyp(q.x-p.x,q.z-p.z);if(dd<cd){cd=dd;c=q}if(q.t>it.t+1.4)break}
  let ot=9;for(const o of active(other(p.team)))ot=Math.min(ot,intercept(o,.1).t);
  const r=ot>c.t+.3&&Math.abs(c.z)<HW-.8&&Math.abs(c.x)<HL-.8?{t:c.t,x:c.x,z:c.z}:it;
  p.ai.meetV=M.ball.ver;p.ai.meetT=M.T;p.ai.meet=r;return r;
}
function goToBall(p,dt){
  const tm=p.team,b=M.ball,it=meetPoint(p);p.ai.it=null;
  const dd=steer(p,it.x,it.z,1,.2);p.sprint=dd>.5&&dd/5>it.t-.12; // sprint only if he has to
  if(p.sprint){p.mx=(it.x-p.x)/dd;p.mz=(it.z-p.z)/dd}
  if(dd<1.2&&it.t>.25){const k=clamp(dd/1.2,.1,1);p.mx*=k;p.mz*=k;p.sprint=false}
  if(p.spd<4)faceTo(p,b.x-p.x,b.z-p.z,9,dt);
  // with time on the ball he brings it down; he only heads it at goal, or when someone is challenging him
  let nr=99;for(const o of active(other(tm)))nr=Math.min(nr,hyp(o.x-p.x,o.z-p.z));
  const inOpp=relX(tm,p.x)>.5&&Math.abs(p.z)<BOXW,thrown=b.kick&&b.kick.to===p&&/throw/.test(b.kick.type);
  if(b.y>1.25&&b.y<2.9&&hyp(b.x-p.x,b.z-p.z)<2.2&&!p.queued&&!thrown&&(inOpp||nr<2.6)){
    p.queued={kind:'header',hkind:inOpp?'shot':(tm.attack?'pass':'clear'),power:.75,until:M.T+.6};
  }
}
const mateSpot=q=>q.ai.it&&!q.human?q.ai.it:q;
function thinkAttack(p,car){
  const tm=p.team,op=other(tm),b=M.ball,dir=tm.dir,s=SLOTS[p.slot],aw=aware(p),home=homeSpot(p),old=p.ai.it;
  const src=car||{x:b.x,z:b.z,vx:0,vz:0},cx=src.x+(src.vx||0)*.35,cz=src.z+(src.vz||0)*.35;
  const opp=active(op).filter(o=>!o.isGK).map(o=>({x:o.x+o.vx*.3,z:o.z+o.vz*.3}));
  const mates=active(tm).filter(q=>q!==p&&!q.isGK&&q!==car);
  let press=99;if(car)for(const o of opp)press=Math.min(press,hyp(o.x-car.x,o.z-car.z));
  let best=null,bs=-1e9;
  const tryPt=(k,x,z,bonus,urg)=>{
    x=clamp(x,-HL+2,HL-2.5);z=clamp(z,-HW+1.5,HW-1.5);
    const rx=x*dir;if(k!=='run'&&rx>tm.offLine-.3&&rx>cx*dir)x=(tm.offLine-.4)*dir;
    let sc=bonus;const dc=hyp(x-cx,z-cz);
    sc-=dc<5?(5-dc)*.16:dc>17?(dc-17)*.05:0;
    let sp=9;for(const o of opp)sp=Math.min(sp,hyp(o.x-x,o.z-z));
    sc+=Math.min(sp,6)*.14;
    sc-=laneRisk(cx,cz,x,z,{players:op.players.filter(o=>!o.isGK)},21)*(k==='run'?.45:.95);
    for(const q of mates){const t=mateSpot(q),dd=hyp(t.x-x,t.z-z);if(dd<8)sc-=(8-dd)*.13}
    sc+=x*dir/HL*(s.line===3?.75:s.line===2?.35:-.35);
    sc-=hyp(x-home.x,z-home.z)*(s.line===1?.075:.03);
    const gd=hyp(HL*dir-x,z);if(gd<13&&s.line>1)sc+=(13-gd)*.04+p.r.sho*.15;
    sc-=hyp(x-p.x,z-p.z)*.022;
    sc+=gauss()*.16*(1.35-aw);
    if(sc>bs){bs=sc;best={k,x,z,urg,t:M.T}}
  };
  if(old&&old.k!=='run'&&p.ai.att)tryPt(old.k,old.x,old.z,.22,old.urg);
  tryPt('hold',home.x,home.z,.05,.7);
  for(let i=0;i<9;i++){const a=rnd(0,6.283),r=rnd(3,11);tryPt('space',p.x+Math.sin(a)*r,p.z+Math.cos(a)*r,0,.78)}
  // show for the ball: angled options around the man in possession, more urgent when he is under pressure
  const show=car&&press<3.2?.45:0;
  for(const a of [.7,-.7,1.5,-1.5,2.3,-2.3]){const r=rnd(6.5,10);tryPt('show',cx+dir*Math.cos(a)*r,cz+Math.sin(a)*r,show-(s.line===1&&Math.cos(a)>0?.2:0),show?.95:.8)}
  // run in behind: only when the passer can see it and there is grass to run into
  const room=HL-3-tm.offLine;
  if(s.line>1&&car&&press>2&&p.x*dir>tm.offLine-9&&room>3&&M.T>(p.ai.runCD||0)&&(car.x-p.x)*dir<2)
    tryPt('run',dir*Math.min(HL-3,tm.offLine+rnd(4,8)),p.z*.65+rnd(-4,4),.35*p.r.pac+.15+(s.line===3?.12:-.1),1);
  // arrive in the box when the ball is wide and high
  if(s.line>1&&relX(tm,cx)>.35&&Math.abs(cz)>8){tryPt('box',dir*(HL-rnd(4,6.5)),-sgn(cz)*rnd(1.5,5),.4,1);tryPt('box',dir*(HL-rnd(8,11)),rnd(-3,3),.3,.95)}
  if(best.k==='run'){p.ai.run={x:best.x,z:best.z,until:M.T+1.9};p.ai.runCD=M.T+rnd(3,6)}
  return best;
}
function thinkDefend(p,car){
  const tm=p.team,op=other(tm),b=M.ball,d=D(tm),gx=ownGoalX(tm),home=homeSpot(p),s=SLOTS[p.slot];
  if(!car)return {k:'drop',x:home.x,z:home.z,urg:.85,t:M.T};
  const mates=active(tm).filter(q=>q!==p&&!q.isGK);
  // time to get goal side of the ball: is it my job to press?
  const tt=q=>hyp(car.x-q.x,car.z-q.z)/sprintTop(q)+((q.x-car.x)*tm.dir>.5?.55:0)+(q.state==='move'||q.state==='charge'||q.state==='kick'?0:.7);
  const me=tt(p)-(p.ai.it&&p.ai.it.k==='press'?.2:0)+gauss()*.05;
  let ahead=0;for(const q of mates)if(tt(q)-(q.ai.it&&q.ai.it.k==='press'?.2:0)<me)ahead++;
  if(!car.isGK&&(ahead===0||p.ai.press2>M.T))return {k:'press',o:car,urg:1,t:M.T,x:car.x,z:car.z};
  // the most dangerous free man that no team-mate closer to him is already marking
  const danger=o=>{const gd=hyp(o.x-gx,o.z);let v=1.5-gd*.035;if(o.ai.run)v+=.35;return v};
  let bo=null,bv=-1e9;
  for(const o of active(op)){
    if(o===car||o.isGK)continue;const dm=hyp(o.x-p.x,o.z-p.z);
    let v=danger(o)-dm*.07+(p.ai.it&&p.ai.it.o===o?.25:0)+gauss()*.1*d.noise;
    for(const q of mates)if(q.ai.it&&q.ai.it.k==='mark'&&q.ai.it.o===o&&hyp(o.x-q.x,o.z-q.z)<dm+.5)v-=1.2;
    if(v>bv){bv=v;bo=o}
  }
  // cover the space behind the presser when the ball is central and close, or nobody needs marking
  const cg=hyp(car.x-gx,car.z),covered=mates.some(q=>q.ai.it&&q.ai.it.k==='cover');
  if(!covered&&(s.line===1||ahead===1)&&(bv<.35||(cg<17&&Math.abs(car.z)<11&&ahead===1)))return {k:'cover',o:car,urg:.95,t:M.T,x:0,z:0};
  if(bo&&bv>-.2)return {k:'mark',o:bo,urg:.9,t:M.T,x:bo.x,z:bo.z};
  return {k:'drop',x:home.x,z:home.z,urg:.8,t:M.T};
}
// carry out the current intention every step; marks and presses follow their man, not a fixed point
function aiMoveTo(p,dt){
  const tm=p.team,b=M.ball,d=D(tm),it=p.ai.it,gx=ownGoalX(tm),car=b.owner||b.held;
  p.sprint=false;
  const run=p.ai.run;
  if(run&&(run.until<M.T||!tm.attack))p.ai.run=null;
  if(p.ai.run&&tm.attack){
    let tx=run.x,tz=run.z;
    // hold the run on the last defender's shoulder until the ball is played
    if(car&&!run.through){const lim=tm.offLine-.3;if(p.x*tm.dir>lim-.8&&tx*tm.dir>lim&&lim>car.x*tm.dir)tx=Math.min(tx*tm.dir,lim)*tm.dir}
    if(steer(p,tx,tz,1,.6)<1)p.ai.run=null;return;
  }
  if(!it){const h=homeSpot(p);steer(p,h.x,h.z,.7,.8);return}
  if(it.k==='press'&&car&&car.team!==tm){press(p,car,dt);return}
  let tx=it.x,tz=it.z,urg=it.urg||.7;
  if(it.k==='mark'&&it.o){
    const o=it.o,dx=gx-o.x,dz=-o.z,l=hyp(dx,dz)||1,bx=b.x-o.x,bz=b.z-o.z,bl=hyp(bx,bz)||1,md=d.mark*(hyp(dx,dz)<14?.55:.85);
    tx=o.x+o.vx*.25+(dx/l*.75+bx/bl*.35)*md;tz=o.z+o.vz*.25+(dz/l*.75+bz/bl*.35)*md;
  }else if(it.k==='cover'&&car){
    const dx=gx-car.x,dz=-car.z,l=hyp(dx,dz)||1,cd=Math.min(5.5,l*.45);tx=car.x+dx/l*cd;tz=car.z+dz/l*cd*.9;
  }
  const dd=hyp(tx-p.x,tz-p.z);
  if(!tm.attack&&(p.x-b.x)*tm.dir>0)urg=1;
  steer(p,tx,tz,dd>7?Math.max(urg,.9):urg,.7);
  if(p.spd<3.4)faceTo(p,b.x-p.x,b.z-p.z,6,dt);
}
function press(p,car,dt){
  const tm=p.team,b=M.ball,d=D(tm),gx=ownGoalX(tm),dc=hyp(car.x-p.x,car.z-p.z);
  const gdx=gx-car.x,gdz=-car.z*.8,l=hyp(gdx,gdz)||1;
  // sprint to close, slow down before he arrives, then stay goal side at arm's length and wait for the ball to show
  const cd=lerp(2.5,1.25,d.press),lead=clamp(dc*.09,.08,.5);
  steer(p,car.x+car.vx*lead+gdx/l*cd,car.z+car.vz*lead+gdz/l*cd,1,.25);
  p.sprint=dc>3.2&&p.stam>.1;
  if(dc<3.6){p.jockey=car.spd<4.5;faceTo(p,b.x-p.x,b.z-p.z,10,dt)}
  if(b.owner!==car)return;
  const db=hyp(b.x-p.x,b.z-p.z),open=hyp(b.x-car.x,b.z-car.z);
  p.ai.tkCD=(p.ai.tkCD||0)-dt;
  // he goes in when the ball is nearer to him than the dribbler's body is protecting it
  if(db<2.05&&p.ai.tkCD<=0&&canAct(p)&&(open>.62||db<1.1||car.spd<1.2)){
    p.ai.tkCD=lerp(1.6,.35,d.tackle)*rnd(.7,1.4);
    if(Math.random()<d.tackle*(car.shield?.5:1))standTackle(p);
  }
  if(dc<2.8&&dc>1.4&&car.spd>6.5&&(p.x-car.x)*tm.dir>.4&&Math.random()<.35*dt*d.press)slideTackle(p,{x:b.x+b.vx*.25-p.x,z:b.z+b.vz*.25-p.z});
}
// ---- the man on the ball ----
function aiCarrier(p,dt){
  const tm=p.team,op=other(tm),d=D(tm),b=M.ball,gx=goalX(tm);
  let near=99,nearO=null;for(const o of active(op)){if(o.isGK)continue;const dd=hyp(o.x-p.x,o.z-p.z);if(dd<near){near=dd;nearO=o}}
  p.ai.decT-=dt;
  if(p.ai.gotAt!==p.recvAt){p.ai.gotAt=p.recvAt;p.ai.decT=lerp(.12,.05,aware(p))+d.decide*.3;p.ai.dirT=0;p.ai.run=null;p.ai.onetwo=0}
  if(p.ai.decT<=0){
    p.ai.decT=(d.decide*.8+.12)*rnd(.7,1.25)*(near<2.5?.6:1);
    const opt=bestOption(p,near);
    if(opt&&opt.kind!=='dribble'){doAction(p,opt.act,false);return}
  }
  // pick a direction to carry it: look along eleven headings and take the one with grass in front of it
  p.ai.dirT=(p.ai.dirT||0)-dt;
  if(p.ai.dirT<=0||!p.ai.cd){
    p.ai.dirT=lerp(.3,.14,p.r.dri)+d.react*.12;
    const ga=Math.atan2(gx-p.x,-p.z*.7),cur=p.spd>1?p.dir:p.face;let bs=-1e9,ba=ga,bl=0;
    for(let i=-5;i<=5;i++){
      const a=ga+i*.42,ux=Math.sin(a),uz=Math.cos(a);let free=11;
      for(const o of active(op)){if(o.isGK&&hyp(o.x-p.x,o.z-p.z)>6)continue;const ox=o.x+o.vx*.25-p.x,oz=o.z+o.vz*.25-p.z,f=ox*ux+oz*uz;if(f<-.5)continue;const side=Math.abs(ox*uz-oz*ux);if(side<1.1+Math.max(f,0)*.32)free=Math.min(free,Math.max(0,hyp(ox,oz)-.6))}
      const wall=Math.min(ux?((ux>0?HL:-HL)-p.x)/ux:99,uz?((uz>0?HW:-HW)-p.z)/uz:99);free=Math.min(free,wall);
      let sc=Math.min(free,8)*.17+Math.cos(a-ga)*.55-Math.abs(wrapA(a-cur))*.2+gauss()*.12*d.noise;
      if(relX(tm,p.x)<-.3)sc+=Math.cos(a-ga)*.2;
      if(sc>bs){bs=sc;ba=a;bl=free}
    }
    p.ai.cd={a:ba,free:bl};
  }
  const c=p.ai.cd,pace=near<2.2&&c.free<3?.75:1;
  p.mx=Math.sin(c.a)*pace;p.mz=Math.cos(c.a)*pace;
  p.sprint=c.free>6&&near>1.6&&p.stam>.2;
  p.shield=!!(nearO&&near<1.7&&c.free<2.2&&hyp(gx-p.x,p.z)>12);
}
function bestOption(p,near){
  const tm=p.team,op=other(tm),d=D(tm),gx=goalX(tm),noise=()=>gauss()*d.noise*.55,opts=[];
  const dist=hyp(gx-p.x,p.z),ang=Math.abs(Math.atan2(p.z,(gx-p.x)*tm.dir)),gk=op.players[0];
  if(dist<(p.r.sho>.8?21:17)&&ang<1.12){
    let block=0;for(const o of active(op)){if(o.isGK)continue;block+=laneRisk(p.x,p.z,gx,0,{players:[o]},25)*.45}
    const s=2.15-dist*.085-ang*.75-block+p.r.sho*.6+noise();
    const aimZ=-sgn(gk.z-p.z*.1||rnd(-1,1))*GW*rnd(.5,.82),kind=dist<15&&Math.abs(p.z)>4&&Math.random()<.5?'finesse':'shot';
    opts.push({kind:'shot',s,act:{kind,power:clamp(.4+dist*.018+rnd(0,.12),.4,.85),aimZ,aim:null}});
  }
  if(inCrossZone(p)){
    const n=active(tm).filter(q=>q!==p&&!q.isGK&&Math.abs(q.z)<BOXW&&q.x*tm.dir>HL-BOXD-2).length;
    if(n)opts.push({kind:'cross',s:.25+n*.4+noise(),act:{kind:'cross',power:.6}});
  }
  for(const q of active(tm)){
    if(q===p||q.state!=='move'&&q.state!=='kick')continue;
    const dd=hyp(q.x-p.x,q.z-p.z);if(dd<3.5||dd>38)continue;
    // the keeper is a last resort: only when pressed deep, and never just after he played it out
    if(q.isGK&&(relX(tm,p.x)>-.5||near>1.5||M.T<(tm.noBack||0)))continue;
    // he passes to where the man will be, not where he is
    const t=dd/21,qx=q.x+q.vx*t,qz=q.z+q.vz*t;
    if(q.x*tm.dir>tm.offLine+.3&&q.x>p.x===tm.dir>0&&q.x*tm.dir>THIRD)continue;
    let o2=99;for(const o of active(op))if(!o.isGK)o2=Math.min(o2,hyp(o.x+o.vx*t*.7-qx,o.z+o.vz*t*.7-qz));
    const prog=(qx-p.x)*tm.dir,risk=laneRisk(p.x,p.z,qx,qz,op,20),qd=hyp(gx-qx,qz);
    let s=prog*.045+Math.min(o2,6)*.15-risk*2.6-.25+noise()+(near<2.5?.45:0)+(q.ai.onetwo>M.T?.5:0)+Math.max(0,14-qd)*.05*(o2>1.5?1:.3);
    if(q.isGK)s-=1.1;
    else if(M.T<(tm.noBack||0)){s+=clamp(prog*.05,-.6,.5)} // building from the back: play forward
    // give-and-go: he passes and moves
    const go=SLOTS[p.slot].line>1&&prog>-3&&near<4&&Math.random()<.45;
    if(risk>.55&&dd>13)opts.push({kind:'loft',s:s+risk*2.2-.55,act:{kind:'loft',power:.4,to:q}});
    opts.push({kind:'pass',s,act:{kind:'pass',power:clamp(.3+dd*.016+rnd(-.05,.08),.3,.8),to:q,oneTwo:go}});
    if((q.ai.run||q.vx*tm.dir>4)&&SLOTS[q.slot].line>1){
      const ax=clamp(q.x+tm.dir*7,-HL+3,HL-3);
      opts.push({kind:'through',s:.35+prog*.03+(q.ai.run?.35:0)-laneRisk(p.x,p.z,ax,q.z,op,22)*1.5+noise(),act:{kind:'through',power:.45,to:q}});
    }
  }
  const free=p.ai.cd?p.ai.cd.free:6;
  opts.push({kind:'dribble',s:.42+Math.min(free,8)*.075+(near<2?-.45:0)+(p.r.dri-.75)*1.2+noise()});
  if(relX(tm,p.x)<-.72&&near<1.8)opts.push({kind:'clear',s:.5+noise(),act:{kind:'clear',power:.8}});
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
  const rush=(p.ai.rush&&p.ai.rush>M.T)||(car&&car.team!==tm&&inBoxBall&&hyp(car.x-ownGoalX(tm),car.z)<8);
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
// who the CPU keeper plays it to: a man in real space who can turn and go, otherwise long to the best target up front
function gkOutlet(p){
  const tm=p.team,op=other(tm);let sh=null,ss=-1e9,lo=null,ls=-1e9;
  for(const q of active(tm)){
    if(q===p)continue;let o2=99;for(const o of active(op))if(!o.isGK)o2=Math.min(o2,hyp(o.x-q.x,o.z-q.z));
    const dd=hyp(q.x-p.x,q.z-p.z),up=(q.x-p.x)*tm.dir;
    if(o2>5&&dd<24&&up>4){const s=Math.min(o2,9)*.12+up*.03-laneRisk(p.x,p.z,q.x,q.z,op,18)*1.5;if(s>ss){ss=s;sh=q}}
    if(up>14){const s=Math.min(o2,6)*.12+up*.015;if(s>ls){ls=s;lo=q}}
  }
  return sh&&ss>.5?{q:sh,long:false}:{q:lo,long:true};
}
function gkAIDistribute(p){
  const tm=p.team,g=gkOutlet(p),q=g.q;
  gkDistribute(p,g.long?'gkkick':'gkthrow',q?{x:q.x-p.x,z:q.z-p.z}:{x:tm.dir,z:0},g.long?.85:.5,q);
}
function gkDistribute(p,kind,aim,power,to){
  const b=M.ball,tm=p.team;tm.noBack=M.T+14;
  b.held=null;b.x=p.x+tm.dir*.5;b.z=p.z;b.y=kind==='gkthrow'?1.6:.6;
  let ax=aim.x,az=aim.z;if(hyp(ax,az)<.2){ax=tm.dir;az=0}
  const l=hyp(ax,az);ax/=l;az/=l;
  if(!to){to=pickReceiver(p,{x:ax,z:az,neutral:false},kind==='gkthrow'?'ground':'loft')}
  let tx,tz;
  if(to){tx=to.x+to.vx*.6;tz=to.z+to.vz*.6}else{const L=kind==='gkthrow'?14:34;tx=p.x+ax*L;tz=p.z+az*L}
  tx=clamp(tx,-HL+2,HL-2);tz=clamp(tz,-HW+2,HW-2);
  const L=hyp(tx-b.x,tz-b.z),T=kind==='gkthrow'?.3+L*.03:.9+L*.03;
  const vy=((kind==='gkthrow'?.35:1)-b.y+.5*GRAV*T*T)/T;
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
      if(b.owner===p)chaseOwnBall(p);
      movePlayer(p,dt);
      if(p.spd>.3&&!p.jockey&&(p.human||p.spd>=3.2||b.owner===p)&&!(p.shield&&b.owner===p))faceTo(p,Math.sin(p.dir),Math.cos(p.dir),p.spd>4?9:12,dt);
      if(p.shield&&b.owner===p){const op=other(p.team);let n=null,nd=9;for(const o of active(op)){const d=hyp(o.x-p.x,o.z-p.z);if(d<nd){nd=d;n=o}}if(n)faceTo(p,p.x-n.x,p.z-n.z,8,dt)}
      if(p.charge&&p.charge.kind!=='power'&&b.owner===p){/* can move while charging */}
      break;
    case 'kick':{
      // he strikes it in stride: steps in, and runs on out of the follow-through
      const k=p.kick,pas=!isShot(k.kind)&&k.kind!=='clear',m0=p.mx,m1=p.mz,sc=k.done?(pas?.95:.5):(pas?.62:.4);
      if(p.isGK||p===M.setp?.taker&&M.state!=='play'){p.mx=p.mz=0}else{p.mx*=sc;p.mz*=sc}
      const spw=p.sprint;p.sprint=k.done&&pas&&spw;movePlayer(p,dt);p.mx=m0;p.mz=m1;p.sprint=spw;
      if(k.done&&pas&&p.spd>1.5)faceTo(p,Math.sin(p.dir),Math.cos(p.dir),6,dt);
      if(b.owner===p&&!k.done){const fx=Math.sin(p.face),fz=Math.cos(p.face);const tx=p.x+fx*.5,tz=p.z+fz*.5;b.vx=p.vx+(tx-b.x)*9;b.vz=p.vz+(tz-b.z)*9}
      // loose ball: your player steps onto it during the wind-up so the strike connects
      if(!k.done&&!b.owner&&!b.held&&b.y<1.3){const dx=b.x-p.x,dz=b.z-p.z,d=hyp(dx,dz);if(d>.55&&d<2.4){const st=Math.min(d-.55,(yours(p)?6:3.5)*dt);p.x+=dx/d*st;p.z+=dz/d*st}}
      if(k.aim&&!k.done){const a=aimDir(p,k);if(!a.neutral&&!isShot(k.kind))faceTo(p,a.x,a.z,9,dt)}
      if(isShot(k.kind)&&!k.done&&b.owner===p){const gx=goalX(p.team);faceTo(p,gx-p.x,-p.z*.5,6,dt)}
      const humanShot=p.human&&isShot(k.kind)&&!k.timed;
      if(!k.done&&p.stT>=k.tC&&(!humanShot||p.stT>=k.tC+.055)){k.done=true;executeKick(p,k)}
      if(p.stT>=p.stDur){p.state='move';p.kick=null}
      break;}
    case 'tackle':case 'slide':
      tackleStep(p,dt);if(p.stT>=p.stDur){p.state=p.state==='slide'?'getup':'move';p.stT=0;p.stDur=.4;p.tk=null}
      break;
    case 'getup':case 'stumble':case 'fall':
      p.spd=Math.max(0,p.spd-12*dt);p.vx=Math.sin(p.dir)*p.spd;p.vz=Math.cos(p.dir)*p.spd;p.x+=p.vx*dt;p.z+=p.vz*dt;
      if(p.stT>=p.stDur){if(p.state==='fall'){p.state='getup';p.stT=0;p.stDur=.45}else p.state='move'}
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
      if(d2<.36&&d2>1e-6){const d=Math.sqrt(d2),o=(.6-d)*.5,nx=dx/d,nz=dz/d;
        const fa=a.state==='dive'||a.state==='gkhold'?0:1,fc=c.state==='dive'||c.state==='gkhold'?0:1;
        a.x-=nx*o*fa;a.z-=nz*o*fa;c.x+=nx*o*fc;c.z+=nz*o*fc}}}
}
// shoulder to shoulder: the stronger man leans the other off his line. He loses the ball only if that
// takes him too far from it, never by a dice roll
function shoulder(dt){
  const b=M.ball,c=b.owner;if(!c||c.state!=='move')return;
  for(const o of active(other(c.team))){
    if(o.state!=='move'||o.isGK)continue;
    const dx=c.x-o.x,dz=c.z-o.z,d=hyp(dx,dz);if(d>.8||d<.01||c.spd<3||o.spd<3)continue;
    const str=q=>q.r.sta*.5+((q.cfg.str??68)/100)*.5+(q===c&&c.shield?.25:0),df=clamp(str(o)-str(c)+.05,-.3,.3)*(vsYou(o.team)?D(o.team).tackle+.2:1);
    const f=(5+df*22)*dt,nx=dx/d,nz=dz/d;c.vx+=nx*f;c.vz+=nz*f;o.vx-=nx*(5-df*22)*dt;o.vz-=nz*(5-df*22)*dt;
    if(M.T-(o.ai.shT||0)>.7){o.ai.shT=M.T;ev('shoulder',{p:o,c})}
  }
}
// any loose ball near a foot gets controlled; dribble touches can be poked away
function ballContacts(){
  const b=M.ball;if(b.held||M.state!=='play'&&M.state!=='setp'||b.dead||M.so)return;
  if(M.state==='setp')return;
  const c=b.owner;
  if(c){
    // the ball is out of the dribbler's reach and an opponent's foot gets to it first
    const dc=hyp(b.x-c.x,b.z-c.z);
    if(dc>.95&&c.state!=='kick'){
      for(const o of active(other(c.team))){
        if(!canAct(o)||o.touchCD>0||b.y>.5)continue;
        const d=hyp(b.x-o.x,b.z-o.z),r=(yours(o)?.85:.62)*(vsYou(o.team)?D(o.team).reach:1);
        if(d<r&&d<dc-.25){b.owner=null;b.drag=0;c.touchCD=.25;b.kick={team:c.team,p:c};if(o.isGK&&inBox(o.team,b.x,b.z))gkCatch(o);else receive(o);ev('poke',{p:o});return}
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
    let reach=(b.intended===p?.9:sp<4?.66:.56)*(vsYou(p.team)?DIFFS[M.diff].reach:1);
    if(yours(p))reach=Math.max(reach,p.human?1:.85);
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
  // Rush discipline: no reds. A bad foul, or a second yellow, is a blue card and a minute in the sin bin
  if(!p.isGK){if(hard&&Math.random()<.45)blueCard(p);else if(hard||Math.random()<.2){p.yellow++;M.stats.yellows[p.team.idx]++;ev('yellow',{p});if(p.yellow>=2)blueCard(p)}}
  if(M.state!=='play')return;
  const vx=victim.x,vz=victim.z,tm=victim.team;
  if(inBox(p.team,vx,vz))setPiece('penalty',tm,ownGoalX(p.team)+p.team.dir*PENX*-1*-1,0);
  else setPiece('freekick',tm,vx,vz);
}
function blueCard(p){
  const tm=p.team;
  if(tm.players.filter(q=>q.off).length>=2){M.forfeit=tm;M.state='fulltime';ev('fulltime',{forfeit:tm});return}
  M.stats.blues[tm.idx]++;p.yellow=0;p.off=true;p.sinT=60*M.fullLen/420;ev('blue',{p});
  if(tm.ctrl===p){p.human=false;tm.ctrl=null;setCtrl(tm,bestDefender(tm,p)||tm.players[0])}
}
function binStep(dt){for(const p of M.players)if(p.off){p.sinT-=dt;if(p.sinT<=0){p.off=false;p.state='move';p.spd=p.vx=p.vz=0;p.x=-p.team.dir*2;p.z=-HW+.8;p.face=p.dir=0;p.ai.it=null;p.ai.run=null;ev('binback',{p})}}}
function callOffside(p){M.stats.offs[p.team.idx]++;ev('offside',{p});setPiece('freekick',other(p.team),p.x,p.z,{offside:true})}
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
    else setPiece('goalkick',defTm,s*(HL-SIXD),sgn(b.z)*3.5);
    return;
  }
  if(Math.abs(b.z)>HW+.15){const tm=M.teams[1-M.lastTouchTeam]||M.teams[0];setPiece('throwin',tm,clamp(b.x,-HL+1,HL-1),sgn(b.z)*(HW+.3))}
}
function goal(tm){
  {const b=M.ball,by=b.lastTouch,u=-b.z*tm.dir;let c=M.curShot;
    if(!(c&&c.tm===tm.idx)&&by&&by.team===tm&&!M.so){ // a pass or a rebound that rolled in still counts as a shot
      c={tm:tm.idx,p:by,fx:(b.kick&&b.kick.p===by?HL-6:b.x*tm.dir),fu:u,v:hyp(b.vx,b.vy,b.vz),so:false,t:M.clock+(M.extra?M.fullLen:0)};M.shots.push(c);M.stats.shots[tm.idx]++;M.stats.onT[tm.idx]++}
    if(c&&c.tm===tm.idx){c.res='goal';c.u=u;c.y=b.y}M.curShot=null}
  tm.score++;M.state='goal';M.goalT=0;M.lastGoal={team:tm.idx,scorer:M.ball.lastTouch&&M.ball.lastTouch.team===tm?M.ball.lastTouch:null,t:M.T,own:M.ball.lastTouch&&M.ball.lastTouch.team!==tm};
  for(const p of other(tm).players)if(p.off)p.sinT*=.5; // conceding shortens the sin bin
  ev('goal',{tm,scorer:M.lastGoal.scorer});
  for(const p of M.players){p.charge=null;p.queued=null;if(p.state==='move'||p.state==='charge'){p.state=p.team===tm?'celebrate':'deject';p.stT=0}}
}
// place players for a restart
function setPiece(type,tm,x,z,opt){
  M.curShot=null;
  if(M.buzzer&&type!=='penalty'){M.state='play';endPeriod();return} // time was already up
  const b=M.ball;
  M.state='setp';M.setp={type,team:tm,x,z,t:0,taker:null,opt:opt||{},aim:{x:tm.dir,z:0},ready:false};
  ev('setpiece',{kind:type,tm,opt});
  b.owner=null;b.held=null;b.kick=null;b.intended=null;setBallVel(0,0,0);b.inNet=false;
  if(type==='penalty'){x=goalX(tm)-tm.dir*PENX;z=0}
  b.x=x;b.y=type==='throwin'?1.9:BR;b.z=z;M.setp.x=x;M.setp.z=z;
  const op=other(tm);
  for(const p of M.players){p.charge=null;p.queued=null;p.kick=null;p.dive=null;p.tk=null;p.state='move';p.spd=0;p.vx=p.vz=0;p.ai.run=null;p.ai.rush=0}
  teamThink(tm);teamThink(op);
  for(const t of M.teams)for(const p of active(t)){if(!p.isGK){const h=homeSpot(p);p.ai.tx=h.x;p.ai.tz=h.z;p.ai.it=null;p.ai.att=null;p.x=h.x+rnd(-1,1);p.z=h.z+rnd(-1,1)}}
  for(const t of M.teams){const g=t.players[0];if(!g.off){g.x=ownGoalX(t)+t.dir*.8;g.z=0}}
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
  if(type==='freekick'||type==='corner'||type==='goalkick')for(const p of active(op)){const d=hyp(p.x-x,p.z-z);if(d<WALLD&&!p.isGK){const a=Math.atan2(ownGoalX(op)-x,-z)+(p.slot-2.5)*.5;p.x=clamp(x+Math.sin(a)*(WALLD+.3),-HL+.5,HL-.5);p.z=clamp(z+Math.cos(a)*(WALLD+.3),-HW+.5,HW-.5)}}
  if(type==='goalkick')for(const p of active(op)){if(inBox(tm,p.x,p.z)){p.x=ownGoalX(tm)+tm.dir*(BOXD+2)}}
  if(type==='corner'){
    // everyone but one attacker and the taker goes into the box, each picked up by a defender
    const gx=goalX(tm),sp=[[4.5,-sgn(z)*2.2],[7.5,sgn(z)*1.5],[13,-sgn(z)*5]];let k=0;
    for(const p of active(tm).sort((a,c)=>c.slot-a.slot)){if(p===taker||p.isGK)continue;const q=sp[k++]||sp[2];p.x=gx-tm.dir*(q[0]+rnd(-.6,.6));p.z=q[1]+rnd(-.8,.8)}
    k=0;const rs=active(tm).filter(p=>p!==taker&&!p.isGK);
    for(const p of active(op)){if(p.isGK)continue;const r=rs[k++];if(r){p.x=r.x+tm.dir*.9;p.z=r.z+rnd(-.4,.4)}else{p.x=gx-tm.dir*3;p.z=sgn(z)*3.2}}
  }
  if(type==='penalty'){
    const gx=goalX(tm);
    for(const p of M.players){if(p.off||p===taker||p.isGK)continue;if(Math.abs(p.x-gx)<BOXD+1||hyp(p.x-x,p.z)<6.5){p.x=gx-tm.dir*(BOXD+rnd(1.5,4));p.z=rnd(-10,10)}}
    const g=op.players[0];g.x=gx;g.z=0;
  }
  if(type==='freekick'&&!opt?.offside){
    // a wall when close to goal
    const gx=goalX(tm),dg=hyp(gx-x,z);
    if(dg<24&&Math.abs(Math.atan2(z,(gx-x)*tm.dir))<1.1){
      const n=dg<18?3:2,ax=(gx-x)/dg,az=(0-z)/dg;
      const wall=active(op).filter(p=>!p.isGK).sort((a,c)=>hyp(a.x-x,a.z-z)-hyp(c.x-x,c.z-z)).slice(0,n);
      // centre the wall on the near post side of the line to goal
      const nz=-az,nx=ax;void nx;
      wall.forEach((p,i)=>{const off=(i-(n-1)/2)*.62+sgn(z||1)*.5;p.z=z+az*WALLD+ax*off;p.x=x+ax*WALLD-az*off;p.face=Math.atan2(-ax,-az);p.state='move';p.wall=true});
      M.setp.wall=wall;
    }
  }
  for(const p of M.players){if(p!==taker&&!p.isGK){p.face=Math.atan2(b.x-p.x,b.z-p.z);p.dir=p.face}}
  predCache.ver=-1;
  if(tm.human&&taker)setCtrl(tm,taker);
  if(other(tm).human){const q=type==='penalty'?other(tm).players[0]:bestDefender(other(tm));if(q)setCtrl(other(tm),q)}
}
function lineUp(sc){
  const b=M.ball;b.owner=null;b.held=null;b.kick=null;b.intended=null;b.drag=0;setBallVel(0,0,0);b.x=0;b.y=BR;b.z=0;b.inNet=false;b.dead=false;
  for(const t of M.teams)for(const p of t.players){
    if(p.off)continue;const s=SLOTS[p.slot];
    p.x=t.dir*s.d[0]*HL*sc;p.z=s.d[1]*HW*t.dir;if(p.isGK)p.x=ownGoalX(t)+t.dir*.8;
    p.state='move';p.spd=0;p.vx=p.vz=0;p.face=Math.atan2(t.dir,0);p.dir=p.face;p.charge=null;p.queued=null;p.kick=null;p.tk=null;p.dive=null;p.ai.run=null;p.ai.it=null;p.ai.att=null;p.ai.onetwo=0;p.wall=false;p.mx=p.mz=0;
  }
  predCache.ver=-1;
}
// the start of a Rush match: a launcher on the halfway line fires the ball in and both teams race to it
function launchSetup(){
  lineUp(1);const s=Math.random()<.5?-1:1,b=M.ball;b.z=s*(HW+.4);b.y=.5;
  for(const t of M.teams){let i=0;for(const p of t.players)if(!p.isGK){p.x=-t.dir*(THIRD+1.5);p.z=-7.5+5*i++;}}
  M.state='launch';M.launchT=1.9;M.launchS=s;M.lastTouchTeam=-1;
  for(const t of M.teams)if(t.human)setCtrl(t,t.players[4]);
  ev('launch_ready',{});
}
function launchFire(){
  const b=M.ball,s=M.launchS;b.z=s*(HW-.2);M.state='play';M.fireT=M.T;
  setBallVel(rnd(-1.6,1.6),rnd(2,7),-s*rnd(9,15));b.y=.6;ev('launch',{});
}
function kickoffSetup(tmIdx){
  const tm=M.teams[tmIdx];lineUp(.95);M.state='setp';
  const of=active(tm).filter(p=>!p.isGK).sort((a,c)=>c.slot-a.slot),st=of[0],cm=of.find(p=>SLOTS[p.slot].line===2&&p!==st)||of[1]||tm.players[0];
  st.x=-tm.dir*.45;st.z=.3;if(!cm.isGK){cm.x=-tm.dir*6;cm.z=-2.5}
  M.setp={type:'kickoff',team:tm,x:0,z:0,t:0,taker:st,aim:{x:-tm.dir,z:0},opt:{},to:cm};
  ev('setpiece',{kind:'kickoff',tm});
  if(tm.human)setCtrl(tm,st);
  if(other(tm).human)setCtrl(other(tm),active(other(tm)).slice(-1)[0]);
}
function takeSetPiece(kind,aim,power,extra){
  const sp=M.setp,p=sp.taker,b=M.ball;
  M.state='play';
  b.owner=null;
  if(sp.type==='throwin'){
    let to=extra&&extra.to||pickReceiver(p,aim&&hyp(aim.x,aim.z)>.2?{x:aim.x/hyp(aim.x,aim.z),z:aim.z/hyp(aim.x,aim.z),neutral:false}:{x:p.team.dir*.5,z:-sgn(sp.z),neutral:true},'ground');
    b.z=sgn(sp.z)*(HW-.15);b.x=p.x;b.y=2.1;
    let tx,tz;if(to){tx=to.x;tz=to.z}else{tx=p.x+p.team.dir*8;tz=p.z-sgn(sp.z)*8}
    const L=Math.min(hyp(tx-b.x,tz-b.z),kind==='long'?24:16),dx=(tx-b.x),dz=(tz-b.z),l=hyp(dx,dz)||1,T=.36+L*.032;
    const vy=(.6-b.y+.5*GRAV*T*T)/T;
    kickBall(p,dx/l*L/T,vy,dz/l*L/T,'throw',{to});
    p.state='kick';p.kick={kind:'throw',done:true,tC:0};p.stT=0;p.stDur=.5;p.kickCD=.6;
    return;
  }
  if(sp.type==='goalkick'){
    const gk=p;b.held=null;gk.team.noBack=M.T+14;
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
    case 'goalkick':{const g=gkOutlet(p);takeSetPiece(g.long?'long':'short',null,.6,{to:g.q});break}
    case 'corner':takeSetPiece('cross',null,.6);break;
    case 'penalty':{const z=pick([-1,1])*rnd(1.2,3.1);takeSetPiece('pen',null,rnd(.5,.85),{aimZ:z,aimY:rnd(.2,1.6)});M.penAim=z;break}
    case 'freekick':{
      const dg=hyp(gx-sp.x,sp.z);
      if(sp.wall&&dg<24)takeSetPiece('fkshot',null,rnd(.55,.8),{aimZ:-sgn(sp.z||1)*rnd(1.8,3),aimY:rnd(1.6,2.2)});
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
  if(M.state==='play'&&!M.so)binStep(dt);
  if(thinkT<=0){thinkT=.1;for(const tm of M.teams){teamThink(tm);
    // chaser for loose balls and the two supporters for the carrier
    tm.chaser=null;
    if(!b.owner&&!b.held){let best=null,bt=1e9;for(const p of active(tm)){if(p.isGK)continue;const t=intercept(p,0).t;if(t<bt){bt=t;best=p}}tm.chaser=best;if(b.intended&&b.intended.team===tm)tm.chaser=b.intended}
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
      if(p.queued)prepFirstTime(p);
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
  }else if(M.state==='launch'){
    for(const p of M.players){p.mx=p.mz=0;p.sprint=false}
    M.launchT-=dt;if(M.launchT<=0)launchFire();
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
  for(const p of M.players){if(!p.off){if(M.state==='launch'&&!p.isGK){p.vx=p.vz=0;continue}if(M.state==='setp'&&p===M.setp.taker){p.spd=0;p.vx=p.vz=0;continue}stepPlayer(p,dt)}}
  separate();
  // ball
  if(b.held){const k=b.held;b.x=k.x+Math.sin(k.face)*.35;b.z=k.z+Math.cos(k.face)*.35;b.y=1.05;b.vx=b.vy=b.vz=0}
  else if(M.state==='launch'){}
  else if(M.state==='setp'){if(M.setp.type==='throwin'){const t=M.setp.taker;b.x=t.x;b.z=t.z;b.y=2.15}}
  else{
    if(b.owner)dribble(b.owner,dt);
    stepBall(b,dt,true);
    if(M.state==='play'){if(!M.so)shoulder(dt);ballContacts();checkOut()}
  }
  // full time. Buzzer beater: a shot already on its way is allowed to finish
  // time lost to goals, fouls and dead balls comes back as added time, announced when the seven minutes are up
  if((M.state==='setp'||M.state==='goal')&&!M.so&&!M.extra)M.stopT+=dt;
  if(M.state==='play'&&!M.so&&!M.added&&!M.extra&&M.clock>=M.halfLen){
    M.added=true;const f=420/M.fullLen,want=(M.stopT*.22+2*(M.stats.yellows[0]+M.stats.yellows[1])+4*(M.stats.blues[0]+M.stats.blues[1]))*f;
    M.addT=clamp(Math.round(want/10)*10,10,60)/f;ev('added',{secs:Math.round(M.addT*f)});
  }
  if(M.state==='play'&&!M.so&&M.clock>=M.halfLen+M.addT){
    const shot=!b.owner&&!b.held&&(b.kick&&b.kick.shot||b.lastTouch&&b.lastTouch.isGK)&&M.T-(M.shotT??-9)<2.2&&hyp(b.vx,b.vz)>3;
    if(shot){if(!M.buzzer){M.buzzer=true;ev('buzzer')}return}
    endPeriod();
  }
}
// seven minutes plus added time. Level: extra time, two halves of a minute each. Still level: golden goal,
// no clock, the next goal wins
function endPeriod(){
  M.buzzer=false;const level=M.teams[0].score===M.teams[1].score;
  if(level&&M.pensOnDraw&&!M.extra){
    M.extra=true;M.etHalf=1;M.clock=0;M.addT=0;M.halfLen=M.fullLen/7;M.etFirst=Math.random()<.5?0:1;
    for(const p of M.players)p.stam=Math.min(1,p.stam+.4);
    ev('extratime',{half:1});kickoffSetup(M.etFirst);return;
  }
  if(M.extra&&M.etHalf===1){M.etHalf=2;M.halfLen=M.fullLen*2/7;M.clock=M.fullLen/7;ev('extratime',{half:2});kickoffSetup(1-M.etFirst);return}
  if(level&&M.pensOnDraw){
    M.golden=true;M.halfLen=1e9;for(const p of M.players)p.stam=Math.min(1,p.stam+.4);
    ev('golden');kickoffSetup(M.etFirst);return;
  }
  M.state='fulltime';ev('fulltime');
}
// a first-time ball: he starts his swing before it arrives, so foot and ball meet
function prepFirstTime(p){
  const b=M.ball,q=p.queued;if(b.owner||b.held||p.state!=='move')return;
  const head=q.kind==='header',w=head?.22:(WINDUP[q.kind]??.15)+.02,pts=predict();
  for(let i=0;i<pts.length&&pts[i].t<=w;i++){const k=pts[i];
    if(k.y<(head?2.75:1.25)&&(!head||k.y>1.15)&&hyp(k.x-p.x-p.vx*k.t,k.z-p.z-p.vz*k.t)<(yours(p)?.95:.75)){
      p.queued=null;startKick(p,q,false);p.kick.tC=Math.max(.02,k.t);p.kick.ft=true;p.stDur=p.kick.tC+.24;return}}
}
function afterGoal(){if(M.golden){M.state='fulltime';ev('fulltime');return}if(M.clock>=M.halfLen+M.addT&&(M.added||M.extra)){M.state='play';endPeriod();return}const conceded=M.teams[1-M.lastGoal.team];kickoffSetup(conceded.idx)}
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
  const right=.5*GKF*D(tm).keeper;
  let side=M.penGuess&&tm.human&&!M.demo?M.penGuess:(Math.random()<right?sgn(M.penAim||1):-sgn(M.penAim||1));
  if(Math.random()<.12)side=0;
  const T=.3;
  g.state='dive';g.stT=0;g.stDur=.9;
  g.dive={x0:g.x,z0:g.z,x1:g.x,z1:side*2.6,y:side?rnd(.4,1.5):1,dur:.38,side:side||1,low:Math.random()<.5,done:false};
  void T;
}
const _kickBall=kickBall;
kickBall=function(p,vx,vy,vz,type,extra){_kickBall(p,vx,vy,vz,type,extra);if(type==='pen')penaltyKeeperHook()};
