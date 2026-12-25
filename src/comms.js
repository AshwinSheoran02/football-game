// ================= COMMENTARY: a line at the bottom of the screen =================
const COMM={mode:'text',last:0,lastKey:'',lastShot:null,used:{}};
const callName=tm=>tm.cfg.call||tm.cfg.name;
const LINES={
  kickoff:['And we are under way: {t} get us started.','Kick-off! {t} against {o}, here we go.','The referee blows and {t} set off.'],
  goal:['GOAL! {p} scores for {t}!','{p}! What a finish! {t} lead it {s}.','It\'s in! {p} with the goal, {s}.','{p} buries it! The stadium erupts.'],
  equaliser:['{p} levels it! {s}, all square.','GOAL! {p} pulls {t} level.'],
  owngoal:['Oh no, it\'s gone in off a {o} player. {s}.'],
  save:['Great save from {k}!','{k} gets down well to keep it out.','Denied! {k} stands tall.','What a stop by {k}!'],
  post:['Off the woodwork! So close.','It hits the post! {t} can\'t believe it.','Rattles the frame!'],
  wide:['{p} drags it wide.','Just wide from {p}.','{p} can\'t keep that one on target.','Over the bar from {p}.'],
  longshot:['{p} tries his luck from distance...','{p} lets fly from range...'],
  chance:['{p} shoots!','Chance for {p}!','{p} pulls the trigger!'],
  tackle:['Superb tackle by {p}.','{p} wins it back.','Lovely challenge from {p}.'],
  foul:['Foul by {p}.','{p} brings him down. Free kick.','The whistle goes, {p} catches him late.'],
  yellow:['Yellow card for {p}.','{p} goes into the book.'],
  blue:['Blue card! {p} sits out a minute.','{p} is sent to the sin bin, {t} are a man short.'],
  launch:['The ball is in, and it\'s a race!','Launched! Who gets there first?'],
  extratime:['Nothing between them, so we play extra time.'],
  added:['{n} seconds of added time.','The board goes up: {n} seconds to play.'],
  golden:['Still level! It\'s golden goal, the next one wins it.'],
  extra2:['Second half of extra time.'],
  buzzer:['Time is up, but that shot still counts!'],
  onetwo:['Lovely one-two.','{p} gives and goes.'],
  offside:['Flag\'s up, offside.','He\'s strayed offside.','Offside, the run was too early.'],
  corner:['Corner to {t}.','{t} win a corner.'],
  freekick:['Free kick to {t} in a dangerous area.','{t} have a free kick within range.'],
  penalty:['PENALTY! {t} have a spot kick!','The referee points to the spot!'],
  halftime:['Half-time: {score}.','That\'s the break, {score}.'],
  fulltime:['Full-time! {score}.','It\'s all over. {score}.'],
  draw_pens:['Still level, so it goes to penalties!','Nothing to separate them. Penalties!'],
  shootout:['Penalty shoot-out, {t} go first.'],
  so_up:['{p} steps up for {t}...','Here comes {p}...','{p} places the ball...'],
  so_goal:['{p} scores!','Sends the keeper the wrong way, {p} scores.','Cool as you like from {p}.'],
  so_saved:['Saved by {k}!','{k} guesses right and keeps it out!'],
  so_miss:['{p} misses!','It\'s wide! {p} has missed.'],
  so_win:['{t} win it on penalties!','And {t} hold their nerve to win the shoot-out!']
};
function commPick(key){
  const arr=LINES[key];if(!arr)return '';
  let i=Math.floor(Math.random()*arr.length);
  if(arr.length>1&&COMM.used[key]===i)i=(i+1)%arr.length;
  COMM.used[key]=i;return arr[i];
}
function commFill(line,o){
  return line.replace(/\{(\w+)\}/g,(m,k)=>o[k]!=null?o[k]:'');
}
function scoreLine(){const a=M.teams[0],b=M.teams[1];return `${callName(a)} ${a.score}, ${callName(b)} ${b.score}`}
function commSay(key,o={},prio=1){
  if(COMM.mode==='off'||mode!=='match')return;
  const now=performance.now();
  if(prio<2&&now-COMM.last<2600)return;
  if(prio<1&&Math.random()<.5)return;
  const txt=commFill(commPick(key),Object.assign({score:scoreLine()},o));if(!txt)return;
  COMM.last=now;
  const el=$('#comm');el.textContent=txt;el.classList.remove('hidden','show');void el.offsetWidth;el.classList.add('show');
  clearTimeout(COMM.hideT);COMM.hideT=setTimeout(()=>el.classList.add('hidden'),3400);
}
// turn match events into commentary
function commEvent(e){
  if(COMM.mode==='off'||mode!=='match')return;
  const P=p=>p?p.name:'',T=tm=>tm?callName(tm):'';
  switch(e.type){
    case 'kick':
      if(isShot(e.kind)&&e.kind!=='pen'){
        COMM.lastShot={p:e.p,t:M.T};
        const d=hyp(goalX(e.p.team)-e.p.x,e.p.z);
        commSay(d>16?'longshot':'chance',{p:P(e.p)},d>16?1:0);
      }
      break;
    case 'goal':{
      const tm=e.tm,o=other(tm),sc=e.scorer;
      if(M.lastGoal&&M.lastGoal.own)commSay('owngoal',{o:T(o)},3);
      else commSay(tm.score===o.score?'equaliser':'goal',{p:P(sc)||T(tm),t:T(tm),s:`${Math.max(tm.score,o.score)}-${Math.min(tm.score,o.score)}`},3);
      break}
    case 'save':commSay('save',{k:P(e.p)},2);break;
    case 'post':commSay('post',{t:T(M.ball.lastTouch&&M.ball.lastTouch.team)},2);break;
    case 'tackle_win':commSay('tackle',{p:P(e.p)},0);break;
    case 'foul':commSay('foul',{p:P(e.p)},1);break;
    case 'yellow':commSay('yellow',{p:P(e.p)},2);break;
    case 'blue':commSay('blue',{p:P(e.p),t:T(e.p.team)},3);break;
    case 'launch':commSay('launch',{},2);break;
    case 'extratime':commSay(e.half===2?'extra2':'extratime',{},3);break;
    case 'golden':commSay('golden',{},3);break;
    case 'added':commSay('added',{n:e.secs},3);break;
    case 'buzzer':commSay('buzzer',{},3);break;
    case 'onetwo':commSay('onetwo',{p:P(e.p)},0);break;
    case 'offside':commSay('offside',{},1);break;
    case 'setpiece':{
      const s=COMM.lastShot;
      if(e.kind==='goalkick'&&s&&M.T-s.t<4){commSay('wide',{p:P(s.p)},2);COMM.lastShot=null;break}
      if(e.kind==='kickoff'&&M.T<1)commSay('kickoff',{t:T(e.tm),o:T(other(e.tm))},2);
      else if(e.kind==='corner')commSay('corner',{t:T(e.tm)},1);
      else if(e.kind==='penalty')commSay('penalty',{t:T(e.tm)},3);
      else if(e.kind==='freekick'&&!(e.opt&&e.opt.offside)&&relX(e.tm,M.ball.x)>.45)commSay('freekick',{t:T(e.tm)},1);
      break}
    case 'halftime':commSay('halftime',{},3);break;
    case 'fulltime':
      if(e.draw)commSay('draw_pens',{},3);
      else if(e.pens)commSay('so_win',{t:T(e.winner)},3);
      else commSay('fulltime',{},3);
      break;
    case 'shootout':setTimeout(()=>commSay('shootout',{t:T(e.first)},3),2600);break;
    case 'so_up':commSay('so_up',{p:P(e.p),t:T(e.tm)},2);break;
    case 'so_kick':commSay(e.scored?'so_goal':e.how==='saved'?'so_saved':'so_miss',{p:P(e.p),k:P(e.keeper)},3);break;
  }
}
