// full AI v AI Rush matches: scoring, passing, tackling, fouls, and nothing getting stuck
import {load} from './load.mjs';
const n=+process.argv[2]||4,len=+process.argv[3]||420,diff=+(process.argv[4]??2);
const tot={g:0,sh:0,on:0,pa:0,pc:0,tk:0,f:0,co:0,stuck:0,whiff:0,kick:0,poke:0,tf:0,tw:0,off:0,thr:0};let last;
for(let i=0;i<n;i++){
  const G=load(),M=G.M;G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:-1,demo:true,halfLen:len,diff});G.setConditions('night');M.autoFlow=true;
  let st=0,px=0,pz=0;
  for(let k=0;k<240*len*2&&M.state!=='fulltime';k++){G.step(G.DT);
    for(const e of M.events){if(e.type==='whiff')tot.whiff++;if(e.type==='kick')tot.kick++;if(e.type==='poke')tot.poke++;if(e.type==='tackle_fail')tot.tf++;if(e.type==='offside')tot.off++;if(e.type==='setpiece'&&e.kind==='throwin')tot.thr++}
    M.events.length=0;
    for(const p of M.players)if(!isFinite(p.x+p.z+p.face))throw new Error('NaN '+p.name+' '+p.state);
    if(Math.hypot(M.ball.x-px,M.ball.z-pz)>.5){px=M.ball.x;pz=M.ball.z;st=0}else if(++st===240*8)tot.stuck++}
  const s=M.stats,a=x=>x[0]+x[1];tot.g+=M.teams[0].score+M.teams[1].score;tot.sh+=a(s.shots);tot.on+=a(s.onT);tot.pa+=a(s.passA);tot.pc+=a(s.passC);tot.tk+=a(s.tackles);tot.f+=a(s.fouls);tot.co+=a(s.corners);
  last=M.teams.map(t=>t.score).join('-');console.log(last,M.state);
}
for(const k in tot)tot[k]=+(tot[k]/n).toFixed(1);console.log(JSON.stringify(tot),'pass%',(100*tot.pc/tot.pa).toFixed(0));
