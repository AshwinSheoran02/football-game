import {load} from './load.mjs';
const G=load();const {M,step,DT}=G;
G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:-1,demo:true,halfLen:300,diff:2});M.autoFlow=true;
let samples=0,tot=0,hist=[0,0,0,0,0];
for(let t=0;t<600;t+=DT){step(DT);M.events.length=0;
  const c=M.ball.owner;if(!c||M.state!=='play')continue;
  const tm=c.team,gx=tm.dir*52.5;
  if(Math.abs(gx-c.x)<22&&Math.random()<.02){const n=tm.players.filter(p=>p!==c&&!p.isGK&&!p.off&&Math.abs(gx-p.x)<19&&Math.abs(p.z)<22).length;samples++;tot+=n;hist[Math.min(4,n)]++}
}
console.log('samples',samples,'avg in box',(tot/samples).toFixed(2),'hist 0..4+',hist.join(' '));
