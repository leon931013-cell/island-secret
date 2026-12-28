const socket=io();let state=null,roomCode="",messages=[];
const $=id=>document.getElementById(id);
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(s){const t=$("toast");t.textContent=s;t.classList.remove("hidden");clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.add("hidden"),2600)}
function show(id){["landing","lobby","game"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
$("createBtn").onclick=()=>socket.emit("createRoom",{name:$("playerName").value.trim()||"玩家"});
$("joinBtn").onclick=()=>socket.emit("joinRoom",{code:$("roomCode").value.trim(),name:$("playerName").value.trim()||"玩家"});
$("copyCode").onclick=()=>{if(navigator.clipboard)navigator.clipboard.writeText(roomCode);toast("房間代碼已複製")};
$("startBtn").onclick=()=>socket.emit("startGame");$("passBtn").onclick=()=>socket.emit("pass",{stance:$("eventStance").value});$("nextBtn").onclick=()=>socket.emit("nextRound");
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
 $("roundTitle").textContent=state.phase==="finished"?"遊戲結束":`第 ${state.round} 回合`;$("roundNum").textContent=`${Math.min(state.round,state.maxRounds)} / ${state.maxRounds}`;$("stability").textContent=state.stability;
 $("periodText").textContent=ev.era;$("eventName").textContent=ev.name;$("eventDesc").textContent=ev.desc;
 const oldStance=$("eventStance").value;
 $("eventHistory").innerHTML="<div class=\"history-date\">"+esc(ev.date||ev.era||"歷史事件")+"</div><p>"+esc(ev.background||ev.desc)+"</p><div class=\"history-question\">時代抉擇｜"+esc(ev.question||"你會如何選擇？")+"</div>";
 $("eventStance").innerHTML=(ev.options||[]).map(o=>"<option value=\""+esc(o.id)+"\">"+esc(o.label)+"｜"+esc(o.desc)+"</option>").join("");
 if((ev.options||[]).some(o=>o.id===oldStance))$("eventStance").value=oldStance;
 $("eventStance").disabled=me.locked||state.phase!=="planning";
 $("fund").closest("label").classList.toggle("hidden",ev.kind!=="fund");
 $("eventGoal").textContent=ev.kind==="fund"?"共同目標：全體投入至少 "+ev.goal+" 點資金":"每位玩家選擇立場；多數決將影響本回合公共局勢，個人選擇也會影響自己的資源。";
 $("players").innerHTML=state.players.filter(p=>p.id!==socket.id).map(p=>playerHTML(p,true)).join("");
 $("myRole").innerHTML=`<b>${esc(me.role.name)}</b><p>${esc(me.role.skill)}：${esc(me.role.desc)}</p>`;$("myMission").innerHTML=`<b>${esc(me.mission.name)}</b><p>${esc(me.mission.desc)}</p>`;
 $("myResources").innerHTML=Object.entries({資金:me.res.money,安全:me.res.safety,聲望:me.res.fame,影響力:me.res.influence}).map(([k,v])=>`<div class="resource"><small>${k}</small><b>${v}</b></div>`).join("");
 $("handCount").textContent=`${me.hand.length} 張手牌`;
 $("hand").innerHTML=me.hand.map(c=>{const h=c.history||{};const opts=(h.choices||[]).map(o=>`<option value="${esc(o.id)}">${esc(o.label)}｜${esc(o.desc)}</option>`).join("");return `<div class="playing-card history-card"><span class="type">${esc(c.type)} · 成本 ${c.cost} · ${esc(h.era||"時代行動")}</span><b>${esc(c.name)}</b><p>${esc(c.desc)}</p><div class="card-history"><small>歷史現場</small><p>${esc(h.context||"這張牌代表當時社會中的一種行動。")}</p><strong>${esc(h.dilemma||"你會如何選擇？")}</strong></div><label class="card-choice-label">你的做法<select id="choice-${esc(c.uid)}">${opts}</select></label><button class="card-play" data-card="${esc(c.uid)}" ${me.locked||state.phase!=="planning"||me.res.money<c.cost?"disabled":""}>秘密出牌 ↗</button></div>`}).join("");
 document.querySelectorAll("[data-card]").forEach(b=>b.onclick=()=>{if(confirm("確定提交這張歷史行動卡？提交後本回合不能更改。"))socket.emit("playCard",{cardUid:b.dataset.card,fund:Number($("fund").value),stance:$("eventStance").value,cardChoice:$("choice-"+b.dataset.card).value})});
 $("passBtn").disabled=me.locked||state.phase!=="planning";$("passBtn").textContent=me.locked?"已提交，等待其他玩家":"保留手牌";
 $("selectionHint").textContent=state.phase==="planning"?(me.locked?"你已完成秘密提交，等待其他玩家。":"選擇一張牌提交行動；所有人提交後同時結算。"):"本回合已結算。";
 const ended=state.phase==="resolved"||state.phase==="finished";$("resultPanel").classList.toggle("hidden",!ended);
 if(ended){$("resultLog").innerHTML=state.log.slice(-6).map(x=>`<div class="log">${esc(x.msg)}</div>`).join("");$("nextBtn").classList.toggle("hidden",state.phase==="finished"||state.host!==socket.id);
  if(state.phase==="finished")$("resultLog").innerHTML+="<h3>最終排名</h3>"+[...state.players].sort((a,b)=>b.score-a.score).map((p,i)=>`<div class="log">${i+1}. ${esc(p.name)}：${p.score.toFixed(1)} 分 ${p.missionDone?"✓ 秘密任務完成":""}</div>`).join("");
 }
 $("logs").innerHTML=state.log.slice(-16).reverse().map(x=>`<div class="log">${esc(x.msg)}</div>`).join("");
 const previous=$("chatTarget").value;$("chatTarget").innerHTML='<option value="">公開聊天室</option>'+state.players.filter(p=>p.id!==socket.id).map(p=>`<option value="${p.id}">${esc(p.name)}（私訊）</option>`).join("");$("chatTarget").value=previous;renderChat();
}
function renderChat(){$("chatMessages").innerHTML=messages.map(m=>`<div class="chatmsg ${m.private?"private":""}"><b>${esc(m.from)}：</b>${esc(m.message)} ${m.private?"🔒":""}</div>`).join("");$("chatMessages").scrollTop=$("chatMessages").scrollHeight}
