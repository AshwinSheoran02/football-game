// Rush rules: set pieces resolve, sin bin, forfeit, offside line, buzzer beater, extra time
import {load} from './load.mjs';
const mk=()=>{const G=load(),M=G.M;G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:-1,demo:true,halfLen:420,diff:2,pens:true});G.setConditions('night');M.autoFlow=true;M.state='play';M.ball.z=0;return G};
const run=(G,s,stop)=>{for(let k=0;k<240*s;k++){G.step(G.DT);const e=M=>0;if(stop&&stop(G.M))return true;G.M.events.length=0}return false};
for(const [t,x,z] of [['corner',G=>G.HL-.4,23],['freekick',G=>15,6],['freekick',G=>-5,-10],['penalty',G=>0,0],['goalkick',G=>-28,3],['throwin',G=>4,23.6]]){let ok=0;for(let i=0;i<10;i++){const G=mk();G.setPiece(t,G.M.teams[0],x(G),z);if(run(G,5,M=>M.events.some(e=>e.type==='kick')))ok++}console.log(t,ok+'/10')}
{const G=mk(),M=G.M,p=M.teams[0].players[3];p.off=true;p.sinT=60;let t=0;while(p.off&&t<100){run(G,1);t++}console.log('sin bin back after',t,'s of clock+stoppages')}
{const G=mk(),M=G.M;M.clock=419.9;M.teams[0].score=1;run(G,3);console.log('time up, not level:',M.state)}
{const G=mk(),M=G.M;M.clock=419.99;const b=M.ball;b.x=15;b.owner=null;b.vx=24;b.vy=2;b.kick={shot:true,p:M.teams[0].players[3],team:M.teams[0]};b.lastTouch=M.teams[0].players[3];M.shotT=M.T;M.teams[1].players[0].z=20;M.teams[1].players[0].off=true;M.teams[1].players[0].sinT=999;let bz=0,g=0;for(let k=0;k<480;k++){G.step(G.DT);for(const e of M.events){if(e.type==='buzzer')bz=1;if(e.type==='goal')g=1}M.events.length=0}console.log('buzzer beater',bz,'goal counted',g)}
