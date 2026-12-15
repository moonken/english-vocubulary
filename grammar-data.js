(() => {
  "use strict";
  // Original lessons and exercises. Practice scope, not an official exam blueprint.
  const c = (prompt, options, answer, explanation) => ({type:"choice",prompt,options,answers:[answer],explanation});
  const f = (prompt, answer, explanation) => ({type:"fill",prompt,answers:[answer].flat(),explanation});
  const r = (prompt, answer, explanation) => ({type:"rewrite",prompt,answers:[answer].flat(),explanation});
  // Each former typed question has three reviewed distractors; alternative answers stay out of the displayed choices.
  const distractors = {
    "who-what-2": ["What did Leo played after school?", "What played badminton after school?", "What does Leo play after school?"],
    "who-what-3": ["What did Tom wake up?", "What did wake Tom up?", "What wakes Tom up?"],
    "who-what-4": ["Who helped Tracy before the match?", "Who did our coach helped before the match?", "Who did Tracy help before the match?"],
    "articles-2": ["a", "an", "不填"],
    "articles-3": ["a", "each", "不填"],
    "nouns-1": ["child", "childs", "childrens"],
    "nouns-3": ["teacher's", "teachers", "teachers's"],
    "pronouns-2": ["her", "she", "herself"],
    "pronouns-3": ["them", "their", "theirs"],
    "present-1": ["take", "took", "taking"],
    "present-3": ["Ella doesn't plays tennis every Tuesday", "Ella don't play tennis every Tuesday", "Ella didn't play tennis every Tuesday"],
    "past-future-1": ["go", "goes", "have gone"],
    "past-future-3": ["going to visit", "am going visit", "am going to visiting"],
    "prepositions-1": ["at", "in", "by"],
    "prepositions-3": ["by", "with", "to"],
    "amount-2": ["few", "a little", "little"],
    "amount-3": ["many", "few", "several"],
    "comparing-1": ["shorter", "short", "most short"],
    "comparing-3": ["Route A is longer than Route B", "Route A is not as long as Route B", "Route A has the same width as Route B"],
    "simple-patterns-1": ["is", "was", "has"],
    "simple-patterns-2": ["Don't keeps the gate open", "Don't keep the gate closed", "Not keep the gate open"],
    "modals-2": ["warms", "warming", "to warm"],
    "linking-basics-2": ["so", "or", "although"],
    "linking-basics-3": ["We stayed inside, so it was raining", "It was raining, so we went outside", "We stayed inside so that it was raining"],
    "perfect-1": ["lived", "had lived", "has live"],
    "perfect-3": ["since", "at", "by"],
    "perfect-4": ["Amy has been a member of the club since three years", "Amy was a member of the club for three years", "Amy has been a member of the club for three years ago"],
    "past-progressive-1": ["made", "was making", "are making"],
    "past-progressive-3": ["carry", "carried", "to carry"],
    "passive-2": ["closed", "is closed", "was closing"],
    "passive-3": ["The results will publish tomorrow", "The results were published tomorrow", "The results will be publish tomorrow"],
    "nonfinite-1": ["sing", "to sing", "sang"],
    "nonfinite-3": ["laughs", "to laugh", "laughed"],
    "nonfinite-4": ["tell", "to tell", "told"],
    "object-clauses-2": ["that", "what", "why"],
    "object-clauses-3": ["I don't know where does Leo live", "I don't know where Leo live", "I don't know where does Leo lives"],
    "adverbial-clauses-1": ["stay", "stayed", "will staying"],
    "adverbial-clauses-3": ["Unless you don't show a ticket, you can't enter", "Unless you show a ticket, you can enter", "Unless you will show a ticket, you can't enter"],
    "purpose-result-1": ["We left early so that could catch the first train", "We left early so that we could caught the first train", "We missed the first train so that we could leave early"],
    "purpose-result-3": ["such that", "in order", "because of"],
    "relative-clauses-2": ["which", "that", "when"],
    "relative-clauses-3": ["The book that you lent me is about Shanghai", "The book that I lent you it is about Shanghai", "The book that I lent is about you Shanghai"],
    "agreement-1": ["are", "have", "be"],
    "agreement-3": ["have", "had", "having"],
    "word-forms-1": ["careful", "care", "carefulness"],
    "word-forms-2": ["danger", "dangerously", "endanger"],
    "word-forms-3": ["decide", "decisive", "decisions"],
    "word-forms-4": ["possibly", "possibility", "possible"],
    "tag-questions-1": ["did it", "doesn't it", "wasn't it"],
    "tag-questions-2": ["can't he", "can it", "does he"],
    "exclamations-1": ["how", "what an", "how a"],
    "exclamations-3": ["How high the mountain are", "How high the mountain does", "How a high mountain it is"],
    "context-mix-1": ["was walking", "walked", "are walking"],
    "context-mix-2": ["wait", "were waited", "have waited"],
    "context-mix-4": ["will check", "are checked", "will be checking"]
  };
  const topic = (id,title,level,rules,pairs,questions) => ({
    id,title,level,rules,examples:pairs.map(([en,zh])=>({en,zh})),
    questions:questions.map((q,i)=>{
      const questionId = id+"-"+(i+1);
      if (q.type === "choice") return {...q,id:questionId};
      const options = [...distractors[questionId]];
      options.splice((i + id.length) % 4,0,q.answers[0]);
      const prompt = q.prompt
        .replace("，写完整问句。","。")
        .replace(/（在 [^）]+ 中选择）/g,"");
      return {...q,id:questionId,prompt,originalPrompt:q.prompt,type:"choice",options};
    })
  });
  const B = "basic", A = "advanced";
  window.GRAMMAR_SOURCES = [
    {label:"教育部：义务教育英语课程标准（2022年版），附录4 语法项目表",url:"https://www.moe.gov.cn/srcsite/A26/s8001/202204/W020220420582349487953.pdf#page=145"},
    {label:"上海市教育考试院：2025年上海中考英语试卷专家点评",url:"https://www.shmeea.edu.cn/page/03500/20250615/19513.html"}
  ];
  window.GRAMMAR_TOPICS = [
    topic("who-what","用 who / what 提问（六上 Unit 4）",B,[
      "先看要问的部分在句子里做什么。问主语（谁做了这件事），直接用 Who 或 What 替换主语，一般不额外加 do/does/did。",
      "问宾语（做了什么、见了谁），保留主语；普通实义动词的问句用 do/does/did，再把动词还原。"
    ],[
      ["Who scored the first goal?","谁进了第一个球？（问主语）"],
      ["Who did Lucy interview after the match?","比赛结束后露西采访了谁？（问宾语）"]
    ],[
      c("Mia won the race. 询问 Mia，用哪一句？",["Who won the race?","Who did Mia win?","Who win the race?","Who won Mia?"],"Who won the race?","Mia 是主语，Who 直接替换它；won 保留过去式。"),
      r("Leo played badminton after school. 用 What 对 badminton 提问，写完整问句。","What did Leo play after school?","badminton 是宾语。过去时用 did，played 还原为 play。"),
      r("A loud bell woke Tom up. 用 What 对 A loud bell 提问，写完整问句。","What woke Tom up?","响铃是动作的发出者，即主语。What 替换主语，保留 woke。"),
      r("Our coach helped Tracy before the match. 用 Who 对 Tracy 提问，写完整问句。","Who did our coach help before the match?","Tracy 是 help 的宾语。过去时问句用 did + 主语 + 动词原形。")
    ]),
    topic("articles","冠词：a / an / the",B,[
      "a/an 用在不特指的单数可数名词前；选 a 还是 an 取决于紧接着的发音，不只看字母。",
      "the 表示说话双方能认出的事物；泛指一类事物时，复数或不可数名词前通常不用冠词。"
    ],[
      ["Our guide carried an umbrella.","我们的导游带了一把伞。"],
      ["I borrowed a map. The map showed three routes.","我借了一张地图。那张地图上画了三条路线。"]
    ],[
      c("It's ___ one-hour ferry ride from here.",["an","two","a","some"],"a","one 以 /w/ 的辅音音开头。one-hour 修饰 ride，泛指一次一小时的航程。"),
      f("I found a postcard and a ticket in my bag. ___ ticket was for yesterday's show.（指前面提到的那张票）","the","ticket 在前一句已经提到，这里指的是那张票。"),
      f("We waited for ___ hour before the gates opened.（填不定冠词）","an","hour 的 h 不发音，开头是元音音。")
    ]),
    topic("nouns","名词：单复数、不可数和所有格",B,[
      "可数名词复数通常加 -s/-es，也有 children、people 等不规则形式；information、advice、water 通常不可数。",
      "表示所属：单数名词后加 ’s，普通以 -s 结尾的复数名词后只加 ’，children 这样的不规则复数后加 ’s。"
    ],[
      ["We need two bottles of water for the walk.","我们散步需要两瓶水。"],
      ["The children’s bags are by the door.","孩子们的包在门边。"]
    ],[
      f("Three ___ (child) helped clean up the sports ground.（用所给词的适当形式）","children","three 后要用复数；child 的不规则复数是 children。"),
      c("The visitor centre gave us two useful pieces of ___.",["informations","an information","information","informationes"],"information","information 不可数；两条信息用 two pieces of information。"),
      f("The school has a reading room for its teachers. It is the ___ (teachers) reading room.（填所有格）","teachers'","teachers 是以 s 结尾的复数；表示老师们共有，只在末尾加撇号。")
    ]),
    topic("pronouns","代词：主格、宾格、物主和反身",B,[
      "主格做主语（we），宾格跟在动词或介词后（us）。形容词性物主代词修饰名词（our map）；名词性可单独使用（ours）。",
      "动作回到主语自身可用反身代词；by myself 表示独自，help yourself to ... 表示自取。"
    ],[
      ["This is our map, and that one is theirs.","这是我们的地图，那一张是他们的。"],
      ["I fixed the bicycle myself.","我自己修好了自行车。"]
    ],[
      c("We were lost, so the volunteer showed ___ the right way.",["we","ours","us","our"],"us","show 的人称代词宾语要用宾格 us。"),
      f("This camera belongs to Amy. It is ___ (she).（用适当的代词）","hers","空格后没有名词，用能独立使用的名词性物主代词 hers。"),
      f("The two sisters made the costume all by ___ (they).（用适当的代词）","themselves","by + 反身代词表示独自完成，主语是两姐妹，用 themselves。")
    ]),
    topic("present","一般现在时 vs 现在进行时",B,[
      "一般现在时表示习惯、反复动作或事实。第三人称单数通常用动词的 -s/-es 形式；does/doesn’t 后用原形。",
      "现在进行时是 am/is/are + -ing，表示此刻或当前阶段正在进行的动作。先读语境，再决定用哪一种。"
    ],[
      ["My sister walks to school every day.","我姐姐每天走路上学。"],
      ["Look! The team is warming up.","看！队员们正在热身。"]
    ],[
      f("Ming usually ___ (take) Line 2 to school.（用所给词的适当形式）","takes","usually 提示习惯，Ming 是第三人称单数，take 加 s。"),
      c("Keep quiet. The class ___ to the school radio right now.",["listened","listens","is listening","has listened"],"is listening","right now 和 Keep quiet 给出眼下正在进行的语境，the class 在这个句子中作一个整体。"),
      r("Ella plays tennis every Tuesday. 改为否定句，保留 every Tuesday。",["Ella doesn't play tennis every Tuesday","Ella does not play tennis every Tuesday"],"一般现在时主语 Ella 是第三人称单数，否定用 doesn’t；plays 还原为 play。")
    ]),
    topic("past-future","一般过去时与将来计划",B,[
      "已经结束的过去时间通常用一般过去时：visited、went。问句或否定句有 did/didn’t 时，实义动词用原形。",
      "表达已有计划可用 am/is/are going to + 原形；will + 原形可表示预测、临时决定或许诺。"
    ],[
      ["We took a ferry across the river last Sunday.","我们上周日坐轮渡过了江。"],
      ["We are going to visit a water town on Saturday.","我们打算周六去参观一座水乡古镇。"]
    ],[
      f("Last Friday, we ___ (go) to the City Museum.（用所给词的适当形式）","went","Last Friday 是明确的过去时间；go 的过去式是 went。"),
      c("We didn't ___ the last train because we left the hotel early.",["missed","miss","missing","misses"],"miss","didn't 已经表达过去和否定，后面用动词原形。"),
      f("I ___ (visit) the science museum tomorrow.（用 be going to 表达既定计划）","am going to visit","主语 I 搭配 am；going to 后用原形 visit。")
    ]),
    topic("prepositions","介词：时间、地点和路线",B,[
      "典型时间搭配：at 7:30（时刻）、on Friday（某一天）、in winter（较长时段）。具体日期的早晨也用 on。",
      "描写路线时，across 是从表面或一边到另一边，through 是穿过内部，along 是沿着；还要记住 on foot、by train 等搭配。"
    ],[
      ["We met at the station at eight on Sunday.","我们周日八点在车站见面。"],
      ["Walk along the river and go across the bridge.","沿着河走，再过桥。"]
    ],[
      f("Let's meet ___ the morning of 12 May.（表达“在 5 月 12 日早上”）","on","the morning of 12 May 是具体某一天的早晨，所以用 on。"),
      c("The train went ___ the tunnel under the river.",["along","through","onto","over"],"through","列车从隧道内部穿过，用 through。"),
      f("The library is only a ten-minute walk, so let's go ___ foot.（填介词）","on","固定搭配 on foot，表示步行。")
    ]),
    topic("amount","数量表达：much / many / few / little",B,[
      "many、a few 和 few 后接可数名词复数；much、a little 和 little 后接不可数名词。",
      "a few / a little 表示还有一些；few / little 强调少、几乎没有。先看名词能不能数，再判断说话人的意思。"
    ],[
      ["We still have a little time before the train leaves.","火车开前我们还有一点时间。"],
      ["Few people came, so most of the seats were empty.","几乎没人来，所以大多数座位都空着。"]
    ],[
      c("I have ___ time left before the train. I can't stop to buy a snack.",["few","a few","little","many"],"little","time 在这里不可数；下一句说来不及买零食，所以用 little 强调不够。"),
      f("There are ___ (few) apples left, enough for the three of us.（在 few / a few 中选择）","a few","apples 可数，enough 提示还有一些，应用 a few。"),
      f("How ___ luggage may I take onto the train?（在 much / many 中选择）","much","luggage 不可数，因此用 how much。")
    ]),
    topic("comparing","比较级、最高级与 as ... as",B,[
      "两者比较通常用比较级 + than；同等比较用 as + 原级 + as；比较三个或更多对象时，可用 the + 最高级。",
      "长词常用 more/most，不重复加 -er/-est。good → better → best；bad → worse → worst。"
    ],[
      ["The metro is faster than the bus on this route.","在这条路线上，地铁比公交车快。"],
      ["This path is as wide as that one.","这条小路和那条一样宽。"]
    ],[
      f("Of the three routes, this one is the ___ (short).（用所给词的适当形式）","shortest","范围是三条路线，且前面有 the，所以用最高级 shortest。"),
      c("The second map is ___ than the first one.",["clear","clearest","much clearer","more clearer"],"much clearer","than 提示用比较级 clearer；much 可以修饰比较级，more clearer 重复。"),
      r("Route A is as long as Route B. 用 the same length as 改写。",["Route A is the same length as Route B","Route A is of the same length as Route B"],"as long as 与 the same length as 在这里都说明两条路线一样长。")
    ]),
    topic("simple-patterns","简单句：be、there be 和祈使句",B,[
      "主语后用合适的 be：I am、单数 is、复数 are。there be 表示某处有某物，用 is 或 are 配合后面的名词。",
      "指令可直接用动词原形；禁止做某事用 Don’t + 动词原形。"
    ],[
      ["There are two entrances to the park.","这个公园有两个入口。"],
      ["Don't leave your bag on the train.","别把包落在火车上。"]
    ],[
      f("There ___ (be) three pencils in my bag now.（用所给词的适当形式）","are","three pencils 是复数，now 提示现在，用 are。"),
      r("Keep the gate open. 改为否定祈使句。",["Don't keep the gate open","Do not keep the gate open"],"否定祈使句用 Don’t / Do not + 动词原形。"),
      c("The soup ___ delicious.",["am","are","is","have"],"is","soup 在这里是不可数名词，句子的系动词用 is。")
    ]),
    topic("modals","情态动词：能力、建议和规则",B,[
      "情态动词后接动词原形。can 表能力或许可，should 表建议；must 常表必须，mustn’t 表禁止。",
      "don’t have to = 不必，不等于 mustn’t。读清场景里的规则或说话人的态度。"
    ],[
      ["You mustn't feed the animals at the zoo.","你不可以给动物园里的动物喂食。"],
      ["You don't have to print the ticket.","你不必打印车票。"]
    ],[
      c("The sign says photography is forbidden. Visitors ___ take photos here.",["mustn't","don't have to","should","can"],"mustn't","forbidden 表示明令禁止，mustn’t 符合规则。"),
      f("You should ___ (warm) up before running.（用所给词的适当形式）","warm","should 后用动词原形 warm。"),
      c("The school already has footballs, so you ___ bring your own. You can if you like.",["mustn't","needn't","must","ought to"],"needn't","没有强制要求，而且愿意也可以带，所以 needn’t 表“不必”。")
    ]),
    topic("linking-basics","连词：并列、转折和因果",B,[
      "and 表并列，but 表转折，or 表选择或在祈使句后表“否则”；because 引出原因，so 引出结果。",
      "同一组因果关系，标准书面英语一般不用 because ... so ... 连用；although 和 but 也不要重复表达同一转折。"
    ],[
      ["We took the metro because the roads were busy.","因为道路拥堵，我们坐了地铁。"],
      ["The hill was steep, but we reached the top.","山坡很陡，但我们到了山顶。"]
    ],[
      c("Lina ran as fast as she could, ___ she still missed the bus.",["so","or","but","because"],"but","努力跑却还是错过，前后是转折。"),
      f("We left early ___ the museum closed at four.（四点闭馆是提前离开的原因）","because","四点闭馆是提前离开的原因，因此用 because。"),
      r("Because it was raining, we stayed inside. 用 so 改写为一个句子。",["It was raining, so we stayed inside","It was raining so we stayed inside"],"先说原因 It was raining，再用 so 引出结果。")
    ]),
    topic("perfect","现在完成时 vs 一般过去时",A,[
      "现在完成时用 have/has + 过去分词，表示和现在有关的经历、结果，或持续到现在的状态。",
      "for 后接时长，since 后接起点。yesterday、last year、in 2024 等明确且已结束的过去时间，通常用一般过去时。"
    ],[
      ["I have kept this postcard since our trip to Xi’an.","自从去西安旅行以来，我一直留着这张明信片。"],
      ["I bought it at a small shop last summer.","我是去年夏天在一家小店买的。"]
    ],[
      f("Nina ___ (live) in Shanghai since 2022, and she still lives here.（用现在完成时或现在完成进行时）",["has lived","has been living"],"since 2022 是过去的起点，still lives here 表明延续至今。可用 has lived；has been living 也可以强调一直在这里住。"),
      c("We've just finished the project. We ___ the first draft yesterday.",["write","have written","wrote","are writing"],"wrote","前句强调与现在有关的结果；后句明确说 yesterday，所以用一般过去时 wrote。"),
      f("How long have you worked here? — ___ three months.（在 for / since 中选择）","for","three months 是一段时间，用 for；since 后接起点。"),
      r("Amy became a member of the club three years ago and is still a member. 用 has been 和 for 改写为一句。","Amy has been a member of the club for three years","成为会员是一个过去时点；现在仍是会员表示持续状态，用 has been ... for ...。")
    ]),
    topic("past-progressive","过去进行时：动作发生时的背景",A,[
      "was/were + 动词 -ing 表示过去某个时刻正在做的事。",
      "讲故事时，可用过去进行时交代背景动作，用一般过去时交代当时发生的较短事件；看具体语境，别只看 when 或 while。"
    ],[
      ["When the lights went out, we were practising in the hall.","灯灭时，我们正在礼堂排练。"],
      ["At nine last night, my parents were still driving home.","昨晚九点，我父母还在开车回家。"]
    ],[
      f("Yesterday at 4 p.m., the children ___ (make) lanterns. They started at three and finished at five.（用所给词的适当形式）","were making","四点在三点到五点之间，动作正在进行；children 是复数，用 were making。"),
      c("I was reading the route map when the bus suddenly ___.",["stopped","has stopped","stops","will stop"],"stopped","was reading 是背景；公交车忽然停下是过去发生的事件，用 stopped。"),
      f("At the time of the call, I was ___ (carry) boxes into the hall.（用所给词的适当形式）","carrying","was 后填 -ing 形式，表示电话来时正在搬箱子。")
    ]),
    topic("passive","被动语态：谁被做了什么",A,[
      "被动语态的基本形式是 be + 过去分词。一般现在时用 am/is/are，过去时用 was/were，will 或情态动词后用 be。",
      "先找到承受动作的主语；如果动作执行者不重要，可以不写 by + 执行者。"
    ],[
      ["Visitors are asked to keep their voices down.","访客被要求降低音量。"],
      ["The old bridge was built more than a century ago.","这座老桥建于一个多世纪以前。"]
    ],[
      c("These windows ___ every Monday before the museum opens.",["clean","are cleaned","were cleaned","have cleaned"],"are cleaned","窗户承受清洁动作。every Monday 和 opens 表示惯例，用 are cleaned。"),
      f("The display room ___ (close) by the staff after the storm yesterday.（用一般过去时的被动语态）","was closed","房间被关闭；yesterday 用过去时，单数主语用 was closed。"),
      r("The team will publish the results tomorrow. 以 The results 开头改为被动句，不写动作执行者。","The results will be published tomorrow","把 results 提到主语位置，将来时被动用 will be + published。")
    ]),
    topic("nonfinite","动词搭配：to do、doing 与原形",A,[
      "常见搭配：plan / decide / want + to do；enjoy / finish / practise + doing；介词后用 doing。",
      "make / let + 宾语 + 动词原形；stop doing 是停止正在做的事，stop to do 是停下来去做另一件事。"
    ],[
      ["We decided to take the ferry.","我们决定坐轮渡。"],
      ["We stopped to take a photo, then walked on.","我们停下来拍照，然后继续往前走。"]
    ],[
      f("The music club practises ___ (sing) after school on Fridays.（用所给词的适当形式）","singing","practise 后接动词的 -ing 形式。"),
      c("I didn't know the way, so I stopped ___ a volunteer for directions.",["ask","asking","to ask","asked"],"to ask","停下原先的动作，转去问路，用 stop to ask。"),
      f("The video made the whole class ___ (laugh).（用所给词的适当形式）","laugh","主动句中 make + 宾语 + 动词原形。"),
      f("Don't leave without ___ (tell) the teacher.（用所给词的适当形式）","telling","without 是介词，后接 telling。")
    ]),
    topic("object-clauses","宾语从句：连接词与陈述语序",A,[
      "tell me / know / wonder 后可以接一个从句。陈述内容用 that（常可省）；问“是否”用 if/whether；缺具体信息用 where/when/why 等。",
      "宾语从句通常用陈述语序：主语在谓语前。主句为过去时，要结合语境判断从句时态；客观事实可以保持一般现在时。"
    ],[
      ["Could you tell me where the ticket office is?","你能告诉我售票处在哪里吗？"],
      ["I wonder whether there are any tickets left.","我想知道还有没有票。"]
    ],[
      c("Could you tell me ___? I want to catch the first train.",["when does the station open","when the station opens","when the station open","when opens the station"],"when the station opens","tell me 后的宾语从句保留 when，但从句用 the station opens 的陈述语序。"),
      f("I wonder ___ the guide will come with us or not.（用一个词表示“是否”）",["whether","if"],"whether 或 if 都可以引出“会不会一起去”；若 or not 紧跟连接词，标准写法是 whether or not。"),
      r("Where does Leo live? 用 I don't know 把这个问句改成宾语从句。",["I don't know where Leo lives","I do not know where Leo lives"],"保留 where，改为 Leo lives；原问句里的 does 不再需要。")
    ]),
    topic("adverbial-clauses","状语从句：条件、时间、让步",A,[
      "if / unless 引导条件，when / as soon as / until 可引导时间，although 引导让步。",
      "主句讲将来的结果时，普通时间或条件从句常用一般现在时表示将来；unless 通常相当于 if ... not。"
    ],[
      ["If it rains tomorrow, we'll visit the indoor exhibition.","如果明天下雨，我们就去看室内展览。"],
      ["Please send me a message as soon as you arrive.","你一到就请发我消息。"]
    ],[
      f("We'll go by ferry if the weather ___ (stay) fine tomorrow.（用所给词的适当形式）","stays","这是将来条件，if 从句用一般现在时；weather 为单数。"),
      c("___ the path was muddy, the group did not turn back.",["Because","So","Although","Unless"],"Although","路况不好，但大家没有返回。although 表让步。"),
      r("If you don't show a ticket, you can't enter. 以 Unless 开头改写。",["Unless you show a ticket, you can't enter","Unless you show a ticket, you cannot enter","Unless you show a ticket you can't enter","Unless you show a ticket you cannot enter"],"Unless = if ... not；改成 unless 后，条件从句用肯定形式 show。")
    ]),
    topic("purpose-result","目的与结果：so that / so ... that",A,[
      "in order to + 动词原形、so that + 从句可说明目的。遇到两个动作的执行者不同时，用从句把两个主语写清楚。",
      "so + 形容词/副词 + that 从句强调程度及结果；such + 名词短语 + that 也是常见表达。"
    ],[
      ["We left early so that we could catch the first ferry.","我们早点出发，好赶上第一班轮渡。"],
      ["The guide spoke so clearly that everyone understood.","导游讲得如此清楚，每个人都听懂了。"]
    ],[
      r("We left early in order to catch the first train. 用 so that 和 could 改成复合句。","We left early so that we could catch the first train","in order to 和 so that 都引出目的；改写时补上从句主语 we 和 could。"),
      c("It was ___ an interesting exhibition that we stayed all afternoon.",["so","very","such","too"],"such","an interesting exhibition 是名词短语，应用 such ... that。"),
      f("The sign was printed in large letters ___ ___ everyone could read it.（填两词，表示目的）","so that","so that + 完整从句表达制作大字标牌的目的。")
    ]),
    topic("relative-clauses","定语从句：修饰人、物和地点",A,[
      "定语从句用来限定或补充说明人或事物：指人常用 who/that，指物常用 which/that；若关系词在限定性定语从句中做宾语，它常可省略。",
      "表示地点时先看从句缺什么：缺地点状语用 where；若缺主语或宾语，地点名词也能用 which/that。"
    ],[
      ["The girl who drew this map is in our class.","画这张地图的女孩在我们班。"],
      ["This is the park where we had our picnic.","这就是我们野餐的公园。"]
    ],[
      c("That's the volunteer ___ welcomed us at the gate.",["where","when","who","what"],"who","volunteer 指人；空格还做 welcomed 的主语，用 who。"),
      f("This is the room ___ we kept our bicycles.（填关系副词）","where","we kept our bicycles 不缺主语或宾语，空格补充动作发生的地点。"),
      r("I lent you a book. The book is about Shanghai. 用 that 合并，以 The book 开头。","The book that I lent you is about Shanghai","that I lent you 修饰 The book，that 在从句中指借给你的那本书。")
    ]),
    topic("agreement","主谓一致：先找真正的主语",A,[
      "别被离动词最近的名词误导。a box of books 的中心词是 box，做主语时通常配单数动词。",
      "each/every 强调整体中的一个个，常接单数；the number of ... 强调总数，配单数；a number of + 复数名词表示“许多……”，配复数。"
    ],[
      ["A box of old photographs is under the desk.","书桌下面放着一盒老照片。"],
      ["A number of students are waiting outside.","许多学生在外面等候。"]
    ],[
      f("The number of bikes in the school yard ___ (be) 50 now.（用所给词的适当形式）","is","主语中心是 the number（总数），用单数 is。"),
      c("A bag of library books ___ behind the door right now.",["are","were","is","have been"],"is","主语中心是单数 a bag，不是 books。right now 表示现在。"),
      f("Each of the teams ___ (have) a different captain.（用一般现在时）","has","each 是中心，相当于“每一个”，用单数 has。")
    ]),
    topic("word-forms","词形转换：形容词、副词和名词",A,[
      "先看空格在句子里担任什么：常用形容词修饰名词或接在系动词后；副词可修饰动作；主语、宾语位置常需要名词。",
      "再用语境检查词义、否定前缀和单复数。不要见到动词就填副词：look/sound/feel 等用作系动词时，后面可接形容词。"
    ],[
      ["The volunteer spoke patiently to the new students.","那名志愿者耐心地和新生说话。"],
      ["Her explanation was clear.","她的解释很清楚。"]
    ],[
      f("The visitors listened very ___ (careful) to the guide.（用所给词的适当形式）","carefully","修饰动作 listened，需要副词 carefully。"),
      f("The wet floor is ___ (danger) for young children.（用所给词的适当形式）","dangerous","is 后描述地板的性质，用形容词 dangerous。"),
      f("Mia made a quick ___ (decide) about the route.（用所给词的适当形式）","decision","a quick 后需要单数名词；decide 的名词形式是 decision。"),
      f("Without a light, it was ___ (possible) to read the sign in the dark.（用所给词的适当形式）","impossible","was 后用形容词；没有灯又在黑暗中，语境要求否定意义 impossible。")
    ]),
    topic("tag-questions","反意疑问句：附加一句确认",A,[
      "常规模式是“前肯后否，前否后肯”。问尾沿用前句的 be、助动词或情态动词；前句没有现成的助动词时用 do/does/did。",
      "问尾主语一般用代词。never、hardly 等词带有否定意义，后面的问尾通常用肯定形式。"
    ],[
      ["The museum closes at five, doesn't it?","博物馆五点关门，对吧？"],
      ["They haven't booked the tickets, have they?","他们还没订票，对吧？"]
    ],[
      f("The ferry left on time, ___ ___?（填常规否定问尾，用缩写）","didn't it","left 是一般过去式，肯定陈述后用否定问尾 didn't，the ferry 用 it 指代。"),
      f("Leo can't join us this evening, ___ ___?（用 he 填常规问尾）","can he","前句 can’t 是否定，问尾用肯定 can；按题意用 he 指代 Leo。"),
      c("The visitors have never been here before, ___?",["haven't they","have they","do they","didn't they"],"have they","never 已带有否定意义，问尾用肯定的 have they。")
    ]),
    topic("exclamations","感叹句：What / How",A,[
      "What 引出名词短语：What a/an + 形容词 + 单数可数名词；复数和不可数名词前不加 a/an。",
      "How 引出形容词或副词：How + 形容词/副词 + 主语 + 谓语。"
    ],[
      ["What a lovely view it is!","景色真美啊！"],
      ["How clearly she explained the rules!","她把规则讲得真清楚啊！"]
    ],[
      f("___ a useful guide this is!（填感叹词）","what","a useful guide 是名词短语，用 What。"),
      c("___ quickly the team put up the tent!",["What","What a","How","How a"],"How","quickly 是副词，用 How 引出。"),
      r("The mountain is very high. 用 How 改为感叹句，保留主语和谓语。","How high the mountain is","How + 形容词 high + 主语 the mountain + 谓语 is。")
    ]),
    topic("context-mix","语篇综合：读完再填",A,[
      "先读完整个通知或故事，找清人物、时间和前后关系；不要只根据空格前后两个词下判断。",
      "再回到空格：找主语，判断时态和语态，检查连接词表达的是目的、条件还是转折。"
    ],[
      ["The park opens at nine each day. Last Sunday, it opened an hour later because of heavy rain.","公园每天九点开门。上周日因为大雨，晚开了一个小时。（惯例和过去的一次事件用不同时态）"],
      ["If it rains again, our class will meet indoors so that everyone can stay dry.","如果再下雨，我们班就在室内集合，这样大家都不会淋湿。（先说条件，再说目的）"]
    ],[
      f("【出游日记】Last Sunday our class took the metro to a riverside park. As we ___ (walk) towards the gate, it suddenly began to rain. We waited inside the visitor centre until the sky cleared.（用过去进行时）","were walking","前半句是雨开始下之前正在进行的背景动作；主语 we 配 were。"),
      f("【出游日记】Last Sunday our class took the metro to a riverside park. It began to rain as we walked towards the gate, so we ___ (wait) inside the visitor centre until the sky cleared.（用一般过去时）","waited","这段日记开头已把故事放在 last Sunday，wait 与 began、cleared 一样用过去时。"),
      c("【志愿者通知】Tomorrow, meet at Exit 2. If it ___ before we set out, we'll meet inside the station. Please bring a bottle of water.",["raining","will rain","rains","rain"],"rains","通知说的是将来；这里的普通 if 条件从句用一般现在时。it 是单数，填 rains。"),
      f("【展览通知】The school exhibition opens on Friday. Entry is free. Tickets ___ (check) at the door by student volunteers when you arrive.（用一般将来时的被动语态）","will be checked","检查人是志愿者，tickets 是被检查的对象；一般将来时被动是 will be + checked。")
    ])
  ];
})();
