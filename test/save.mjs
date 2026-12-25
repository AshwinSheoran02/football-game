// keeper save rate and how often a team plays back to its own keeper, AI v AI
import {load} from './load.mjs';
const n=+process.argv[2]||4,diff=+(process.argv[3]??1);let goals=0,saves=0,back=0,gk=0,seq=0,again=0;
for(let i=0;i<n;i++){const G=load(),M=G.M;G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:-1,demo:true,halfLen:420,diff});G.setConditions('night');M.autoFlow=true;let last=-99,lt=null;
 for(let k=0;k<240*800&&M.state!=='fulltime';k++){G.step(G.DT);for(const e of M.events){if(e.type==='kick'){const b=M.ball;if(b.kick&&b.kick.to&&b.kick.to.isGK)back++;if(e.p.isGK){gk++;if(lt===e.p.team&&M.T-last<8)again++;last=M.T;lt=e.p.team}else if(e.p.team!==lt)lt=null}if(e.type==='goal')goals++;if(e.type==='save')saves++}M.events.length=0}}
console.log('per match: goals',goals/n,'saves',saves/n,'save rate',(100*saves/(goals+saves)).toFixed(0)+'%','| passes back to keeper',back/n,'keeper kicks',gk/n,'keeper again within 8s',again/n);
