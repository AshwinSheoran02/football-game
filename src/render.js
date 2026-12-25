// ================= RENDER: broadcast camera, stadium, pitch, players =================
const $=s=>document.querySelector(s);
// three layers: stadium behind, the WebGL ground in the middle, everything else in front
const cv=$('#cv'),cvBack=$('#cvBack'),fctx=cv.getContext('2d'),bctx=cvBack.getContext('2d',{alpha:false});
let ctx=fctx;
const OUTL='#0b1030';
let W=0,H=0,DPR=1,RT=0;
// Tele Broadcast: fixed rail high in the main stand, panning along the touchline
// one camera: high broadcast. It pans along the touchline and tilts with the play so the HUD never covers it
const CAMS=[{n:'HIGH',y:29,z:-50,span:41,fast:45}];
let camMode=0,hudTop=0;
const cam={x:0,y:29,z:-50,lz:2,bz:0,pitch:.18,f:1000,cx:0,cy:0,sp:0,cp:0,ox:0,oy:0,shake:0,span:44,spanT:44,tx:0,replay:0};
function proj(x,y,z){
  const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z;
  const zc=Math.max(.5,-dy*cam.sp+dz*cam.cp),yc=dy*cam.cp+dz*cam.sp,s=cam.f/zc;
  return {x:cam.cx+dx*s+cam.ox,y:cam.cy-yc*s+cam.oy,s,zc};
}
const P=p=>proj(p.x,p.y,p.z);
function fitCam(){
  const d=cam.lz-cam.z;
  cam.pitch=Math.atan2(cam.y,d);cam.sp=Math.sin(cam.pitch);cam.cp=Math.cos(cam.pitch);
  const zc=(y,z)=>-(y-cam.y)*cam.sp+(z-cam.z)*cam.cp,yc=(y,z)=>(y-cam.y)*cam.cp+(z-cam.z)*cam.sp;
  const fr=yc(0,HW)/zc(0,HW),nr=yc(0,-HW)/zc(0,-HW),dist=Math.hypot(d,cam.y);
  cam.f=W*dist/cam.span;
  cam.cx=W/2;
  if(cam.replay){cam.cy=H*.55;return}
  // the pitch lives between the bottom of the HUD and the bottom of the screen;
  // when it is taller than that, tilt toward the side of the pitch the ball is on
  const top=hudTop+Math.max(24,H*.07),bot=H*.96;
  // short, wide screens (phones in landscape) zoom out so at least ~65% of the pitch's depth is on screen
  if(!cam.dbgZoom)cam.f=Math.min(cam.f,(bot-top)/(.78*(fr-nr)));
  const cyNear=bot+nr*cam.f,cyFar=top+fr*cam.f;
  if(cam.dbgZoom){const z0=M.ball.z;cam.cy=H*.6+yc(0,z0)/zc(0,z0)*cam.f;return}
  if(cyFar<=cyNear)cam.cy=cyNear;
  else{const t=clamp((cam.bz+HW*.55)/(HW*1.1),0,1);cam.cy=lerp(cyNear,cyFar,t)}
}

// ---------- audio ----------
const AU={c:null,on:true,nb:null,m:null,amb:null};
function auInit(){
  if(AU.c){if(AU.c.state==='suspended')AU.c.resume().catch(()=>{});return}
  try{
    const C=window.AudioContext||window.webkitAudioContext;AU.c=new C();
    AU.m=AU.c.createGain();AU.m.gain.value=AU.on?.7:0;AU.m.connect(AU.c.destination);
    const n=AU.c.sampleRate*2,b=AU.c.createBuffer(1,n,AU.c.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=Math.random()*2-1;AU.nb=b;
    // pink and brown noise: warmer, no hiss, closer to a crowd than to TV static
    const pb=AU.c.createBuffer(1,n,AU.c.sampleRate),pd=pb.getChannelData(0),bb=AU.c.createBuffer(1,n,AU.c.sampleRate),bd=bb.getChannelData(0);
    let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0,last=0;
    for(let i=0;i<n;i++){const w=Math.random()*2-1;
      b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.969*b2+w*.153852;b3=.8665*b3+w*.3104856;b4=.55*b4+w*.5329522;b5=-.7616*b5-w*.016898;
      pd[i]=(b0+b1+b2+b3+b4+b5+b6+w*.5362)*.11;b6=w*.115926;
      last=(last+.02*w)/1.02;bd[i]=last*3.5}
    AU.pb=pb;AU.bb=bb;
    // stadium bed: low crowd murmur that breathes slowly
    const s=AU.c.createBufferSource();s.buffer=bb;s.loop=true;
    const lp=AU.c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=700;
    const hp=AU.c.createBiquadFilter();hp.type='highpass';hp.frequency.value=110;
    const g=AU.c.createGain();g.gain.value=.05;
    const lfo=AU.c.createOscillator(),lg=AU.c.createGain();lfo.frequency.value=.07;lg.gain.value=.018;lfo.connect(lg);lg.connect(g.gain);lfo.start();
    const s2=AU.c.createBufferSource();s2.buffer=pb;s2.loop=true;
    const f2=AU.c.createBiquadFilter();f2.type='bandpass';f2.frequency.value=520;f2.Q.value=1.1;
    const g2=AU.c.createGain();g2.gain.value=.012;
    s.connect(hp);hp.connect(lp);lp.connect(g);s2.connect(f2);f2.connect(g2);g2.connect(g);g.connect(AU.m);s.start();s2.start(0,.7);AU.amb=g;
  }catch(e){AU.c=null}
}
function tone(f,dur,vol,type,f2,delay=0){
  if(!AU.c)return;const t=AU.c.currentTime+delay;
  const o=AU.c.createOscillator(),g=AU.c.createGain();o.type=type||'sine';
  o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+dur);
  o.connect(g);g.connect(AU.m);o.start(t);o.stop(t+dur+.02);
}
function noise(dur,vol,fq,q,delay=0,type='bandpass'){
  if(!AU.c)return;const t=AU.c.currentTime+delay;
  const s=AU.c.createBufferSource();s.buffer=AU.nb;
  const fl=AU.c.createBiquadFilter();fl.type=type;fl.frequency.value=fq;fl.Q.value=q;
  const g=AU.c.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+dur);
  s.connect(fl);fl.connect(g);g.connect(AU.m);s.start(t,Math.random()*1.5);s.stop(t+dur+.02);
}
const sfx={
  kick(p){p=clamp(p,0,1);tone(120,.09,.3+.4*p,'sine',55);noise(.05,.25+.35*p,1500,1.2)},
  touch(){tone(160,.05,.12,'sine',90);noise(.025,.06,900,1)},
  whistle(n=1){for(let i=0;i<n;i++){tone(2800,.22,.12,'square',2650,i*.3);tone(2950,.22,.06,'sine',2900,i*.3)}},
  post(){tone(820,.4,.25,'triangle',760);tone(1240,.3,.1,'sine',1200)},
  net(){noise(.3,.25,400,.6)},
  tackle(){noise(.12,.3,500,.8);tone(90,.12,.25,'sine',50)},
  click(){tone(720,.05,.12,'square',980)},
  green(){tone(880,.09,.15,'triangle',1320)},red(){tone(220,.15,.12,'square',160)},
  cheer(a){
    if(!AU.c)return;const t=AU.c.currentTime,d=1.4+a*2;
    const s=AU.c.createBufferSource();s.buffer=AU.pb;s.loop=true;
    const fl=AU.c.createBiquadFilter();fl.type='bandpass';fl.frequency.value=850;fl.Q.value=.8;
    const g=AU.c.createGain();g.gain.setValueAtTime(0,t);
    for(let k=0;k<d*20;k++){const env=Math.min(1,k/4)*(1-k/(d*20));g.gain.setValueAtTime(env*a*(.5+Math.random()*.35),t+k/20)}
    g.gain.linearRampToValueAtTime(0,t+d+.05);
    s.connect(fl);fl.connect(g);g.connect(AU.m);s.start(t,Math.random());s.stop(t+d+.1);
    const s3=AU.c.createBufferSource();s3.buffer=AU.bb;const l3=AU.c.createBiquadFilter();l3.type='lowpass';l3.frequency.value=500;const g3=AU.c.createGain();
    g3.gain.setValueAtTime(0,t);g3.gain.linearRampToValueAtTime(.35*a,t+.25);g3.gain.exponentialRampToValueAtTime(.001,t+d);
    s3.connect(l3);l3.connect(g3);g3.connect(AU.m);s3.start(t,Math.random());s3.stop(t+d+.1);
  },
  ooh(){tone(210,.8,.06,'sawtooth',170);tone(262,.8,.05,'sawtooth',205)}
};

// ---------- stadium ----------
const CROWD=['#e8384f','#ffffff','#2f6bff','#ffd23f','#c8f031','#ff8c42','#8b4dff','#1fc7a6','#ff5fa2','#5ad1ff','#ff6a3d','#2fd1c4'];
const CSKIN=['#f1c9a5','#d49a6a','#a5693f','#6e4226','#e8b892'];
const CHAIR=['#1b1208','#3a2414','#d9a441','#111111','#7a4a2e'];
const rows=[];
function buildCrowd(){
  rows.length=0;
  const BZ=HW+9;
  for(let r=15;r>=0;r--){
    const row={kind:'back',r,z:BZ+r*1.1,y:1.4+r*.72,ppl:[]};
    for(let x=-78;x<=78;x+=.82)if(Math.random()<.9)row.ppl.push(person(x+rnd(-.12,.12),row.y,row.z+.5,x));
    rows.push(row);
  }
  for(const sd of [1,-1])for(let r=11;r>=0;r--){
    const row={kind:'end',sd,r,x:sd*(HL+10+r*1.1),y:1.3+r*.72,ppl:[]};
    for(let z=-HW-10;z<=HW+10;z+=.72)if(Math.random()<.88)row.ppl.push(person(row.x+sd*.5,row.y,z+rnd(-.1,.1),sd*60));
    rows.push(row);
  }
}
function person(x,y,z,side){
  // home fans on the left, away fans on the right, neutrals mixed in
  let s=(Math.random()*CROWD.length)|0;const r=Math.random();
  if(r<.45)s=side<0?10:11;else if(r<.55)s=1;
  return {x,y,z,s,k:(Math.random()*CSKIN.length)|0,h:Math.random()<.6?(Math.random()*CHAIR.length)|0:-1,ph:Math.random()*6.28,amp:rnd(.6,1.2),side:x<0?0:1};
}
function quad(pts,col){const q=pts.map(a=>proj(a[0],a[1],a[2]));ctx.beginPath();ctx.moveTo(q[0].x,q[0].y);for(let i=1;i<q.length;i++)ctx.lineTo(q[i].x,q[i].y);ctx.closePath();ctx.fillStyle=col;ctx.fill()}
let crowdCheer=0,cheerSide=-1;
function drawCrowdRow(row){
  const pr=[];
  for(const p of row.ppl){
    const ch=cheerSide<0||p.side===cheerSide?crowdCheer:crowdCheer*.25;
    const j=ch>.05?Math.max(0,Math.sin(RT*13+p.ph))*.35*ch*p.amp:Math.sin(RT*1.6+p.ph)*.015;
    const c=proj(p.x,p.y+j,p.z);
    if(c.x<-20||c.x>W+20||c.y<-30||c.y>H+10){pr.push(null);continue}
    pr.push(c);
  }
  const bw=.46,bh=.5,hs=.28;
  for(let ci=0;ci<CROWD.length;ci++){
    ctx.beginPath();let any=false;
    for(let i=0;i<pr.length;i++){const c=pr[i];if(!c||row.ppl[i].s!==ci)continue;any=true;ctx.rect(c.x-bw*c.s/2,c.y-bh*c.s,bw*c.s,bh*c.s)}
    if(any){ctx.fillStyle=CROWD[ci];ctx.fill()}
  }
  for(let ki=0;ki<CSKIN.length;ki++){
    ctx.beginPath();let any=false;
    for(let i=0;i<pr.length;i++){const c=pr[i];if(!c||row.ppl[i].k!==ki)continue;any=true;
      ctx.rect(c.x-hs*c.s/2,c.y-(bh+hs+.03)*c.s,hs*c.s,hs*c.s);
      if(crowdCheer>.3&&(i%3)){const aw=.08*c.s,ah=.36*c.s,ay=c.y-bh*c.s-ah*.8;ctx.rect(c.x-bw*c.s/2-aw*.2,ay,aw,ah);ctx.rect(c.x+bw*c.s/2-aw*.8,ay,aw,ah)}
    }
    if(any){ctx.fillStyle=CSKIN[ki];ctx.fill()}
  }
  for(let hi=0;hi<CHAIR.length;hi++){
    ctx.beginPath();let any=false;
    for(let i=0;i<pr.length;i++){const c=pr[i];if(!c||row.ppl[i].h!==hi)continue;any=true;ctx.rect(c.x-hs*c.s/2,c.y-(bh+hs+.05)*c.s,hs*c.s,hs*.42*c.s)}
    if(any){ctx.fillStyle=CHAIR[hi];ctx.fill()}
  }
}
let skyG=null,vigG=null;
// look of each match condition: sky, grass stripes, floodlight strength, vignette
const LOOKS={
  night:{sky:['#050822','#111a52'],grass:['#2a9044','#2f9a4a'],apron:'#1d7a3a',flood:1,vig:.5,pool:.07},
  day:{sky:['#5fb4f2','#cdeeff'],grass:['#3aa84f','#41b257'],apron:'#2f9446',flood:.12,vig:.18,pool:.03},
  rain:{sky:['#0a0f24','#2a3350'],grass:['#22843d','#268c42'],apron:'#1a6a33',flood:.85,vig:.6,pool:.12},
};
const look=()=>LOOKS[M.cond]||LOOKS.night;
function buildGrads(){
  const L=look();
  skyG=ctx.createLinearGradient(0,0,0,H*.45);skyG.addColorStop(0,L.sky[0]);skyG.addColorStop(1,L.sky[1]);
  vigG=ctx.createRadialGradient(W/2,H*.55,Math.min(W,H)*.45,W/2,H*.55,Math.max(W,H)*.85);
  vigG.addColorStop(0,'rgba(4,6,30,0)');vigG.addColorStop(1,`rgba(4,6,30,${L.vig})`);
}
// rain falls in screen space, in front of everything
const weather=[];
function drawWeather(dt){
  if(M.cond!=='rain'){weather.length=0;return}
  const n=Math.round(W*H/5200);
  while(weather.length<n)weather.push({x:Math.random()*W,y:Math.random()*H,s:.6+Math.random()*.8,ph:Math.random()*6.3});
  weather.length=n;
  ctx.strokeStyle='rgba(200,215,255,.38)';ctx.lineWidth=1.2;ctx.beginPath();
  for(const d of weather){d.y+=dt*900*d.s;d.x-=dt*160*d.s;if(d.y>H){d.y-=H+20;d.x=Math.random()*W*1.1}if(d.x<-10)d.x+=W;
    ctx.moveTo(d.x,d.y);ctx.lineTo(d.x+3.5*d.s,d.y-16*d.s)}
  ctx.stroke();
}
const SPONS=[['FINAL WHISTLE','#c8f031'],['VOLT ENERGY','#ffffff'],['NORTHLINE BANK','#c8f031'],['KICKSHOP','#ffffff'],['ORBIT AIR','#c8f031'],['PITCHSIDE TV','#ffffff']];
function wallText(x,y,z,txt,col,hM,sideX){
  const c=proj(x,y,z),c2=proj(x,y+hM,z),sy=Math.abs(c.y-c2.y)/hM;
  if(c.x<-200||c.x>W+200)return;
  ctx.save();ctx.translate(c.x,c.y);
  if(sideX){const c3=proj(x,y,z+1);ctx.transform((c3.x-c.x)/40,(c3.y-c.y)/40,0,sy/40,0,0)}else ctx.scale(c.s/40,sy/40);
  ctx.font='30px Anton, Impact, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=col;ctx.fillText(txt,0,0);ctx.restore();
}
function drawStadium(){
  ctx.fillStyle=skyG;ctx.fillRect(0,0,W,H);
  // floodlight banks on the far side
  for(const sx of [-1,1]){
    const c=proj(sx*(HL+12),40,HW+34);
    const gr=ctx.createRadialGradient(c.x,c.y,0,c.x,c.y,W*.5);
    const fl=look().flood;gr.addColorStop(0,`rgba(220,235,255,${.32*fl})`);gr.addColorStop(.25,`rgba(150,180,255,${.09*fl})`);gr.addColorStop(1,'rgba(150,180,255,0)');
    ctx.fillStyle=gr;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#e9f0ff';for(let i=0;i<6;i++)for(let j=0;j<3;j++){const q=proj(sx*(HL+12)+(i-2.5)*1.6,40+j*1.4,HW+34);ctx.fillRect(q.x-.6*q.s,q.y-.5*q.s,1.2*q.s,1*q.s)}
    const a=proj(sx*(HL+12),0,HW+34),b=proj(sx*(HL+12),39,HW+34);ctx.strokeStyle='#1a2462';ctx.lineWidth=Math.max(2,.8*a.s);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  }
  // roof edge
  const top=rows.filter(r=>r.kind==='back');
  quad([[-90,top[0].y+5,top[0].z+3],[90,top[0].y+5,top[0].z+3],[90,top[0].y+3.4,top[0].z+1],[-90,top[0].y+3.4,top[0].z+1]],'#0a1038');
  quad([[-90,top[0].y+3.4,top[0].z+1.2],[90,top[0].y+3.4,top[0].z+1.2],[90,0,HW+8],[-90,0,HW+8]],'#0d1546');
  for(const row of top){
    quad([[-80,row.y,row.z],[80,row.y,row.z],[80,row.y,row.z+1.1],[-80,row.y,row.z+1.1]],row.r%2?'#18235f':'#141e56');
    quad([[-80,row.y-.72,row.z],[80,row.y-.72,row.z],[80,row.y,row.z],[-80,row.y,row.z]],'#0e1749');
    drawCrowdRow(row);
  }
  // stands behind the goals (only drawn when in view)
  for(const sd of [1,-1]){
    const edge=proj(sd*(HL+10),0,0);if(sd>0?edge.x>W+50:edge.x<-50)continue;
    for(const row of rows.filter(r=>r.kind==='end'&&r.sd===sd)){
      const x0=row.x,x1=row.x+sd*1.1;
      quad([[x0,row.y,-HW-12],[x0,row.y,HW+12],[x1,row.y,HW+12],[x1,row.y,-HW-12]],row.r%2?'#18235f':'#141e56');
      quad([[x0,row.y-.72,-HW-12],[x0,row.y-.72,HW+12],[x0,row.y,HW+12],[x0,row.y,-HW-12]],'#0e1749');
      drawCrowdRow(row);
    }
  }
}
// grass with mowing stripes, lines, boards
let pitchCache=null;
function drawPitch(){
  const LK=look(),gpu=gxDraw(dtFrame);
  if(!gpu){
    quad([[-HL-16,0,-HW-14],[HL+16,0,-HW-14],[HL+16,0,HW+8],[-HL-16,0,HW+8]],LK.apron);
    // stripes
    const n=14,w=2*HL/n;
    for(let i=0;i<n;i++){const x0=-HL+i*w;quad([[x0,0,-HW],[x0+w,0,-HW],[x0+w,0,HW],[x0,0,HW]],i%2?LK.grass[1]:LK.grass[0])}
    // light pool
    const c=proj(cam.x,0,0),gr=ctx.createRadialGradient(c.x,c.y,0,c.x,c.y,Math.max(W,H)*.6);
    gr.addColorStop(0,`rgba(255,255,255,${LK.pool})`);gr.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gr;ctx.fillRect(0,0,W,H);
  }
  // boards: far touchline and behind goals
  const BZ=HW+4.5;
  quad([[-HL-14,0,BZ],[HL+14,0,BZ],[HL+14,.95,BZ],[-HL-14,.95,BZ]],'#0c1445');
  quad([[-HL-14,.88,BZ-.02],[HL+14,.88,BZ-.02],[HL+14,.95,BZ-.02],[-HL-14,.95,BZ-.02]],'#c8f031');
  for(let i=0;i<8;i++){const x=-HL-.3+i*9.2,sp=SPONS[i%SPONS.length];wallText(x,.47,BZ-.03,sp[0],sp[1],.95)}
  for(const sd of [1,-1]){
    const x=sd*(HL+5.5);
    quad([[x,0,-HW-6],[x,0,HW+4.5],[x,.95,HW+4.5],[x,.95,-HW-6]],'#0b1342');
    quad([[x,.88,-HW-6],[x,.88,HW+4.5],[x,.95,HW+4.5],[x,.95,-HW-6]],'#c8f031');
    for(let i=0;i<3;i++)wallText(x-sd*.03,.47,-HW+6+i*16,SPONS[(i+sd+6)%SPONS.length][0],SPONS[(i+2)%SPONS.length][1],.95,1);
  }
  if(gpu)return;
  // lines (quads on the ground so they foreshorten)
  const L=[],lw=.12;
  const seg=(x0,z0,x1,z1)=>{const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz),nx=-dz/l*lw/2,nz=dx/l*lw/2;L.push([[x0+nx,z0+nz],[x1+nx,z1+nz],[x1-nx,z1-nz],[x0-nx,z0-nz]])};
  const arc=(cx,cz,r,a0,a1,k=40)=>{for(let i=0;i<k;i++){const t0=a0+(a1-a0)*i/k,t1=a0+(a1-a0)*(i+1)/k;seg(cx+Math.sin(t0)*r,cz+Math.cos(t0)*r,cx+Math.sin(t1)*r,cz+Math.cos(t1)*r)}};
  seg(-HL,-HW,HL,-HW);seg(-HL,HW,HL,HW);seg(-HL,-HW,-HL,HW);seg(HL,-HW,HL,HW);seg(0,-HW,0,HW);
  arc(0,0,CR,0,6.2832,48);
  for(const s of [-1,1])for(let z=-HW+.9;z<HW;z+=1.8)seg(s*THIRD,z-.45,s*THIRD,z+.45);
  for(const s of [-1,1]){
    const gx=s*HL;
    seg(gx,-BOXW,gx-s*BOXD,-BOXW);seg(gx-s*BOXD,-BOXW,gx-s*BOXD,BOXW);seg(gx-s*BOXD,BOXW,gx,BOXW);
    seg(gx,-SIXW,gx-s*SIXD,-SIXW);seg(gx-s*SIXD,-SIXW,gx-s*SIXD,SIXW);seg(gx-s*SIXD,SIXW,gx,SIXW);
    const px=gx-s*PENX,da=Math.acos((BOXD-PENX)/CR);
    arc(px,0,CR,-s*Math.PI/2-da,-s*Math.PI/2+da,16);
    for(const zs of [-1,1])arc(gx,zs*HW,1,zs>0?(s>0?Math.PI:Math.PI/2):(s>0?-Math.PI/2:0),zs>0?(s>0?Math.PI*1.5:Math.PI):(s>0?0:Math.PI/2),6);
  }
  ctx.beginPath();
  for(const q of L){const a=q.map(v=>proj(v[0],0,v[1]));ctx.moveTo(a[0].x,a[0].y);ctx.lineTo(a[1].x,a[1].y);ctx.lineTo(a[2].x,a[2].y);ctx.lineTo(a[3].x,a[3].y);ctx.closePath()}
  ctx.fillStyle='rgba(244,248,255,.9)';ctx.fill();
  // spots
  for(const q of [[0,0],[HL-PENX,0],[-HL+PENX,0]]){const e=groundEllipse(q[0],q[1],.18,.18);ctx.fillStyle='#f4f8ff';ctx.beginPath();ctx.ellipse(e[0],e[1],e[2],e[3],0,0,7);ctx.fill()}
}
function groundEllipse(x,z,rx,rz){
  const c=proj(x,0,z),a=proj(x+rx,0,z),b=proj(x,0,z+rz);
  return [c.x,c.y,Math.abs(a.x-c.x),Math.max(.5,Math.abs(b.y-c.y))];
}
function shadow(x,z,rx,rz,al){const e=groundEllipse(x,z,rx,rz);ctx.fillStyle=`rgba(4,30,14,${al})`;ctx.beginPath();ctx.ellipse(e[0],e[1],e[2],e[3],0,0,7);ctx.fill()}
// ---------- goals ----------
const netRip=[{a:0,z:0,y:1,t:-9},{a:0,z:0,y:1,t:-9}];
const ND=1.9;
function netOff(gi,z,y,depthK){
  const r=netRip[gi],age=RT-r.t;if(age>1.6||age<0)return 0;
  const d=Math.hypot(z-r.z,(y-r.y)*1.2);
  return r.a*Math.exp(-d*d/2.5)*Math.exp(-age*2.6)*Math.sin(age*18-d*3)*depthK;
}
function goalParts(gi){
  const s=gi?1:-1,gx=s*HL;
  const out=[];
  const NP2=(z,y,k)=>{const o=netOff(gi,z,y,k);return proj(gx+s*(ND*(1-.25*y/GH)*k+o),y,z)};
  // back net + roof + far side net drawn behind players near it
  out.push({z:GW,d:()=>{
    ctx.strokeStyle='rgba(235,240,255,.5)';ctx.lineWidth=Math.max(.6,.03*proj(gx,0,0).s);ctx.beginPath();
    for(let z=-GW;z<=GW+.01;z+=.36){for(let k=0;k<=8;k++){const y=GH*k/8,q=NP2(z,y,1);k?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)}}
    for(let y=0;y<=GH+.01;y+=.3){for(let i=0;i<=20;i++){const z=-GW+i*2*GW/20,q=NP2(z,y,1);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)}}
    // roof
    for(let z=-GW;z<=GW+.01;z+=.36){const a=proj(gx,GH,z),b=NP2(z,GH,1);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)}
    // far side net
    for(let k=0;k<=6;k++){const t=k/6;const a=proj(gx+s*ND*t,0,GW),b=proj(gx+s*ND*t*(.75),GH,GW);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)}
    ctx.stroke();
    post(gx,GW);
    // net shadow (the ground shader draws its own)
    if(!GX.ok)quad([[gx,0,-GW],[gx+s*ND,0,-GW],[gx+s*ND,0,GW],[gx,0,GW]],'rgba(4,30,14,.18)');
  }});
  out.push({z:0,d:()=>{const a=proj(gx,GH,-GW),b=proj(gx,GH,GW),w=Math.max(2.5,.12*a.s);ctx.strokeStyle=OUTL;ctx.lineWidth=w+2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=w;ctx.stroke()}});
  out.push({z:-GW,d:()=>{
    ctx.strokeStyle='rgba(235,240,255,.45)';ctx.lineWidth=Math.max(.6,.03*proj(gx,0,0).s);ctx.beginPath();
    for(let k=0;k<=6;k++){const t=k/6;const a=proj(gx+s*ND*t,0,-GW),b=proj(gx+s*ND*t*.75,GH,-GW);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)}
    for(let y=0;y<=GH;y+=.4){const a=proj(gx,y,-GW),b=proj(gx+s*ND*(1-.25*y/GH),y,-GW);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)}
    ctx.stroke();post(gx,-GW);
  }});
  return out;
}
function post(x,z){const a=proj(x,0,z),b=proj(x,GH+.06,z),w=Math.max(2.5,.12*a.s);ctx.strokeStyle=OUTL;ctx.lineWidth=w+2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=w;ctx.stroke()}
// corner flags
function flagParts(){
  const out=[];
  for(const sx of [-1,1])for(const sz of [-1,1])out.push({z:sz*HW,d:()=>{
    const a=proj(sx*HL,0,sz*HW),b=proj(sx*HL,1.5,sz*HW);ctx.strokeStyle='#f0f0f0';ctx.lineWidth=Math.max(1,.04*a.s);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    const w=Math.sin(RT*6+sx+sz)*.1,c=proj(sx*HL-sx*.45,1.35+w,sz*HW),d=proj(sx*HL,1.2,sz*HW);ctx.fillStyle='#ff4d5e';ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.fill()}});
  return out;
}

// ---------- players ----------
function seg2(A,B,w){ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.lineWidth=w;ctx.stroke()}
function drawGroup(segs,ol){
  const pr=segs.map(s=>[P(s[0]),P(s[1])]);
  ctx.strokeStyle=OUTL;
  for(let i=0;i<segs.length;i++){if(segs[i][4])continue;const [A,B]=pr[i];seg2(A,B,Math.max(1,segs[i][2]*(A.s+B.s)/2)+ol*2)}
  for(let i=0;i<segs.length;i++){const [A,B]=pr[i];ctx.strokeStyle=segs[i][3];seg2(A,B,Math.max(1,segs[i][2]*(A.s+B.s)/2))}
}
function polyW(pts,thick,col,ol){
  const pr=pts.map(P),s=pr.reduce((a,b)=>a+b.s,0)/pr.length,w=thick*s;
  ctx.beginPath();pr.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();
  if(ol){ctx.strokeStyle=OUTL;ctx.lineWidth=w+ol*2;ctx.stroke()}
  ctx.fillStyle=col;ctx.fill();ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();
}
const mixP=(a,b,t)=>vlerp(a,b,t);
function drawPlayer(p,J){
  useS(p);const a=p.anim,k=a.kit,pc=P(J.pel),ol=clamp(.02*S*pc.s,.8,2.4);
  if(pc.x<-60||pc.x>W+60)return;
  const glove=p.isGK?k.trim:a.skin;
  const leg=i=>{
    const hip=i?J.hipL:J.hipR,kn=i?J.kL:J.kR,an=i?J.aL:J.aR,toe=i?J.tL:J.tR;
    const sock=mixP(kn,an,.12);
    drawGroup([[hip,kn,.14*S,a.skin],[kn,an,.11*S,k.socks],[an,toe,.1*S,a.boot]],ol);
    drawGroup([[hip,kn,.135*S,a.skin,1],[sock,an,.112*S,k.socks,1],[an,toe,.1*S,a.boot,1],[mixP(an,toe,.55),toe,.06*S,a.boot==='#14172b'?k.trim:'#14172b',1]],0);
    skinSegs([[hip,mixP(hip,kn,.96),.135*S,a.skin]]);kitSegs([[sock,an,.112*S,k.socks]]);
  };
  // both legs, then the shorts over the thighs, as one unit behind the torso
  const lOrd=P(J.kL).zc>P(J.kR).zc?[1,0]:[0,1];
  const parts=[];
  const lower=()=>{
    leg(lOrd[0]);leg(lOrd[1]);
    drawGroup([[J.hipL,J.hipR,.21*S,k.shorts],[J.hipR,mixP(J.hipR,J.kR,.42),.185*S,k.shorts],[J.hipL,mixP(J.hipL,J.kL,.42),.185*S,k.shorts]],ol);
    kitSegs([[J.hipR,mixP(J.hipR,J.kR,.42),.185*S,k.shorts],[J.hipL,mixP(J.hipL,J.kL,.42),.185*S,k.shorts]]);
  };
  parts.push({z:pc.zc+.05,d:lower});
  const arm=i=>()=>{
    const sh=i?J.shL:J.shR,el=i?J.eL:J.eR,hd=i?J.hL:J.hR;
    drawGroup([[sh,el,.095*S,p.isGK?k.shirt:a.skin],[el,hd,.085*S,p.isGK?k.shirt:a.skin],[hd,hd,p.isGK?.14*S:.11*S,glove]],ol);
    if(p.isGK)kitSegs([[sh,el,.095*S,k.shirt],[el,mixP(el,hd,.85),.085*S,k.shirt]]);
    else skinSegs([[mixP(sh,el,.4),el,.095*S,a.skin],[el,mixP(el,hd,.88),.085*S,a.skin]]);
    drawGroup([[sh,mixP(sh,el,.5),.12*S,k.shirt,1]],0);kitSegs([[sh,mixP(sh,el,.5),.12*S,k.shirt]]);
  };
  parts.push({z:(P(J.eR).zc+P(J.hR).zc)/2,d:arm(0)});
  parts.push({z:(P(J.eL).zc+P(J.hL).zc)/2,d:arm(1)});
  const torso=()=>{
    polyW([J.shL,J.shR,J.wR,J.wL],.14*S,k.shirt,ol);
    // striped shirts (blaugrana)
    if(k.stripe&&!p.isGK){const sg=[];for(const t of [.29,.71])sg.push([mixP(mixP(J.shL,J.shR,t),mixP(J.wL,J.wR,t),.06),mixP(mixP(J.shL,J.shR,t),mixP(J.wL,J.wR,t),.98),.085*S,k.stripe,1]);drawGroup(sg,0)}
    torsoLight([J.shL,J.shR,J.wR,J.wL]);
    // back number when we see his back
    const back=P(vadd(J.neck,vmul(J.ff,.2))).zc>P(J.neck).zc;
    const c=P(mixP(J.neck,J.pel,.45));
    if(back&&c.s>9){ctx.font=`${Math.round(.26*S*c.s)}px Anton, Impact, sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=k.num;ctx.fillText(p.num,c.x,c.y)}
    drawGroup([[mixP(J.shL,J.neck,.55),mixP(J.shR,J.neck,.55),.035*S,k.trim,1]],0);
    drawGroup([[J.neck,J.head,.08*S,a.skin]],ol);skinSegs([[J.neck,mixP(J.neck,J.head,.7),.08*S,a.skin]]);
    drawHead(p,J,ol);
  };
  parts.push({z:(P(J.shL).zc+P(J.shR).zc)/2,d:torso});
  parts.sort((x,y)=>y.z-x.z);
  for(const q of parts)q.d();
}
// ---------- hair ----------
// cut, colour, beard and skin for each of the ten starters
const HAIRDO={ // by club and shirt number
  'bcc1':{cut:'short',c:'#4a2f1d',beard:1,skin:'#efbd92'},
  'bcc23':{cut:'locs',c:'#1d1512',skin:'#7a4a2c'},
  'bcc8':{cut:'messy',c:'#3b2618',beard:1,skin:'#e6b085'},
  'bcc11':{cut:'curly',c:'#21150f',beard:1,skin:'#c98d60'},
  'bcc10':{cut:'curly',c:'#2a1a11',tip:'#a8763a',skin:'#a86c43'},
  'mdc1':{cut:'quiff',c:'#5a3b22',beard:1,skin:'#efbd92'},
  'mdc16':{cut:'fade',c:'#17110f',beard:1,skin:'#5e3822'},
  'mdc5':{cut:'fade',c:'#1f1511',tall:1,skin:'#a86c43'},
  'mdc7':{cut:'twists',c:'#17110f',skin:'#5e3822'},
  'mdc10':{cut:'buzz',c:'#1b1310',skin:'#7a4a2c'},
};
// a hairstyle is a set of tufts sitting on the skull, in head units: r right, u up, f forward, s size
const CUTS={};
function buildCut(cut,tall,beard){
  const key=cut+(tall?'T':'')+(beard?'B':'');if(CUTS[key])return CUTS[key];
  const out=[],add=(r,u,f,off,s,k)=>{const l=hyp(r,u,f)||1;out.push({r:r/l*off,u:u/l*off,f:f/l*off,s,k})};
  const N=46;
  for(let i=0;i<N;i++){
    const u=1-1.45*i/(N-1),q=Math.sqrt(Math.max(0,1-u*u)),a=i*2.39996,r=Math.cos(a)*q,f=Math.sin(a)*q;
    // hairline: high on the forehead, down to the ears at the sides, to the nape behind
    const line=f>.35?.5:f>-.1?.12:-.42;if(u<line)continue;
    const top=u>.42,w=.5+.5*Math.sin(i*7.3);
    if(cut==='buzz')add(r,u,f,.76,.3,0);
    else if(cut==='short')add(r,u,f,top?.88:.8,.33,0);
    else if(cut==='fade'){top?add(r,u,f,tall?1.02:.92,.35,0):add(r,u,f,.76,.29,1)}
    else if(cut==='messy')add(r+(w-.5)*.2,u,f,(top?.98:.84)+w*.12,.32,0);
    else if(cut==='quiff')add(r,u,f,top?.92+Math.max(0,f)*.3:.8,.35,0);
    else if(cut==='curly')add(r,u,f,(top?1.06:.92)+w*.1,.3+w*.07,w>.72?2:0);
    else if(cut==='twists'){top?add(r,u,f,.98+w*.16,.23+w*.05,0):add(r,u,f,.76,.29,1);if(top)add(r,u,f,.8,.34,0)}
    else if(cut==='locs')add(r,u,f,.95+w*.08,.33,0);
  }
  if(cut==='locs')for(let i=0;i<11;i++){const a=Math.PI*(.02+.96*i/10)+Math.PI,r=Math.cos(a),f=Math.sin(a)*.95; // hanging round the back and sides
    for(let k=0;k<4;k++)out.push({r:r*(1+.03*k),u:.25-k*.3,f:f*(1+.03*k),s:.2-.015*k,k:0})}
  if(cut==='quiff')for(const r of [-.4,-.13,.13,.4])out.push({r,u:1.02,f:.55,s:.32,k:0});
  if(beard)for(let i=0;i<13;i++){const a=Math.PI*(i/12),r=Math.cos(a),q=Math.sin(a);add(r*.92,-.12-.72*q,.18+.42*q,.86,.2,1)}
  return CUTS[key]=out;
}
const mixHex=(a,b,t)=>{const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16),m=sh=>Math.round(lerp(A>>sh&255,B>>sh&255,t));return '#'+((1<<24)|m(16)<<16|m(8)<<8|m(0)).toString(16).slice(1)};
function drawHead(p,J,ol){
  const a=p.anim,c=P(J.head),r=Math.max(2,.125*S*c.s),R=.125*S,H=a.look2,hf=J.hf,hr=J.hr;
  let ux=hf.y*hr.z-hf.z*hr.y,uy=hf.z*hr.x-hf.x*hr.z,uz=hf.x*hr.y-hf.y*hr.x;const ul=(uy<0?-1:1)/(hyp(ux,uy,uz)||1);ux*=ul;uy*=ul;uz*=ul;
  const cols=H.cols||(H.cols=[H.c,mixHex(H.c,a.skin,.38),H.tip||mixHex(H.c,'#8a5a3a',.22)]);
  const back=[],front=[];
  for(const t of buildCut(H.cut,H.tall,H.beard)){
    const q=P(V(J.head.x+(hr.x*t.r+ux*t.u+hf.x*t.f)*R,J.head.y+(hr.y*t.r+uy*t.u+hf.y*t.f)*R,J.head.z+(hr.z*t.r+uz*t.u+hf.z*t.f)*R));
    (q.zc>c.zc+R*.12?back:front).push({x:q.x,y:q.y,s:t.s*r,k:t.k});
  }
  const blobs=(l,g,k)=>{ctx.beginPath();for(const t of l)if(k==null||t.k===k){ctx.moveTo(t.x+t.s+g,t.y);ctx.arc(t.x,t.y,t.s+g,0,6.3)}ctx.fill()};
  const fill=l=>{for(const k of [1,0,2]){ctx.fillStyle=cols[k];blobs(l,.2,k)}};
  // one outline round head and hair together, then back hair, face, front hair
  ctx.fillStyle=OUTL;blobs(back,ol);blobs(front,ol);ctx.beginPath();ctx.arc(c.x,c.y,r+ol,0,7);ctx.fill();
  fill(back);
  ctx.beginPath();ctx.arc(c.x,c.y,r,0,7);ctx.fillStyle=a.skin;ctx.fill();
  if(r>3){
    // subsurface scattering: shadow side, a warm red rim where light bleeds through the skin, lit side
    const T=tones(a.skin);ctx.save();ctx.beginPath();ctx.arc(c.x,c.y,r,0,7);ctx.clip();
    ctx.fillStyle=T.dark;ctx.fillRect(c.x-r-1,c.y-r-1,2*r+2,2*r+2);
    ctx.fillStyle=T.sss;ctx.beginPath();ctx.arc(c.x+KL.x*r*.14,c.y+KL.y*r*.14,r*.93,0,7);ctx.fill();
    ctx.fillStyle=T.lit;ctx.beginPath();ctx.arc(c.x+KL.x*r*.26,c.y+KL.y*r*.26,r*.78,0,7);ctx.fill();
    ctx.restore();
  }
  fill(front);
  // sheen on the lit side of the hair
  if(r>5){ctx.fillStyle='rgba(255,255,255,.1)';ctx.beginPath();for(const t of front)if(t.k!==1&&(t.x-c.x)*KL.x+(t.y-c.y)*KL.y>r*.35){ctx.moveTo(t.x+KL.x*t.s*.3+t.s*.5,t.y+KL.y*t.s*.3);ctx.arc(t.x+KL.x*t.s*.3,t.y+KL.y*t.s*.3,t.s*.5,0,6.3)}ctx.fill()}
  const facing=P(vadd(J.head,vmul(hf,.1))).zc<c.zc;
  if(facing&&r>3.5){
    ctx.fillStyle=OUTL;
    for(const sd of [-1,1]){const e=P(vadd(J.head,V(hf.x*.11*S+hr.x*sd*.045*S,-.005*S,hf.z*.11*S+hr.z*sd*.045*S)));ctx.beginPath();ctx.ellipse(e.x,e.y,Math.max(.8,r*.1),Math.max(1,r*.16),0,0,7);ctx.fill()}
  }
}
// lit band on the torso: the polygon minus a copy of itself pushed away from the light
function torsoLight(pts){
  const pr=pts.map(P);const w=Math.hypot(pr[0].x-pr[1].x,pr[0].y-pr[1].y);if(w<5)return;
  const d=w*.24,ox=-KL.x*d,oy=-KL.y*d;
  ctx.save();ctx.beginPath();pr.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.clip();
  ctx.beginPath();pr.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();
  pr.forEach((q,i)=>i?ctx.lineTo(q.x+ox,q.y+oy):ctx.moveTo(q.x+ox,q.y+oy));ctx.closePath();
  ctx.fillStyle='rgba(255,255,255,.17)';ctx.fill('evenodd');ctx.restore();
}
function drawPlayerShadow(p,J){
  if(GX.ok)return;
  useS(p);
  const x=J?J.pel.x:p.x,z=J?J.pel.z:p.z;
  shadow(x+.35,z+.2,.45*S,.3*S,.22);
}
// the two ball launchers at the ends of the halfway line
function drawLauncher(zs){
  const a=proj(0,0,zs*(HW+1)),s=a.s,hot=zs===M.launchS&&M.state==='launch'&&M.launchT<1.1;
  ctx.fillStyle=OUTL;roundRect(a.x-.75*s,a.y-1.15*s,1.5*s,1.2*s,.2*s);ctx.fill();
  ctx.fillStyle=hot?'#c8f031':'#2b3aa0';roundRect(a.x-.65*s,a.y-1.05*s,1.3*s,1*s,.16*s);ctx.fill();
  ctx.fillStyle=OUTL;ctx.beginPath();ctx.arc(a.x,a.y-.55*s,.34*s,0,7);ctx.fill();
}
// ---------- ball ----------
let ballSpin=0;const ballTrail=[];
function drawBall(bx,by,bz){
  const c=proj(bx,by,bz),r=Math.max(3,BR*1.75*c.s);
  if(ballTrail.length>2){
    const tr=ballTrail.map(q=>proj(q.x,q.y,q.z));
    for(let i=1;i<tr.length;i++){ctx.strokeStyle=`rgba(255,255,255,${(i/tr.length)*.35})`;ctx.lineWidth=r*1.6*(i/tr.length);ctx.beginPath();ctx.moveTo(tr[i-1].x,tr[i-1].y);ctx.lineTo(tr[i].x,tr[i].y);ctx.stroke()}
  }
  ctx.beginPath();ctx.arc(c.x,c.y,r+1.2,0,7);ctx.fillStyle=OUTL;ctx.fill();
  ctx.beginPath();ctx.arc(c.x,c.y,r,0,7);ctx.fillStyle='#ffffff';ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(c.x,c.y,r,0,7);ctx.clip();
  ctx.fillStyle='#1b1f3a';
  for(let i=0;i<3;i++){const a=ballSpin+i*2.094,ox=Math.cos(a)*r*.62,oy=Math.sin(a*1.3)*r*.45;ctx.beginPath();ctx.arc(c.x+ox,c.y+oy,r*.3,0,7);ctx.fill()}
  ctx.fillStyle='#c8f031';ctx.beginPath();ctx.arc(c.x+Math.cos(ballSpin+1)*r*.2,c.y+Math.sin(ballSpin+1)*r*.2,r*.22,0,7);ctx.fill();
  ctx.restore();
  ctx.beginPath();ctx.arc(c.x-r*.35,c.y-r*.4,r*.28,0,7);ctx.fillStyle='rgba(255,255,255,.6)';ctx.fill();
}
// ---------- ball markers: where the ball is above the ground, and where it will come down ----------
function drawBallMarkers(bx,by,bz){
  const b=M.ball;if(b.held||M.state==='setp')return;
  const air=by>.45&&!b.owner;
  if(!air)return;
  // ring on the grass straight under the ball, joined to it by a thin line
  const e=groundEllipse(bx,bz,.55,.55),top=proj(bx,by,bz);
  ctx.strokeStyle='rgba(200,240,49,.9)';ctx.lineWidth=2.5;ctx.beginPath();ctx.ellipse(e[0],e[1],e[2],e[3],0,0,7);ctx.stroke();
  ctx.fillStyle='rgba(200,240,49,.9)';ctx.beginPath();ctx.ellipse(e[0],e[1],Math.max(1.5,e[2]*.18),Math.max(1,e[3]*.18),0,0,7);ctx.fill();
  ctx.strokeStyle='rgba(200,240,49,.45)';ctx.lineWidth=1.5;ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(e[0],e[1]);ctx.lineTo(top.x,top.y);ctx.stroke();ctx.setLineDash([]);
  // landing spot: first point where the predicted path reaches the ground
  if(b.vy>-30){
    const pts=predict();let land=null;
    for(let i=1;i<pts.length;i++){if(pts[i].y<=BR+.05&&pts[i-1].y>BR+.05){land=pts[i];break}}
    if(land&&Math.hypot(land.x-bx,land.z-bz)>1.2){
      const L=groundEllipse(land.x,land.z,.8,.8),pulse=.85+.15*Math.sin(RT*10);
      ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=2.5;
      ctx.beginPath();ctx.ellipse(L[0],L[1],L[2]*pulse,L[3]*pulse,0,0,7);ctx.stroke();
      const x1=L[2]*.55,y1=L[3]*.55;ctx.beginPath();ctx.moveTo(L[0]-x1,L[1]-y1);ctx.lineTo(L[0]+x1,L[1]+y1);ctx.moveTo(L[0]+x1,L[1]-y1);ctx.lineTo(L[0]-x1,L[1]+y1);ctx.stroke();
    }
  }
}
// ---------- fx ----------
const parts=[],floats=[],rings=[];let flash=0,flashCol='255,255,255';
function dust(x,z,n,sz){for(let i=0;i<n;i++)parts.push({x,y:.05,z,vx:rnd(-.6,.6),vy:rnd(.3,1),vz:rnd(-.6,.6),g:3,life:0,max:rnd(.25,.45),r:sz*.12,col:'rgba(150,200,120,.5)',dust:1})}
function confetti(x,z){for(let i=0;i<90;i++)parts.push({x:x+rnd(-8,8),y:rnd(8,16),z:z+rnd(-6,10),vx:rnd(-1,1),vy:rnd(-1,1),vz:rnd(-1,1),g:2.5,life:0,max:rnd(2,3.5),r:rnd(.08,.14),col:pick(['#c8f031','#ffffff','#ff6a3d','#2fd1c4','#ffd23f'])})}
function floatTxt(x,y,z,txt,col,small){floats.push({x,y,z,txt,col,t:RT,small})}
function ring(x,y,z,col,big){rings.push({x,y,z,col,t:RT,big})}
function drawParts(dt){
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];p.life+=dt;if(p.life>p.max){parts.splice(i,1);continue}
    p.vy-=p.g*dt;p.x+=p.vx*dt;p.y=Math.max(.02,p.y+p.vy*dt);p.z+=p.vz*dt;
    const c=proj(p.x,p.y,p.z),u=p.life/p.max;
    ctx.globalAlpha=1-u;ctx.fillStyle=p.col;ctx.beginPath();ctx.arc(c.x,c.y,Math.max(.8,p.r*c.s*(p.dust?1+u*1.5:1)),0,7);ctx.fill();
  }
  ctx.globalAlpha=1;
  for(let i=rings.length-1;i>=0;i--){
    const r=rings[i],age=RT-r.t;if(age>.35||age<0){rings.splice(i,1);continue}
    const c=proj(r.x,r.y,r.z),u=age/.35;
    ctx.strokeStyle=r.col;ctx.globalAlpha=1-u;ctx.lineWidth=(r.big?5:3)*(1-u)+.5;ctx.beginPath();ctx.arc(c.x,c.y,(r.big?1.6:.9)*c.s*easeOut(u)+4,0,7);ctx.stroke();
  }
  ctx.globalAlpha=1;
  for(let i=floats.length-1;i>=0;i--){
    const f=floats[i],age=RT-f.t;if(age>1.1||age<0){floats.splice(i,1);continue}
    const c=proj(f.x,f.y+age*.9,f.z),sc=age<.12?lerp(1.7,1,age/.12):1,sz=Math.round((f.small?17:24)*sc);
    ctx.globalAlpha=age>.7?1-(age-.7)/.4:1;
    ctx.font=sz+'px Anton, Impact, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=5;ctx.strokeStyle=OUTL;ctx.strokeText(f.txt,c.x,c.y);ctx.fillStyle=f.col;ctx.fillText(f.txt,c.x,c.y);
  }
  ctx.globalAlpha=1;
}
// ---------- overlays: controlled player marker, power bar, aim ----------
function drawMarker(p,J){
  const h=P(vadd(J.head,V(0,.4,0))),y=h.y-6;
  const sz=clamp(h.s*.35,7,13);
  ctx.fillStyle='#c8f031';ctx.strokeStyle=OUTL;ctx.lineWidth=2.5;
  ctx.beginPath();ctx.moveTo(h.x-sz,y-sz*.9);ctx.lineTo(h.x+sz,y-sz*.9);ctx.lineTo(h.x,y);ctx.closePath();ctx.stroke();ctx.fill();
  const nm=String(p.num); // shirt number, not a name
  ctx.font='16px Anton, Impact, sans-serif';ctx.textAlign='center';ctx.textBaseline='bottom';
  const tw=Math.max(32,ctx.measureText(nm).width+14),ty=y-sz-5;
  ctx.fillStyle='rgba(8,13,46,.82)';roundRect(h.x-tw/2,ty-20,tw,20,5);ctx.fill();
  ctx.fillStyle='#fff';ctx.fillText(nm,h.x,ty-1);
  // stamina
  const bw=tw-6;ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(h.x-bw/2,ty+1,bw,3);
  ctx.fillStyle=p.stam>.35?'#c8f031':'#ff9f1c';ctx.fillRect(h.x-bw/2,ty+1,bw*p.stam,3);
  // power bar while charging
  let pw=0;if(p.charge)pw=chargePower(p);if(M.state==='setp'&&M.setp.charge&&M.setp.taker===p)pw=M.setp.power||0;
  if(pw>0){
    const bx=h.x-26,by=ty-30,bwid=52;ctx.fillStyle='rgba(8,13,46,.85)';roundRect(bx-2,by-2,bwid+4,10,4);ctx.fill();
    const g=ctx.createLinearGradient(bx,0,bx+bwid,0);g.addColorStop(0,'#c8f031');g.addColorStop(.7,'#ffd23f');g.addColorStop(1,'#ff4d5e');
    ctx.fillStyle=g;ctx.fillRect(bx,by,bwid*pw,6);
  }
}
function roundRect(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function drawAim(){
  const sp=M.setp;if(M.state!=='setp'||!sp||!sp.team.human||M.demo)return;
  if(!['freekick','penalty','corner','goalkick','throwin'].includes(sp.type))return;
  const b=M.ball;let ax=sp.aim.x,az=sp.aim.z;const l=Math.hypot(ax,az)||1;ax/=l;az/=l;
  if(sp.type==='penalty'||sp.type==='freekick'&&sp.wall){
    // target marker in the goal mouth
    const gx=goalX(sp.team),tz=clamp(sp.aim.z*GW*1.05,-GW+.3,GW-.3),ty=.4+(sp.power||.5)*1.6;
    const c=proj(gx,ty,tz);ctx.strokeStyle='#c8f031';ctx.lineWidth=3;ctx.beginPath();ctx.arc(c.x,c.y,9,0,7);ctx.stroke();
    ctx.beginPath();ctx.moveTo(c.x-14,c.y);ctx.lineTo(c.x+14,c.y);ctx.moveTo(c.x,c.y-14);ctx.lineTo(c.x,c.y+14);ctx.stroke();
    return;
  }
  const L=6+(sp.power||.4)*9,a=proj(b.x,.05,b.z),e=proj(b.x+ax*L,.05,b.z+az*L);
  ctx.strokeStyle='rgba(200,240,49,.85)';ctx.lineWidth=4;ctx.setLineDash([10,8]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(e.x,e.y);ctx.stroke();ctx.setLineDash([]);
  const ang=Math.atan2(e.y-a.y,e.x-a.x);ctx.fillStyle='#c8f031';ctx.beginPath();ctx.moveTo(e.x+Math.cos(ang)*10,e.y+Math.sin(ang)*10);ctx.lineTo(e.x+Math.cos(ang+2.4)*10,e.y+Math.sin(ang+2.4)*10);ctx.lineTo(e.x+Math.cos(ang-2.4)*10,e.y+Math.sin(ang-2.4)*10);ctx.fill();
}

// ---------- replay buffer ----------
const JN=['pel','shR','shL','wR','wL','neck','head','hipR','hipL','eR','hR','eL','hL','kR','aR','kL','aL','tR','tL','hf','hr','ff'];
const RPF=30,RPLEN=5,RPN=RPF*RPLEN;
const RP={buf:[],t:0,on:false,u:0,list:null,dur:0};
function recordFrame(){
  const snap={t:M.T,bx:M.ball.x,by:M.ball.y,bz:M.ball.z,pl:new Float32Array(M.players.length*JN.length*3+M.players.length)};
  let o=0;
  for(const p of M.players){const J=p.anim.J;for(const n of JN){const v=J[n]||V();snap.pl[o++]=v.x;snap.pl[o++]=v.y;snap.pl[o++]=v.z}}
  for(let i=0;i<M.players.length;i++)snap.pl[o++]=M.players[i].off?1:0;
  RP.buf.push(snap);if(RP.buf.length>RPN)RP.buf.shift();
}
function replayJ(i,A,B,u){
  const J={},base=i*JN.length*3;
  for(let k=0;k<JN.length;k++){const o=base+k*3;J[JN[k]]=V(lerp(A.pl[o],B.pl[o],u),lerp(A.pl[o+1],B.pl[o+1],u),lerp(A.pl[o+2],B.pl[o+2],u))}
  return J;
}

// ---------- frame ----------
let dtFrame=0;
function render(dt){
  ctx=bctx;ctx.setTransform(DPR,0,0,DPR,0,0);
  ctx=fctx;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.setTransform(DPR,0,0,DPR,0,0);ctx.lineCap='round';ctx.lineJoin='round';
  cam.ox=(Math.random()-.5)*cam.shake;cam.oy=(Math.random()-.5)*cam.shake;cam.shake*=Math.pow(.02,dt);
  fitCam();updKeyLight();dtFrame=dt;
  // scene: from replay snapshot or live
  let Js=null,bx=M.ball.x,by=M.ball.y,bz=M.ball.z,offs=null;
  if(RP.on&&RP.list.length>1){
    const tt=RP.u*(RP.list.length-1),i=Math.min(RP.list.length-2,Math.floor(tt)),u=tt-i,A0=RP.list[i],B0=RP.list[i+1];
    Js=M.players.map((p,k)=>replayJ(k,A0,B0,u));bx=lerp(A0.bx,B0.bx,u);by=lerp(A0.by,B0.by,u);bz=lerp(A0.bz,B0.bz,u);
    offs=M.players.map((p,k)=>A0.pl[M.players.length*JN.length*3+k]>0);
  }
  const vis=[];
  M.players.forEach((p,k)=>{if(offs?offs[k]:p.off)return;const J=Js?Js[k]:p.anim.J;if(J.pel)vis.push([p,J])});
  gxScene(vis,bx,by,bz);
  ctx=bctx;drawStadium();ctx=fctx;drawPitch();
  const ents=[...goalParts(0),...goalParts(1),...flagParts()];
  for(const [p,J] of vis){drawPlayerShadow(p,J);ents.push({z:J.pel.z,d:()=>drawPlayer(p,J)})}
  if(M.state==='launch'||M.T-(M.fireT??-9)<1.2)for(const zs of [-1,1])ents.push({z:zs*(HW+1),d:()=>drawLauncher(zs)});
  if(!GX.ok)shadow(bx,bz,.2*(1+by*.06),.15*(1+by*.06),clamp(.4-by*.04,.1,.4));
  if(!RP.on)drawBallMarkers(bx,by,bz);
  ents.push({z:bz-.05,d:()=>drawBall(bx,by,bz)});
  ents.sort((a,b)=>b.z-a.z);
  for(const e of ents)e.d();
  drawParts(dt);
  drawWeather(dt);
  if(!RP.on){
    drawAim();
    const tm=M.teams[M.humanTeam];
    if(tm&&tm.ctrl&&!M.demo&&!tm.ctrl.off&&M.state!=='goal')drawMarker(tm.ctrl,tm.ctrl.anim.J);
  }
  if(flash>0){ctx.fillStyle=`rgba(${flashCol},${flash})`;ctx.fillRect(0,0,W,H);flash=Math.max(0,flash-dt*1.6)}
  ctx.fillStyle=vigG;ctx.fillRect(0,0,W,H);
  if(RP.on){ctx.fillStyle='rgba(8,13,46,.85)';roundRect(14,H-44,120,28,8);ctx.fill();ctx.fillStyle='#e5334f';ctx.beginPath();ctx.arc(30,H-30,5,0,7);ctx.fill();ctx.font='14px Anton, Impact, sans-serif';ctx.fillStyle='#fff';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText('REPLAY  ·  ANY KEY',42,H-29)}
}
