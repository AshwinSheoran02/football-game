import {load} from './load.mjs';
const G=load();const {M,INP,step,DT}=G;
function trial(grade){
  G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff:2});M.state='play';
  for(const p of M.players)p.off=true;
  const A=M.teams[0],B=M.teams[1],s=A.players[9];s.off=false;for(const k of [2,3]){B.players[k].off=false;B.players[k].x=-40;B.players[k].z=k*4}
  s.x=30;s.z=-6;s.face=Math.atan2(22.5,6);s.dir=s.face;const b=M.ball;b.x=30.5;b.z=-6;b.owner=s;G.setCtrl(A,s);
  INP.held={};INP.sx=0;INP.sz=0;
  INP.down={B:1};INP.held.B=1;step(DT);INP.down={};for(let i=0;i<70;i++)step(DT);INP.held.B=0;INP.up={B:1};step(DT);INP.up={};
  // second press relative to contact
  const tC=s.kick.tC;const off=grade==='green'?0:grade==='red'?-.16:null;
  let pressed=false;
  for(let i=0;i<200;i++){
    if(off!==null&&!pressed&&s.state==='kick'&&s.stT>=tC+off-1e-9){INP.down={B:1};pressed=true}
    step(DT);INP.down={};
    if(M.ball.kick&&M.ball.kick.shot)break;
  }
  // where does it cross the goal line
  const pts=G.predict();const q=pts.find(q=>q.x>=52.5);
  return {timed:s.kick?.timed||M.ball.kick?.p?.kick?.timed,z:q?q.z:99,y:q?q.y:99};
}
for(const g of ['green','none','red']){
  let ok=0,n=150,sz=0,tm={};
  for(let i=0;i<n;i++){const r=trial(g);tm[r.timed]=(tm[r.timed]||0)+1;if(Math.abs(r.z)<G.GW-.1&&r.y<2.4)ok++}
  console.log(g.padEnd(6),'on target',ok,'/',n,JSON.stringify(tm));
}
