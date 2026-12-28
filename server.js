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
 {id:"official",name:"基層公務員",skill:"夾在命令與民意之間",desc:"你負責把政策落實到街坊，常要替上級收拾現場。",inner:"上級要我照章辦事，街坊卻每天來問我為什麼配給又少了。家裡也靠這份薪水過活。我害怕失去工作，更害怕有一天孩子問我：當時你明明看見了，為什麼什麼都沒做？"},
 {id:"entrepreneur",name:"地方工廠經營者",skill:"在變局中求生",desc:"你靠工廠養活員工，也必須面對政策、訂單與勞動條件。",inner:"工廠訂單不能停，員工的家庭也等著薪水。我知道工時太長、工安設備不夠，但若拒絕眼前的訂單，整間工廠可能撐不下去。我到底是在保住大家的工作，還是在拿大家的生活冒險？"},
 {id:"editor",name:"報社編輯",skill:"在字句間留下真相",desc:"你必須在新聞查證、讀者知情與出版風險之間做決定。",inner:"桌上那份稿子寫著有人被帶走，消息來源卻不願具名。老闆提醒我，報社還有一大家子員工要養。我想讓讀者知道真相，但我也怕下一個被叫去問話的人就是我。"},
 {id:"student",name:"大學生",skill:"在理想與家人間拉扯",desc:"你開始關心公共議題，也逐漸感受到校園與家庭的壓力。",inner:"同學把傳單塞到我手裡，我想知道這個社會為什麼不能公開討論。但父親說家裡好不容易供我讀書，千萬不要惹事。我不想辜負他，也不想假裝什麼都沒看見。"},
 {id:"worker",name:"加工出口區女工",skill:"維持彼此照應",desc:"你在工廠工作，熟悉產線速度，也看見同事承受的壓力。",inner:"每天站在產線旁，手不能停，眼睛也不能離開機器。家裡等著我寄錢回去，隔壁的同事卻因為受傷不敢請假。我想替大家說話，但我不能失去這份工作。"},
 {id:"police",name:"基層警員",skill:"在命令與良知間選擇",desc:"你負責執行巡查、維持秩序，也可能在現場看見命令傷害無辜者。",inner:"長官要求我照命令辦事，街坊卻是我每天會遇見的人。我知道拒絕命令可能丟掉工作，也知道每一次執行都可能改變別人的一生。"},
 {id:"merchant",name:"地方仕紳／商人",skill:"維繫地方關係",desc:"你熟悉地方人情與行政窗口，常被鄰里請託協調事情。",inner:"鄰居來求我幫忙，公所的人也等著我表態。大家都說我有門路，可我知道每一次開口都有人情債。我想幫助鄰里，又怕得罪真正掌握資源的人。"}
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
const CARD_STORIES = {
 whisper:{era:"戰後社會",context:"戰後物資短缺與行政更替，街坊巷弄常是民眾交換消息、打聽物價與公共事務的地方。",dilemma:"消息應該先私下查證，還是立即公開提醒大家？",choices:[{id:"verify",label:"先查證再傳播",desc:"降低謠言風險",effect:{safety:1}},{id:"share",label:"立刻分享消息",desc:"讓更多人及早知道",effect:{fame:1,influence:1}}]},
 invest:{era:"經濟轉型",context:"土地改革與出口工業化讓資金逐漸流向農業、工廠與新興產業，不同投資方向也改變受益者。",dilemma:"有限資金應先投入哪一種發展？",choices:[{id:"local",label:"支持地方小生意",desc:"讓地方社區先恢復生計",effect:{safety:1,money:-1}},{id:"factory",label:"投入工業與出口",desc:"追求更快的資本成長",effect:{money:1,influence:1}}]},
 headline:{era:"新聞與公共輿論",context:"戒嚴時期報刊出版受到制度與審查限制，新聞工作者必須衡量消息可信度、公共利益與自身風險。",dilemma:"面對敏感消息，編輯台該如何處理？",choices:[{id:"publish",label:"刊出公共利益內容",desc:"讓社會看見重要議題",effect:{fame:1,safety:-1}},{id:"hold",label:"暫緩刊登、繼續查證",desc:"降低錯誤資訊與個人風險",effect:{safety:1,influence:1}}]},
 organize:{era:"社會組織",context:"農村、工廠、校園與地方社群形成不同的互助網絡。集體行動可能爭取權益，也可能受到限制。",dilemma:"組織者應先建立互助網絡，還是公開提出訴求？",choices:[{id:"mutual",label:"先建立互助與照顧",desc:"從生活支持累積信任",effect:{safety:1,fame:1}},{id:"demand",label:"公開提出共同訴求",desc:"提高議題能見度",effect:{fame:2,safety:-1}}]},
 influence:{era:"權力與人脈",context:"威權體制下，行政資源、地方派系、企業與政府之間存在複雜互動。人脈可以協調資源，也可能造成不公平。",dilemma:"取得影響力後，應用來協助地方，還是鞏固自己的位置？",choices:[{id:"public",label:"協調公共資源",desc:"讓資源回應地方需求",effect:{fame:1,safety:1}},{id:"private",label:"鞏固私人關係網",desc:"強化個人政治籌碼",effect:{influence:2}}]},
 cover:{era:"戒嚴與政治風險",context:"戒嚴時期政治案件、監控與言論限制，使許多人必須評估公開表態的風險，家人與朋友也可能受到牽連。",dilemma:"面對可能的政治風險，應優先保護誰？",choices:[{id:"family",label:"先保護家人與身邊的人",desc:"降低親友承受的風險",effect:{safety:2}},{id:"witness",label:"保留證言與相關紀錄",desc:"避免重要經驗消失",effect:{fame:1,influence:1}}]},
 rumor:{era:"消息管制與傳聞",context:"當公開資訊受到限制，未經證實的傳聞可能快速流傳。傳聞有時反映民眾不安，也可能造成誤解與傷害。",dilemma:"聽到未經證實的消息，你會如何處理？",choices:[{id:"check",label:"尋找多方來源查證",desc:"避免錯誤資訊擴散",effect:{safety:1,influence:1}},{id:"spread",label:"利用傳聞爭取注意",desc:"迅速引起群眾關注",effect:{fame:2,safety:-1}}]},
 public:{era:"公共倡議與社會運動",context:"從地方請願、勞工訴求到民主運動，公共倡議讓不同群體試圖將問題帶入公共討論，也可能遭遇壓力。",dilemma:"倡議應採取哪種方式？",choices:[{id:"petition",label:"透過請願與制度管道",desc:"爭取正式回應",effect:{influence:1,safety:1}},{id:"rally",label:"公開集會與表達",desc:"擴大社會關注",effect:{fame:2,safety:-1}}]},
 favor:{era:"地方人情網絡",context:"地方商業、農村信用與人際互助網絡在社會變遷中扮演重要角色。人情往來能提供支援，也可能形成依賴。",dilemma:"人情資源應優先用來幫助誰？",choices:[{id:"neighbor",label:"支援有困難的鄰里",desc:"強化社區互助",effect:{safety:1,fame:1}},{id:"business",label:"投資長期商業關係",desc:"累積未來合作資本",effect:{money:1,influence:1}}]},
 resilience:{era:"家庭與社區生活",context:"工業化與人口移動改變家庭生活。親友、鄰里與同鄉網絡常成為面對工作、搬遷與生活風險的重要支持。",dilemma:"社區資源有限，應先照顧弱勢還是維持整體運作？",choices:[{id:"care",label:"優先照顧脆弱家庭",desc:"減少個別家庭承受的風險",effect:{safety:2}},{id:"network",label:"維持整體互助網絡",desc:"讓更多人能互相支援",effect:{safety:1,influence:1}}]},
 petition:{era:"請願與政治參與",context:"民眾透過陳情、請願、地方協商與社會運動表達訴求。政治參與的空間會隨制度環境而改變。",dilemma:"當制度回應有限，下一步應怎麼做？",choices:[{id:"negotiate",label:"持續協商與提出證據",desc:"爭取制度內的改變",effect:{influence:1,safety:1}},{id:"mobilize",label:"擴大社會連結與倡議",desc:"讓更多人理解訴求",effect:{fame:2,safety:-1}}]},
 rumorcheck:{era:"史料、查證與記憶",context:"面對政治傳聞與歷史記憶，報導、檔案、口述證言與不同立場的資料都需要交叉比對。查證也是公共責任。",dilemma:"遇到互相矛盾的說法，應如何判斷？",choices:[{id:"archive",label:"比對檔案與多方證言",desc:"建立可檢驗的證據",effect:{influence:1,safety:1}},{id:"voice",label:"先讓被忽略者發聲",desc:"補足長期缺席的經驗",effect:{fame:2}}]}
};
const EVENT_STAGES = [
 {id:"postwar",name:"戰後交接與動盪",range:"1945–1949",events:[
  ["1945","碼頭上的旗幟與米價","戰後物資短缺、米價飛漲，碼頭倉庫裡堆著要運往外地的糧食，群眾越聚越多。你要保護糧倉、暗中放米給鄰里，還是把消息寫進報紙？","1945 年 10 月 25 日，國民政府代表在臺北接受日軍投降，臺灣進入戰後接收時期。接收行政、物資短缺、通貨膨脹與政治文化差異，成為戰後初期的重要社會課題。","1945 年 8 月日本宣布投降；10 月 25 日國民政府代表在臺北接受日軍投降。戰後接收伴隨行政人員更替、物資短缺、通貨膨脹與民間期待落差。","糧食與消息應如何分配？誰有權決定哪些人先得到援助？",["物資","信任"]],
  ["1946","語言隔閡的公所窗口","日語報紙與文字突然被禁止，老一輩看不懂新的公文，基層窗口擠滿了焦急的居民。你要私下翻譯協助、嚴格執行禁令，還是趁機牟利？","戰後初期行政與語言制度快速轉換，居民面對新的公文、法令與行政窗口，資訊落差使日常生活更加不安。","戰後政府推動國語政策，公共領域的語言使用逐漸改變；日語在官方教育與行政中的地位退場，語言轉換對不同世代造成適應壓力。","窗口前的人聽不懂規定，你要如何處理？",["語言","信任"]],
  ["1947","廣播電台裡的聲音","街頭衝突蔓延，廣播電台成了全城重要的消息來源。有人想播報和平訴求，有人想接管電台，也有人想切斷電源保命。","1947 年二二八事件期間，廣播與電台成為傳遞消息、動員群眾及表達訴求的重要媒介。","1947 年 2 月 27 日查緝私菸衝突後，抗議擴大為二二八事件。3 月初臺北等地的廣播傳播消息與訴求，政府其後增派軍隊來臺並展開鎮壓。","當消息可能救人，也可能使局勢升高，你會讓什麼聲音被聽見？",["記憶","信任"]],
  ["1949","港口邊的最後一張船票","局勢劇變，大批新住民湧入，物價一夕崩盤。手邊的舊台幣快成廢紙，一張能改變命運的通行證正在黑市流傳。","1949 年國共內戰局勢劇變，軍民移動、政權遷移與貨幣改革，深刻改變臺灣社會生活。","1949 年國民政府遷臺；同年臺灣省政府宣布戒嚴，並推動新臺幣發行。戰爭、人口移動與經濟秩序重整交織發生。","誰能離開、誰必須留下？你會如何使用手上的通行證？",["遷徙","信任"]]
 ]},
 {id:"authoritarian",name:"戒嚴與白色恐怖",range:"1950–1960",events:[
  ["1950","深夜的敲門聲與禁書","黑頭車停在巷口，屋裡藏著幾本被列為禁書的文學與思想刊物。天亮前，你必須決定要藏匿、燒毀、轉交，還是交差了事。","戒嚴體制逐漸建立，政治案件、思想管制與監控使家庭、出版者及知識工作者面臨不確定風險。","臺灣於 1949 年 5 月 20 日開始實施戒嚴。1950 年代白色恐怖時期，政治案件由軍事機關偵辦與審判，言論、出版及結社空間受到嚴格限制。","一本書可能是證據、思想，也可能成為牽連家人的理由。",["記憶","恐懼"]],
  ["1952","村裡來了「不認識的鄰居」","牆上貼滿了「檢舉匪諜人人有責」的標語，里長要你回報最近搬來、晚上總是開著燈的沉默住戶。","冷戰反共氛圍與治安動員深入地方社會，鄰里互信可能受到檢舉制度與政治猜疑影響。","1950 年代政府透過保防、戶口查察與反共宣傳維持統治；白色恐怖政治案件造成民眾對檢舉、監控與連坐風險的恐懼。","你要把猜疑變成通報，還是先確認鄰居究竟需要什麼？",["恐懼","信任"]],
  ["1955","被剪掉的劇本與歌謠","地方劇團準備上演新戲，審查官突然坐進第一排。台詞裡有兩句似乎「影射時政」，戲還要不要照原本的演下去？","戒嚴時期文藝、戲劇、出版與歌曲受到政治審查，創作者常在表達與自我審查間尋找空間。","戒嚴時期出版、演出與文化活動受法令及行政審查影響。不同時期的審查尺度與執行方式不一，創作者常以隱喻、改詞或迴避敏感題材因應。","一段台詞留下來，可能讓觀眾思考，也可能讓劇團失去演出機會。",["文化","記憶"]],
  ["1960","印刷廠外的停刊令","一份敢言的政論雜誌準備出刊最後一頁社論，憲兵已經站在廠門外等候。你是否願意用自己的職位或名聲，換它多印出一百份？","戒嚴時期新聞出版受到限制，報刊可能遭查禁、停刊或面臨行政與司法壓力。","1960 年代初期，臺灣仍處於戒嚴與黨國體制下，報刊出版及政治言論受到嚴格管制；《自由中國》於 1960 年遭查封，其相關人士遭到逮捕。","最後一頁要不要印出來？誰願意承擔留下文字的代價？",["出版","記憶"]]
 ]},
 {id:"development",name:"經濟起飛與暗流",range:"1961–1978",events:[
  ["1964","沒人敢寄出的那封信","一位大學生寫下了一篇對體制提出疑問的聲明，想託人寄給海外的友人或國際組織。接下這封信，可能從此改變你的人生。","大學校園與知識圈中存在對政治制度、國際局勢及社會改革的討論，但公開表達仍可能帶來政治風險。","1960 年代臺灣處於戒嚴體制，校園言論、出版與政治活動受到監控。海外通訊、留學生網絡及國際人權團體逐漸成為部分異議人士尋求外部關注的管道。","這封信要寄出去、留在抽屜，還是交給能保護寄件人的人？",["出版","恐懼"]],
  ["1968","工廠夜班的請願書","出口加工區日夜趕工，經濟起飛的背後是過勞與微薄工資。工人代表偷偷傳遞一份改善待遇的連署書，你簽不簽？","出口工業化帶來大量就業機會，女性勞動者與工廠工人承受工時、薪資、宿舍與職業安全等現實壓力。","高雄加工出口區於 1966 年設立，象徵出口導向工業化的重要發展。1960 年代末期製造業擴張，勞動條件、工時與工安成為工人生活的重要議題。","簽名可能讓大家的聲音被看見，也可能讓你失去工作。",["勞動","互助"]],
  ["1971","聯合國消息傳回來的那晚","收音機裡傳來外交挫敗的消息，街上人心惶惶。有人主張走上街頭表達立場，有人主張低調穩定秩序，也有人急著把財產轉往海外。","國際外交地位變化帶來不安，政府與社會必須面對國際承認、經濟發展及政治代表性等問題。","1971 年 10 月 25 日聯合國大會通過第 2758 號決議，由中華人民共和國代表中國在聯合國的席位，中華民國代表退出聯合國。","外交挫敗之後，社會需要的是穩定、公開討論，還是新的政治想像？",["外交","信任"]],
  ["1977","開票夜突然停電的投票所","地方選舉開票進入關鍵時刻，投票所的燈突然熄滅。群眾在門外高喊作票，你手裡拿著手電筒與票匭，你要怎麼做？","地方選舉是政治參與的重要場域，開票爭議與群眾抗議反映地方政治競爭及選舉公正問題。","1977 年臺灣地方公職人員選舉後發生中壢事件，民眾因質疑選舉作票而聚集抗議。事件成為戰後臺灣地方選舉與民主參與史的重要節點。","你要先保全票匭、公開點票，還是讓群眾代表進場監督？",["選舉","信任"]]
 ]},
 {id:"transition",name:"衝撞、覺醒與解嚴",range:"1979–1987",events:[
  ["1979","寒冬夜晚的遊行火把","港都街頭聚集了大量人潮，警方與群眾對峙，氣氛一觸即發。一聲衝突就能改變未來十年的政治走向，你選擇站在哪一邊？","黨外人士與支持者透過集會、雜誌及地方組織爭取政治改革，政府管制與民間要求形成衝突。","1979 年 12 月 10 日高雄世界人權日活動發生警民衝突，後續逮捕與軍法審判成為美麗島事件，成為臺灣民主運動的重要轉折。","你會保護現場的人、留下證據，還是讓訴求被更多人聽見？",["民主","記憶"]],
  ["1980","被封鎖的審判庭外","一場備受矚目的軍法大審開庭，外國記者與家屬擠在門外。裡面的人能否把真實的辯護詞傳出來，取決於你在這場審判裡的角色。","美麗島事件後的軍法審判受到國內外關注，家屬、律師、記者與旁聽者努力讓審判過程進入公共視野。","1980 年美麗島事件相關被告接受軍法審判，辯護律師包括多位後來投入民主政治的重要人物。審判及其公共效應擴大社會對人權與政治改革的關注。","你會協助傳遞辯護內容、保護家屬，還是遵從封鎖命令？",["民主","記憶"]],
  ["1984","查禁書攤的地下影印本","戒嚴依舊，但街角書攤底下卻悄悄流傳著手抄本與地下雜誌。你可以假裝沒看見、幫它找下一個藏匿點，或是照章沒收。","黨外雜誌、地下刊物與民間讀書網絡在政治管制下持續流通，形成非正式公共討論空間。","1980 年代中期，黨外運動與社會運動持續發展，政治刊物與非正式出版網絡挑戰戒嚴時期的出版限制。1987 年解嚴前，報禁與黨禁仍未解除。","一本刊物要如何傳到下一個讀者手中，又如何保護提供它的人？",["出版","互助"]],
  ["1987","解嚴前夕的那一份報紙","空氣裡瀰漫著即將鬆綁的氣息，但新的命令還沒正式簽下。面對長官最後一次要求「自我審查」，你決定照舊低頭，還是寫下第一句真正的自由？","政治改革氣氛升高，新聞工作者、黨外人士與社會團體持續要求解除戒嚴、開放組黨與解除報禁。","1987 年 7 月 15 日臺灣正式解除戒嚴。解嚴是民主轉型的重要節點，但報禁、黨禁及其他政治限制的鬆動仍在其後逐步完成。","最後一次自我審查，你要照辦、留下底稿，還是公開提出改革？",["民主","出版"]]
 ]}
];
const EVENTS = EVENT_STAGES.flatMap(stage=>stage.events.map(([id,name,desc,background,realHistory,question,tags])=>({id,date:id+" 年",era:stage.name,name,desc,background,realHistory,question,tags,stage:stage.id,actions:[]})));
const ACTIONS = {
"1945":[["shelter","暫時收留被遣散的基層職員","讓他先在倉庫後間躲一晚，明早再想辦法。"],["report","向新任行政機關通報","把名冊與物資短缺情況如實交上去。"],["share","把配給消息告訴街坊","先讓鄰里知道哪裡還領得到米與煤。"],["hide","藏起舊政府留下的文件","避免名冊被任意處置，但也可能被懷疑隱匿資料。"]],
"1947":[["hide","藏匿受傷者與目擊者名單","把姓名抄在紙背，暫時藏到可信任的人家。"],["burn","燒毀可能牽連家人的文件","自保可能保住家人，卻也可能讓證據永遠消失。"],["report","暗中向地方代表通報","把衝突經過與失蹤消息交給能夠傳話的人。"],["release","放走被扣留的鄰居","冒著被追究的風險，讓無辜者先回家。"]],
"1949":[["keep","保留被要求銷毀的名冊副本","把資料藏在不易被發現的地方，等待日後查證。"],["destroy","依命令銷毀敏感文件","避免自己與同事遭到牽連，但資料可能就此消失。"],["warn","私下通知可能遭搜查的人","讓對方有時間安排家人與重要物品。"],["obey","照命令完成通報程序","先保住職位與家計，避免被視為不服從。"]],
"1953":[["testify","替佃農作證租佃情況","把實際耕作與租額說清楚，支持改革落實。"],["mediate","協助地主與佃農協商","尋找能讓雙方接受的補償與交地方式。"],["record","保存土地契約與收據","留下可供日後核對的資料。"],["organize","陪同農民向地方陳情","把分散的個別困難整理成共同訴求。"]],
"1966":[["organize","協助工友記錄工時與傷病","把每天的工作情況寫下來，讓問題有憑有據。"],["leak","把工安問題交給可信任的記者","讓廠外的人知道產線裡發生什麼事。"],["negotiate","先與工頭協商改善設備","爭取安全措施，同時避免產線立即停擺。"],["stay","暫時不表態，保住工作","家中需要薪水，你決定先觀察局勢。"]],
"1971":[["publish","交出外交局勢的查證資料","讓讀者理解國際局勢變化，不以傳聞代替事實。"],["question","要求公開說明公共建設預算","追問資源如何分配、誰受益、誰承擔成本。"],["assist","協助地方家庭取得工程工作","讓大型建設的機會也能回到地方生活。"],["document","保存政策會議與地方陳情紀錄","留下政策決定與民間反應的資料。"]],
"1979":[["shelter","讓受傷者先到安全處休息","先處理傷勢，並聯絡可信任的家人。"],["deliver","把現場照片與證言交給記者","讓外界看見現場，但必須考慮證人安全。"],["witness","留下自己的目擊紀錄","記下時間、地點與所見，避免記憶被扭曲。"],["withdraw","帶家人離開現場","先確保家人安全，暫時不再介入。"]],
"1987":[["archive","整理並保存受難者口述資料","在當事人同意下保存證言，避免歷史記憶消失。"],["publish","公開要求調查過去的人權侵害","讓真相進入公共討論，承擔可能的反彈。"],["reconcile","安排不同立場者面對面對話","先聽見彼此經驗，再討論責任與修復。"],["reform","參與建立新的制度規則","把權利保障與監督機制寫進未來制度。"]]
};
const REAL_HISTORY={
"1945":"1945 年 10 月 25 日，國民政府代表在臺北接受日軍投降，臺灣進入戰後接收時期。接收行政、物資短缺、通貨膨脹與政治文化差異，成為戰後初期的重要社會課題。",
"1947":"1947 年 2 月 27 日查緝私菸衝突後，抗議擴大為二二八事件。政府增派軍隊來臺並展開鎮壓，造成傷亡、逮捕與長期創傷。",
"1949":"1949 年 5 月 19 日臺灣省政府宣布戒嚴，5 月 20 日起實施。戒嚴體制持續至 1987 年 7 月 15 日解除，期間集會、結社、出版與政治活動受到限制。",
"1953":"1953 年政府實施耕者有其田，連同此前的三七五減租與公地放領，改變戰後臺灣農村土地關係。",
"1966":"1966 年高雄加工出口區設立，是臺灣出口導向工業化的重要節點；工業就業增加，也帶來勞動條件與城鄉移動等變化。",
"1971":"1971 年中華民國退出聯合國，臺灣國際處境出現重大變化。政府同時推動十大建設等公共工程，強化經濟與基礎建設。",
"1979":"1979 年 12 月 10 日高雄世界人權日活動發生警民衝突，後續逮捕與軍法審判成為美麗島事件，推動臺灣社會持續關注人權與民主。",
"1987":"1987 年 7 月 15 日臺灣解除戒嚴。解嚴是民主轉型的重要節點，但政治自由化與制度改革仍在其後持續推進。"
};
for(const e of EVENTS){e.actions=(ACTIONS[e.id]||[]).map(x=>({id:x[0],label:x[1],desc:x[2]}));e.realHistory=REAL_HISTORY[e.id]||e.background;}


const ROLE_ACTIONS = {
 official:[
  {id:"official_hold",label:"壓下公文",desc:"把敏感陳情先留在抽屜，避免上級追究，也讓問題暫時無法被看見。"},
  {id:"official_leak",label:"通風報信",desc:"私下提醒可能受影響的人，讓他們有時間準備，但你可能因此失去職位。"},
  {id:"official_forward",label:"照程序呈報",desc:"將現場紀錄正式送交上級，留下行政軌跡，也可能讓當事人暴露。"}
 ],
 police:[
  {id:"police_release",label:"放行／私下放人",desc:"利用現場職權讓被扣留者離開，承擔違抗命令的風險。"},
  {id:"police_seal",label:"查封／扣押",desc:"依命令封鎖現場或扣留物件，迅速控制局勢，但可能傷害無辜者。"},
  {id:"police_warn",label:"暗中示警",desc:"提前提醒可能遭盤查的人，讓他們避開危險，也可能被同僚察覺。"}
 ],
 editor:[
  {id:"editor_print",label:"刊印消息",desc:"把查證後的消息送上版面，讓社會知道現場發生什麼事，承擔出版風險。"},
  {id:"editor_burn",label:"燒毀稿件",desc:"銷毀可能牽連消息來源的稿件，保護同事與線人，也可能讓證據消失。"},
  {id:"editor_hide",label:"暗藏底稿",desc:"保留原始稿件與證言，等待更安全的時機，但若被搜出將連累報社。"}
 ],
 student:[
  {id:"student_distribute",label:"散發傳單",desc:"把消息與訴求帶進校園和街頭，擴大討論，也讓自己成為注意對象。"},
  {id:"student_document",label:"記錄目擊證言",desc:"整理時間、地點與當事人說法，留下可供查證的紀錄。"},
  {id:"student_shelter",label:"協助同伴躲避",desc:"陪伴受壓力的同學暫避風頭，先確保人身安全。"}
 ],
 worker:[
  {id:"worker_stop",label:"暫停產線",desc:"以停工提醒雇主正視工安或勞動問題，可能爭取改善，也可能失去工資。"},
  {id:"worker_record",label:"記錄工傷與工時",desc:"私下整理工作紀錄，留下具體證據，避免問題被說成個案。"},
  {id:"worker_warn",label:"通知工友避險",desc:"提醒同事注意搜查、危險設備或臨時命令，維持彼此照應。"}
 ],
 merchant:[
  {id:"merchant_lobby",label:"出面斡旋",desc:"運用地方人脈向各方協調，爭取緩衝空間，但可能欠下人情。"},
  {id:"merchant_supply",label:"提供物資與藏身處",desc:"動用店面、倉庫或人脈支援有需要的人，承擔被牽連的風險。"},
  {id:"merchant_withdraw",label:"切割關係自保",desc:"暫停提供協助，避免生意與家人受到波及，也可能失去地方信任。"}
 ],
 entrepreneur:[
  {id:"entrepreneur_protect",label:"保住員工薪水",desc:"先動用工廠資源維持員工生計，可能犧牲短期利潤。"},
  {id:"entrepreneur_obey",label:"配合政策命令",desc:"接受官方安排以維持工廠運作，也可能讓員工承受不合理要求。"},
  {id:"entrepreneur_negotiate",label:"與工人協商",desc:"公開討論工時、工安與訂單壓力，尋找折衷但耗費時間。"}
 ]
};
function roleActionsFor(p,event){
 const pool=ROLE_ACTIONS[p.role?.id]||ROLE_ACTIONS.student;
 return pool.map(a=>({...a,desc:a.desc+"（"+event.era+"現場）"}));
}

const rand = a => a[Math.floor(Math.random()*a.length)];
const clamp = n => Math.max(0,Math.min(20,n));
const roomCode = () => crypto.randomBytes(3).toString("hex").toUpperCase();
const uid = () => crypto.randomUUID();

function makePlayer(socketId,name){
 return {id:socketId,name,role:null,mission:null,hand:[],res:{money:5,safety:5,fame:0,influence:1},locked:false,choice:null,online:true,stats:{info:0,trades:0,turns:0,roleUsed:false},score:0,missionDone:false};
}
function log(r,msg){r.log.push({id:uid(),msg,at:Date.now()});if(r.log.length>60)r.log.shift();}
function draw(p,n=1){for(let i=0;i<n;i++){const card=rand(CARDS);p.hand.push({...card,uid:uid(),history:CARD_STORIES[card.id]});}}
function publicPlayer(p){return {id:p.id,name:p.name,role:p.role?{id:p.role.id,name:p.role.name,skill:p.role.skill,desc:p.role.desc}:null,res:p.res,locked:p.locked,online:p.online,stats:p.stats,score:p.score,missionDone:p.missionDone};}
function roomSnapshot(r,p){return {code:r.code,host:r.host,started:r.started,phase:r.phase,round:r.round,maxRounds:r.maxRounds,event:r.event,alternateHistory:r.alternateHistory||null,realHistory:r.realHistory||null,timeline:r.timeline||[],eventQueue:r.eventQueue||[],stageIndex:r.stageIndex||0,stageName:EVENT_STAGES[r.stageIndex||0]?.name||"",stability:r.stability,players:[...r.players.values()].map(publicPlayer),log:r.log.slice(-16),you:p?{id:p.id,role:p.role,mission:p.mission,hand:p.hand,res:p.res,locked:p.locked,stats:p.stats,score:p.score,missionDone:p.missionDone}:null,myActions:p&&r.started?roleActionsFor(p,r.event):[]};}
function emitRoom(r){for(const p of r.players.values())io.to(p.id).emit("state",roomSnapshot(r,p));}
function weightedStageEvents(stage,memory){
 const pool=[...stage.events];
 const picked=[];
 while(pool.length&&picked.length<2){
  const weights=pool.map(e=>1+(e.tags||[]).reduce((n,t)=>n+(memory[t]||0),0));
  const total=weights.reduce((a,b)=>a+b,0);
  let roll=Math.random()*total,index=0;
  for(;index<weights.length-1;index++){roll-=weights[index];if(roll<0)break;}
  picked.push(pool.splice(index,1)[0]);
 }
 return picked.sort(()=>Math.random()-.5);
}
function start(r){
 if(r.players.size<4)return false;
 const roles=[...ROLES].sort(()=>Math.random()-.5),missions=[...MISSIONS].sort(()=>Math.random()-.5);
 [...r.players.values()].forEach((p,i)=>{p.role=roles[i];p.mission=missions[i];p.hand=[];p.res={money:5,safety:5,fame:0,influence:1};p.stats={info:0,trades:0,turns:0,roleUsed:false};p.locked=false;p.choice=null;p.score=0;p.actions=roleActionsFor(p,EVENTS[0]);});
 r.started=true;r.phase="planning";r.round=1;r.maxRounds=8;r.stability=70;r.stageIndex=0;r.eventQueue=weightedStageEvents(EVENT_STAGES[0],{});r.event=r.eventQueue.shift();r.alternateHistory=null;r.realHistory=null;r.timeline=[];r.memory={物資:0,語言:0,記憶:0,信任:0,遷徙:0,恐懼:0,文化:0,出版:0,勞動:0,互助:0,外交:0,選舉:0,民主:0};
 log(r,"遊戲開始：四個時代各自抽取兩個歷史現場，本局事件順序已隨機生成。");log(r,"第一個歷史現場："+r.event.name);
 return true;
}
function finish(r){
 r.phase="finished";
 log(r,"八個歷史現場已經走完。請回顧你們留下的平行歷史，以及真實歷史中的人物與選擇。");
 emitRoom(r);
}
function resolve(r){
 const ps=[...r.players.values()];
 const details=ps.map(p=>{
  const action=p.actions?.find(a=>a.id===p.choice?.actionId);
  return {name:p.name,role:p.role.name,action:action?.label||"沒有完成行動",actionId:p.choice?.actionId||"",desc:action?.desc||""};
 });
 const active=details.filter(d=>d.action!=="沒有完成行動");
 const summary=active.length?active.map(d=>d.role+"選擇「"+d.action+"」").join("；"):"本回合沒有人採取行動";
 const actionIds=active.map(d=>d.actionId).join(" ");
 const memoryTags=[];
 if(/hide|burn|destroy|archive|record|document|keep/.test(actionIds))memoryTags.push("記憶");
 if(/warn|release|shelter|assist|deliver|share/.test(actionIds))memoryTags.push("互助","信任");
 if(/publish|print|headline|editor|distribute|petition/.test(actionIds))memoryTags.push("出版","民主");
 if(/organize|worker|negotiate|stop|record/.test(actionIds))memoryTags.push("勞動","互助");
 if(/obey|seal|report|official|police|suppress/.test(actionIds))memoryTags.push("恐懼");
 if(/merchant|supply|lobby|shelter/.test(actionIds))memoryTags.push("信任","互助");
 for(const tag of memoryTags)r.memory[tag]=(r.memory[tag]||0)+1;
 const cooperation=active.length>=Math.ceil(ps.length*0.6);
 const eventOutcome=cooperation
  ?"不同身分的玩家共同採取行動："+summary+"。這些選擇形成跨角色的支援網絡，讓消息、證據與保護行動得以流動。"
  :"玩家的行動未能形成廣泛協作："+summary+"。有人選擇承擔風險，也有人保護自己與家人，現場因此留下分歧。";
 r.alternateHistory={title:cooperation?"跨越身分的合作改變了現場":"分歧與沉默留下不同的結果",description:eventOutcome,details};
 r.realHistory=r.event.realHistory;
 const entry={round:r.round,stage:r.event.era,eventId:r.event.id,date:r.event.date,name:r.event.name,alternateHistory:r.alternateHistory,realHistory:r.realHistory,details};
 r.timeline.push(entry);
 for(const p of ps){if(p.choice?.actionId)p.stats.turns++;}
 log(r,"歷史現場結算："+r.event.name);
 for(const d of details)log(r,d.name+"（"+d.role+"）："+d.action);
 log(r,"社會記憶累積："+[...new Set(memoryTags)].join("、"));
 r.phase="resolved";emitRoom(r);
}
function next(r){
 r.round++;
 if(r.round>r.maxRounds){finish(r);return;}
 if(!r.eventQueue||r.eventQueue.length===0){
  r.stageIndex++;
  if(r.stageIndex>=EVENT_STAGES.length){finish(r);return;}
  r.eventQueue=weightedStageEvents(EVENT_STAGES[r.stageIndex],r.memory);
  log(r,"進入新時代："+EVENT_STAGES[r.stageIndex].name+"。前幾回合留下的社會記憶，已影響本階段事件抽取權重。");
 }
 r.phase="planning";r.event=r.eventQueue.shift();r.alternateHistory=null;r.realHistory=null;
 for(const p of r.players.values()){p.locked=false;p.choice=null;p.stats.roleUsed=false;p.actions=roleActionsFor(p,r.event);}
 log(r,"第 "+r.round+" 回合："+r.event.name);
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
 socket.on("chooseAction",({actionId})=>{
  const r=findRoom(socket.id),p=r?.players.get(socket.id);
  if(!r||!p||r.phase!=="planning"||p.locked)return;
  if(!p.actions?.some(a=>a.id===String(actionId)))return socket.emit("errorMsg","這不是你這個角色本回合能採取的行動。");
  p.choice={actionId:String(actionId)};p.locked=true;log(r,p.name+" 已秘密提交自己的決定。");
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
