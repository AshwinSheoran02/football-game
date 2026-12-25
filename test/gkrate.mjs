// 3000 on-target shots at a CPU keeper: how many does he keep out?
import {load} from './load.mjs';
for(const diff of [+process.argv[2]||1]){const G=load(),M=G.M;let sv=0,N=3000;G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:1e9,diff});G.setConditions('night');
for(let n=0;n<N;n++){const me=M.teams[0],g=M.teams[1].players[0],p=me.players[3],d=me.dir,s0=M.teams[0].score;M.players.forEach(q=>{q.off=q!==p&&q!==g;q.sinT=1e9});M.state='play';M.clock=0;
 const b=M.ball;b.held=null;b.owner=null;b.kick=null;b.intended=null;b.inNet=false;b.dead=false;p.x=d*(G.HL-8-Math.random()*9);p.z=(Math.random()-.5)*16;p.state='kick';p.kick={done:true};p.stT=0;p.stDur=9;g.state='move';g.ai.shotSeen=null;g.x=d*(G.HL-1.5);g.z=0;g.vx=g.vz=0;b.x=p.x+d*.5;b.z=p.z;b.y=.11;b.vx=b.vy=b.vz=0;b.ver++;
 for(let k=0;k<4;k++){b.x=p.x+d*.5;b.z=p.z;b.vx=b.vz=0;p.kickCD=1;G.step(G.DT)}
 const tz=(Math.random()-.5)*6.6,ty=.2+Math.random()*1.9,L=Math.hypot(d*G.HL-b.x,tz-b.z),v=21+Math.random()*10,T=L/v;
 G.shoot(p,(d*G.HL-b.x)/T,(ty-b.y+4.905*T*T)/T,(tz-b.z)/T);
 for(let k=0;k<150&&M.state==='play';k++)G.step(G.DT);if(M.teams[0].score===s0)sv++}
console.log('difficulty',diff,'saves',(100*sv/N).toFixed(1)+'%')}
