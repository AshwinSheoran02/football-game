// ================= UI: input, HUD, menus, match flow, main loop =================
const TOUCH=matchMedia('(pointer:coarse)').matches||'ontouchstart' in window;
let userCond='night',matchKind='match';
let paused=false,acc=0,timeScale=1,slowT=0,mode='demo',userTeam=0,userDiff=1,userLen=420,lastRec=0;
let phase='live';const QS=new URLSearchParams(location.search),SPEED=+(QS.get('speed')||1),AUTO=QS.has('auto'),ZOOM=+(QS.get('zoom')||1); // live | replay | half | full
// ---------- input ----------
const KB={};const kstick={x:0,z:0};
const KEYMAP={ArrowDown:'A',ArrowRight:'B',ArrowLeft:'X',ArrowUp:'Y',ShiftLeft:'RT',KeyE:'LB',Space:'LB',ShiftRight:'LT',KeyC:'RB'};
const BTN={},prevBTN={};
function setBtn(b,v,src){BTN[b+'_'+src]=v}
addEventListener('keydown',e=>{
  if(e.repeat){if(KEYMAP[e.code]||/Key[WASD]/.test(e.code))e.preventDefault();return}
  auInit();
  if(e.code==='Escape'||e.code==='KeyP'){if(mode==='match'&&phase==='live')setPause(!paused);e.preventDefault();return}
  if(phase==='replay'){endReplay();return}
  KB[e.code]=true;if(KEYMAP[e.code]){setBtn(KEYMAP[e.code],true,'k');e.preventDefault()}
  if(/Key[WASD]|Space/.test(e.code))e.preventDefault();
});
addEventListener('keyup',e=>{KB[e.code]=false;if(KEYMAP[e.code])setBtn(KEYMAP[e.code],false,'k')});
addEventListener('blur',()=>{for(const k in KB)KB[k]=false;for(const k in BTN)BTN[k]=false});
// keyboard stick: 8 directions with acceleration so it behaves like an analogue stick
function kbStick(dt){
  const tx=(KB.KeyD?1:0)-(KB.KeyA?1:0),tz=(KB.KeyW?1:0)-(KB.KeyS?1:0);
  let l=Math.hypot(tx,tz);const gx=l?tx/l:0,gz=l?tz/l:0;
  const rate=l?9:14;
  kstick.x+=clamp(gx-kstick.x,-rate*dt,rate*dt);kstick.z+=clamp(gz-kstick.z,-rate*dt,rate*dt);
  // direction changes snap faster than magnitude ramps, so turns are crisp
  if(l){const m=Math.hypot(kstick.x,kstick.z);if(m>.05){kstick.x=gx*m;kstick.z=gz*m}}
}
// gamepad: standard mapping, EA FC defaults
const GPMAP=['A','B','X','Y','LB','RB','LT','RT'];
let gpStick={x:0,z:0},gpStart=false,gpBack=false;
function pollPad(){
  const pads=navigator.getGamepads?navigator.getGamepads():[];let gp=null;
  for(const p of pads)if(p&&p.connected){gp=p;break}
  if(!gp){gpStick.x=gpStick.z=0;return}
  let x=gp.axes[0]||0,y=gp.axes[1]||0;const m=Math.hypot(x,y),dz=.18;
  if(m<dz){x=y=0}else{const k=Math.min(1,(m-dz)/(1-dz))/m;x*=k;y*=k}
  gpStick.x=x;gpStick.z=-y;
  GPMAP.forEach((b,i)=>{const bt=gp.buttons[i];setBtn(b,!!(bt&&(bt.pressed||bt.value>.35)),'g')});
  const st=gp.buttons[9]&&gp.buttons[9].pressed;
  if(st&&!gpStart){auInit();if(phase==='replay')endReplay();else if(mode==='match'&&phase==='live')setPause(!paused);else if(mode==='demo'&&!$('#menu').classList.contains('hidden'))play()}
  gpStart=st;
  if(phase==='replay'&&gp.buttons.some(b=>b.pressed))endReplay();
}
// touch: joystick on the left (rim = sprint), Shoot / Pass / Through on the right, tap the pitch for a lofted pass
const TS={id:null,ox:0,oy:0,x:0,z:0,sprint:false,R:58};
function touchSetup(){
  $('#touch').classList.remove('hidden');
  const stick=$('#stick'),knob=$('#knob');
  cv.addEventListener('pointerdown',e=>{
    auInit();
    if(phase==='replay'){endReplay();return}
    if(mode!=='match'||paused)return;
    if(e.clientX<W*.42&&TS.id===null){
      TS.id=e.pointerId;TS.ox=e.clientX;TS.oy=e.clientY;stick.style.left=e.clientX+'px';stick.style.top=e.clientY+'px';cv.setPointerCapture(e.pointerId);
    }else if(e.clientX>=W*.42)tapPitch(e.clientX,e.clientY);
  });
  cv.addEventListener('pointermove',e=>{
    if(e.pointerId!==TS.id)return;
    let dx=e.clientX-TS.ox,dy=e.clientY-TS.oy;const d=Math.hypot(dx,dy);
    const m=Math.min(1,d/TS.R);
    TS.sprint=d>TS.R*.9;
    if(d>0){TS.x=dx/d*m;TS.z=-dy/d*m}
    const k=Math.min(d,TS.R)/(d||1);knob.style.transform=`translate(${dx*k}px,${dy*k}px)`;
    stick.classList.toggle('sprint',TS.sprint);
  });
  const end=e=>{if(e.pointerId!==TS.id)return;TS.id=null;TS.x=TS.z=0;TS.sprint=false;knob.style.transform='';stick.classList.remove('sprint')};
  cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
  // context buttons: attacking vs defending meaning
  const bind=(id,att,def)=>{
    const el=$(id);let held=null;
    el.addEventListener('pointerdown',e=>{e.preventDefault();auInit();if(phase==='replay'){endReplay();return}el.setPointerCapture(e.pointerId);held=defendingNow()?def:att;setBtn(held,true,'t');el.classList.add('on')});
    const up=e=>{if(held){setBtn(held,false,'t');held=null}el.classList.remove('on')};
    el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  };
  bind('#tbB','B','B');bind('#tbA','A','LB');bind('#tbY','Y','A');
}
function defendingNow(){
  const tm=M.teams[M.humanTeam];if(!tm)return false;const b=M.ball;
  if(M.state==='setp')return M.setp.team!==tm;
  return b.owner?b.owner.team!==tm:b.held?b.held.team!==tm:M.lastTouchTeam!==tm.idx;
}
function updTouchLabels(){
  const d=defendingNow();
  $('#tbB').textContent=d?'TACKLE':'SHOOT';$('#tbA').textContent=d?'SWITCH':'PASS';$('#tbY').textContent=d?'CONTAIN':'THROUGH';
}
// screen point -> pitch point (ray onto y=0)
function screenToPitch(sx,sy){
  const X=(sx-cam.cx)/cam.f,Y=(cam.cy-sy)/cam.f;
  // direction in camera space (x right, y up, z forward) -> world
  const dx=X,dy=Y*cam.cp-1*cam.sp,dz=Y*cam.sp+1*cam.cp;
  if(dy>=-1e-4)return null;
  const t=-cam.y/dy;return {x:cam.x+dx*t,z:cam.z+dz*t};
}
function tapPitch(sx,sy){
  const tm=M.teams[M.humanTeam],p=tm&&tm.ctrl;if(!p)return;
  const g=screenToPitch(sx,sy);if(!g)return;
  const near=()=>{let to=null,bd=9;for(const q of active(tm)){if(q===p)continue;const d=Math.hypot(q.x-g.x,q.z-g.z);if(d<bd){bd=d;to=q}}return to};
  if(M.state==='setp'&&M.setp.team===tm&&M.setp.t>.45){
    const sp=M.setp,aim={x:g.x-M.ball.x,z:g.z-M.ball.z},d=Math.hypot(aim.x,aim.z),to=near();
    const kind=sp.type==='throwin'?'long':sp.type==='goalkick'?'long':sp.type==='corner'||relX(tm,sp.x)>.4&&sp.type==='freekick'?'cross':'loft';
    takeSetPiece(kind,aim,clamp(d/45,.2,1),{to});return;
  }
  if(p.state==='gkhold'){gkDistribute(p,'gkkick',{x:g.x-p.x,z:g.z-p.z},.8,near());return}
  if(M.ball.owner===p&&canAct(p)){
    let to=null,bd=9;for(const q of active(tm)){if(q===p)continue;const d=Math.hypot(q.x-g.x,q.z-g.z);if(d<bd){bd=d;to=q}}
    const d=Math.hypot(g.x-p.x,g.z-p.z);
    startKick(p,{kind:'loft',power:clamp(d/45,.2,1),aim:{x:g.x-p.x,z:g.z-p.z},to},false);
    if(!to){p.kick.target={x:g.x,z:g.z}}
  }else if(defendingNow()){
    // tap a teammate to switch to him
    let best=null,bd=6;for(const q of active(tm)){if(q.isGK)continue;const d=Math.hypot(q.x-g.x,q.z-g.z);if(d<bd){bd=d;best=q}}
    if(best)setCtrl(tm,best);
  }
}
function gatherInput(dt){
  kbStick(dt);pollPad();
  let sx=kstick.x+gpStick.x+TS.x,sz=kstick.z+gpStick.z+TS.z;const m=Math.hypot(sx,sz);if(m>1){sx/=m;sz/=m}
  INP.sx=sx;INP.sz=sz;
  for(const b of GPMAP){
    const v=!!(BTN[b+'_k']||BTN[b+'_g']||BTN[b+'_t'])||(b==='RT'&&TS.sprint);
    if(v&&!prevBTN[b])INP.down[b]=true;
    if(!v&&prevBTN[b])INP.up[b]=true;
    INP.held[b]=v;prevBTN[b]=v;
  }
}
// ---------- HUD ----------
// Rush counts down. Shown as a seven-minute match whatever length you picked
function fmtClock(){
  const f=420/(M.fullLen||420);
  if(M.added&&!M.extra){const a=Math.max(0,Math.ceil((M.halfLen+M.addT-M.clock)*f));return '+0:'+String(Math.min(59,a)).padStart(2,'0')}
  const t=Math.max(0,Math.ceil((M.halfLen-M.clock)*f));
  return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}
const minOf=t=>Math.min(M.golden?99:9,Math.floor(t*420/(M.fullLen||420)/60)+1),goalMin=()=>minOf(M.extra?M.clock+M.fullLen:Math.min(M.clock,M.halfLen-.01));
function updHUD(){
  $('#sc').textContent=M.teams[0].score+' - '+M.teams[1].score;
  $('#clk').textContent=M.so?'PENS':M.golden?'GOLDEN':M.buzzer?'BUZZER':(M.extra?'ET'+M.etHalf+' ':'')+fmtClock();
  const bin=M.players.filter(p=>p.off&&p.sinT>0&&p.sinT<1e6);
  $('#bin').classList.toggle('hidden',!bin.length);
  $('#bin').textContent=bin.map(p=>p.name.toUpperCase()+'  0:'+String(Math.min(59,Math.ceil(p.sinT*420/(M.fullLen||420)))).padStart(2,'0')).join('   ');
}
// shoot-out tracker under the scoreboard: green scored, red missed, last five kicks each
function updPens(){
  const el=$('#pens');if(!M.so){el.classList.add('hidden');return}
  el.classList.remove('hidden');
  [0,1].forEach(i=>{
    $('#pn'+i).textContent=M.teams[i].cfg.short;
    const k=M.so.kicks[i],start=k.length>5?k.length-5:0;
    el.querySelectorAll('.pr')[i].querySelectorAll('i').forEach((d,j)=>{const r=k[start+j];d.className=r===true?'g':r===false?'m':''});
  });
}
function setupHUD(){
  M.teams.forEach((t,i)=>{$('#n'+i).textContent=t.cfg.short;$('#c'+i).style.background=t.cfg.kit.shirt});
}
let callT=0;
function callout(txt,cls,sub){
  const a=$('#callTxt'),b=$('#callSub');a.className='';b.className='';void a.offsetWidth;
  a.textContent=txt;a.className=(cls||'')+(txt.length>8?' long':'')+' go';b.textContent=sub||'';b.className='go';
}
let tagTimer=0;
function tag(txt,cls){const t=$('#tag');t.textContent=txt;t.className=cls||'';clearTimeout(tagTimer);tagTimer=setTimeout(()=>t.classList.add('hidden'),1600)}
function hint(txt){const h=$('#hint');if(!txt){h.classList.add('hidden');return}h.textContent=txt;h.classList.remove('hidden')}
let lastHint='';
function setHints(){
  const tm=M.teams[M.humanTeam],p=tm&&tm.ctrl;let h='';
  if(M.state==='setp'&&M.setp.team===tm){const t=M.setp.type;
    h=t==='penalty'?(TOUCH?'AIM WITH STICK · HOLD SHOOT FOR POWER':'AIM WITH STICK · HOLD B / → FOR POWER'):t==='freekick'?(TOUCH?'AIM · SHOOT, PASS OR TAP TO CROSS':'AIM · B SHOOT · A PASS · X CROSS'):t==='corner'?(TOUCH?'TAP THE BOX TO CROSS · PASS SHORT':'X CROSS · A SHORT'):t==='throwin'?(TOUCH?'PASS TO THROW · TAP FOR LONG':'A SHORT THROW · X LONG THROW'):t==='goalkick'?(TOUCH?'PASS SHORT · TAP TO GO LONG':'A SHORT · X LONG'):t==='kickoff'?(TOUCH?'PASS TO KICK OFF':'A / ↓ TO KICK OFF'):''}
  else if(M.state==='setp'&&M.setp.type==='penalty')h='KEEPER: HOLD THE STICK UP OR DOWN TO PICK A SIDE';
  else if(p&&p.state==='gkhold')h=TOUCH?'PASS TO THROW · TAP TO KICK':'A THROW · X KICK';
  if(h!==lastHint){lastHint=h;hint(h)}
}
// ---------- events -> sound, fx, callouts ----------
function handleEvents(){
  const live=mode==='match';
  for(const e of M.events){
    commEvent(e);
    switch(e.type){
      case 'kick':{const pw=clamp(e.power/30,0,1);sfx.kick(pw);if(e.p.anim)ring(M.ball.x,M.ball.y,M.ball.z,'rgba(255,255,255,.8)',pw>.7);if(pw>.75){cam.shake=Math.max(cam.shake,3)}break}
      case 'touch':sfx.touch();if(e.p.anim)animTouch(e.p,false);break;
      case 'control':if(e.p.anim)animTouch(e.p,true);break;
      case 'tackle_win':sfx.tackle();floatTxt(e.p.x,2.2,e.p.z,'TACKLE!','#c8f031',1);break;
      case 'shoulder':if(e.c.anim)animShoulder(e.c);break;
      case 'poke':sfx.tackle();break;
      case 'post':sfx.post();sfx.ooh();crowdCheer=Math.max(crowdCheer,.4);floatTxt(M.ball.x,3,M.ball.z,'WOODWORK!','#ffd23f');break;
      case 'save':floatTxt(e.p.x,3,e.p.z,'SAVE!','#ffffff');sfx.ooh();crowdCheer=Math.max(crowdCheer,.35);if(live)callout('SAVE!','');break;
      case 'net':{const gi=M.ball.x>0?1:0;netRip[gi]={a:clamp(e.v*.06,.15,.55),z:M.ball.z,y:M.ball.y,t:RT};sfx.net();break}
      case 'goal':{
        const tm=e.tm,sc=e.scorer;
        flash=.55;flashCol='255,255,255';cam.shake=8;crowdCheer=1.3;cheerSide=tm.idx===0?0:1;
        // home fans sit on the left (x<0)
        cheerSide=-1;sfx.cheer(1);sfx.whistle(1);confetti(goalX(tm),0);
        callout('GOAL!','lime',(sc?sc.name.toUpperCase()+'  ·  ':'')+goalMin()+"'");
        slowT=.9;updHUD();$('#sc').classList.remove('bump');void $('#sc').offsetWidth;$('#sc').classList.add('bump');
        goalReplay={t:M.T};break}
      case 'offside':sfx.whistle(1);callout('OFFSIDE','yel');break;
      case 'foul':sfx.whistle(1);floatTxt(e.victim.x,2.6,e.victim.z,'FOUL','#ff5a6e',1);break;
      case 'yellow':tag('YELLOW CARD  ·  '+e.p.name.toUpperCase(),'yel');break;
      case 'blue':sfx.whistle(1);callout('BLUE CARD','blu',e.p.name.toUpperCase()+' IS OUT FOR A MINUTE');break;
      case 'binback':tag(e.p.name.toUpperCase()+' IS BACK ON','neu');break;
      case 'launch_ready':if(live)callout('RACE!','lime','FIRST TO THE BALL');break;
      case 'launch':if(live){sfx.kick(1);sfx.whistle(1)}cam.shake=Math.max(cam.shake,3);dust(0,M.ball.z,8,1);break;
      case 'onetwo':floatTxt(e.p.x,2.4,e.p.z,'ONE-TWO','#c8f031',1);break;
      case 'buzzer':callout('BUZZER BEATER?','yel');break;
      case 'extratime':sfx.whistle(2);callout(e.half===1?'EXTRA TIME':'SECOND HALF','lime',e.half===1?'TWO HALVES, ONE MINUTE EACH':'OF EXTRA TIME');break;
      case 'golden':sfx.whistle(2);callout('GOLDEN GOAL','yel','NEXT GOAL WINS');break;
      case 'added':callout('+'+e.secs,'yel','SECONDS OF ADDED TIME');break;
      case 'setpiece':{
        const k=e.kind;
        if(k==='penalty'){callout('PENALTY!','red');sfx.whistle(1)}
        else if(k==='corner')tag('CORNER  ·  '+e.tm.cfg.short,'neu');
        else if(k==='freekick'&&!(e.opt&&e.opt.offside))tag('FREE KICK  ·  '+e.tm.cfg.short,'neu');
        else if(k==='goalkick')tag('GOAL KICK','neu');
        else if(k==='throwin')tag('THROW-IN  ·  '+e.tm.cfg.short,'neu');
        break}
      case 'timed':{const g=e.grade,col=g==='green'?'#3ee06b':g==='amber'?'#ffd23f':'#ff4d5e';ring(e.p.x,1.2,e.p.z,col,true);floatTxt(e.p.x,2.8,e.p.z,g==='green'?'GREEN TIMED':g==='amber'?'OK TIMING':'MISTIMED',col,1);flash=.18;flashCol=g==='green'?'62,224,107':g==='red'?'255,77,94':'255,210,63';g==='green'?sfx.green():g==='red'&&sfx.red();break}
      case 'halftime':sfx.whistle(2);break;
      case 'shootout':sfx.whistle(2);callout('PENALTIES','lime',callName(e.first).toUpperCase()+' SHOOT FIRST');updPens();break;
      case 'so_up':updPens();break;
      case 'so_kick':{
        updPens();updHUD();
        if(e.scored){sfx.cheer(.7);crowdCheer=1;flash=.3;flashCol='255,255,255';netRip[1]={a:.4,z:M.ball.z,y:M.ball.y,t:RT};callout('SCORED!','lime',e.p.name.toUpperCase())}
        else{sfx.ooh();crowdCheer=Math.max(crowdCheer,.4);callout(e.how==='saved'?'SAVED!':'MISSED!',e.how==='saved'?'':'red',(e.how==='saved'?e.keeper:e.p).name.toUpperCase())}
        break}
      case 'fulltime':sfx.whistle(3);break;
      case 'callrun':floatTxt(e.p.x,2.2,e.p.z,'RUN!','#c8f031',1);break;
    }
  }
  M.events.length=0;
}
// ---------- replay ----------
let goalReplay=null;
function startReplay(){
  const t1=goalReplay.t+.6,t0=t1-4.6;
  RP.list=RP.buf.filter(s=>s.t>=t0&&s.t<=t1);
  if(RP.list.length<10){afterGoalFlow();return}
  RP.on=true;RP.u=0;RP.dur=(RP.list[RP.list.length-1].t-RP.list[0].t)/.5;phase='replay';
  cam.replay=1;cam.y=3.6;cam.span=17;{const s0=RP.list[0];cam.x=s0.bx;cam.lz=s0.bz}
  hint('');
}
function endReplay(){if(!RP.on)return;RP.on=false;cam.replay=0;applyCam();phase='live';afterGoalFlow()}
function applyCam(){const c=CAMS[camMode];cam.y=c.y;cam.z=c.z;cam.lz=2;cam.span=c.span}
function afterGoalFlow(){goalReplay=null;afterGoal();sfx.whistle(1)}
// ---------- camera ----------
function updCamera(dt){
  const b=M.ball;
  if(RP.on){
    const s=RP.list,tt=RP.u*(s.length-1),i=Math.min(s.length-2,Math.floor(tt)),u=tt-i;
    const bx=lerp(s[i].bx,s[i+1].bx,u),bz=lerp(s[i].bz,s[i+1].bz,u);
    cam.x=lerp(cam.x,bx,Math.min(1,dt*3));cam.lz=lerp(cam.lz,bz,Math.min(1,dt*3));cam.z=Math.min(cam.lz-18,-HW-4);
    return;
  }
  const C=CAMS[camMode];let tx=b.x,span=C.span/ZOOM;
  // tilt toward the ball's side of the pitch (and a little ahead of a carrier)
  {const c2=b.owner||b.held;const bzT=b.z+(c2?c2.vz*.4:0);cam.bz=lerp(cam.bz,bzT,Math.min(1,dt*2.2))}
  const car=b.owner||b.held;
  if(car){const sp=Math.hypot(car.vx,car.vz);tx+=car.team.dir*clamp(sp/7,.2,1)*4;if(car.sprint&&sp>7&&relX(car.team,car.x)>-.2)span=C.fast}
  else if(Math.hypot(b.vx,b.vz)>8)tx+=b.vx*.35;
  if(M.state==='setp'&&M.setp){
    const sp=M.setp;
    if(sp.type==='corner'){tx=sgn(sp.x)*(HL-12);span=C.span*.95}
    else if(sp.type==='penalty'){tx=goalX(sp.team)-sp.team.dir*8;span=C.span*.7}
    else if(sp.type==='freekick'&&sp.wall){tx=(sp.x+goalX(sp.team))/2;span=C.span*.85}
  }
  if(W<H*1.2)span*=.88;
  cam.spanT=span;cam.span=lerp(cam.span,cam.spanT,Math.min(1,dt*1.2));
  const lim=Math.max(0,HL+6-cam.span/2);tx=clamp(tx,-lim,lim);
  const k=Math.min(1,dt*(Math.hypot(b.vx,b.vz)>12?3.5:2.4));
  cam.x=lerp(cam.x,tx,k);
}
// ---------- screens ----------
function segInit(id,cb){$(id).addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;sfx.click();$(id).querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));cb(b.dataset.v)})}
function buildTeamSeg(){
  const s=$('#teamSeg');s.innerHTML='';
  CONFIG.teams.forEach((t,i)=>{const b=document.createElement('button');b.dataset.v=i;b.textContent=(t.call||t.name).toUpperCase();b.className=i===userTeam?'on':'';s.appendChild(b)});
}
function statsTable(){
  const S2=M.stats,tp=S2.poss[0]+S2.poss[1]||1,L=i=>M.shots.filter(s=>s.tm===i&&!s.so),n=(i,...r)=>L(i).filter(s=>r.includes(s.res)).length;
  const pc=i=>S2.passA[i]?Math.round(100*S2.passC[i]/S2.passA[i])+'%':'0%',fast=i=>L(i).length?Math.round(Math.max(...L(i).map(s=>s.v))*3.6)+' KM/H':'-';
  const inside=i=>L(i).filter(s=>s.fx>HL-BOXD&&Math.abs(s.fu)<BOXW).length;
  const row=(t,f)=>[t,f(0),f(1)];
  const rows=[row('POSSESSION',i=>Math.round(100*S2.poss[i]/tp)+'%'),row('SHOTS',i=>L(i).length),row('ON TARGET',i=>n(i,'goal','saved')),row('OFF TARGET',i=>n(i,'off','post','short')),row('BLOCKED',i=>n(i,'blocked')),row('SHOTS IN THE BOX',inside),row('FASTEST SHOT',fast),
    row('SAVES',i=>n(1-i,'saved')),row('PASSES',i=>S2.passC[i]+'/'+S2.passA[i]),row('PASS ACCURACY',pc),row('TACKLES',i=>S2.tackles[i]),row('CORNERS',i=>S2.corners[i]),row('OFFSIDES',i=>S2.offs[i]),row('FOULS',i=>S2.fouls[i]),row('YELLOW / BLUE CARDS',i=>S2.yellows[i]+' / '+S2.blues[i])];
  return `<tr><td>${M.teams[0].cfg.short}</td><td></td><td>${M.teams[1].cfg.short}</td></tr>`+rows.map(r=>`<tr><td>${r[1]}</td><td>${r[0]}</td><td>${r[2]}</td></tr>`).join('');
}
// one team's shots: where each one went at the goal (as the shooter sees it) and where it was struck from
const SHOTC={goal:'#c8f031',saved:'#5aa2ff',post:'#ffd23f',off:'#ff5a6e',short:'#ff5a6e',blocked:'#9aa3c9'};
function shotMap(i,so){
  const all=M.shots.filter(s=>s.tm===i&&s.so===so),tm=M.teams[i];
  const order={goal:2,saved:1},list=[...all].sort((a,b)=>(order[a.res]||0)-(order[b.res]||0));
  // goal mouth, 28 px to the metre; shots that missed by a long way sit at the edge of the frame
  const X=u=>150+clamp(u,-5,5)*28,Y=y=>104-clamp(y,0.12,3.35)*28;
  let net='';for(let k=1;k<14;k++)net+=`M${X(-GW)+k*GW*4}  ${Y(GH)}V104`;for(let k=1;k<5;k++)net+=`M${X(-GW)} ${Y(GH)+k*GH*5.6}H${X(GW)}`;
  const dot=(x,y,s,r)=>s.res==='goal'?`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r+1}" fill="${SHOTC.goal}" stroke="#0a0f33" stroke-width="1.5"/>`:`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${SHOTC[s.res]}" fill-opacity=".9" stroke="#0a0f33" stroke-width="1.2"/>`;
  const mouth=list.filter(s=>s.u!=null&&s.res!=='blocked').map(s=>dot(X(s.u),Y(s.y),s,5)).join('');
  let h=`<h3>${tm.cfg.name.toUpperCase()}</h3><svg viewBox="0 0 300 112" role="img" aria-label="Where ${tm.cfg.name} shots went at the goal"><rect width="300" height="112" rx="8" fill="#141c56"/><rect y="104" width="300" height="8" fill="#2f9a50"/><path d="${net}" stroke="#fff" stroke-opacity=".16" fill="none"/><path d="M${X(-GW)} 104V${Y(GH)}H${X(GW)}V104" fill="none" stroke="#fff" stroke-width="4"/>${mouth}</svg>`;
  if(so)return h;
  // attacking half, goal at the top
  const k=300/(2*HW),PX=u=>150+u*k,PY=x=>5+(HL-x)*k*.62,box=(d,w)=>`M${PX(-w)} 5V${PY(HL-d)}H${PX(w)}V5`;
  h+=`<svg viewBox="0 0 300 ${(PY(0)+4).toFixed(0)}" role="img" aria-label="Where ${tm.cfg.name} shots were taken from"><rect width="300" height="200" rx="8" fill="#2f9a50"/><path d="M2 5H298M${PX(-GW)} 5H${PX(GW)}${box(BOXD,BOXW)}${box(SIXD,SIXW)}M2 ${PY(0)}H298" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.5"/><path d="M${PX(-GW)} 5H${PX(GW)}" stroke="#fff" stroke-width="5"/>${list.map(s=>dot(clamp(PX(s.fu),6,294),PY(clamp(s.fx,0,HL-.6)),s,4.5)).join('')}</svg>`;
  const g=all.filter(s=>s.res==='goal').map(s=>`${s.p.name} ${minOf(s.t)}'`).join(', ');
  return h+(g?`<p class="scr">${g}</p>`:'');
}
function startMatch(m){
  mode=m;phase='live';RP.on=false;RP.buf.length=0;cam.replay=0;goalReplay=null;
  const t0=CONFIG.teams[0],t1=CONFIG.teams[1];
  setupMatch(t0,t1,m==='demo'?{human:-1,demo:true,halfLen:240,diff:2}:{human:userTeam,halfLen:userLen,diff:userDiff,demo:AUTO,pens:true});
  setConditions(userCond);buildGrads();
  if(m==='match'&&matchKind==='pens'){M.events.length=0;startShootout()}
  updPens();$('#comm').classList.add('hidden');
  M.autoFlow=false;
  for(const p of M.players)initAnim(p);
  setupHUD();updHUD();
  // home end in the first team's colours, away end in the second's
  CROWD[10]=t0.kit.stripe||t0.kit.shirt;CROWD[11]=t1.kit.shirt;
  $('#hud').classList.toggle('hidden',m!=='match');measureHud();
  if(TOUCH)$('#touch').classList.toggle('hidden',m!=='match');
  hint(m==='match'&&!TOUCH?'WASD MOVE · ARROWS PASS/SHOOT · SHIFT SPRINT · SPACE SWITCH · ESC PAUSE':'');
  if(m==='match')setTimeout(()=>{if(!lastHint)hint('')},6000);
  cam.x=0;
}
function play(){sfx.click();$('#menu').classList.add('hidden');$('#endScr').classList.add('hidden');startMatch('match');sfx.whistle(1)}
function setPause(v){paused=v;$('#pauseScr').classList.toggle('hidden',!v)}
function toMenu(){setPause(false);['#endScr','#how'].forEach(s=>$(s).classList.add('hidden'));$('#menu').classList.remove('hidden');startMatch('demo')}
function showFull(){
  phase='full';const a=M.teams[0].score,b=M.teams[1].score,me=M.humanTeam;
  const my=M.teams[me].score,th=M.teams[1-me].score;
  let title=my>th?'YOU WIN':my<th?'YOU LOSE':'DRAW',score=a+'-'+b;
  if(M.golden)title=my>th?'YOU WIN ON A GOLDEN GOAL':'YOU LOSE ON A GOLDEN GOAL';
  if(M.forfeit)title=M.forfeit.idx===me?'YOU FORFEIT':'YOU WIN BY FORFEIT';
  if(M.so&&M.so.done){const k=M.so.kicks.map(x=>x.filter(Boolean).length);title=M.so.winner===me?'YOU WIN ON PENALTIES':'YOU LOSE ON PENALTIES';score=matchKind==='pens'?k[0]+'-'+k[1]:`${a}-${b} (${k[0]}-${k[1]} PENS)`}
  $('#endTitle').textContent=title;
  $('#endScore').textContent=score;$('#endWho').textContent=M.teams[0].cfg.name+'  v  '+M.teams[1].cfg.name+'  ·  '+DIFFS[M.diff].name;
  const pens=matchKind==='pens';$('#endStats').innerHTML=pens?'':statsTable();
  $('#shotA').innerHTML=shotMap(0,pens);$('#shotB').innerHTML=shotMap(1,pens);$('#endScr').scrollTop=0;
  $('#endScr').classList.remove('hidden');
}
function wireUI(){
  buildTeamSeg();
  applyCam();cam.dbgZoom=ZOOM>1;
  segInit('#teamSeg',v=>userTeam=+v);segInit('#diffSeg',v=>userDiff=+v);segInit('#lenSeg',v=>userLen=+v);
  // conditions show straight away on the match behind the menu
  segInit('#condSeg',v=>{userCond=v;setConditions(v);buildGrads()});
  segInit('#commSeg',v=>{COMM.mode=v});
  $('#playBtn').onclick=()=>{auInit();goFull();matchKind='match';play()};
  $('#pensBtn').onclick=()=>{auInit();goFull();matchKind='pens';play()};
  const openHow=()=>{sfx.click();$('#how').classList.remove('hidden')};
  $('#howBtn').onclick=openHow;$('#pHowBtn').onclick=openHow;
  $('#howClose').onclick=()=>{sfx.click();$('#how').classList.add('hidden')};
  $('#pauseBtn').onclick=()=>{if(phase==='live')setPause(true)};
  $('#resumeBtn').onclick=()=>{sfx.click();setPause(false)};
  $('#restartBtn').onclick=()=>{setPause(false);play()};
  $('#quitBtn').onclick=toMenu;
  $('#againBtn').onclick=()=>{$('#endScr').classList.add('hidden');play()};
  $('#menuBtn').onclick=toMenu;
  $('#muteBtn').onclick=()=>{auInit();AU.on=!AU.on;if(AU.m)AU.m.gain.value=AU.on?.7:0;$('#sndW').style.display=AU.on?'':'none'};
  if(TOUCH)touchSetup();
}
function goFull(){
  if(!TOUCH)return;
  const el=document.documentElement;
  try{const r=el.requestFullscreen&&el.requestFullscreen({navigationUI:'hide'});if(r&&r.then)r.then(()=>{try{screen.orientation.lock('landscape').catch(()=>{})}catch(e){}}).catch(()=>{})}catch(e){}
}
// ---------- loop ----------
function measureHud(){const h=$('#hud');hudTop=h.classList.contains('hidden')?0:$('#board').getBoundingClientRect().bottom}
function resize(){
  W=innerWidth;H=innerHeight;measureHud();DPR=Math.min(devicePixelRatio||1,W*H>600000?1.5:2);
  cv.width=cvBack.width=Math.round(W*DPR);cv.height=cvBack.height=Math.round(H*DPR);buildGrads();
}
addEventListener('resize',resize);
let lastF=performance.now(),fpsA=60;
function frame(now){
  requestAnimationFrame(frame);
  const rdt=clamp((now-lastF)/1000,0,.05);lastF=now;fpsA=lerp(fpsA,1/Math.max(rdt,.001),.05);
  if(paused||phase==='full'){render(0);return}
  gatherInput(rdt);
  if(slowT>0){slowT-=rdt;timeScale=lerp(timeScale,.35,Math.min(1,rdt*10))}else timeScale=lerp(timeScale,1,Math.min(1,rdt*3));
  if(RP.on){
    RP.u=Math.min(1,RP.u+rdt/RP.dur);
    RT+=rdt*.5;
    if(RP.u>=1)endReplay();
  }else{
    const dt=rdt*timeScale;
    acc+=dt*SPEED;let n=0;
    while(acc>=DT&&n<14*SPEED){acc-=DT;step(DT);n++;INP.down={};INP.up={}}
    if(n>=14*SPEED)acc=0;
    RT=M.T;
    handleEvents();
    for(const p of M.players)if(!p.off)updAnim(p,dt);
    if(M.T-lastRec>=1/RPF){lastRec=M.T;recordFrame()}
    // ball cosmetics
    const b=M.ball,bs=Math.hypot(b.vx,b.vy,b.vz);
    if(bs>14&&!b.owner){ballTrail.push({x:b.x,y:b.y,z:b.z});if(ballTrail.length>7)ballTrail.shift()}else if(ballTrail.length)ballTrail.shift();
    ballSpin+=dt*bs*1.2;
    crowdCheer=Math.max(0,crowdCheer-dt*.35);
    if(AU.amb)AU.amb.gain.setTargetAtTime(.05+crowdCheer*.06,AU.c.currentTime,.3);
    // flow
    if(M.state==='goal'&&goalReplay&&M.goalT>3){if(mode==='match')startReplay();else{goalReplay=null;afterGoal()}}
    else if(M.state==='goal'&&!goalReplay&&M.goalT>3)afterGoal();
    if(M.state==='fulltime'&&phase==='live'){if(mode==='match')showFull();else startMatch('demo')}
    if(mode==='match'){updHUD();if(TOUCH)updTouchLabels();setHints()}
  }
  updCamera(rdt);
  render(rdt);
}
buildCrowd();resize();gxInit();wireUI();startMatch('demo');
window.__dbg={M,startMatch,CONFIG,INP,cam,GX,get fps(){return fpsA}};
requestAnimationFrame(frame);
