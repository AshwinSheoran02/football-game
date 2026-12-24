// ================= GFX: WebGL ground pass =================
// The pitch is drawn per pixel on the GPU, then copied into the 2D canvas under everything else:
//  - procedural noise builds a tiling grass height field at start-up, turned into a normal map and a roughness map
//  - lighting: floodlights at night, the sun by day, GGX specular driven by the roughness map (rain makes it wet)
//  - ambient occlusion: grass cavities, under the boards, inside the goals, and under every player's limbs and the ball
//  - soft shadows: each limb is a capsule projected away from every light, with penumbrae that widen with height
// If WebGL2 is missing the old flat 2D pitch is used.
const GX={ok:false,gl:null,cv:null,prog:null,vao:null,occT:null,nmT:null,occ:null,rows:0,scale:1,lowT:0,highT:0,pin:0,U:{}};
const OCC_W=32,OCC_H=32;
const LIGHTS={
  night:{amb:[.34,.36,.4],sky:[.08,.1,.22],ns:.42,wet:0,pool:.07,lights:'flood',I:.24,col:[.97,.98,1.02],size:13},
  rain:{amb:[.31,.33,.37],sky:[.12,.15,.26],ns:.4,wet:1,pool:.1,lights:'flood',I:.25,col:[.94,.97,1.02],size:14},
  day:{amb:[.42,.44,.47],sky:[.45,.6,.8],ns:.2,wet:0,pool:.02,lights:'sun',I:.72,col:[1.04,1,.92],size:0},
};
const SUN=(()=>{const x=-.5,y=.82,z=-.36,l=Math.hypot(x,y,z);return [x/l,y/l,z/l]})();
const lightCfg=()=>LIGHTS[M.cond]||LIGHTS.night;
function lightList(){
  const C=lightCfg();
  if(C.lights==='sun')return [{p:SUN,w:0,c:C.col.map(v=>v*C.I),s:0}];
  const out=[];for(const sx of [-1,1])for(const sz of [1,-1])out.push({p:[sx*(HL+22),62,sz*(HW+26)],w:1,c:C.col.map(v=>v*C.I),s:C.size});
  return out;
}
// tiling grass maps from procedural value noise: RGB = normal (x, z, height), A = roughness
function gxMaps(N){
  const hash=(i,j,s)=>{let h=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(s,1442695041)|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296};
  const vn=(x,y,Px,Py,s)=>{const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    const i0=((i%Px)+Px)%Px,i1=(i0+1)%Px,j0=((j%Py)+Py)%Py,j1=(j0+1)%Py;
    const a=hash(i0,j0,s),b=hash(i1,j0,s),c=hash(i0,j1,s),d=hash(i1,j1,s);
    return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v};
  const H=new Float32Array(N*N),R=new Float32Array(N*N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const X=x/N,Y=y/N;let h=0,amp=.5;
    for(let o=0;o<4;o++){const p=4<<o;h+=amp*(vn(X*p,Y*p,p,p,o)-.5);amp*=.5}                 // clumps
    const bl=(vn(X*112,Y*14,112,14,9)-.5)+.55*(vn(X*224,Y*28,224,28,10)-.5);              // blades combed along the mowing line
    const dry=vn(X*8,Y*8,8,8,21);
    H[y*N+x]=h*.9+bl*.5;
    R[y*N+x]=.66+.16*(dry-.5)+.1*Math.max(0,-h);
  }
  const out=new Uint8Array(N*N*4),k=N/16;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const at=(a,b)=>H[((b+N)%N)*N+((a+N)%N)];
    const dx=(at(x+1,y)-at(x-1,y))*k,dz=(at(x,y+1)-at(x,y-1))*k,l=Math.hypot(dx,1,dz),o=(y*N+x)*4;
    out[o]=Math.round((-dx/l*.5+.5)*255);out[o+1]=Math.round((-dz/l*.5+.5)*255);out[o+2]=Math.round(clamp(H[y*N+x]+.5,0,1)*255);out[o+3]=Math.round(clamp(R[y*N+x],0,1)*255);
  }
  return out;
}
const GX_VS=`#version 300 es
in vec2 aP;
uniform vec4 uCam;uniform vec4 uCam2;uniform vec2 uRes;
out vec2 vW;
void main(){
  vec3 d=vec3(aP.x,0.,aP.y)-uCam.xyz;
  float zc=max(.5,-d.y*uCam2.x+d.z*uCam2.y),yc=d.y*uCam2.y+d.z*uCam2.x,hx=uRes.x*.5,hy=uRes.y*.5;
  gl_Position=vec4((uCam2.z/hx-1.)*zc+d.x*uCam.w/hx,(1.-uCam2.w/hy)*zc+yc*uCam.w/hy,0.,zc);
  vW=aP;
}`;
const GX_FS=()=>`#version 300 es
precision highp float;precision highp sampler2D;
in vec2 vW;out vec4 o;
uniform sampler2D uOcc,uNM;uniform int uRows,uNL;
uniform vec3 uEye,uGA,uGB,uApron,uAmb,uSky;
uniform vec4 uL[4];uniform vec3 uLC[4];uniform float uLS[4];
uniform float uWet,uT,uPool,uCamX,uNS;
const float HL=${HL.toFixed(3)},HW=${HW.toFixed(3)},CR=${CR.toFixed(3)},BOXD=${BOXD.toFixed(3)},BOXW=${BOXW.toFixed(3)},SIXD=${SIXD.toFixed(3)},SIXW=${SIXW.toFixed(3)},PENX=${PENX.toFixed(3)},GW=${GW.toFixed(3)},ND=1.9,NSTR=14.,THIRD=${THIRD.toFixed(3)};
float hsh(vec2 p){uvec2 q=uvec2(ivec2(floor(p)))*uvec2(1597334673U,3812015801U);uint n=(q.x^q.y)*1597334673U;return float(n)*(1./4294967295.);}
float vn(vec2 x){vec2 i=floor(x),f=fract(x),u=f*f*(3.-2.*f);float a=hsh(i),b=hsh(i+vec2(1,0)),c=hsh(i+vec2(0,1)),d=hsh(i+vec2(1,1));return a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y;}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*(vn(p)-.5);p=p*2.03+vec2(17.1,9.3);a*=.5;}return s;}
float sdSeg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
float lineD(vec2 p){
  vec2 q=abs(p);float d=1e3;
  d=min(d,sdSeg(q,vec2(0,HW),vec2(HL,HW)));d=min(d,sdSeg(q,vec2(HL,0),vec2(HL,HW)));d=min(d,sdSeg(q,vec2(0),vec2(0,HW)));
  d=min(d,abs(length(p)-CR));
  d=min(d,sdSeg(q,vec2(HL-BOXD,0),vec2(HL-BOXD,BOXW)));d=min(d,sdSeg(q,vec2(HL-BOXD,BOXW),vec2(HL,BOXW)));
  d=min(d,sdSeg(q,vec2(HL-SIXD,0),vec2(HL-SIXD,SIXW)));d=min(d,sdSeg(q,vec2(HL-SIXD,SIXW),vec2(HL,SIXW)));
  if(q.x<HL-BOXD)d=min(d,abs(length(q-vec2(HL-PENX,0))-CR));
  if(q.y<HW)d=min(d,max(abs(q.x-THIRD),abs(fract(p.y/1.8)-.5)*1.8-.45)); // dotted offside lines
  vec2 c=q-vec2(HL,HW);if(c.x<0.&&c.y<0.)d=min(d,abs(length(c)-1.));
  d=min(d,min(length(p),length(q-vec2(HL-PENX,0)))-.12);
  return d;
}
void main(){
  vec3 P=vec3(vW.x,0.,vW.y);
  float px=max(length(dFdx(vW)),length(dFdy(vW)));
  bool inP=abs(P.x)<HL+.06&&abs(P.z)<HW+.06;
  // ---- albedo from stripes plus low frequency noise
  float si=floor((P.x+HL)/(2.*HL/NSTR));float odd=mod(si,2.);
  vec3 alb=inP?mix(uGA,uGB,odd)*(1.+(odd-.5)*.07):uApron;
  float n1=fbm(vW*.11),n2=fbm(vW*.55+3.1);
  alb*=1.+n1*.12+n2*.07;
  alb=mix(alb,alb*vec3(1.1,1.05,.75),smoothstep(.1,.35,n1)*.22);
  // wear in the goalmouths and on the spots
  vec2 q=abs(vW);
  float wear=exp(-pow((q.x-(HL-3.))/3.2,2.)-pow(q.y/4.2,2.))*.85+exp(-dot(q-vec2(HL-PENX,0.),q-vec2(HL-PENX,0.))/1.6)*.7+exp(-dot(vW,vW)/1.2)*.5;
  wear*=smoothstep(-.12,.2,fbm(vW*1.7+7.)+.1)*(q.x<HL+1.?1.:0.);
  alb=mix(alb,vec3(.45,.42,.25)*(.85+n2),wear*.75);
  // ---- normal map and roughness map, sampled at two scales and blended (they mip-map, so they never shimmer)
  vec4 m1=texture(uNM,vW*vec2(1./2.3)),m2=texture(uNM,vW*vec2(1./7.9)+.37);
  vec2 nt=(m1.xy+m2.xy-1.)*2.;
  float grain=(1.-odd*2.)*(inP?.1:0.);
  vec3 N=normalize(vec3(nt.x*uNS+grain,1.,nt.y*uNS));
  float rough=mix(m1.a,m2.a,.4)+wear*.18;
  float cav=(m1.b+m2.b)*.5;
  // ---- lines: painted, smoother than grass, they take shadows like the grass does
  float ld=lineD(vW),aa=max(px*.75,.004),lc=1.-smoothstep(.06-aa,.06+aa,ld);
  lc*=.82+.18*smoothstep(-.3,.1,fbm(vW*3.3));
  alb=mix(alb,vec3(.93,.95,.97),lc*.92);rough=mix(rough,.5,lc);N=normalize(mix(N,vec3(0,1,0),lc*.7));
  // ---- rain: wet everywhere, puddles that turn into mirrors with ripples
  float pud=0.;
  if(uWet>0.){
    pud=smoothstep(.16,.3,fbm(vW*.3+11.))*uWet;
    vec2 rp=vec2(vn(vW*4.+vec2(0.,uT*1.7)),vn(vW*4.3-vec2(uT*1.3,0.)))-.5;
    N=normalize(mix(N,normalize(vec3(rp.x*.12,1.,rp.y*.12)),pud));
    rough=mix(rough*.6,.16,pud);alb*=mix(.9,.72,pud);
  }
  // ---- occluders: capsules for limbs, posts and the ball
  float sh[4];sh[0]=0.;sh[1]=0.;sh[2]=0.;sh[3]=0.;float occ=0.;
  for(int r=0;r<uRows;r++){
    vec4 hd=texelFetch(uOcc,ivec2(0,r),0);
    if(length(P.xz-hd.xy)>hd.z)continue;
    int n=int(hd.w);
    for(int k=0;k<n;k++){
      vec4 A=texelFetch(uOcc,ivec2(1+2*k,r),0),B=texelFetch(uOcc,ivec2(2+2*k,r),0);
      float rad=A.w;vec3 ab=B.xyz-A.xyz;
      float t=clamp(dot(P-A.xyz,ab)/max(dot(ab,ab),1e-6),0.,1.);
      vec3 v=A.xyz+ab*t-P;float d2=dot(v,v),dd=sqrt(d2);
      occ+=rad*rad*max(v.y,0.)/(d2*dd+.002)*1.7;
      for(int i=0;i<uNL;i++){
        vec4 L=uL[i];vec2 a2,b2;float ka=1.,kb=1.;
        if(L.w>.5){ka=L.y/max(L.y-A.y,.5);kb=L.y/max(L.y-B.y,.5);a2=L.xz+(A.xz-L.xz)*ka;b2=L.xz+(B.xz-L.xz)*kb;}
        else{a2=A.xz-L.xz*(A.y/L.y);b2=B.xz-L.xz*(B.y/L.y);}
        vec2 e=b2-a2;float s=clamp(dot(P.xz-a2,e)/max(dot(e,e),1e-6),0.,1.);
        float ds=length(P.xz-a2-e*s),hh=mix(A.y,B.y,s),pr=rad*mix(ka,kb,s);
        float pw=(L.w>.5?uLS[i]*hh/max(L.y-hh,.5):.03+hh*.07)+pr*.35+.02;
        sh[i]=max(sh[i],1.-smoothstep(pr-pw,pr+pw,ds));
      }
    }
  }
  // ---- ambient occlusion: limbs, boards, stands, goals, grass cavities
  float ao=1.-clamp(occ,0.,.85);
  ao*=.86+.28*cav;
  float BZ=HW+4.5,EX=HL+5.5;
  if(P.z<BZ)ao*=1.-.5*exp(-(BZ-P.z)/.55);else ao*=.55;
  if(q.x<EX)ao*=1.-.45*exp(-(EX-q.x)/.55);else ao*=.6;
  float net=0.;
  if(q.x>HL&&q.x<HL+ND+.3&&q.y<GW+.3){
    float inside=smoothstep(.0,.25,q.x-HL)*(1.-smoothstep(ND-.1,ND+.25,q.x-HL))*(1.-smoothstep(GW-.1,GW+.25,q.y));
    vec2 g=abs(fract(vec2(q.x/.3,q.y/.36))-.5);float mesh=(1.-smoothstep(.06,.14,min(g.x,g.y)))*clamp(1.-px/.09,0.,1.);
    net=inside*(.2+.3*mesh);ao*=1.-inside*.25;
  }
  // ---- lighting
  vec3 V=normalize(uEye-P);float ndv=max(dot(N,V),.02);
  vec3 col=alb*uAmb*ao,spec=vec3(0);
  for(int i=0;i<uNL;i++){
    vec3 L=uL[i].w>.5?normalize(uL[i].xyz-P):uL[i].xyz;
    float ndl=max(dot(N,L),0.);
    float vis=(1.-sh[i]*.9)*(1.-net);
    vec3 Hh=normalize(L+V);float ndh=max(dot(N,Hh),0.),a=max(rough*rough,.012);
    float ar=uL[i].w>.5?min(1.,a+uLS[i]*.6/length(uL[i].xyz-P)):a,a2=ar*ar;
    float dn=ndh*ndh*(a2-1.)+1.,D=a2/(3.14159*dn*dn);
    float F=.02+.98*pow(1.-max(dot(Hh,V),0.),5.);
    float kk=a*.5,G=1./((ndl*(1.-kk)+kk)*(ndv*(1.-kk)+kk));
    col+=alb*uLC[i]*ndl*vis*(1.-F);
    spec+=uLC[i]*min(D*F*G*.25,6.)*ndl*vis;
  }
  float Fe=(.02+.98*pow(1.-ndv,5.))*(1.-rough)*(1.-rough);
  col+=spec*mix(.35,3.2,uWet)+uSky*Fe*(.4+uWet*1.2)*ao;
  col*=1.+uPool*2.5*exp(-(pow(P.x-uCamX,2.)+P.z*P.z)/1400.);
  o=vec4(col,1.);
}`;
function gxInit(){
  try{
    const qs=new URLSearchParams(location.search);if(qs.get('gx')==='0'){$('#cvGl').style.display='none';return}
    GX.pin=parseFloat(qs.get('gx'))||0;
    const c=$('#cvGl'),gl=c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
    if(!gl){c.style.display='none';return}
    const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
    const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,GX_VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,GX_FS()));gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-HL-16,-HW-14,HL+16,-HW-14,-HL-16,HW+8,HL+16,HW+8]),gl.STATIC_DRAW);
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);const loc=gl.getAttribLocation(pr,'aP');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    const U={};for(const n of ['uCam','uCam2','uRes','uOcc','uNM','uRows','uNL','uEye','uGA','uGB','uApron','uAmb','uSky','uL','uLC','uLS','uWet','uT','uPool','uCamX','uNS'])U[n]=gl.getUniformLocation(pr,n);
    // occluder table, rewritten every frame
    const occT=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,occT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    GX.occ=new Float32Array(OCC_W*OCC_H*4);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,OCC_W,OCC_H,0,gl.RGBA,gl.FLOAT,GX.occ);
    // grass normal + roughness map, made once from noise
    const NMN=256,nmT=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,nmT);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,NMN,NMN,0,gl.RGBA,gl.UNSIGNED_BYTE,gxMaps(NMN));gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.uniform1i(U.uOcc,0);gl.uniform1i(U.uNM,1);
    c.addEventListener('webglcontextlost',e=>{e.preventDefault();GX.ok=false;c.style.display='none'});
    Object.assign(GX,{gl,cv:c,prog:pr,vao,occT,nmT,U,ok:true,scale:GX.pin||(DPR>1.6?.8:1)});
  }catch(e){console.warn('ground shader off:',e.message);GX.ok=false;const g=$('#cvGl');if(g)g.style.display='none'}
}
// fill the occluder table from whatever is on screen this frame (live play or a replay)
function gxScene(list,bx,by,bz){
  if(!GX.ok)return;
  const d=GX.occ;d.fill(0);let r=0;
  const reach=lightCfg().lights==='sun'?Math.hypot(SUN[0],SUN[2])/SUN[1]:1.7;
  const row=(cx,cz,segs,bound)=>{if(r>=OCC_H)return;const o=r*OCC_W*4;d[o]=cx;d[o+1]=cz;d[o+2]=bound;d[o+3]=segs.length/8;for(let i=0;i<segs.length;i++)d[o+4+i]=segs[i];r++};
  for(const [p,J] of list){
    useS(p);const sg=[];let my=0;
    const cap=(A,B,rad)=>{sg.push(A.x,A.y,A.z,rad*S,B.x,B.y,B.z,0);my=Math.max(my,A.y,B.y)};
    const mid=(a,b)=>V((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
    cap(J.hipR,J.kR,.07);cap(J.hipL,J.kL,.07);cap(J.kR,J.aR,.055);cap(J.kL,J.aL,.055);cap(J.aR,J.tR,.045);cap(J.aL,J.tL,.045);
    cap(J.wR,J.shR,.09);cap(J.wL,J.shL,.09);cap(J.pel,mid(J.shL,J.shR),.1);cap(J.shL,J.shR,.07);
    cap(J.shR,J.eR,.048);cap(J.eR,J.hR,.044);cap(J.shL,J.eL,.048);cap(J.eL,J.hL,.044);cap(J.head,J.head,.125);
    row(J.pel.x,J.pel.z,sg,1.2+my*reach);
  }
  row(bx,bz,[bx,by,bz,BR,bx,by,bz,0],.8+by*reach);
  for(const s of [-1,1]){const gx=s*HL,R=.065;
    row(gx,0,[gx,0,-GW,R,gx,GH,-GW,0, gx,0,GW,R,gx,GH,GW,0, gx,GH,-GW,R,gx,GH,GW,0],GW+1.2+GH*reach);
  }
  for(const sx of [-1,1])for(const sz of [-1,1])row(sx*HL,sz*HW,[sx*HL,0,sz*HW,.025,sx*HL,1.5,sz*HW,0],1.2+1.5*reach);
  GX.rows=r;
}
function gxDraw(dt){
  if(!GX.ok)return false;
  const gl=GX.gl,U=GX.U;
  // dynamic resolution: drop the ground's pixel count when frames run slow, raise it again when they recover
  if(!GX.pin&&dt>0){
    if(fpsA<46){GX.lowT+=dt;GX.highT=0}else if(fpsA>57){GX.highT+=dt;GX.lowT=0}else{GX.lowT=0;GX.highT=0}
    if(GX.lowT>1.2&&GX.scale>.5){GX.scale=Math.max(.5,GX.scale*.85);GX.lowT=0}
    if(GX.highT>5&&GX.scale<1){GX.scale=Math.min(1,GX.scale*1.12);GX.highT=0}
  }
  const w=Math.max(2,Math.round(W*DPR*GX.scale)),h=Math.max(2,Math.round(H*DPR*GX.scale));
  if(GX.cv.width!==w||GX.cv.height!==h){GX.cv.width=w;GX.cv.height=h}
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(GX.prog);gl.bindVertexArray(GX.vao);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,GX.occT);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,OCC_W,OCC_H,gl.RGBA,gl.FLOAT,GX.occ);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,GX.nmT);
  const LK=look(),C=lightCfg(),hx=c=>{const n=parseInt(c.slice(1),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]};
  gl.uniform4f(U.uCam,cam.x,cam.y,cam.z,cam.f);gl.uniform4f(U.uCam2,cam.sp,cam.cp,cam.cx+cam.ox,cam.cy+cam.oy);gl.uniform2f(U.uRes,W,H);
  gl.uniform3f(U.uEye,cam.x,cam.y,cam.z);
  gl.uniform3fv(U.uGA,hx(LK.grass[0]));gl.uniform3fv(U.uGB,hx(LK.grass[1]));gl.uniform3fv(U.uApron,hx(LK.apron));
  gl.uniform3fv(U.uAmb,C.amb);gl.uniform3fv(U.uSky,C.sky);
  const Ls=lightList(),l4=new Float32Array(16),c4=new Float32Array(12),s4=new Float32Array(4);
  Ls.forEach((L,i)=>{l4.set([L.p[0],L.p[1],L.p[2],L.w],i*4);c4.set(L.c,i*3);s4[i]=L.s});
  gl.uniform4fv(U.uL,l4);gl.uniform3fv(U.uLC,c4);gl.uniform1fv(U.uLS,s4);gl.uniform1i(U.uNL,Ls.length);
  gl.uniform1i(U.uRows,GX.rows);gl.uniform1f(U.uWet,C.wet);gl.uniform1f(U.uT,RT);gl.uniform1f(U.uPool,C.pool);gl.uniform1f(U.uCamX,cam.x);gl.uniform1f(U.uNS,C.ns);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  return true;
}
// ---------- subsurface scattering and shading on the players (2D) ----------
// key light direction on screen: from above at night (floodlights), from the sun by day
const KL={x:0,y:-1};
function updKeyLight(){
  const C=lightCfg();let d=C.lights==='sun'?SUN:[.18,1,.3];
  const a=proj(cam.x,1,0),b=proj(cam.x+d[0]*.3,1+d[1]*.3,d[2]*.3);let x=b.x-a.x,y=b.y-a.y;const l=Math.hypot(x,y)||1;KL.x=x/l;KL.y=y/l;
}
const TONES=new Map();
function tones(hex){
  let t=TONES.get(hex);if(t)return t;
  const n=parseInt(hex.slice(1),16),r=n>>16&255,g=n>>8&255,b=n&255;
  const f=(R,G,B)=>`rgb(${clamp(Math.round(R),0,255)},${clamp(Math.round(G),0,255)},${clamp(Math.round(B),0,255)})`;
  // shadow side of skin, the warm red band where light scatters under the skin, and the lit side
  t={dark:f(r*.8,g*.74,b*.76),sss:f(r*.94+30,g*.72+6,b*.62+4),lit:f(r*1.06+12,g*1.06+10,b*1.04+8),kitLit:f(r+(255-r)*.2,g+(255-g)*.2,b+(255-b)*.2)};
  TONES.set(hex,t);return t;
}
// skin: dark base, a red-orange band at the light/shadow edge, then the lit side
function skinSegs(segs){
  for(const s of segs){
    const A=P(s[0]),B=P(s[1]),w=Math.max(1,s[2]*(A.s+B.s)/2);if(w<2.2)continue;
    const T=tones(s[3]);let dx=B.x-A.x,dy=B.y-A.y;const l=Math.hypot(dx,dy);
    let ox=KL.x,oy=KL.y;if(l>.5){dx/=l;dy/=l;const k=ox*dx+oy*dy;ox-=k*dx;oy-=k*dy;const m=Math.hypot(ox,oy);if(m<.2){ox=-dy;oy=dx}else{ox/=m;oy/=m}}
    ctx.lineWidth=w;ctx.strokeStyle=T.dark;ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke();
    ctx.lineWidth=w*.64;ctx.strokeStyle=T.sss;ctx.beginPath();ctx.moveTo(A.x+ox*w*.16,A.y+oy*w*.16);ctx.lineTo(B.x+ox*w*.16,B.y+oy*w*.16);ctx.stroke();
    ctx.lineWidth=w*.38;ctx.strokeStyle=T.lit;ctx.beginPath();ctx.moveTo(A.x+ox*w*.29,A.y+oy*w*.29);ctx.lineTo(B.x+ox*w*.29,B.y+oy*w*.29);ctx.stroke();
  }
}
// cloth: a lighter band on the lit side only
function kitSegs(segs){
  for(const s of segs){
    const A=P(s[0]),B=P(s[1]),w=Math.max(1,s[2]*(A.s+B.s)/2);if(w<2.6)continue;
    let dx=B.x-A.x,dy=B.y-A.y;const l=Math.hypot(dx,dy);
    let ox=KL.x,oy=KL.y;if(l>.5){dx/=l;dy/=l;const k=ox*dx+oy*dy;ox-=k*dx;oy-=k*dy;const m=Math.hypot(ox,oy);if(m<.2){ox=-dy;oy=dx}else{ox/=m;oy/=m}}
    ctx.lineWidth=w*.36;ctx.strokeStyle=tones(s[3]).kitLit;ctx.beginPath();ctx.moveTo(A.x+ox*w*.28,A.y+oy*w*.28);ctx.lineTo(B.x+ox*w*.28,B.y+oy*w*.28);ctx.stroke();
  }
}
