import {load} from './load.mjs';
const G=load();const {M,INP,step,DT}=G;
const types=[['throwin',10,-34.3,'A'],['throwin',10,34.3,'X'],['corner',52.1,-33.6,'X'],['goalkick',-47,5,'A'],['goalkick',-47,5,'X'],['freekick',30,6,'B'],['freekick',0,6,'A'],['penalty',0,0,'B'],['kickoff',0,0,'A']];
for(const [ty,x,z,btn] of types){
  G.setupMatch(G.CONFIG.teams[0],G.CONFIG.teams[1],{human:0,halfLen:9999,diff:1});
  if(ty==='kickoff')G.kickoffSetup(0);else G.setPiece(ty,M.teams[0],x,z);
  for(let i=0;i<150;i++)step(DT);
  INP.sx=.3;INP.sz=.2;INP.down={[btn]:1};INP.held={[btn]:1};step(DT);INP.down={};for(let i=0;i<60;i++)step(DT);INP.held={};INP.up={[btn]:1};step(DT);INP.up={};
  const evs=[];for(let i=0;i<240*3;i++){step(DT);for(const e of M.events)if(['kick','control','goal','save','catch','setpiece','offside','post'].includes(e.type))evs.push(e.type+(e.kind?':'+e.kind:'')+(e.p?':'+e.p.name:''));M.events.length=0}
  console.log(ty.padEnd(9),btn,M.state.padEnd(5),evs.slice(0,6).join(' '));
}
