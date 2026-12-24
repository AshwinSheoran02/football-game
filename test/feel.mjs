// how the mechanics feel for a human player, measured
import {load} from './load.mjs';
const mk=(diff=1)=>{const G=load(),M=G.M;G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff});G.setConditions('night');M.state='play';return G};
const clear=(G,keep)=>G.M.players.forEach((p,i)=>{if(!keep.includes(p)){p.off=true;p.sinT=1e9}});
const own=(G,p)=>{const b=G.M.ball;b.x=p.x+.5*Math.sin(p.face);b.z=p.z+.5*Math.cos(p.face);b.y=.11;b.owner=p;b.vx=b.vy=b.vz=0;G.setCtrl(p.team,p)};
{ // 1 dribble with a wild stick: never lost, every touch within reach of a foot
  let lost=0,maxD=0,touches=0,sum=0,far=0,sprintGap=0;
  for(let n=0;n<60;n++){const G=mk(),M=G.M,p=M.teams[0].players[1+n%4];clear(G,[p]);p.x=0;p.z=0;own(G,p);let a=0;
    for(let k=0;k<240*8;k++){if(k%80===0){a=Math.random()*6.3;G.INP.held.RT=Math.random()<.5;G.INP.m=Math.random()<.12?0:1}G.INP.sx=Math.sin(a)*G.INP.m;G.INP.sz=Math.cos(a)*G.INP.m;
      const d0=Math.hypot(M.ball.x-p.x,M.ball.z-p.z);G.step(G.DT);for(const e of M.events)if(e.type==='touch'){touches++;if(d0>1.05)far++}M.events.length=0;maxD=Math.max(maxD,d0);sum+=d0;if(M.ball.owner!==p){lost++;break}if(M.state!=='play'){lost+=100;break}}}
  console.log('dribble lost',lost,'/60 max ball distance',maxD.toFixed(2),'mean',(sum/60/1920).toFixed(2),'touches/s',(touches/480).toFixed(2),'touches out of reach',far);
}
{ // 2 turning: time to turn 90 and 180 with the ball
  for(const [nm,ang,rt] of [['90 jog',1.571,0],['180 jog',3.14,0],['90 sprint',1.571,1],['180 sprint',3.14,1]]){const G=mk(),M=G.M,p=M.teams[0].players[2];clear(G,[p]);p.x=-15;p.z=0;p.face=p.dir=1.571;own(G,p);G.INP.held.RT=!!rt;
    for(let k=0;k<240*1.6;k++){G.INP.sx=1;G.INP.sz=0;G.step(G.DT)}const v=p.spd;let t=0,ok=0;for(;t<3;t+=G.DT){G.INP.sx=Math.sin(1.571+ang);G.INP.sz=Math.cos(1.571+ang);G.step(G.DT);if(p.vx*G.INP.sx+p.vz*G.INP.sz>.75*v){ok=1;break}}
    console.log('turn',nm,'speed',v.toFixed(1),'time',t.toFixed(2),'kept',M.ball.owner===p)}
}
{ // 3 passing: speed and completion, stick held in the pass direction throughout
  for(const [kind,btn,L] of [['pass','A',8],['pass','A',15],['pass','A',24],['through','Y',12]]){let done=0,T=0,v=0;for(let n=0;n<60;n++){const G=mk(),M=G.M,t=M.teams[0],p=t.players[2],q=t.players[4];clear(G,[p,q]);
    p.x=-20;p.z=0;p.face=p.dir=1.571;q.x=-20+L*.95;q.z=L*.3*(n%2?1:-1);q.vx=0;own(G,p);const a=Math.atan2(q.x-p.x,q.z-p.z);let t0=0;
    for(let k=0;k<240*4;k++){G.INP.sx=Math.sin(a);G.INP.sz=Math.cos(a);G.INP.down={};G.INP.up={};if(k===20){G.INP.down[btn]=true;G.INP.held[btn]=true}if(k===44){G.INP.held[btn]=false;G.INP.up[btn]=true}
      G.step(G.DT);for(const e of M.events)if(e.type==='kick'){t0=M.T;v+=e.power}M.events.length=0;if(t0&&M.ball.owner===q){done++;T+=M.T-t0;break}}}
    console.log(kind,L+'m','completed',done+'/60','launch',(v/60).toFixed(1)+' m/s','travel',(T/done).toFixed(2)+'s')}
}
{ // 4 human tackle on a CPU dribbler, pressed at different distances from the ball
  for(const D of [1,1.6,2.2,3.2]){let win=0,poss=0;for(let n=0;n<150;n++){const G=mk(1),M=G.M,p=M.teams[0].players[1],c=M.teams[1].players[4];clear(G,[p,c]);c.x=5;c.z=0;c.face=c.dir=-1.571;c.vx=-5;own(G,c);G.setCtrl(p.team,p);const a=(n/150-.5)*2;p.x=c.x-Math.cos(a)*D-.4;p.z=Math.sin(a)*D;p.face=Math.atan2(c.x-p.x,c.z-p.z);
    for(let k=0;k<240*.9;k++){G.INP.down={};if(k===2)G.INP.down.B=true;G.step(G.DT)}win+=M.stats.tackles[0]>0;poss+=M.ball.owner===p}
    console.log('tackle from',D+'m','wins',(win/1.5).toFixed(0)+'%','keeps it',(poss/1.5).toFixed(0)+'%')}
}
{ // 5 one-two: LB+A, then pass again as it travels
  let ok=0;for(let n=0;n<60;n++){const G=mk(),M=G.M,t=M.teams[0],p=t.players[2],q=t.players[4];clear(G,[p,q]);p.x=-10;p.z=0;p.face=p.dir=1.571;q.x=0;q.z=n%2?6:-6;own(G,p);const a=Math.atan2(q.x-p.x,q.z-p.z);let kicks=0;
    for(let k=0;k<240*4;k++){G.INP.sx=kicks?1:Math.sin(a);G.INP.sz=kicks?0:Math.cos(a);G.INP.down={};G.INP.up={};if(k===10){G.INP.down.A=true;G.INP.held.A=true}if(k===24){G.INP.held.A=false;G.INP.up.A=true}if(k===76){G.INP.down.A=true;G.INP.held.A=true}if(k===90){G.INP.held.A=false;G.INP.up.A=true}
      G.step(G.DT);for(const e of M.events)if(e.type==='kick')kicks++;M.events.length=0;if(kicks===2&&M.ball.owner===p){ok++;break}}}
  console.log('one-two completed',ok+'/60')}
