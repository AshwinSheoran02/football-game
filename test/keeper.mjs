import {load} from './load.mjs';
const G=load();const {M,step,DT}=G;
function shot(x,z,aimZ,aimY,power,kind='shot'){
  G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:-1,demo:true,halfLen:9999,diff:2});M.state='play';
  for(const p of M.players)p.off=true;
  const A=M.teams[0],B=M.teams[1],s=A.players[9],gk=B.players[0];s.off=gk.off=false;
  for(const k of [2,3]){B.players[k].off=false;B.players[k].x=-40;B.players[k].z=k*5}
  s.x=x;s.z=z;s.face=Math.atan2(52.5-x,-z);s.dir=s.face;gk.x=51.5;gk.z=0;
  const b=M.ball;b.x=x+.5;b.z=z;b.y=.11;b.vx=b.vz=0;b.owner=s;
  for(let i=0;i<120;i++)step(DT); // keeper settles
  b.x=s.x+Math.sin(s.face)*.5;b.z=s.z+Math.cos(s.face)*.5;b.owner=s;
  G.doAction(s,{kind,power,aimZ,aimY},false);
  let res='miss';
  for(let t=0;t<4;t+=DT){step(DT);for(const e of M.events){if(e.type==='goal'){res='goal'}if(e.type==='save'&&res==='miss')res='save'}M.events.length=0;if(M.state!=='play')break}
  return res+(M.ball.kick?.onTarget?'':'');
}
const tally=(name,fn,n=60)=>{const c={};for(let i=0;i<n;i++){const r=fn();c[r]=(c[r]||0)+1}console.log(name.padEnd(36),JSON.stringify(c))};
tally('weak central 18m',()=>shot(34,0,G.GW*.0+Math.random()-.5,.6,.25));
tally('weak central 12m',()=>shot(40,2,Math.random()-.5,.5,.3));
tally('powerful corner 18m',()=>shot(34,-3,(Math.random()<.5?-1:1)*3.1,1.9,.85));
tally('powerful low corner 16m',()=>shot(36,4,(Math.random()<.5?-1:1)*3.2,.35,.8));
tally('finesse far post 17m',()=>shot(36,-8,3.0,1.2,.6,'finesse'));
tally('mid power mid height 20m',()=>shot(33,0,(Math.random()<.5?-1:1)*1.8,1.2,.55));
