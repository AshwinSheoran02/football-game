import {load} from './load.mjs';
const G=load();const {M,INP,step,DT}=G;
function fresh(){G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff:1});
  M.state='play';
  // clear everyone far away
  for(const p of M.players){p.x=(p.team.idx?40:-40);p.z=p.slot*3-15;p.off=p.slot!==9||p.team.idx!==0}
  const p=M.teams[0].players[9];p.off=false;p.x=0;p.z=0;p.face=0;p.dir=0;
  const b=M.ball;b.x=0;b.z=.5;b.y=G.HL?0.11:0;b.vx=b.vz=0;b.owner=p;G.setCtrl(M.teams[0],p);
  for(const k in INP.held)INP.held[k]=false;return p}
function run(name,stickFn,secs,sprint){
  const p=fresh();let lost=0,maxD=0;
  for(let t=0;t<secs;t+=DT){const s=stickFn(t);INP.sx=s[0];INP.sz=s[1];INP.held.RT=!!sprint&&(typeof sprint!=='function'||sprint(t));
    step(DT);INP.down={};INP.up={};
    const b=M.ball;const d=Math.hypot(b.x-p.x,b.z-p.z);maxD=Math.max(maxD,d);if(b.owner!==p){lost++;break}}
  console.log(name.padEnd(34),lost?'LOST':'kept','maxDist',maxD.toFixed(2),'spd',p.spd.toFixed(2),'state',M.state);
  return !lost;
}
let ok=true;
ok&=run('jog circle 10s',t=>[Math.cos(t*.9),Math.sin(t*.9)],10);
ok&=run('tight circle 10s',t=>[Math.cos(t*2.2),Math.sin(t*2.2)],10);
ok&=run('sprint circle 10s',t=>[Math.cos(t*.8),Math.sin(t*.8)],10,true);
ok&=run('sprint then 180',t=>t<3?[1,0]:[-1,0],6,true);
ok&=run('sprint then stop',t=>t<3?[1,0]:[0,0],6,true);
ok&=run('zigzag sprint',t=>[1,Math.sin(t*4)>0?1:-1],6,true);
ok&=run('random stick 20s',t=>{const k=Math.floor(t*3);const a=Math.sin(k*12.9898)*43758.5453;return [Math.cos(a),Math.sin(a*1.3)]},20,t=>Math.floor(t*2)%2);
ok&=run('stop-start jitter',t=>(Math.floor(t*4)%2?[0,0]:[Math.cos(t),Math.sin(t)]),10,true);
ok&=run('90 deg cuts',t=>[[1,0],[0,1],[-1,0],[0,-1]][Math.floor(t*1.5)%4],10,true);
// many randomized trials
let fails=0;for(let i=0;i<200;i++){const seed=i*7.13;fails+=run('rand'+i,t=>{const k=Math.floor(t*(2+i%5));const a=Math.sin(k*12.98+seed)*43758.5;const m=(Math.floor(t*3+i)%4===0)?0:1;return [Math.cos(a)*m,Math.sin(a*1.7)*m]},8,t=>(Math.floor(t*1.7+i)%3)!==0)?0:1}
console.log('random fails',fails,'/200');
// sprint turn radius: measure how far a sprinter travels before facing back
{const p=fresh();INP.held.RT=true;let t=0;for(;t<3;t+=DT){INP.sx=1;INP.sz=0;step(DT)}const x0=p.x,z0=p.z;let maxz=0;for(;t<6;t+=DT){INP.sx=0;INP.sz=1;step(DT);maxz=Math.max(maxz,Math.abs(p.x-x0))}console.log('sprint 90deg overshoot along x (m):',maxz.toFixed(2))}
{const p=fresh();INP.held.RT=false;let t=0;for(;t<1.5;t+=DT){INP.sx=.5;INP.sz=0;step(DT)}const x0=p.x;let maxz=0;for(;t<4;t+=DT){INP.sx=0;INP.sz=.5;step(DT);maxz=Math.max(maxz,Math.abs(p.x-x0))}console.log('jog 90deg overshoot along x (m):',maxz.toFixed(2))}
process.exit(ok&&!fails?0:1);
