// dribble past and around standing / jockeying opponents: count how the ball is lost
import {load} from './load.mjs';
const G=load();const {M,INP,step,DT}=G;
const out={};
for(let trial=0;trial<200;trial++){
  G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff:trial%4});M.state='play';
  for(const p of M.players)p.off=true;
  const A=M.teams[0],B=M.teams[1],p=A.players[8];p.off=false;p.x=-10;p.z=0;p.face=Math.PI/2;p.dir=p.face;
  // three opponents scattered close to the path; they stand still (AI off) so only passive contact can take the ball
  const os=[B.players[2],B.players[3],B.players[5]];
  os.forEach((o,i)=>{o.off=false;o.x=-4+i*5;o.z=(i%2?1:-1)*(1+Math.random()*1.5);o.face=-Math.PI/2;o.human=false});
  for(const o of os){o.state='move';}
  B.players[0].off=false;B.players[0].x=51;
  const b=M.ball;b.x=-9.4;b.z=0;b.owner=p;G.setCtrl(A,p);
  let lost='kept';
  for(let t=0;t<5;t+=DT){
    const k=Math.floor(t*(2+trial%3));INP.sx=1;INP.sz=Math.sin(k*1.7+trial)*.8;INP.held.RT=(trial%2)===0;
    for(const o of os){o.mx=o.mz=0;o.sprint=false}
    // freeze opponents' AI: run only physics for them
    step(DT);
    let lastEv='';for(const e of M.events){if(['poke','tackle_win','shoulder','foul'].includes(e.type))lastEv=e.type}M.events.length=0;
    if(b.owner!==p){if(lost==="kept"){lost=lastEv||("other:"+(b.owner?b.owner.name:"loose"));if(process.env.DBG&&!b.owner)console.log(p.state,b.x-p.x,b.z-p.z,M.state)}break}
  }
  out[lost]=(out[lost]||0)+1;
}
console.log(out);
