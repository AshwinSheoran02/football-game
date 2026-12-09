import {load} from './load.mjs';
const G=load();const {M,step,DT}=G;
const diff=+(process.argv[2]??2),half=+(process.argv[3]??300);
G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:-1,demo:true,halfLen:half,diff});
M.autoFlow=true;
const cnt={};let t=0,lastState='',stuck=0,lastBall=[0,0],ph=0;
const t0=Date.now();
while(M.state!=='fulltime'&&t<2*half*3){
  step(DT);t+=DT;
  for(const e of M.events){cnt[e.type]=(cnt[e.type]||0)+1;if(['goal','setpiece','offside','yellow','red','halftime'].includes(e.type)&&process.argv[4])console.log(t.toFixed(1),M.half,e.type,e.type==='setpiece'?e.kind+':'+(e.tm?.cfg.short||''):'',e.type==='goal'?M.teams.map(x=>x.score).join('-'):'')}
  M.events.length=0;
  const b=M.ball;if(Math.hypot(b.x-lastBall[0],b.z-lastBall[1])<.01)stuck+=DT;else stuck=0;lastBall=[b.x,b.z];
  if(stuck>12){console.log('STUCK',t.toFixed(1),M.state,b.owner?.name,b.held?.name,M.setp?.type,b.x.toFixed(1),b.z.toFixed(1));stuck=-999}
  if(!Number.isFinite(b.x)){console.log('NaN ball',t);break}
}
const S=M.stats;
console.log('score',M.teams.map(x=>x.cfg.short+' '+x.score).join(' - '),'sim s',t.toFixed(0),'wall ms',Date.now()-t0);
console.log('poss',S.poss.map(x=>(100*x/(S.poss[0]+S.poss[1])).toFixed(0)),'shots',S.shots,'onT',S.onT,'passes',S.passC.map((c,i)=>c+'/'+S.passA[i]),'tackles',S.tackles,'fouls',S.fouls,'yel',S.yellows,'corners',S.corners,'saves',S.saves);
console.log(JSON.stringify(cnt));
