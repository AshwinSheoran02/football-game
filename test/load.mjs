import fs from 'fs';import vm from 'vm';
export function load(){
  const dir=new URL('../src/',import.meta.url).pathname;
  const code=['core.js','core2.js','core3.js','core4.js'].map(f=>fs.readFileSync(dir+f,'utf8')).join('\n');
  const ctx={console,Math,Set,Object,Array,JSON};vm.createContext(ctx);
  vm.runInContext(code+'\n;globalThis.G={M,CONFIG,INP,step,setupMatch,kickoffSetup,setPiece,predict,receive,DT,HL,HW,GW,hyp,doAction,beginCharge,releaseCharge,setCtrl,takeSetPiece,intercept,stepBall,newBall,startShootout,setConditions,launchSetup,endPeriod,shoot:(p,x,y,z)=>kickBall(p,x,y,z,"shot")};',ctx);
  return ctx.G;
}
