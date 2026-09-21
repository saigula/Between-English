"""Build original, finite scenario content. Runtime evaluation uses explicit IDs only."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SKILLS=[
 dict(id='clarify',name='问清需求',en='Clarify',short='补齐缺失信息，再行动',color='orange'),
 dict(id='detail',name='抓住细节',en='Notice',short='听清时间、数量与限制',color='blue'),
 dict(id='sequence',name='说明顺序',en='Sequence',short='区分先后与条件',color='sage'),
 dict(id='repair',name='修复误会',en='Repair',short='指出偏差，让对话继续',color='rose'),
 dict(id='reason',name='说清原因',en='Explain',short='让理由支持下一步行动',color='gold'),
 dict(id='certainty',name='表达把握',en='Calibrate',short='分清已知、推测与待确认',color='purple'),
]
SCENES=[
 dict(id='cafe',name='转角咖啡馆',en='CORNER CAFÉ',tag='一杯咖啡，也需要说清楚',icon='cup',color='orange'),
 dict(id='station',name='慢行车站',en='LITTLE STATION',tag='别让一个细节改变目的地',icon='train',color='blue'),
 dict(id='workshop',name='共享工坊',en='COMMON WORKS',tag='一起把一件小事做好',icon='lamp',color='sage'),
 dict(id='market',name='周末市集',en='WEEKEND MARKET',tag='从一句追问，到一份合适的选择',icon='bag',color='gold'),
 dict(id='studio',name='独立工作室',en='TINY STUDIO',tag='让想法被理解，让工作继续',icon='screen',color='purple'),
 dict(id='garden',name='屋顶花园',en='ROOFTOP GARDEN',tag='交换信息，共同照顾一小片绿意',icon='plant',color='sage'),
]

def opt(id,text,ok=False,reply='',why='',tag='meaning'):
 return dict(id=id,text=text,ok=ok,reply=reply,why=why,tag=tag)

def choice(npc,prompt,options,hint,concept,listen=False):
 return dict(type='choice',npc=npc,prompt=prompt,options=options,hints=[hint,concept],concept=concept,listen=listen)

def pick(npc,prompt,objects,target,hint,concept):
 return dict(type='pick',npc=npc,prompt=prompt,objects=objects,target=target,hints=[hint,concept],concept=concept)

def order(npc,prompt,items,correct,hint,concept):
 return dict(type='order',npc=npc,prompt=prompt,items=items,correct=correct,hints=[hint,concept],concept=concept)

def build(npc,prompt,answers,decoys,hint,concept):
 # Phrase chunks, not a free speech or grammar assessment. All accepted sentences declared.
 unique=[]
 for a in answers:
  for token in a:
   if token not in unique: unique.append(token)
 for token in decoys:
  if token not in unique: unique.append(token)
 return dict(type='build',npc=npc,prompt=prompt,answers=answers,tokens=unique,hints=[hint,concept],concept=concept)

def obj(id,label,kind,color,size='normal'):
 return dict(id=id,label=label,kind=kind,color=color,size=size)

M=[]
def add(id,skill,scene,title,person,role,brief,goal,steps,ending,tier='main'):
 M.append(dict(id=id,skill=skill,scene=scene,title=title,person=person,role=role,brief=brief,goal=goal,steps=steps,ending=ending,tier=tier,minutes=3,contentVersion='2026.09-v1'))

# 1. Information gap: ask, act, confirm. The target is only revealed after a useful question.
CLARIFY=[
 ('c01','cafe','拿对那只杯子','Mira','咖啡馆店主','你来帮忙布置吧台。架上有不同颜色与大小的杯子，Mira 还没说明她需要哪一只。','先问清，再把她要的杯子交过去。','Could you bring me a cup?','The small blue cup, please.','Which cup do you mean?','What color and size do you need?',
  [obj('a','small blue cup','cup','blue','small'),obj('b','large blue cup','cup','blue','large'),obj('c','small orange cup','cup','orange','small'),obj('d','large green cup','cup','sage','large')],'a','the small blue cup','This one is perfect. The table is ready.'),
 ('c02','market','雨伞交接','Noah','市集摊主','两种颜色、两种大小的伞放在一起。摊主在整理货架，希望你帮忙拿一把。','用追问获得足够信息，而不是猜测。','Please pass me an umbrella.','The large green umbrella.','Which umbrella do you need?','What color and size should I bring?',
  [obj('a','small green umbrella','umbrella','sage','small'),obj('b','large orange umbrella','umbrella','orange','large'),obj('c','large green umbrella','umbrella','sage','large'),obj('d','small blue umbrella','umbrella','blue','small')],'c','the large green umbrella','Exactly. I can finish the display now.'),
 ('c03','workshop','找对工具箱','Ari','工坊伙伴','桌上有几只工具箱。你不知道 Ari 正在做哪个项目，也还不知道要拿哪一只。','确认颜色和大小，然后交接工具箱。','Could you get a toolbox for me?','The small orange toolbox.','Which toolbox do you mean?','Which color and size do you need?',
  [obj('a','large orange toolbox','box','orange','large'),obj('b','small blue toolbox','box','blue','small'),obj('c','large green toolbox','box','sage','large'),obj('d','small orange toolbox','box','orange','small')],'d','the small orange toolbox','Thanks. Now I have the right tools.'),
 ('c04','station','行李别拿错','Leo','车站志愿者','你协助整理失物台。Leo 只提到“一只包”，现场有多只包。','问清特征，把正确的包放到服务台。','Can you put a bag on the counter?','The large blue bag, please.','Which bag are you referring to?','What color and size is the bag?',
  [obj('a','small blue bag','bag','blue','small'),obj('b','large blue bag','bag','blue','large'),obj('c','large green bag','bag','sage','large'),obj('d','small orange bag','bag','orange','small')],'b','the large blue bag','That is the one. We can contact its owner.'),
 ('ct1','garden','新的场景：选花盆','June','花园志愿者','第一次帮 June 整理花盆。她还没有描述要使用的花盆。','把追问方法带到一个新的任务里。','Could you bring over a plant pot?','The large orange pot.','Which pot would you like?','What size and color should I choose?',
  [obj('a','small orange pot','plant','orange','small'),obj('b','large blue pot','plant','blue','large'),obj('c','large orange pot','plant','orange','large'),obj('d','small green pot','plant','sage','small')],'c','the large orange pot','Yes. There is enough room in this pot.'),
 ('ct2','studio','新的场景：寄样品','Sam','工作室搭档','工作台有多只样品盒。Sam 的第一句没有提供足够的特征。','问清楚要交接的样品盒。','Please hand me a sample box.','The small green box.','Which sample box do you mean?','What color and size is the box?',
  [obj('a','small green box','box','sage','small'),obj('b','large green box','box','sage','large'),obj('c','small orange box','box','orange','small'),obj('d','large blue box','box','blue','large')],'a','the small green box','Great. I will pack the sample in this one.'),
]
for id,sc,title,person,role,brief,goal,npc,detail,ask,ask2,objects,target,phrase,end in CLARIFY:
 concept='对方没有给出可唯一识别的特征。先问 which，或同时问颜色和大小；不要把猜测当成信息。'
 s1=choice(npc,'信息还不够。你会怎么回应？',[
  opt('ask',ask,True,detail,'这句请求对方补充识别信息。'),
  opt('guess','I know exactly which one you need.',False,'You have not asked which one I need.','还没有得到颜色与大小，不能声称已经知道。','assumption'),
  opt('ask2',ask2,True,detail,'直接询问关键特征也可以，不限一种表达。'),
  opt('off','I do not need one, thanks.',False,'I am asking you to bring one for me.','对方在请你帮忙，不是在问你需不需要。','intent')], '先确认“哪一个”，而不是立刻承诺。',concept)
 s2=pick(detail,'根据刚得到的信息，选择要交过去的物品。',objects,target,'同时检查颜色与大小，两个条件都要满足。','只符合一个条件还不够。把描述的各个条件同时对照。')
 s3=build('Please confirm what you are handing over.','把交接说清楚。点击词块组成一句话。',[
  ['Here is',phrase+'.'],['I am bringing you',phrase+'.']],['a different one.','I might need'], '先说明正在交接，再明确物品。','交接时重复关键特征，可以让双方检查是否拿对。')
 add(id,'clarify',sc,title,person,role,brief,goal,[s1,s2,s3],end,'transfer' if 't' in id else 'main')

# 2. Listening to bounded details. Optional transcript assistance is recorded.
DETAIL=[
 ('d01','station','别错过这一班','Leo','车站志愿者','站台广播即将说明出发时间与站台。先听，再做决定。','找到广播对应的出发信息并确认。','The train leaves at three fifteen from platform two.','three fifteen · platform 2', ['three fifty · platform 2','three fifteen · platform 4','three fifty · platform 4'],'platform two','the train leaves at three fifteen.','The platform sign matches. You are in the right place.'),
 ('d02','cafe','听清这份订单','Mira','咖啡馆店主','这位客人有两个要求。按订单标签配好饮品。','同时听清饮品与添加要求。','One small tea, with milk but no sugar, please.','small tea · milk · no sugar',['small tea · sugar · no milk','large tea · milk · no sugar','small coffee · milk · no sugar'],'the order','one small tea with milk and no sugar.','The order matches. The customer can take it away.'),
 ('d03','market','取货是哪一天','Noah','市集摊主','摊主正在说明取货安排。日期和时间都需要记住。','选择匹配的取货安排。','Your order will be ready on Tuesday after four.','Tuesday · after 4',['Thursday · after 4','Tuesday · before 4','Thursday · before 4'],'the pickup details','Tuesday after four.','Your pickup note has the right day and time.'),
 ('d04','studio','听懂交付要求','Sam','工作室搭档','搭档说明测试文件的交付方式。不要只记住数量。','听清数量和文件形式。','Please send two images as separate files, not one combined image.','2 images · separate files',['2 images · combined image','3 images · separate files','1 image · separate file'],'the delivery details','two images as separate files.','The two files are ready for review.'),
 ('dt1','garden','新的场景：活动安排','June','花园志愿者','有人通过语音告诉你活动安排。先不要打开文字。','在陌生情景中抓住时间和地点。','Meet us at ten thirty by the east gate.','10:30 · east gate',['10:13 · east gate','10:30 · west gate','10:13 · west gate'],'the meeting details','ten thirty by the east gate.','Everyone is meeting at the same gate.'),
 ('dt2','workshop','新的场景：材料数量','Ari','工坊伙伴','工坊伙伴通过语音说明材料清单。','准确记录两个数量。','We need three blue sheets and two green sheets.','3 blue · 2 green',['2 blue · 3 green','3 blue · 3 green','2 blue · 2 green'],'the materials list','three blue sheets and two green sheets.','The materials list matches the plan.'),
]
for id,sc,title,person,role,brief,goal,npc,good,bads,confirm,tail,end in DETAIL:
 concept='本题只观察这段音频里的细节选择。看文字后答对记为辅助完成，不能当作无字幕听懂。'
 s1=choice(npc,'先播放语音，再选择完整匹配的信息。',[
  opt('correct',good,True,'Yes. That matches what I said.','两个关键信息都匹配。'),
  *[opt('wrong'+str(i),x,False,'One detail does not match. Please check again.','至少一处数量、时间或限制与原音不符。','detail') for i,x in enumerate(bads)]], '先分别记住两项关键信息，再组合起来检查。',concept,True)
 s2=choice('What would you say to check that we agree?','用复述确认理解，不要假装完全没问题。',[
  opt('confirm','Let me check '+confirm+'.',True,'Sure. Please tell me what you heard.','主动核对信息。'),
  opt('pretend','Everything is obvious. No need to check.',False,'We still need to confirm the details.','没有完成复述，信息还未核对。','assumption'),
  opt('off','Can we change the subject?',False,'We need to finish this arrangement first.','还没有完成当前安排。','intent')], '选择请求核对信息的表达。','Let me check... 可以把自己听到的信息交给对方确认。')
 s3=build('Tell me the details once more.','用词块准确复述，不替换细节。',[
  ['Let me confirm:',tail],['I heard',tail]],['something different.','I have no details:'], '使用确认或复述开头，再接完整信息。','确认的价值在于重现实际信息，而不只是说 OK。')
 add(id,'detail',sc,title,person,role,brief,goal,[s1,s2,s3],end,'transfer' if 't' in id else 'main')

# 3. Ordered procedures, with explicit constraints. These are fictional low-risk activities.
SEQUENCES=[
 ('s01','workshop','把徽章做出来','Ari','工坊伙伴','工坊使用一台虚构的纸徽章机。今天按试验台的说明操作。','理解顺序，完成纸徽章。','First choose a design. Then print it. Finally cut it out.', ['Choose a design','Print it','Cut it out'], ['First,','choose a design.','Then','print it.'], 'print before choosing a design.','The paper badge is finished.'),
 ('s02','cafe','打包点心','Mira','咖啡馆店主','店里的打包流程规定，标签只能贴在装好点心的盒子上。','按明确步骤完成打包。','Put the pastry in the box before you close it. Add the label last.', ['Put the pastry in the box','Close the box','Add the label'], ['First,','put the pastry in the box.','Then','close the box.'], 'close the empty box.','The pastry is packed and labeled.'),
 ('s03','studio','发布前的三步','Sam','工作室搭档','这个演示项目规定：先保存，再预览，确认后才导出。','按演示项目的发布规则操作。','Save the project before you preview it. Export it only after the preview.', ['Save the project','Preview it','Export it'], ['First,','save the project.','Then','preview it.'], 'export it before the preview.','The demo export follows the agreed process.'),
 ('s04','garden','种一颗种子','June','花园志愿者','这是花园活动里的示范流程，所有材料已经准备好。','按今天的活动说明安排三个动作。','Add soil first. Put the seed in next. Water it last.', ['Add soil','Put the seed in','Water it'], ['First,','add soil.','Then','put the seed in.'], 'water the empty pot.','The demonstration pot is ready.'),
 ('st1','station','新的场景：领取车票','Leo','车站志愿者','虚构售票机有三个步骤，操作前先阅读工作人员说明。','把先后关系应用到新的流程。','Choose your destination before you pay. Collect your ticket after payment.', ['Choose the destination','Pay','Collect the ticket'], ['First,','choose the destination.','Then','pay.'], 'collect the ticket before paying.','The ticket is ready for your journey.'),
 ('st2','market','新的场景：准备摊位','Noah','市集摊主','开市前需要依次完成桌布、商品和价签。','按说明完成开市准备。','Cover the table first. Arrange the products next. Add price labels last.', ['Cover the table','Arrange the products','Add price labels'], ['First,','cover the table.','Then','arrange the products.'], 'add labels before arranging the products.','The stall is ready to open.'),
]
for id,sc,title,person,role,brief,goal,npc,items,tokens,bad,end in SEQUENCES:
 concept='先找 before / after / first / finally 表示的关系，而不是按句子中出现的某个单词猜顺序。'
 s1=choice(npc,'什么动作必须先发生？',[
  opt('first',items[0],True,'Right. Start there, then follow the rest of the instructions.','这是其余步骤的前置动作。'),
  opt('last',items[2],False,'That comes later. Check the order again.','把后置动作提前了。','sequence'),
  opt('middle',items[1],False,'There is one step before that.','还有一个前置步骤。','sequence')], '找说明中必须先发生的动作。',concept)
 s2=order(npc,'把三张操作卡按先后点入流程。',[dict(id=str(i),text=x) for i,x in enumerate(items)],['0','1','2'],'每完成一个前置动作，再进入下一个。',concept)
 s3=build('Explain the first two steps to your partner.','让伙伴知道第一步与第二步。',[tokens], [bad,'Finally,'], '先使用 First，再使用 Then。','把顺序说出口，是为了让伙伴能按同一流程行动。')
 add(id,'sequence',sc,title,person,role,brief,goal,[s1,s2,s3],end,'transfer' if 't' in id else 'main')

# 4. Repair misunderstanding, then ensure the changed world state matches the original goal.
REPAIRS=[
 ('r01','cafe','这不是我的饮品','Mira','咖啡馆店主','你原先点的是茶，店主以为你要咖啡。','指出误会，并拿到茶。','Here is your coffee.', 'tea','coffee','cup','blue','orange','The tea is ready. Thanks for letting me know.'),
 ('r02','market','尺寸需要换一下','Noah','市集摊主','你原先要一个小盒子，摊主准备的是大盒子。','说明所需尺寸，而不是只表达不满意。','You wanted the large box, right?', 'the small box','the large box','box','sage','orange','Here is the small box. The size is right now.'),
 ('r03','station','方向听反了','Leo','车站志愿者','你的目的地在东门，志愿者误以为你去西门。','纠正目的地，选择东门路线。','The west gate is over there.', 'the east gate','the west gate','gate','blue','rose','The east-gate route is marked for you.'),
 ('r04','studio','文件格式说清楚','Sam','工作室搭档','你需要图片，不是视频。搭档在确认交付格式。','纠正格式，保留可继续协作的语气。','I will send you a video.', 'an image','a video','screen','purple','blue','The image file is now in the delivery folder.'),
 ('rt1','garden','新的场景：借错工具','June','花园志愿者','你需要浇水壶，对方拿来了花盆。','把误会纠正到具体物品。','Here is the plant pot you asked for.', 'a watering can','a plant pot','plant','blue','orange','You have the watering can now.'),
 ('rt2','workshop','新的场景：颜色不对','Ari','工坊伙伴','你需要蓝纸，对方正在给你绿纸。','纠正颜色，并检查交接。','Here is the green paper.', 'blue paper','green paper','paper','blue','sage','The blue paper is ready for your design.'),
]
for id,sc,title,person,role,brief,goal,npc,right,wrong,kind,c1,c2,end in REPAIRS:
 sentence='Actually, I asked for '+right+'.'
 s1=choice(npc,'怎样指出具体误会，让对话继续？',[
  opt('repair',sentence,True,'Thanks for clarifying. I will change it.','指出具体差异，提供了可执行的修正信息。'),
  opt('repair2','Sorry, I meant '+right+'.',True,'Understood. I will get that instead.','另一种同样有效的修复表达。'),
  opt('accept','Yes, that is exactly what I wanted.',False,'All right, I will keep this one.','接受了错误信息，任务目标仍未满足。','repair'),
  opt('vague','This is all wrong.',False,'What do you need instead?','表达了不满，却没有说清需要什么。','specificity')], '不要只说“不对”，补上自己真正需要的内容。','修复表达需要提供差异与正确目标；不是寻找唯一的礼貌句型。')
 s2=pick('Please choose the corrected item or destination.','检查修正后的交接是否符合原始需求。',[
  obj('correct',right,'wateringcan' if id=='rt1' else 'tea' if id=='r01' else kind,c1,'small' if 'small' in right else 'normal'),obj('wrong',wrong,'video' if id=='r04' else kind,c2,'large' if 'large' in wrong else 'normal')],'correct','回到最初需求，不沿用对方第一次的误解。','纠正之后还要检查实际行动，不能把一句 sorry 当作问题已解决。')
 s3=build('Please state the corrected request one last time.','把修正后的请求明确说出来。',[
  ['I need',right+',','not',wrong+'.'],['I asked for',right+',','not',wrong+'.']], [wrong+',',right+'.'], '先说真正需要的，再用 not 对比误会。','I need X, not Y. 让差异明确，也便于最后核对。')
 add(id,'repair',sc,title,person,role,brief,goal,[s1,s2,s3],end,'transfer' if 't' in id else 'main')

# 5. Explain reasons grounded in explicit scenario evidence, not real-world advice.
REASONS=[
 ('e01','studio','先别按发布','Sam','工作室搭档','演示项目的测试面板显示一项未通过。项目规则要求全部通过才发布。','让建议与已知事实一致。','Why should we wait before releasing the demo?','One test is still failing.','The demo is too successful.','We have no ideas left.','run the test again','release immediately','delete the project', ['We should wait','because','one test is still failing.'],'The release stays paused while the test is checked.'),
 ('e02','cafe','给菜单换个位置','Mira','咖啡馆店主','你看到入口菜单被一盆装饰植物挡住。店主问为什么需要移动它。','说明可观察的原因，并选择对应行动。','Why do you want to move the menu?','The plant is blocking it.','Nobody likes tea.','We need a new café.','move the plant aside','change all the prices','close the café', ['We should move the plant','because','it is blocking the menu.'],'The menu can be seen from the entrance.'),
 ('e03','market','下雨前的小调整','Noah','市集摊主','故事里刚刚开始下雨，桌上的纸制品还没有遮盖。','用现场事实说明调整理由。','Why should we cover the table?','The paper products are getting wet.','The products are too expensive.','The table is already empty.','cover the products','lower every price','remove the signs', ['We should cover the products','because','they are getting wet.'],'The paper products are protected from the rain.'),
 ('e04','garden','挪开这把椅子','June','花园志愿者','一把椅子挡住了花园入口。这是现场可以直接看到的信息。','解释建议，并执行与原因对应的动作。','Why should we move the chair?','It is blocking the entrance.','We have too many flowers.','Nobody needs to sit down.','clear the entrance','water every plant','buy more chairs', ['We should move the chair','because','it is blocking the entrance.'],'The entrance is clear again.'),
 ('et1','station','新的场景：标牌反了','Leo','车站志愿者','站内示意图标明东门在左边，但临时指示牌指向右边。','用情景提供的证据解释修正。','Why should we change this sign?','It points in the wrong direction.','The train has already arrived.','The sign is too new.','correct the arrow','change the train time','remove all maps', ['We should change the sign','because','it points in the wrong direction.'],'The sign now agrees with the station map.'),
 ('et2','workshop','新的场景：少了一张图','Ari','工坊伙伴','展示台要求两张设计图，目前只打印出一张。','说明缺口，选择能够补齐缺口的动作。','Why do we need another print?','The display needs two images, and we only have one.','The first image is blue.','The printer looks nice.','print the missing image','discard the first image','change the display color', ['We need another print','because','one image is missing.'],'Both images are ready for the display.'),
]
for id,sc,title,person,role,brief,goal,npc,correct,bad1,bad2,act,badact1,badact2,tokens,end in REASONS:
 concept='原因要由情景里的事实支持，并且能解释所建议的动作；不要给没有依据的判断。'
 s1=choice(npc,'哪一句理由得到现场信息支持？',[
  opt('reason',correct,True,'That makes sense. What should we do next?','理由与已知事实一致。'),
  opt('invent',bad1,False,'We do not have evidence for that.','这不是情景提供的事实。','evidence'),
  opt('irrelevant',bad2,False,'That does not explain the problem in front of us.','这句话没有支持当前建议。','relevance')], '先回看情景已经明确告诉你的事实。',concept)
 s2=choice('Choose an action that addresses that reason.','什么行动直接处理刚才的原因？',[
  opt('act',act,True,'Good. Let us do that.','行动对应所解释的问题。'),
  opt('bad1',badact1,False,'That does not address this problem.','动作没有处理当前原因。','causality'),
  opt('bad2',badact2,False,'That changes something else, not this issue.','改变了别的事情，却没有解决当前问题。','causality')], '选能直接改变问题的最小动作。','because 前后的建议与原因应当对应。')
 s3=build('Explain the decision in one sentence.','连接建议与理由。',[tokens],['although','everything is already fine.'], '先说建议，再用 because 接原因。',concept)
 add(id,'reason',sc,title,person,role,brief,goal,[s1,s2,s3],end,'transfer' if 't' in id else 'main')

# 6. Calibrate certainty to evidence. A verification action changes the known state.
CERTAINTY=[
 ('u01','studio','“应该修好了”','Sam','工作室搭档','修改已经保存，但还没有跑测试。你不能把“改过”说成“已验证”。','分清推测与已核验结果。','Is the issue fixed?','It may be fixed, but we have not tested it yet.','It is definitely fixed.','It can never be fixed.','Run the test','The test passes. The issue does not occur in this test.',['The test passes,','so','the issue is fixed in this test.'],'This version has a checked result, with a clear limit.'),
 ('u02','station','服务台开着吗','Leo','车站志愿者','营业表写着现在应该开放，但你还没有核对当前状态。','不把时间表当成现场确认。','Is the service desk open now?','It should be open, but I have not checked.','It is certainly open. I know for sure.','It will never open again.','Check the live status','The status board confirms that the desk is open.',['I checked the status.','The desk is open now.'],'The current desk status has been checked.'),
 ('u03','market','还有库存吗','Noah','市集摊主','昨天的库存表显示有货，今天还没查看。','先表达信息边界，再核实。','Do we still have any in stock?','We had some yesterday, but I need to check today.','We definitely have hundreds today.','We have never sold this.','Check today’s stock','Today’s stock count shows that two are available.',['I checked today’s stock.','Two are available.'],'The answer now uses today’s stock count.'),
 ('u04','garden','活动会取消吗','June','花园志愿者','可能下雨，但主办方尚未发通知。天气风险不等于取消决定。','区分可能性与已宣布的决定。','Has the event been canceled?','It may be affected, but no cancellation has been announced.','Yes, it has definitely been canceled.','It can never be canceled.','Read the organizer’s update','The organizer confirms that the event will continue indoors.',['The organizer confirmed','that','the event will continue indoors.'],'You shared the organizer’s actual decision.'),
 ('ut1','cafe','新的场景：蛋糕到了吗','Mira','咖啡馆店主','配送计划写着今天到货，但系统还没有确认送达。','先说明不知道的部分，再查看结果。','Has the cake arrived?','It is due today, but delivery has not been confirmed.','It is definitely here already.','It will never arrive.','Check the delivery status','The delivery status confirms that the cake has arrived.',['The delivery status confirms','that','the cake has arrived.'],'The arrival is now confirmed rather than assumed.'),
 ('ut2','workshop','新的场景：打印完成了吗','Ari','工坊伙伴','文件已发送给打印机，但你还没确认机器是否完成。','不把发出请求当成完成证据。','Is the print finished?','The file was sent, but I have not checked the print yet.','Yes, sending it proves it is finished.','Printing is impossible.','Check the printer','The printer display says the job is complete.',['I checked the printer.','The job is complete.'],'You confirmed the completed print job.'),
]
for id,sc,title,person,role,brief,goal,npc,correct,bad1,bad2,action,verified,tokens,end in CERTAINTY:
 concept='表达的确定程度应当匹配证据。还未核实时说明边界；核实后也只确认已经检查的范围。'
 s1=choice(npc,'现在的证据支持哪一种回答？',[
  opt('calibrated',correct,True,'Thanks for being clear about what we know.','区分已知信息与尚未核实的部分。'),
  opt('certain',bad1,False,'That has not been confirmed yet.','确定性超出了已有证据。','certainty'),
  opt('absolute',bad2,False,'We do not have evidence for that either.','负面的绝对判断同样需要证据。','certainty')], '查看哪些信息已经有记录，哪些仍然未确认。',concept)
 s2=choice('How can we check?', '选择能够提供新证据的行动。',[
  opt('verify',action,True,verified,'得到一个预设的核验结果。'),
  opt('repeat','Repeat the same claim more confidently',False,'Repeating it does not create evidence.','重复判断没有新增信息。','verification'),
  opt('guess','Guess without checking',False,'We still do not know.', '猜测不能替代核验。','verification')], '选择查看记录或实际测试的动作。','这里是预设故事状态变化，不联网查询任何真实服务。')
 s3=build(verified,'核验之后，准确转述现在知道的结果。',[tokens],['We have not checked.','This proves everything.'], '只陈述刚刚核验到的结果，不扩大范围。',concept)
 add(id,'certainty',sc,title,person,role,brief,goal,[s1,s2,s3],end,'transfer' if 't' in id else 'main')

# Stable recommended sequence; scene filters remain a separate navigation dimension.
ordered=[]
for n in range(1,5):
 for prefix in ['c','d','s','r','e','u']:
  ordered.append(next(m for m in M if m['id']==prefix+f'{n:02}'))
ordered += [m for m in M if m['tier']=='transfer']
DATA=dict(version='0.1.0',contentVersion='2026.09-v1',name='句间',skills=SKILLS,scenes=SCENES,missions=ordered)
(ROOT/'data/content.json').write_text(json.dumps(DATA,ensure_ascii=False,indent=2))
(ROOT/'src/content.js').write_text('window.BETWEEN_CONTENT = '+json.dumps(DATA,ensure_ascii=False,separators=(',',':'))+';\n')
print('Missions:',len(ordered),'Main:',sum(m['tier']=='main' for m in ordered),'Steps:',sum(len(m['steps']) for m in ordered))
