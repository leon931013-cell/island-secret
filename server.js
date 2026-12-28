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
const EVENTS = [
 {id:"1945",date:"1945 年｜戰後接收",era:"戰後接收",name:"政權交接：新的開始？",desc:"日本戰敗後，臺灣由中華民國政府接收。初期民眾對戰後新局抱有期待，但接收行政、物資短缺、通貨膨脹與文化差異，也逐漸累積社會不滿。",background:"1945 年 8 月日本宣布投降；10 月 25 日，國民政府代表在臺北接受日軍投降。臺灣從日本殖民統治轉入中華民國統治。接收初期面臨行政人員更替、物資與經濟問題，部分民眾對新政權的期待與實際經驗出現落差。",question:"面對戰後治理與民間不滿，當時的公共政策應優先採取哪個方向？",options:[{id:"dialogue",label:"公開溝通與地方參與",desc:"增加地方人士參與、公開說明政策，降低治理落差。",personal:{fame:1,safety:1},result:"溝通與參與有助於建立信任，但需要時間與行政協調。",stability:2},{id:"control",label:"集中行政權力、快速整頓",desc:"以集中決策加速接收與秩序重建。",personal:{influence:2,money:1},result:"集中決策可能提高短期行政效率，也可能擴大民間與政府的距離。",stability:-2}],kind:"history"},
 {id:"1947",date:"1947 年｜二二八事件",era:"社會衝突",name:"二二八事件：衝突如何擴大？",desc:"查緝私菸引發衝突，後續抗議迅速擴大。政府軍事鎮壓造成嚴重傷亡，事件成為臺灣社會長期的創傷。",background:"1947 年 2 月 27 日，臺北查緝私菸時發生衝突，隔日引發群眾抗議，隨後擴大至全臺。各地出現要求改革與處理官民衝突的訴求；政府增派軍隊來臺並展開鎮壓，造成大量死傷與逮捕。事件的受難者、家屬與社會記憶長期受到壓抑。",question:"當社會衝突快速升高，政府應如何回應民間訴求？",options:[{id:"investigate",label:"調查責任、協商改革",desc:"先停止暴力、調查衝突原因，與地方代表協商。",personal:{fame:2,safety:1},result:"協商與調查提供了修補信任的可能，但需要政治意願與制度保障。",stability:2},{id:"suppress",label:"以武力迅速恢復秩序",desc:"將治安與控制局勢放在最優先位置。",personal:{influence:2,safety:-1},result:"強制手段可能壓制公開抗議，卻會加深恐懼、傷害與社會裂痕。",stability:-4}],kind:"history"},
 {id:"1949",date:"1949 年｜戒嚴與冷戰",era:"威權體制",name:"戒嚴體制：安全與自由",desc:"國共內戰局勢改變，大量軍民隨政府來臺。政府以動員戡亂與反共安全為由，建立長期戒嚴及政治管制。",background:"1949 年 5 月 19 日，臺灣省政府宣布戒嚴，翌日起實施。其後戒嚴體制與《動員戡亂時期臨時條款》、黨國體制及各種法令相互作用，限制集會、結社、出版與政治活動。冷戰反共架構也影響臺灣的內政與國際處境。",question:"在冷戰與國家安全壓力下，社會應如何看待安全措施的界線？",options:[{id:"rights",label:"保留司法監督與基本權利",desc:"安全措施須有明確界線、程序與監督。",personal:{fame:2,safety:1},result:"權利保障能降低權力濫用風險，但政治環境可能使改革遭遇阻力。",stability:1},{id:"security",label:"擴大管制以確保安全",desc:"支持更廣泛的監控與限制，以防範被視為威脅的活動。",personal:{influence:2,money:1},result:"管制可能強化統治者的控制能力，也使異議與社會信任承受更大壓力。",stability:-3}],kind:"history"},
 {id:"1953",date:"1950 年代｜土地改革",era:"農村轉型",name:"土地改革：土地應屬於誰？",desc:"政府推動三七五減租、公地放領與耕者有其田，改變農村土地關係，也重塑地主、佃農與政府之間的利益。",background:"戰後臺灣農村存在地主與佃農間的土地租佃問題。政府自 1949 年起推動三七五減租，1951 年辦理公地放領，1953 年實施耕者有其田。改革改善部分佃農的土地取得與生計，也透過補償方式影響地主資產，並為後續工業化提供條件。",question:"土地改革如何兼顧農民生計、財產權與社會公平？",options:[{id:"tenant",label:"優先保障耕作者",desc:"讓實際耕作的農民取得土地與較穩定的收入。",personal:{fame:2,money:1},result:"農民土地權益提高，有助於農村結構改變；改革仍需處理補償與執行差異。",stability:2},{id:"owner",label:"優先保障原地主補償",desc:"重視原地主財產補償與制度穩定。",personal:{money:2,influence:1},result:"補償安排有助於降低部分財產爭議，但土地分配改革的速度與受益程度可能受影響。",stability:-1}],kind:"history"},
 {id:"1966",date:"1960 年代｜出口導向工業化",era:"經濟轉型",name:"加工出口：成長的代價",desc:"臺灣逐步轉向出口導向工業化，加工出口區與中小企業發展帶來工作機會，也改變勞動、家庭與城鄉生活。",background:"1960 年代臺灣推動出口導向政策，1966 年高雄加工出口區設立，吸引外資並促進製造業出口。工業化帶來就業與外匯，也伴隨長工時、勞動保障不足、女性勞動與城鄉人口移動等社會變化。",question:"經濟成長時，政策應如何分配發展成果？",options:[{id:"growth",label:"優先擴大投資與出口",desc:"集中資源吸引投資、擴大產能與就業。",personal:{money:2,influence:1},result:"產業擴張能帶動經濟，但若缺乏配套，勞動條件與分配問題可能累積。",stability:0},{id:"labor",label:"同步強化勞動保障",desc:"將工安、工時與勞動權益納入發展政策。",personal:{fame:2,safety:1},result:"保障勞工有助於分享成長成果，但可能增加企業短期成本與協調難度。",stability:2}],kind:"history"},
 {id:"1971",date:"1970 年代｜外交變局與經濟建設",era:"國際局勢",name:"外交震盪：內外壓力",desc:"臺灣在國際外交上遭遇重大挫折，同時推動十大建設與產業升級，社會面臨安全、經濟與政治改革等多重課題。",background:"1971 年中華民國退出聯合國，1970 年代國際承認情勢持續變化。政府推動十大建設等大型公共工程，改善交通與基礎建設；石油危機與國際局勢也帶來經濟挑戰。國內對政治代表性與改革的討論逐漸增加。",question:"面對國際孤立與經濟壓力，資源應優先投入何處？",options:[{id:"infrastructure",label:"基礎建設與產業升級",desc:"以公共工程與產業投資強化經濟韌性。",personal:{money:2,influence:1},result:"基礎建設可能提升長期發展條件，但資源分配與政策透明度仍需監督。",stability:1},{id:"participation",label:"擴大政治參與與公共討論",desc:"增加社會參與，回應政治代表性與改革需求。",personal:{fame:2,safety:1},result:"公共參與有助於回應社會變化，但改革過程可能引發既有權力結構的衝突。",stability:1}],kind:"history"},
 {id:"1979",date:"1979 年｜美麗島事件",era:"民主運動",name:"美麗島事件：誰能參與公共政治？",desc:"高雄舉辦世界人權日活動，警方與群眾發生衝突。後續逮捕與軍法審判，引發國內外對人權與民主的關注。",background:"1979 年 12 月 10 日，黨外人士在高雄舉辦世界人權日紀念活動，現場發生警民衝突。事件後多名民主運動人士遭逮捕並接受軍法審判，辯護律師與家屬也受到社會關注。美麗島事件成為臺灣民主運動的重要轉折之一。",question:"當人民要求集會、言論與政治參與時，社會應如何回應？",options:[{id:"open",label:"保障集會與公開對話",desc:"讓不同政治立場有和平表達與辯論的空間。",personal:{fame:2,safety:1},result:"開放對話能拓展公共參與，但也需要制度承接衝突與不同意見。",stability:2},{id:"restrict",label:"限制集會以維持秩序",desc:"以治安與政治穩定為由限制集會活動。",personal:{influence:2,safety:-1},result:"限制可能減少街頭衝突，卻會使政治權利與社會信任受到更大質疑。",stability:-3}],kind:"history"},
 {id:"1987",date:"1987 年｜解除戒嚴",era:"民主轉型",name:"解嚴前夕：如何走向改變？",desc:"1987 年 7 月 15 日，臺灣解除戒嚴。長期政治管制開始鬆動，社會運動、政黨競爭與民主改革進入新階段。",background:"1987 年 7 月 15 日，臺灣正式解除戒嚴，但解嚴並不代表民主化立即完成。報禁、黨禁等限制逐步鬆動，社會運動與政治改革持續推進，後續仍經歷國會改革、總統直選等重要變化。",question:"政治轉型開始時，應如何處理過去的傷痕並建立新制度？",options:[{id:"transitional",label:"推動制度改革與歷史調查",desc:"建立民主制度，面對過去的人權侵害與歷史記憶。",personal:{fame:2,safety:1},result:"改革與調查有助於建立制度信任，但真相、責任與社會和解需要長期努力。",stability:2},{id:"stability",label:"優先維持秩序、漸進調整",desc:"以穩定為優先，逐步處理制度與歷史爭議。",personal:{money:1,influence:2},result:"漸進調整可能降低短期震盪，但若缺乏明確改革，也可能延後權利保障與歷史釐清。",stability:-1}],kind:"history"}
];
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
function roomSnapshot(r,p){return {code:r.code,host:r.host,started:r.started,phase:r.phase,round:r.round,maxRounds:r.maxRounds,event:r.event,alternateHistory:r.alternateHistory||null,realHistory:r.realHistory||null,stability:r.stability,players:[...r.players.values()].map(publicPlayer),log:r.log.slice(-16),you:p?{id:p.id,role:p.role,mission:p.mission,hand:p.hand,res:p.res,locked:p.locked,stats:p.stats,score:p.score,missionDone:p.missionDone}:null,myActions:p&&r.started?roleActionsFor(p,r.event):[]};}
function emitRoom(r){for(const p of r.players.values())io.to(p.id).emit("state",roomSnapshot(r,p));}
function start(r){
 if(r.players.size<4)return false;
 const roles=[...ROLES].sort(()=>Math.random()-.5),missions=[...MISSIONS].sort(()=>Math.random()-.5);
 [...r.players.values()].forEach((p,i)=>{p.role=roles[i];p.mission=missions[i];p.hand=[];p.res={money:5,safety:5,fame:0,influence:1};p.stats={info:0,trades:0,turns:0,roleUsed:false};p.locked=false;p.choice=null;p.score=0;p.actions=roleActionsFor(p,EVENTS[0]);});
 r.started=true;r.phase="planning";r.round=1;r.maxRounds=8;r.stability=70;r.event=EVENTS[0];r.alternateHistory=null;r.realHistory=null;r.log=[];
 log(r,"遊戲開始：玩家各自收到角色與秘密任務。");log(r,`公共事件：${r.event.name}`);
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
  return {name:p.name,role:p.role.name,action:action?.label||"沒有完成行動",desc:action?.desc||""};
 });
 const active=details.filter(d=>d.action!=="沒有完成行動");
 const summary=active.length?active.map(d=>d.role+"選擇「"+d.action+"」").join("；"):"本回合沒有人採取行動";
 const cooperation=active.length>=Math.ceil(ps.length*0.6);
 r.alternateHistory={
  title:cooperation?"不同身分的行動交織成新的局面":"各自的選擇留下了分歧",
  description:cooperation
   ?"這個現場不是由單一英雄改變，而是不同位置的人各自運用手中的權力與資源。"+summary+"。這些行動共同改變了事件的走向；有人提供消息，有人放行，有人留下紀錄，也有人選擇自保。"
   :"玩家沒有形成足夠的協同行動。"+summary+"。有人願意承擔風險，也有人選擇保護自己與家人，現場因此留下未解的裂縫。",
  details
 };
 r.realHistory=r.event.realHistory;
 for(const p of ps){if(p.choice?.actionId)p.stats.turns++;}
 log(r,"各角色的專屬行動已揭曉。");
 for(const d of details)log(r,d.name+"（"+d.role+"）："+d.action);
 log(r,"平行歷史與真實歷史已揭曉。");r.phase="resolved";emitRoom(r);
}
function next(r){
 r.round++;
 if(r.round>r.maxRounds){finish(r);return;}
 r.phase="planning";r.event=EVENTS[r.round-1] || EVENTS[EVENTS.length-1];r.alternateHistory=null;r.realHistory=null;
 for(const p of r.players.values()){p.locked=false;p.choice=null;p.stats.roleUsed=false;p.actions=roleActionsFor(p,r.event);}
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
