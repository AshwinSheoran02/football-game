import {load} from './load.mjs';
const G=load();const {M,INP,step,DT}=G;
function trial(btn,hold,sprint,stick){
  G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff:1});M.state='play';
  const A=M.teams[0],p=A.players[6];
  for(const q of M.players){if(q.team!==A&&!q.isGK){q.x=-40;q.z=q.slot*5-25}}
  p.x=-5;p.z=0;p.face=Math.PI/2;p.dir=p.face;const b=M.ball;b.x=-4.5;b.z=0;b.owner=p;G.setCtrl(A,p);
  INP.held={};INP.sx=stick[0];INP.sz=stick[1];INP.held.RT=sprint;
  for(let i=0;i<240;i++)step(DT);
  INP.down={[btn]:1};INP.held[btn]=1;step(DT);INP.down={};
  for(let i=0;i<hold*240;i++)step(DT);INP.held[btn]=0;INP.up={[btn]:1};step(DT);INP.up={};
  let whiff=false,kick=null,maxv=0;
  for(let i=0;i<240*1.5;i++){step(DT);for(const e of M.events){if(e.type==='whiff')whiff=true;if(e.type==='kick'&&e.p===p)kick=e.kind}M.events.length=0;if(kick)maxv=Math.max(maxv,Math.hypot(b.vx,b.vz))}
  return {kick,whiff,maxv:maxv.toFixed(1)};
}
for(const [btn,hold,spr] of [['A',0,0],['A',0,1],['A',.6,1],['Y',0,0],['Y',0,1],['Y',.6,1],['X',0,1],['B',0,1]]){
  const r={};for(let i=0;i<20;i++){const t=trial(btn,hold,!!spr,[1,(i%5-2)*.3]);const k=(t.whiff?'WHIFF':t.kick||'none');r[k]=(r[k]||0)+1;r.v=(r.v||'')+t.maxv+' '}
  console.log(btn,'hold',hold,'sprint',spr,JSON.stringify(r).slice(0,160));
}
