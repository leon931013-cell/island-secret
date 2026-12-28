const socket=io();let state=null,roomCode="",messages=[];
const $=id=>document.getElementById(id);
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(s){const t=$("toast");t.textContent=s;t.classList.remove("hidden");clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.add("hidden"),2600)}
function show(id){["landing","lobby","game"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
$("createBtn").onclick=()=>socket.emit("createRoom",{name:$("playerName").value.trim()||"玩家"});
$("joinBtn").onclick=()=>socket.emit("joinRoom",{code:$("roomCode").value.trim(),name:$("playerName").value.trim()||"玩家"});
$("copyCode").onclick=()=>{if(navigator.clipboard)navigator.clipboard.writeText(roomCode);toast("房間代碼已複製")};
$("startBtn").onclick=()=>socket.emit("startGame");$("nextBtn").onclick=()=>socket.emit("nextRound");
$("sendChat").onclick=sendChat;$("chatText").addEventListener("keydown",e=>{if(e.key==="Enter")sendChat()});
function sendChat(){const message=$("chatText").value.trim();if(!message)return;socket.emit("chat",{message,to:$("chatTarget").value||null});$("chatText").value=""}
socket.on("joined",x=>{roomCode=x.code;$("codeDisplay").textContent=x.code;show("lobby");toast("成功進入房間")});
socket.on("errorMsg",toast);
socket.on("chat",m=>{messages.push(m);if(messages.length>60)messages.shift();renderChat()});
socket.on("tradeOffer",o=>{const ok=confirm(`${o.name} 提出交易：給你 ${o.amount} 點資金。接受嗎？`);socket.emit("answerTrade",{from:o.from,accept:ok,amount:o.amount})});
socket.on("state",s=>{state=s;render()});
function playerHTML(p,resources){return `<div class="player"><div class="avatar">${esc(p.name.slice(0,1))}</div><div><b>${esc(p.name)} ${p.id===socket.id?"（你）":""}</b><small>${p.role?esc(p.role.name):"等待開始"} · ${p.online?"在線":"離線"}</small></div><div class="right">${p.locked?"已提交":state?.phase==="planning"?"思考中":""}${resources&&p.role?`<br>資金 ${p.res.money} · 聲望 ${p.res.fame}`:""}</div></div>`}
function render(){if(!state)return;if(!state.started){show("lobby");$("playerCount").textContent=`${state.players.length} / 6`;$("lobbyPlayers").innerHTML=state.players.map(p=>playerHTML(p,false)).join("");$("startBtn").disabled=state.players.length<4||state.host!==socket.id;$("startBtn").textContent=state.host===socket.id?"開始遊戲（至少 4 人）":"等待房主開始";return}show("game");renderGame()}
function renderGame(){
 const me=state.you,ev=state.event;
 $("roundTitle").textContent=state.phase==="finished"?"故事結束":`第 ${state.round} 個歷史現場`;$("roundNum").textContent=`${Math.min(state.round,state.maxRounds)} / ${state.maxRounds}`;
 $("periodText").textContent=ev.era;$("eventName").textContent=ev.name;$("eventDesc").textContent=ev.desc;
 $("eventHistory").innerHTML=`<div class="history-date">${esc(ev.date||ev.era||"歷史事件")} · ${esc(state.stageName||"")}</div><p>${esc(ev.background||ev.desc)}</p><div class="history-question">現場難題｜${esc(ev.question||"你會怎麼做？")}</div>`;
 $("eventStance").previousElementSibling?.classList.add("hidden");$("eventStance").classList.add("hidden");$("eventGoal").classList.add("hidden");
 $("players").innerHTML=state.players.filter(p=>p.id!==socket.id).map(p=>playerHTML(p,false)).join("");
 $("myRole").innerHTML=`<b>${esc(me.role.name)}</b><p>${esc(me.role.skill)}：${esc(me.role.desc)}</p>`;
 $("myMonologue").textContent=me.role.inner||"你努力在這個時代中找到自己的位置。";
 $("myMission").innerHTML=`<b>${esc(me.mission.name)}</b><p>${esc(me.mission.desc)}</p>`;
 $("actionChoices").innerHTML=(state.myActions||[]).map(x=>`<button class="action-choice" data-action="${esc(x.id)}" ${me.locked||state.phase!=="planning"?"disabled":""}><b>${esc(x.label)}</b><span>${esc(x.desc)}</span><small>選擇此行動 →</small></button>`).join("");
 document.querySelectorAll("[data-action]").forEach(b=>b.onclick=()=>{if(confirm("確定採取這個行動？提交後本回合不能更改。"))socket.emit("chooseAction",{actionId:b.dataset.action})});
 $("selectionHint").textContent=state.phase==="planning"?(me.locked?"你已經作出決定。其他人尚未揭曉……":"這三個選項只屬於你的角色。其他角色擁有不同權限，先透過密談尋找能互相配合的人。"):"本回合行動已揭曉。";
 const ended=state.phase==="resolved"||state.phase==="finished";$("resultPanel").classList.toggle("hidden",!ended);
 if(ended){
  const alt=state.alternateHistory||{};
  $("historyCompare").innerHTML=`<section class="parallel-side changed"><div class="eyebrow">PARALLEL TIMELINE</div><h4>你們改寫的歷史</h4><b>${esc(alt.title||"未形成共同決定")}</b><p>${esc(alt.description||"本回合沒有留下共同決定。")}</p><div class="choice-reveal">${(alt.details||[]).map(d=>`<div><b>${esc(d.name)}｜${esc(d.role)}</b><span>${esc(d.action)}</span></div>`).join("")}</div></section><section class="parallel-side real"><div class="eyebrow">DOCUMENTED HISTORY</div><h4>真實的歷史</h4><p>${esc(state.realHistory||ev.realHistory||ev.background||"請參考史料補充。")}</p></section>`;
  $("resultLog").innerHTML=state.log.slice(-8).map(x=>`<div class="log">${esc(x.msg)}</div>`).join("");$("nextBtn").classList.toggle("hidden",state.phase==="finished"||state.host!==socket.id);
  if(state.phase==="finished")$("resultLog").innerHTML+="<h3>八個歷史現場，八次抉擇。</h3><p class=\"muted tiny\">這場遊戲沒有替歷史人物打分數。請一起回顧：哪些選擇保住了人？哪些選擇讓證據留下？又有哪些沉默，是出於恐懼與生存？</p>";
  if(state.phase==="finished"){
   $("campaignTimeline").innerHTML='<h3>本局歷史時間軸｜你們抽到的 8 個現場</h3>'+ (state.timeline||[]).map(t=>`<section class="timeline-entry"><div class="timeline-date">${esc(t.date)} · 第 ${t.round} 回合</div><h4>${esc(t.name)}</h4><div class="timeline-columns"><div><b>你們改寫的歷史</b><p>${esc(t.alternateHistory?.description||"")}</p><small>${(t.details||[]).map(d=>esc(d.role)+"："+esc(d.action)).join("／")}</small></div><div><b>真實的歷史</b><p>${esc(t.realHistory||"")}</p></div></div></section>`).join("");
  }else{$("campaignTimeline").innerHTML="";}

 }
 const previous=$("chatTarget").value;$("chatTarget").innerHTML='<option value="">公開聊天室</option>'+state.players.filter(p=>p.id!==socket.id).map(p=>`<option value="${p.id}">${esc(p.name)}（私訊）</option>`).join("");$("chatTarget").value=previous;renderChat();
}
function renderChat(){$("chatMessages").innerHTML=messages.map(m=>`<div class="chatmsg ${m.private?"private":""}"><b>${esc(m.from)}：</b>${esc(m.message)} ${m.private?"🔒":""}</div>`).join("");$("chatMessages").scrollTop=$("chatMessages").scrollHeight}
