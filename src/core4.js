// ================= CORE 4: penalty shootouts and match conditions =================
// Conditions change how the ball rolls, bounces and how clean first touches are.
const CONDS={
  night:{name:'NIGHT',RC0:1.0,RC1:.12,bounce:.5,touch:0},
  day:{name:'DAY',RC0:1.0,RC1:.12,bounce:.5,touch:0},
  rain:{name:'RAIN',RC0:.78,RC1:.1,bounce:.4,touch:3}    // the ball skids on and is harder to kill
};
function setConditions(c){
  M.cond=CONDS[c]?c:'night';const k=CONDS[M.cond];
  RC0=k.RC0;RC1=k.RC1;RCC=RC0/RC1;BOUNCE=k.bounce;TOUCH_ADJ=k.touch;predCache.ver=-1;
}

// ---- penalty shootout: five each, then sudden death; both teams shoot at the right-hand goal ----
function startShootout(first){
  const so=M.so={kicks:[[],[]],shooter:first??(Math.random()<.5?0:1),order:[[],[]],idx:[0,0],wait:2.4,kickT:0,taker:null,done:false,winner:-1};
  for(const tm of M.teams)so.order[tm.idx]=active(tm).filter(p=>!p.isGK).sort((a,c)=>(c.r.sho*.7+c.r.pas*.3)-(a.r.sho*.7+a.r.pas*.3));
  M.state='sowait';
  for(const p of M.players){p.charge=null;p.queued=null;p.kick=null;p.dive=null;p.tk=null;p.state='move';p.spd=0;p.vx=p.vz=0}
  soLineUp();
  const b=M.ball;b.owner=null;b.held=null;b.kick=null;setBallVel(0,0,0);b.x=0;b.y=BR;b.z=0;
  ev('shootout',{first:M.teams[so.shooter]});
}
// everyone waits arm in arm on the halfway line, the off-duty keeper by the box
function soLineUp(){
  for(const tm of M.teams){
    let i=0;
    for(const p of active(tm)){
      p.state='move';p.spd=0;p.vx=p.vz=0;p.mx=p.mz=0;
      if(p.isGK)continue;
      p.x=tm.idx?1.2:-1.2;p.z=-4+i*2+(tm.idx?1:0);p.face=Math.PI/2;p.dir=p.face;i++;
    }
  }
}
const soGoals=k=>k.reduce((s,x)=>s+(x?1:0),0);
function soCheckEnd(){
  const so=M.so,k=so.kicks,g0=soGoals(k[0]),g1=soGoals(k[1]),n0=k[0].length,n1=k[1].length;
  let end=false;
  if(n0<=5&&n1<=5){const r0=5-n0,r1=5-n1;if(g0>g1+r1||g1>g0+r0)end=true}
  if(n0===n1&&n0>=5&&g0!==g1)end=true;
  if(end){so.done=true;so.winner=g0>g1?0:1;M.state='fulltime';ev('fulltime',{pens:true,winner:M.teams[so.winner]});return true}
  return false;
}
function soNext(){
  const so=M.so;if(soCheckEnd())return;
  const tm=M.teams[so.shooter],op=other(tm);
  tm.dir=1;op.dir=-1;
  soLineUp();
  const order=so.order[tm.idx],taker=order[so.idx[tm.idx]%order.length];so.idx[tm.idx]++;
  const g=op.players[0];g.x=HL-.3;g.z=0;g.face=-Math.PI/2;g.dir=g.face;g.state='move';
  const g2=tm.players[0];g2.x=HL-14;g2.z=-11;g2.face=Math.PI/2;g2.state='move';
  const b=M.ball;b.owner=null;b.held=null;b.kick=null;b.intended=null;setBallVel(0,0,0);b.x=HL-PENX;b.y=BR;b.z=0;b.inNet=false;b.dead=false;
  taker.x=b.x-.8;taker.z=0;taker.face=Math.PI/2;taker.dir=taker.face;taker.state='move';
  M.state='setp';M.setp={type:'penalty',team:tm,x:b.x,z:0,t:0,taker,aim:{x:1,z:0},opt:{so:true}};
  so.taker=taker;so.kickT=0;M.penGuess=0;
  predCache.ver=-1;
  if(tm.human&&!M.demo)setCtrl(tm,taker);
  if(op.human&&!M.demo)setCtrl(op,g);
  ev('so_up',{tm,p:taker,n:so.kicks[tm.idx].length});
}
function soResult(scored,how){
  const so=M.so;if(M.state!=='play')return;
  const tm=M.teams[so.shooter];
  so.kicks[tm.idx].push(scored);
  {const c=M.curShot;if(c){c.res=scored?'goal':how==='saved'?'saved':how==='post'?'post':'off';if(scored){c.u=-M.ball.z*tm.dir;c.y=M.ball.y}M.curShot=null}}
  ev('so_kick',{tm,p:so.taker,scored,how,keeper:other(tm).players[0]});
  if(so.taker){so.taker.state=scored?'celebrate':'deject';so.taker.stT=0}
  const g=other(tm).players[0];if(!scored&&how==='saved'&&g.state==='move'){g.state='celebrate';g.stT=0}
  M.state='sowait';so.wait=2.1;so.shooter=1-so.shooter;
}
// called every step while a shootout kick is live
function soWatch(dt){
  const so=M.so,b=M.ball;so.kickT+=dt;
  const kicked=b.kick&&b.kick.type==='pen';
  if(b.held){soResult(false,'saved');return}
  if(kicked&&so.kickT>.25&&b.vx<-.8&&b.x<HL-1){soResult(false,b.lastTouch&&b.lastTouch.isGK?'saved':'post');return}
  if(kicked&&so.kickT>.9&&hyp(b.vx,b.vz)<.8){soResult(false,'saved');return}
  if(so.kickT>4.5)soResult(false,'saved');
}
