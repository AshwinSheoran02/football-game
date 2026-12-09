import {load} from './load.mjs';
const G=load();const {M,INP,step,DT}=G;
function trial(ang,dist,hold,opp){
  G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff:2});M.state='play';
  const A=M.teams[0];
  for(const p of M.players){p.off=true}{const B=M.teams[1];for(const k of [0,2]){B.players[k].off=false;B.players[k].x=51;B.players[k].z=k*10-20}}
  const p=A.players[5],q=A.players[9];p.off=q.off=false;
  p.x=0;p.z=0;p.face=Math.PI/2;p.dir=p.face;
  q.x=Math.cos(ang)*dist;q.z=Math.sin(ang)*dist;q.face=-Math.PI/2;
  const others=[A.players[8],A.players[10]];others.forEach((o,i)=>{o.off=false;o.x=-20;o.z=(i?-20:20)});
  if(opp){const o=M.teams[1].players[3];o.off=false;o.x=q.x*.5+3;o.z=q.z*.5+3}
  const b=M.ball;b.x=.5;b.z=0;b.y=.11;b.vx=b.vz=0;b.owner=p;G.setCtrl(A,p);
  INP.held={};
  let t=0;const steps=Math.round(hold/DT);
  INP.sx=Math.cos(ang);INP.sz=Math.sin(ang);
  INP.down={A:1};INP.held.A=1;step(DT);INP.down={};
  for(let i=0;i<steps;i++)step(DT);
  INP.held.A=0;INP.up={A:1};step(DT);INP.up={};INP.sx=INP.sz=0;
  for(t=0;t<4;t+=DT){step(DT);if(b.owner&&b.owner!==p)break}
  if(b.owner!==q&&process.env.DBG)console.log("fail",ang.toFixed(2),b.owner?.name,M.events.slice(-3).map(e=>e.type).join(","));return b.owner===q;
}
let ok=0,n=0;
for(let i=0;i<200;i++){const ang=Math.random()*6.283,dist=14+Math.random()*2;ok+=trial(ang,dist,Math.random()*.4);n++}
console.log('15m pass success',ok,'/',n);
ok=0;n=0;for(let i=0;i<100;i++){const ang=Math.random()*6.283;ok+=trial(ang,25,.3);n++}console.log('25m',ok,'/',n);
{G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff:2});M.state='play';
const A=M.teams[0];for(const p of M.players)p.off=true;{const B=M.teams[1];for(const k of [0,2]){B.players[k].off=false;B.players[k].x=51;B.players[k].z=k*10-20}}const p=A.players[5],q=A.players[9];p.off=q.off=false;p.x=0;p.z=0;q.x=15;q.z=0;
const b=M.ball;b.x=.5;b.z=0;b.owner=p;G.setCtrl(A,p);INP.sx=1;INP.sz=0;INP.down={A:1};INP.held={A:1};step(DT);INP.down={};
console.log('after press',p.state,p.charge);
for(let i=0;i<20;i++)step(DT);INP.held={};INP.up={A:1};step(DT);INP.up={};console.log('after release',p.state,p.kick,M.events.map(e=>e.type).join(','));
for(let i=0;i<700;i++){step(DT);if(i%40==0)console.log(p.state,'b',b.x.toFixed(2),b.vx.toFixed(2),'own',b.owner?.name,'q',q.x.toFixed(2),q.state,q.human)}}
{let res={};for(let i=0;i<200;i++){const ang=Math.random()*6.283;
G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff:2});M.state='play';
const A=M.teams[0];for(const p of M.players)p.off=true;{const B=M.teams[1];for(const k of [0,2]){B.players[k].off=false;B.players[k].x=51;B.players[k].z=k*10-20}}
const p=A.players[5],q=A.players[9];p.off=q.off=false;p.x=0;p.z=0;q.x=Math.cos(ang)*15;q.z=Math.sin(ang)*15;
const b=M.ball;b.x=.5;b.z=0;b.owner=p;G.setCtrl(A,p);INP.sx=Math.cos(ang);INP.sz=Math.sin(ang);INP.down={A:1};INP.held={A:1};step(DT);INP.down={};
for(let k=0;k<Math.random()*100;k++)step(DT);INP.held={};INP.up={A:1};step(DT);INP.up={};
let r='none',minD=99;for(let t=0;t<4;t+=DT){step(DT);minD=Math.min(minD,Math.hypot(b.x-q.x,b.z-q.z));for(const e of M.events){if(e.type==='touch'&&e.heavy)r='heavy';if(e.type==='offside')r='offside'}M.events.length=0;if(b.owner&&b.owner!==p){r=b.owner===q?'ok':'other';break}}
if(r==='none')r='miss d'+minD.toFixed(1);res[r]=(res[r]||0)+1}console.log(res)}
