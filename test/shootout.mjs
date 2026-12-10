// AI v AI shootouts: they finish, follow the 5-then-sudden-death rules, and produce saves and misses
import {load} from './load.mjs';
const G=load();const {M,step,DT}=G;
const tally={},scores={};let bad=0;
for(let i=0;i<40;i++){
  G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:-1,demo:true,halfLen:9999,diff:2});
  G.startShootout(0);
  let t=0;
  while(M.state!=='fulltime'&&t<300){step(DT);t+=DT;for(const e of M.events)if(e.type==='so_kick'){const k=e.scored?'goal':e.how;tally[k]=(tally[k]||0)+1}M.events.length=0}
  const k=M.so.kicks,g=k.map(x=>x.filter(Boolean).length);
  if(M.state!=='fulltime'){bad++;console.log('stuck',M.state,k)}
  // rule check: ended as soon as decided
  const key=g.join('-')+(k[0].length>5?' (sd)':'');scores[key]=(scores[key]||0)+1;
}
console.log('kicks',JSON.stringify(tally));console.log('results',JSON.stringify(scores));console.log('stuck',bad);
// a drawn match goes to penalties
G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:-1,demo:true,halfLen:20,diff:2,pens:true});M.autoFlow=true;
let t=0,seen=false;while(M.state!=='fulltime'&&t<400){step(DT);t+=DT;for(const e of M.events)if(e.type==='shootout')seen=true;M.events.length=0}
console.log('draw ->',M.teams.map(x=>x.score).join('-'),'shootout:',seen,'state',M.state,M.so?M.so.kicks.map(x=>x.filter(Boolean).length).join('-'):'');
