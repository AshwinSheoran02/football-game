// your player runs at a loose ball with a sloppy stick (up to 40 degrees off): how often does he get it?
import {load} from './load.mjs';
const G=load();const {M,INP,step,DT}=G;
let ok=0,n=0;
for(let i=0;i<200;i++){
  G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff:1});M.state='play';
  for(const q of M.players)q.off=true;
  {const B=M.teams[1];for(const k of [0,2]){B.players[k].off=false;B.players[k].x=51;B.players[k].z=k*10-20}}
  const A=M.teams[0],p=A.players[6];p.off=false;p.x=0;p.z=0;G.setCtrl(A,p);
  const b=M.ball;b.owner=null;const a=Math.random()*6.28,d=1.5+Math.random()*3;b.x=Math.cos(a)*d;b.z=Math.sin(a)*d;b.y=.11;
  const va=Math.random()*6.28,vs=Math.random()*5;b.vx=Math.cos(va)*vs;b.vz=Math.sin(va)*vs;b.vy=0;b.ver++;b.lastTouch=null;
  const err=(Math.random()-.5)*1.4;INP.held={RT:Math.random()<.5};
  let got=false;
  for(let t=0;t<2;t+=DT){const ang=Math.atan2(b.z-p.z,b.x-p.x)+err;INP.sx=Math.cos(ang);INP.sz=Math.sin(ang);step(DT);INP.down={};INP.up={};if(b.owner===p){got=true;break}}
  ok+=got;n++;
}
console.log('loose-ball pickups',ok,'/',n);
