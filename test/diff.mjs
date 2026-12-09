// Pro-level AI team plays the CPU at each difficulty (stand-in for a decent human)
import {load} from './load.mjs';
const G=load();const {M,step,DT}=G;
const d=+process.argv[2],n=+(process.argv[3]||3);
let gf=0,ga=0,sh=[0,0];
for(let k=0;k<n;k++){
  G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:180,diff:d});
  M.teams[0].human=false;M.teams[0].forceD=2;M.autoFlow=true;
  for(let t=0;t<800&&M.state!=='fulltime';t+=DT){step(DT);M.events.length=0}
  gf+=M.teams[0].score;ga+=M.teams[1].score;sh[0]+=M.stats.shots[0];sh[1]+=M.stats.shots[1];
}
console.log(G.M&&['BEGINNER','AMATEUR','PRO','WORLD CLASS'][d].padEnd(12),'Pro-AI vs CPU goals',gf,'-',ga,'shots',sh.join('-'),'over',n,'matches');
