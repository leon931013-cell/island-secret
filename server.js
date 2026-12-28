const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
app.use(express.static("public"));
const PORT = process.env.PORT || 3000;
const rooms = new Map();

const ROLES = [
 {id:"official",name:"政府官員",skill:"制度操作",desc:"每回合第一次打出權力牌，額外獲得 1 點影響力。"},
 {id:"entrepreneur",name:"企業家",skill:"資本周轉",desc:"每回合第一次打出經濟牌，額外獲得 1 點資金。"},
 {id:"editor",name:"報社編輯",skill:"消息靈通",desc:"每回合可查看一位玩家的資源；使用情報牌時額外獲得 1 點情報。"},
 {id:"student",name:"學生知識分子",skill:"串聯組織",desc:"每回合第一次打出社會牌，額外獲得 1 點聲望。"},
 {id:"worker",name:"勞工代表",skill:"集體行動",desc:"公共事件投入資金時額外計入 1 點貢獻。"},
 {id:"merchant",name:"地方商人",skill:"人脈交易",desc:"每回合第一次交易不需支付手續費，交易成功另得 1 點影響力。"}
];
const MISSIONS = [
 {id:"wealth",name:"幕後富商",desc:"結束時持有至少 9 點資金。",test:p=>p.res.money>=9},
 {id:"voice",name:"社會推手",desc:"結束時聲望至少 8 點。",test:p=>p.res.fame>=8},
 {id:"safe",name:"穩健生存者",desc:"結束時安全至少 8 點。",test:p=>p.res.safety>=8},
 {id:"network",name:"人脈通天",desc:"完成至少 2 次交易。",test:p=>p.stats.trades>=2},
 {id:"whisper",name:"消息販子",desc:"成功使用情報牌至少 3 次。",test:p=>p.stats.info>=3},
 {id:"influence",name:"幕後操盤手",desc:"結束時影響力至少 6 點。",test:p=>p.res.influence>=6}
];
const CARDS = [
 {id:"whisper",name:"巷口耳語",type:"情報",cost:0,desc:"獲得 1 點影響力，並記錄一次情報行動。",effect:"whisper"},
 {id:"invest",name:"小額投資",type:"經濟",cost:1,desc:"獲得 3 點資金。",effect:"invest"},
 {id:"headline",name:"頭條新聞",type:"情報",cost:1,desc:"獲得 2 點聲望。若本回合有人使用詭計，再多得 1 點。",effect:"headline"},
 {id:"organize",name:"串聯組織",type:"社會",cost:1,desc:"獲得 2 點聲望與 1 點安全。",effect:"organize"},
 {id:"influence",name:"關係運作",type:"權力",cost:1,desc:"獲得 2 點影響力。",effect:"influence"},
 {id:"cover",name:"暫避風頭",type:"防禦",cost:1,desc:"獲得 2 點安全。",effect:"cover"},
 {id:"rumor",name:"真假難辨",type:"詭計",cost:0,desc:"秘密宣稱自己沒有使用詭計；若本回合沒被揭穿，獲得 2 點聲望。",effect:"rumor"},
 {id:"public",name:"公開倡議",type:"社會",cost:2,desc:"獲得 3 點聲望，但失去 1 點安全。",effect:"public"},
 {id:"favor",name:"人情往來",type:"人脈",cost:1,desc:"獲得 1 點資金與 1 點影響力。",effect:"favor"},
 {id:"resilience",name:"彼此照應",type:"防禦",cost:1,desc:"獲得 1 點安全；若社會穩定低於 50，再額外獲得 1 點聲望。",effect:"resilience"},
 {id:"petition",name:"民間請願",type:"社會",cost:2,desc:"獲得 2 點聲望；社會穩定降低 1 點。",effect:"petition"},
 {id:"rumorcheck",name:"查證消息",type:"情報",cost:1,desc:"獲得 1 點聲望與 1 點影響力。",effect:"check"}
];
const EVENTS = [
 {name:"物資分配危機",era:"戰後初期",desc:"物資供應吃緊。每位玩家可投入 0～3 點資金，總投入達標將讓全體受益。",kind:"fund",goal:7},
 {name:"制度重整",era:"威權建立",desc:"公共制度重新調整。本回合權力牌效果額外增加 1 點影響力。",kind:"power"},
 {name:"消息流通受限",era:"戒嚴時期",desc:"資訊傳播受到限制。本回合情報牌使用者額外獲得 1 點安全。",kind:"info"},
 {name:"出口市場擴張",era:"經濟起飛",desc:"外銷需求增加。本回合經濟牌額外獲得 1 點資金。",kind:"economy"},
 {name:"地方建設協商",era:"經濟起飛",desc:"地方發展需要資源協調。資金投入公共事件可獲得額外貢獻。",kind:"local"},
 {name:"社會聲音浮現",era:"社會變遷",desc:"公共討論逐漸增加。本回合社會牌效果額外增加 1 點聲望。",kind:"social"},
 {name:"家庭生活壓力",era:"戰後社會",desc:"生活成本上升。回合結算時，資金少於 2 的玩家失去 1 點安全。",kind:"life"},
 {name:"報刊消息流傳",era:"戒嚴時期",desc:"各種消息在社會流傳。所有玩家本回合使用情報牌時，額外獲得 1 點影響力。",kind:"press"},
 {name:"產業投資機會",era:"經濟起飛",desc:"新產業帶來機會。資金最多的玩家獲得 2 點聲望。",kind:"industry"},
 {name:"社會協力",era:"社會變遷",desc:"若至少三位玩家使用社會或人脈牌，全體玩家獲得 1 點聲望。",kind:"cooperate"},
 {name:"政策辯論",era:"制度變動",desc:"公共議題引發辯論。回合結算後聲望最高者獲得 1 點影響力。",kind:"debate"},
 {name:"時代轉折",era:"政治轉型",desc:"新的公共議題浮現。全體玩家獲得 1 點安全，聲望最高者額外獲得 1 點聲望。",kind:"turn"}
];
const rand = a => a[Math.floor(Math.random()*a.length)];
const clamp = n => Math.max(0,Math.min(20,n));
const roomCode = () => crypto.randomBytes(3).toString("hex").toUpperCase();
const uid = () => crypto.randomUUID();

function makePlayer(socketId,name){
 return {id:socketId,name,role:null,mission:null,hand:[],res:{money:5,safety:5,fame:0,influence:1},locked:false,choice:null,online:true,stats:{info:0,trades:0,turns:0,roleUsed:false},score:0,missionDone:false};
}
function log(r,msg){r.log.push({id:uid(),msg,at:Date.now()});if(r.log.length>60)r.log.shift();}
function draw(p,n=1){for(let i=0;i<n;i++)p.hand.push({...rand(CARDS),uid:uid()});}
function publicPlayer(p){return {id:p.id,name:p.name,role:p.role, res:p.res,locked:p.locked,online:p.online,stats:p.stats,score:p.score,missionDone:p.missionDone};}
function roomSnapshot(r,p){return {code:r.code,host:r.host,started:r.started,phase:r.phase,round:r.round,maxRounds:r.maxRounds,event:r.event,stability:r.stability,players:[...r.players.values()].map(publicPlayer),log:r.log.slice(-16),you:p?{id:p.id,role:p.role,mission:p.mission,hand:p.hand,res:p.res,locked:p.locked,stats:p.stats,score:p.score,missionDone:p.missionDone}:null};}
function emitRoom(r){for(const p of r.players.values())io.to(p.id).emit("state",roomSnapshot(r,p));}
function start(r){
 if(r.players.size<4)return false;
 const roles=[...ROLES].sort(()=>Math.random()-.5),missions=[...MISSIONS].sort(()=>Math.random()-.5);
 [...r.players.values()].forEach((p,i)=>{p.role=roles[i];p.mission=missions[i];p.hand=[];p.res={money:5,safety:5,fame:0,influence:1};p.stats={info:0,trades:0,turns:0,roleUsed:false};p.locked=false;p.choice=null;p.score=0;draw(p,4);});
 r.started=true;r.phase="planning";r.round=1;r.maxRounds=8;r.stability=70;r.event=rand(EVENTS);r.log=[];
 log(r,"遊戲開始：玩家各自收到角色與秘密任務。");log(r,`公共事件：${r.event.name}`);
 return true;
}
function finish(r){
 r.phase="finished";
 for(const p of r.players.values()){
  p.missionDone=!!p.mission.test(p);
  p.score= p.res.fame + p.res.money*.45 + p.res.safety*.4 + p.res.influence*.65 + (p.missionDone?5:0);
 }
 const ranking=[...r.players.values()].sort((a,b)=>b.score-a.score);
 log(r,`遊戲結束，${ranking[0].name} 以 ${ranking[0].score.toFixed(1)} 分獲勝。`);
 emitRoom(r);
}
function resolve(r){
 const ps=[...r.players.values()];
 const choices=ps.map(p=>({p,c:p.choice||{}}));
 const anyTrick=choices.some(x=>x.c.card?.effect==="rumor");
 let fund=0,social=0,usedInfo=0;
 for(const {p,c} of choices){
  if(c.fund){const n=Math.min(c.fund,p.res.money);p.res.money-=n;fund+=n+(p.role.id==="worker"?1:0);}
  if(!c.card)continue;
  const card=c.card;p.stats.turns++;
  const kind=r.event.kind;
  switch(card.effect){
   case "whisper":p.res.influence++;p.stats.info++;usedInfo++;break;
   case "invest":p.res.money+=3+(kind==="economy"?1:0);break;
   case "headline":p.res.fame+=2+(anyTrick?1:0);p.stats.info++;usedInfo++;break;
   case "organize":p.res.fame+=2+(kind==="social"?1:0);p.res.safety++;social++;break;
   case "influence":p.res.influence+=2+(kind==="power"?1:0);break;
   case "cover":p.res.safety+=2;break;
   case "rumor":p.res.fame+=2;break;
   case "public":p.res.fame+=3+(kind==="social"?1:0);p.res.safety--;social++;break;
   case "favor":p.res.money++;p.res.influence++;break;
   case "resilience":p.res.safety++;if(r.stability<50)p.res.fame++;break;
   case "petition":p.res.fame+=2;p.res.safety--;r.stability--;social++;break;
   case "check":p.res.fame++;p.res.influence++;p.stats.info++;usedInfo++;break;
  }
  if(p.role.id==="official"&&card.type==="權力"&&!p.stats.roleUsed){p.res.influence++;p.stats.roleUsed=true;}
  if(p.role.id==="entrepreneur"&&card.type==="經濟"&&!p.stats.roleUsed){p.res.money++;p.stats.roleUsed=true;}
  if(p.role.id==="student"&&card.type==="社會"&&!p.stats.roleUsed){p.res.fame++;p.stats.roleUsed=true;}
  if(p.role.id==="editor"&&card.type==="情報"){p.res.safety++;p.stats.info++;usedInfo++;}
  for(const k of Object.keys(p.res))p.res[k]=clamp(p.res[k]);
 }
 if(r.event.kind==="fund"){
  if(fund>=r.event.goal){ps.forEach(p=>p.res.fame=clamp(p.res.fame+1));log(r,`公共供給成功：投入 ${fund}/${r.event.goal}，全體獲得聲望。`);}
  else{r.stability=clamp(r.stability-10);ps.forEach(p=>p.res.safety=clamp(p.res.safety-1));log(r,`公共供給未達標：投入 ${fund}/${r.event.goal}，社會穩定下降。`);}
 }
 if(r.event.kind==="life")ps.forEach(p=>{if(p.res.money<2)p.res.safety=clamp(p.res.safety-1)});
 if(r.event.kind==="cooperate"&&social>=3)ps.forEach(p=>p.res.fame=clamp(p.res.fame+1));
 if(r.event.kind==="turn"){ps.forEach(p=>p.res.safety=clamp(p.res.safety+1));const top=ps.slice().sort((a,b)=>b.res.fame-a.res.fame)[0];if(top)top.res.fame=clamp(top.res.fame+1);}
 if(r.event.kind==="industry"){const top=ps.slice().sort((a,b)=>b.res.money-a.res.money)[0];if(top)top.res.fame=clamp(top.res.fame+2);}
 if(r.event.kind==="debate"){const top=ps.slice().sort((a,b)=>b.res.fame-a.res.fame)[0];if(top)top.res.influence=clamp(top.res.influence+1);}
 if(r.event.kind==="info"||r.event.kind==="press")ps.forEach(p=>{if(p.choice?.card?.type==="情報")p.res.safety=clamp(p.res.safety+1)});
 log(r,`本回合行動已同時揭露。${usedInfo?`共出現 ${usedInfo} 次情報行動。`:""}`);
 r.phase="resolved";emitRoom(r);
}
function next(r){
 r.round++;
 if(r.round>r.maxRounds){finish(r);return;}
 r.phase="planning";r.event=rand(EVENTS);
 for(const p of r.players.values()){p.locked=false;p.choice=null;p.stats.roleUsed=false;draw(p,1);}
 log(r,`第 ${r.round} 回合開始：${r.event.name}（${r.event.era}）。`);
 emitRoom(r);
}
function findRoom(id){return [...rooms.values()].find(r=>r.players.has(id));}
io.on("connection",socket=>{
 socket.on("createRoom",({name})=>{
  let code;do{code=roomCode()}while(rooms.has(code));
  const p=makePlayer(socket.id,String(name||"玩家").slice(0,14));
  const r={code,host:socket.id,players:new Map([[socket.id,p]]),started:false,phase:"lobby",round:0,maxRounds:8,event:null,stability:70,log:[]};
  rooms.set(code,r);socket.join(code);socket.emit("joined",{code});emitRoom(r);
 });
 socket.on("joinRoom",({code,name})=>{
  const r=rooms.get(String(code||"").toUpperCase());
  if(!r)return socket.emit("errorMsg","找不到房間，請確認代碼。");
  if(r.started)return socket.emit("errorMsg","遊戲已經開始，無法加入。");
  if(r.players.size>=6)return socket.emit("errorMsg","房間已滿，最多 6 人。");
  const p=makePlayer(socket.id,String(name||"玩家").slice(0,14));r.players.set(socket.id,p);socket.join(r.code);log(r,`${p.name} 加入房間。`);socket.emit("joined",{code:r.code});emitRoom(r);
 });
 socket.on("startGame",()=>{
  const r=findRoom(socket.id);if(!r)return;
  if(r.host!==socket.id)return socket.emit("errorMsg","只有房主可以開始。");
  if(!start(r))return socket.emit("errorMsg","至少需要 4 位玩家才能開始。");
  emitRoom(r);
 });
 socket.on("playCard",({cardUid,fund=0,bluff=false})=>{
  const r=findRoom(socket.id),p=r?.players.get(socket.id);
  if(!r||!p||r.phase!=="planning"||p.locked)return;
  const card=p.hand.find(c=>c.uid===cardUid);
  if(!card)return socket.emit("errorMsg","找不到這張牌。");
  if(p.res.money<card.cost)return socket.emit("errorMsg","資金不足。");
  p.res.money-=card.cost;p.hand=p.hand.filter(c=>c.uid!==cardUid);
  p.choice={card,fund:Math.max(0,Math.min(3,Number(fund)||0)),bluff:!!bluff};p.locked=true;
  log(r,`${p.name} 已秘密提交行動。`);
  if([...r.players.values()].every(x=>x.locked))resolve(r);else emitRoom(r);
 });
 socket.on("pass",()=>{
  const r=findRoom(socket.id),p=r?.players.get(socket.id);
  if(!r||!p||r.phase!=="planning"||p.locked)return;
  p.choice={card:null,fund:0};p.locked=true;log(r,`${p.name} 選擇保留手牌。`);
  if([...r.players.values()].every(x=>x.locked))resolve(r);else emitRoom(r);
 });
 socket.on("nextRound",()=>{
  const r=findRoom(socket.id);if(!r||r.phase!=="resolved")return;
  if(r.host!==socket.id)return socket.emit("errorMsg","只有房主可以推進回合。");
  next(r);
 });
 socket.on("chat",({message,to})=>{
  const r=findRoom(socket.id),p=r?.players.get(socket.id);if(!r||!p)return;
  const msg=String(message||"").trim().slice(0,240);if(!msg)return;
  if(to){const target=r.players.get(to);if(target){io.to(target.id).emit("chat",{from:p.name,message:msg,private:true});socket.emit("chat",{from:"你（私訊）",message:msg,private:true});}}
  else io.to(r.code).emit("chat",{from:p.name,message:msg,private:false});
 });
 socket.on("tradeOffer",({to,amount})=>{
  const r=findRoom(socket.id),p=r?.players.get(socket.id),target=r?.players.get(to);
  const n=Math.max(1,Math.min(5,Number(amount)||1));
  if(!r||!p||!target||target.id===p.id||p.res.money<n)return socket.emit("errorMsg","交易對象不存在或資金不足。");
  io.to(target.id).emit("tradeOffer",{from:p.id,name:p.name,amount:n});
 });
 socket.on("answerTrade",({from,accept,amount})=>{
  const r=findRoom(socket.id),receiver=r?.players.get(socket.id),sender=r?.players.get(from);
  const n=Math.max(1,Math.min(5,Number(amount)||1));
  if(!r||!receiver||!sender)return;
  if(accept&&sender.res.money>=n){sender.res.money-=n;receiver.res.money+=n;sender.stats.trades++;receiver.stats.trades++;if(receiver.role?.id==="merchant")receiver.res.influence=clamp(receiver.res.influence+1);log(r,`${sender.name} 與 ${receiver.name} 完成交易。`);}
  emitRoom(r);
 });
 socket.on("disconnect",()=>{
  const r=findRoom(socket.id);if(!r)return;
  const p=r.players.get(socket.id);p.online=false;log(r,`${p.name} 離線。`);emitRoom(r);
 });
});
server.listen(PORT, "0.0.0.0", ()=>console.log(`島嶼密令運行於 http://0.0.0.0:${PORT}`));
