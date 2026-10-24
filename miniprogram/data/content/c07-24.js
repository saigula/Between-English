// 由 tools/export-miniprogram.mjs 生成，请勿手改；改 data/ 或 src/domain/ 后重新导出。
export default {
 "id": "c07-24",
 "paragraphs": [
  "You are driving home on a road you know well. Your phone, which has calmly sent you the same way for weeks, suddenly says, \"In four hundred metres, turn right.\" Right? Turning right takes you into a narrow side street, past a school, round two corners, and back onto the main road a kilometre later. It feels wrong. Is the app broken? Does it know something you don't? Or does it simply not care about the things you care about?",
  "The honest answer is: usually a little of each. To see why, we need to look at how a navigation app chooses a route, what it knows, and what it cannot know.",
  "To a navigation system, a map is not a picture. It is a network. Every junction is a point, and every stretch of road between two junctions is a link. Each link carries information: how long it is, which way traffic can go, what the speed limit is, what kind of road it is, and which turns are allowed at each end. A large city can contain millions of these links.",
  "When you ask for directions, the app's job is to find a chain of links from where you are to where you want to go. But \"the best chain\" means nothing until someone decides what \"best\" means.",
  "This is the first key idea. Route planning is always about making some cost as small as possible. Each link is given a number, and the app looks for the route with the smallest total. That cost could be distance. But for most apps, most of the time, the main cost is estimated travel time. That one choice explains a great many odd routes. A route that is two kilometres longer but four minutes faster is, by the app's definition, better. It is not trying to be short. It is trying to be quick.",
  "The cost can include other things too: a toll, a ferry, a motorway you have asked to avoid. Some systems also add a small extra cost to certain kinds of turns, such as turning across a busy stream of oncoming traffic, because these turns can mean long waits. Delivery companies have taken this idea seriously for years. The parcel company UPS, for example, has long planned its drivers' routes to avoid many of these turns wherever it can.",
  "Once every link has a cost, finding the cheapest route is a well-studied problem in mathematics. In 1959, the Dutch computer scientist Edsger Dijkstra published a famous method for solving it. The idea is to spread outwards from the starting point, step by step, always extending the cheapest path found so far, until you reach the destination. Modern apps use much faster methods built on similar ideas, so that they can search enormous networks in a fraction of a second, and search again whenever conditions change.",
  "So the search itself is rarely the problem. The hard part is the numbers: knowing how long each link will really take.",
  "To estimate travel time, apps combine several kinds of information. There is the fixed information in the map: length, speed limit, type of road. There is history: how fast traffic has usually moved on this road, at this hour, on this day of the week. And there is live information. Many apps use location data from phones that are running the service, usually collected in a form that is meant not to identify individual people, to see how fast vehicles are moving right now. If many phones on a stretch of motorway are suddenly moving at walking speed, something has happened there. Some apps also add reports from drivers, information from road authorities, or data from sensors in the road.",
  "There is one more twist. The app has to estimate not how busy a road is now, but how busy it will be when you get there. A junction twenty minutes ahead may be clear now and jammed by the time you arrive. So route planning is partly a forecast, and forecasts can be wrong.",
  "With all this in mind, we can sort odd routes into a few kinds.",
  "The first kind is the route that looks odd but is right. The app can see slow traffic on your usual way, perhaps an accident or a closed lane two kilometres ahead, where you cannot see it yet. Today, the side street really is faster. From your seat, the turn looks strange, because you can only see the part of the problem that is in front of you.",
  "The second kind is the near tie. Often, two or three routes have almost the same estimated time: twenty-three minutes against twenty-four. The app has to pick one, and a small change in the data, a few slow cars here or there, can tip it from one to the other. The new route is not much better. It has simply won by a minute or less, in a calculation that is itself uncertain. To the driver, it feels like a dramatic decision. To the system, it was close to a coin toss.",
  "The third kind is the route based on wrong information. The map may not yet know about a new road layout, a closed bridge, or a turn that is no longer allowed. Your location can be wrong too. Among tall buildings, satellite signals bounce off walls, and your phone may briefly believe you are on a parallel street. The app then corrects your route for a mistake that exists only in its own data.",
  "The fourth kind is the route that is correct by the app's definition, but not by yours. The app may be making the travel time as short as possible, while you care about other things: a road you find less stressful, a place to stop for coffee, a street where it is easier to park, fewer sharp turns in the rain. Unless you have told it, and often there is no way to tell it, it cannot weigh what it does not know.",
  "There is also a problem that appears only when many people follow the same advice. If thousands of drivers are each sent onto the same faster side street, that street can fill with traffic it was never designed for. Some quiet neighbourhoods have found themselves on busy commuter routes. In early 2018, the small town of Leonia, in New Jersey, close to one of the busiest bridges into New York City, closed about sixty of its streets to drivers from outside the town during rush hours, after navigation apps had sent large numbers of commuters through it. The rule calmed traffic on those streets, but it also brought complaints from local businesses and from people visiting the town. It showed that the best route for each driver is not always best for the place they are driving through.",
  "Some systems try to take this into account, for example by spreading drivers across several routes, or by giving extra weight to main roads. How much each app does this, and how well it works, is not always made public.",
  "None of this means you should ignore your navigation app. On unfamiliar roads, and in changing traffic, it often knows far more than you do. But it helps to remember what kind of thing it is. It is not a local person who knows the area. It is a calculation: a network of links, a set of time estimates, a forecast, and a definition of \"best\" that someone else chose.",
  "So, when it suggests a strange turn, you can ask a few quick questions. Is there something ahead that I can't see? Is the time saved large, or just a minute? Could the map, or my location, be wrong? And is the app solving my problem, or only its own version of it?",
  "Sometimes the right answer is to take the turn. Sometimes it is to keep going the way you know. Either way, you are no longer just following a voice. You are making a decision with it."
 ],
 "meanings": [
  "你正开车回家，走的是一条熟悉的路。你的手机好几个星期以来都平静地带你走同一条路线，突然却说：「四百米后，右转。」右转？右转会把你带进一条窄窄的小街，经过一所学校，拐过两个弯，一公里后再回到主路上。这感觉不对。是应用坏了吗？它知道什么你不知道的事？还是它根本不在乎你在乎的那些东西？",
  "老实说：通常每一样都有一点。要明白为什么，我们需要看看导航应用怎样选择路线，它知道什么，又有什么是它无法知道的。",
  "对导航系统来说，地图不是一幅画，而是一个网络。每一个路口是一个点，两个路口之间的每一段路是一条连线。每条连线都带着信息：它有多长，车可以往哪个方向开，限速是多少，是什么类型的道路，两端允许怎样转弯。一座大城市可能包含数以百万计的这种连线。",
  "当你查询路线时，应用的任务就是找到一串连线，从你所在的地方通到你想去的地方。但在有人决定「最好」是什么意思之前，「最好的那一串」毫无意义。",
  "这是第一个关键概念。路线规划永远是在让某种「成本」尽可能小。每条连线都被赋予一个数字，应用要找的是总和最小的路线。这个成本可以是距离。但对大多数应用来说，大多数时候，主要的成本是预计的行车时间。这一个选择，就解释了很多奇怪的路线。一条长两公里、却快四分钟的路线，按应用的定义就是更好的。它并不想走得最短，它想走得最快。",
  "成本还可以包括别的东西：过路费、渡轮、一条你要求避开的高速公路。有些系统还会给某些转弯加上一点额外成本，比如穿过一股繁忙的对向车流转弯，因为这种转弯可能意味着漫长的等待。快递公司多年来一直很重视这一点。比如包裹运输公司UPS，长期以来在给司机规划路线时，都会尽可能避开许多这类转弯。",
  "一旦每条连线都有了成本，找出成本最低的路线，就是数学里一个被研究得很透彻的问题。1959年，荷兰计算机科学家艾兹赫尔·戴克斯特拉发表了一个解决它的著名方法。思路是从起点向外一步一步扩展，每次都延伸目前找到的成本最低的那条路径，直到抵达终点。现代应用使用的是基于类似思路、但快得多的方法，这样它们就能在不到一秒的时间里搜索巨大的网络，并在情况变化时重新搜索。",
  "所以，搜索本身很少是问题所在。难的是那些数字：知道每一条连线实际上要花多长时间。",
  "为了估算行车时间，应用会结合好几种信息。有地图里的固定信息：长度、限速、道路类型。有历史数据：在这条路上、这个钟点、一周的这一天，车流通常有多快。还有实时信息。许多应用会利用正在使用该服务的手机的位置数据，通常以一种旨在不识别个人身份的形式收集，来查看车辆此刻的移动速度。如果一段高速公路上许多手机突然都以步行的速度移动，那里一定出了什么事。有些应用还会加入司机的报告、道路管理部门的信息，或者路面传感器的数据。",
  "还有一个转折。应用要估算的不是一条路现在有多堵，而是你到达那里时会有多堵。前方二十分钟车程的一个路口，现在可能畅通，等你到了却可能堵死。所以路线规划有一部分是预测，而预测是可能出错的。",
  "了解了这些，我们就可以把奇怪的路线分成几类。",
  "第一类，是看起来奇怪、其实是对的路线。应用能看到你平常那条路上车流缓慢，也许是前方两公里处发生了事故或封了一条车道，而你还看不见。今天，那条小街确实更快。从你的座位上看，这个转弯显得很奇怪，因为你只能看到问题摆在你面前的那一部分。",
  "第二类，是几乎打平的情况。常常有两三条路线的预计时间几乎一样：二十三分钟对二十四分钟。应用必须选一条，而数据的一点小变化——这里那里几辆慢车——就可能让天平从一边倒向另一边。新路线并没有好多少。它只是在一个本身就不确定的计算里，以一分钟甚至更少的差距胜出。对司机来说，这像是一个戏剧性的决定。对系统来说，这几乎就是掷硬币。",
  "第三类，是基于错误信息的路线。地图可能还不知道新的道路布局、一座封闭的桥，或者一个已经不允许的转弯。你的位置也可能是错的。在高楼之间，卫星信号会在墙面之间反弹，你的手机可能会短暂地以为你在一条平行的街上。于是应用针对一个只存在于它自己数据里的错误，「修正」了你的路线。",
  "第四类，是按应用的定义正确、按你的定义却不正确的路线。应用可能在尽量缩短行车时间，而你在乎的却是别的东西：一条让你开得不那么紧张的路，一个可以停下来喝杯咖啡的地方，一条更容易停车的街，雨天里少几个急弯。除非你告诉过它——而很多时候根本没办法告诉它——它无法权衡它不知道的东西。",
  "还有一个问题，只有在许多人听从同样的建议时才会出现。如果成千上万的司机都被各自指引到同一条「更快」的小街上，这条街就可能挤满了它从来不是为之设计的车流。一些安静的街区发现自己成了繁忙的通勤路线。2018年初，美国新泽西州的小镇利奥尼亚，靠近通往纽约市最繁忙的桥梁之一，在导航应用把大量通勤者引进镇里之后，在上下班高峰期对镇外司机关闭了大约六十条街道。这条规定让那些街道的交通平静了下来，但也引来了当地商家和来访者的抱怨。它说明，对每个司机最好的路线，并不总是对他们所经过的地方最好。",
  "有些系统会尝试把这一点考虑进去，比如把司机分散到几条路线上，或者给主干道更多权重。每个应用在多大程度上这样做、效果如何，并不总是公开的。",
  "这一切都不意味着你应该无视导航应用。在陌生的道路上、在不断变化的车流中，它往往比你知道得多得多。但记住它是一种什么样的东西会有帮助。它不是一个熟悉这一带的本地人。它是一个计算：一个由连线组成的网络，一组时间估算，一次预测，以及一个由别人选定的「最好」的定义。",
  "所以，当它建议一个奇怪的转弯时，你可以很快地问自己几个问题。前面是不是有我看不见的情况？省下的时间是很多，还是只有一分钟？地图或者我的位置，会不会是错的？这个应用是在解决我的问题，还是只是在解决它自己版本的问题？",
  "有时候，正确的做法是转弯。有时候，是沿着你熟悉的路继续走。无论哪一种，你都不再只是跟着一个声音走。你是在和它一起做决定。"
 ],
 "timing": {
  "paragraphs": [
   {
    "start": 3.197,
    "end": 32.063
   },
   {
    "start": 32.063,
    "end": 42.537
   },
   {
    "start": 42.537,
    "end": 66.986
   },
   {
    "start": 66.986,
    "end": 78.103
   },
   {
    "start": 78.103,
    "end": 112.223
   },
   {
    "start": 112.223,
    "end": 141.407
   },
   {
    "start": 141.407,
    "end": 174.986
   },
   {
    "start": 174.986,
    "end": 182.776
   },
   {
    "start": 182.776,
    "end": 228.065
   },
   {
    "start": 228.065,
    "end": 245.881
   },
   {
    "start": 245.881,
    "end": 250.394
   },
   {
    "start": 250.612,
    "end": 272.459
   },
   {
    "start": 272.459,
    "end": 304.299
   },
   {
    "start": 304.299,
    "end": 329.446
   },
   {
    "start": 329.446,
    "end": 353.985
   },
   {
    "start": 353.985,
    "end": 401.327
   },
   {
    "start": 401.327,
    "end": 415.301
   },
   {
    "start": 415.301,
    "end": 439.643
   },
   {
    "start": 439.643,
    "end": 458.498
   },
   {
    "start": 458.498,
    "end": 470.906
   }
  ],
  "sentences": [
   {
    "paragraph": 0,
    "start": 3.197,
    "end": 6.276,
    "text": "You are driving home on a road you know well."
   },
   {
    "paragraph": 0,
    "start": 6.276,
    "end": 13.776,
    "text": "Your phone, which has calmly sent you the same way for weeks, suddenly says, \"In four hundred metres, turn right.\""
   },
   {
    "paragraph": 0,
    "start": 13.776,
    "end": 14.723,
    "text": "Right?"
   },
   {
    "paragraph": 0,
    "start": 14.723,
    "end": 22.971,
    "text": "Turning right takes you into a narrow side street, past a school, round two corners, and back onto the main road a kilometre later."
   },
   {
    "paragraph": 0,
    "start": 22.971,
    "end": 24.434,
    "text": "It feels wrong."
   },
   {
    "paragraph": 0,
    "start": 24.434,
    "end": 26.078,
    "text": "Is the app broken?"
   },
   {
    "paragraph": 0,
    "start": 26.078,
    "end": 28.326,
    "text": "Does it know something you don't?"
   },
   {
    "paragraph": 0,
    "start": 28.326,
    "end": 32.063,
    "text": "Or does it simply not care about the things you care about?"
   },
   {
    "paragraph": 1,
    "start": 32.063,
    "end": 35.618,
    "text": "The honest answer is: usually a little of each."
   },
   {
    "paragraph": 1,
    "start": 35.618,
    "end": 42.537,
    "text": "To see why, we need to look at how a navigation app chooses a route, what it knows, and what it cannot know."
   },
   {
    "paragraph": 2,
    "start": 42.537,
    "end": 46.116,
    "text": "To a navigation system, a map is not a picture."
   },
   {
    "paragraph": 2,
    "start": 46.116,
    "end": 47.644,
    "text": "It is a network."
   },
   {
    "paragraph": 2,
    "start": 47.644,
    "end": 53.223,
    "text": "Every junction is a point, and every stretch of road between two junctions is a link."
   },
   {
    "paragraph": 2,
    "start": 53.223,
    "end": 63.447,
    "text": "Each link carries information: how long it is, which way traffic can go, what the speed limit is, what kind of road it is, and which turns are allowed at each end."
   },
   {
    "paragraph": 2,
    "start": 63.447,
    "end": 66.986,
    "text": "A large city can contain millions of these links."
   },
   {
    "paragraph": 3,
    "start": 66.986,
    "end": 73.407,
    "text": "When you ask for directions, the app's job is to find a chain of links from where you are to where you want to go."
   },
   {
    "paragraph": 3,
    "start": 73.407,
    "end": 78.103,
    "text": "But \"the best chain\" means nothing until someone decides what \"best\" means."
   },
   {
    "paragraph": 4,
    "start": 78.103,
    "end": 80.355,
    "text": "This is the first key idea."
   },
   {
    "paragraph": 4,
    "start": 80.355,
    "end": 84.973,
    "text": "Route planning is always about making some cost as small as possible."
   },
   {
    "paragraph": 4,
    "start": 84.973,
    "end": 90.092,
    "text": "Each link is given a number, and the app looks for the route with the smallest total."
   },
   {
    "paragraph": 4,
    "start": 90.092,
    "end": 92.368,
    "text": "That cost could be distance."
   },
   {
    "paragraph": 4,
    "start": 92.368,
    "end": 97.984,
    "text": "But for most apps, most of the time, the main cost is estimated travel time."
   },
   {
    "paragraph": 4,
    "start": 97.984,
    "end": 101.539,
    "text": "That one choice explains a great many odd routes."
   },
   {
    "paragraph": 4,
    "start": 101.539,
    "end": 107.986,
    "text": "A route that is two kilometres longer but four minutes faster is, by the app's definition, better."
   },
   {
    "paragraph": 4,
    "start": 107.986,
    "end": 110.21,
    "text": "It is not trying to be short."
   },
   {
    "paragraph": 4,
    "start": 110.21,
    "end": 112.223,
    "text": "It is trying to be quick."
   },
   {
    "paragraph": 5,
    "start": 112.223,
    "end": 118.434,
    "text": "The cost can include other things too: a toll, a ferry, a motorway you have asked to avoid."
   },
   {
    "paragraph": 5,
    "start": 118.434,
    "end": 129.09,
    "text": "Some systems also add a small extra cost to certain kinds of turns, such as turning across a busy stream of oncoming traffic, because these turns can mean long waits."
   },
   {
    "paragraph": 5,
    "start": 129.09,
    "end": 133.407,
    "text": "Delivery companies have taken this idea seriously for years."
   },
   {
    "paragraph": 5,
    "start": 133.407,
    "end": 141.407,
    "text": "The parcel company UPS, for example, has long planned its drivers' routes to avoid many of these turns wherever it can."
   },
   {
    "paragraph": 6,
    "start": 141.407,
    "end": 147.736,
    "text": "Once every link has a cost, finding the cheapest route is a well-studied problem in mathematics."
   },
   {
    "paragraph": 6,
    "start": 147.736,
    "end": 154.763,
    "text": "In 1959, the Dutch computer scientist Edsger Dijkstra published a famous method for solving it."
   },
   {
    "paragraph": 6,
    "start": 154.763,
    "end": 164.513,
    "text": "The idea is to spread outwards from the starting point, step by step, always extending the cheapest path found so far, until you reach the destination."
   },
   {
    "paragraph": 6,
    "start": 164.513,
    "end": 174.986,
    "text": "Modern apps use much faster methods built on similar ideas, so that they can search enormous networks in a fraction of a second, and search again whenever conditions change."
   },
   {
    "paragraph": 7,
    "start": 174.986,
    "end": 178,
    "text": "So the search itself is rarely the problem."
   },
   {
    "paragraph": 7,
    "start": 178,
    "end": 182.776,
    "text": "The hard part is the numbers: knowing how long each link will really take."
   },
   {
    "paragraph": 8,
    "start": 182.776,
    "end": 187.669,
    "text": "To estimate travel time, apps combine several kinds of information."
   },
   {
    "paragraph": 8,
    "start": 187.669,
    "end": 193.223,
    "text": "There is the fixed information in the map: length, speed limit, type of road."
   },
   {
    "paragraph": 8,
    "start": 193.223,
    "end": 200.052,
    "text": "There is history: how fast traffic has usually moved on this road, at this hour, on this day of the week."
   },
   {
    "paragraph": 8,
    "start": 200.052,
    "end": 202.25,
    "text": "And there is live information."
   },
   {
    "paragraph": 8,
    "start": 202.25,
    "end": 213.934,
    "text": "Many apps use location data from phones that are running the service, usually collected in a form that is meant not to identify individual people, to see how fast vehicles are moving right now."
   },
   {
    "paragraph": 8,
    "start": 213.934,
    "end": 220.355,
    "text": "If many phones on a stretch of motorway are suddenly moving at walking speed, something has happened there."
   },
   {
    "paragraph": 8,
    "start": 220.355,
    "end": 228.065,
    "text": "Some apps also add reports from drivers, information from road authorities, or data from sensors in the road."
   },
   {
    "paragraph": 9,
    "start": 228.065,
    "end": 229.973,
    "text": "There is one more twist."
   },
   {
    "paragraph": 9,
    "start": 229.973,
    "end": 235.881,
    "text": "The app has to estimate not how busy a road is now, but how busy it will be when you get there."
   },
   {
    "paragraph": 9,
    "start": 235.881,
    "end": 241.118,
    "text": "A junction twenty minutes ahead may be clear now and jammed by the time you arrive."
   },
   {
    "paragraph": 9,
    "start": 241.118,
    "end": 245.881,
    "text": "So route planning is partly a forecast, and forecasts can be wrong."
   },
   {
    "paragraph": 10,
    "start": 245.881,
    "end": 250.394,
    "text": "With all this in mind, we can sort odd routes into a few kinds."
   },
   {
    "paragraph": 11,
    "start": 250.612,
    "end": 254.39,
    "text": "The first kind is the route that looks odd but is right."
   },
   {
    "paragraph": 11,
    "start": 254.39,
    "end": 262.735,
    "text": "The app can see slow traffic on your usual way, perhaps an accident or a closed lane two kilometres ahead, where you cannot see it yet."
   },
   {
    "paragraph": 11,
    "start": 262.735,
    "end": 265.946,
    "text": "Today, the side street really is faster."
   },
   {
    "paragraph": 11,
    "start": 265.946,
    "end": 272.459,
    "text": "From your seat, the turn looks strange, because you can only see the part of the problem that is in front of you."
   },
   {
    "paragraph": 12,
    "start": 272.459,
    "end": 274.972,
    "text": "The second kind is the near tie."
   },
   {
    "paragraph": 12,
    "start": 274.972,
    "end": 281.814,
    "text": "Often, two or three routes have almost the same estimated time: twenty-three minutes against twenty-four."
   },
   {
    "paragraph": 12,
    "start": 281.814,
    "end": 289.262,
    "text": "The app has to pick one, and a small change in the data, a few slow cars here or there, can tip it from one to the other."
   },
   {
    "paragraph": 12,
    "start": 289.262,
    "end": 291.735,
    "text": "The new route is not much better."
   },
   {
    "paragraph": 12,
    "start": 291.735,
    "end": 297.327,
    "text": "It has simply won by a minute or less, in a calculation that is itself uncertain."
   },
   {
    "paragraph": 12,
    "start": 297.327,
    "end": 300.958,
    "text": "To the driver, it feels like a dramatic decision."
   },
   {
    "paragraph": 12,
    "start": 300.958,
    "end": 304.299,
    "text": "To the system, it was close to a coin toss."
   },
   {
    "paragraph": 13,
    "start": 304.299,
    "end": 307.893,
    "text": "The third kind is the route based on wrong information."
   },
   {
    "paragraph": 13,
    "start": 307.893,
    "end": 314.485,
    "text": "The map may not yet know about a new road layout, a closed bridge, or a turn that is no longer allowed."
   },
   {
    "paragraph": 13,
    "start": 314.485,
    "end": 316.933,
    "text": "Your location can be wrong too."
   },
   {
    "paragraph": 13,
    "start": 316.933,
    "end": 324.419,
    "text": "Among tall buildings, satellite signals bounce off walls, and your phone may briefly believe you are on a parallel street."
   },
   {
    "paragraph": 13,
    "start": 324.419,
    "end": 329.446,
    "text": "The app then corrects your route for a mistake that exists only in its own data."
   },
   {
    "paragraph": 14,
    "start": 329.446,
    "end": 335.196,
    "text": "The fourth kind is the route that is correct by the app's definition, but not by yours."
   },
   {
    "paragraph": 14,
    "start": 335.196,
    "end": 347.959,
    "text": "The app may be making the travel time as short as possible, while you care about other things: a road you find less stressful, a place to stop for coffee, a street where it is easier to park, fewer sharp turns in the rain."
   },
   {
    "paragraph": 14,
    "start": 347.959,
    "end": 353.985,
    "text": "Unless you have told it, and often there is no way to tell it, it cannot weigh what it does not know."
   },
   {
    "paragraph": 15,
    "start": 353.985,
    "end": 359.196,
    "text": "There is also a problem that appears only when many people follow the same advice."
   },
   {
    "paragraph": 15,
    "start": 359.196,
    "end": 367.104,
    "text": "If thousands of drivers are each sent onto the same faster side street, that street can fill with traffic it was never designed for."
   },
   {
    "paragraph": 15,
    "start": 367.104,
    "end": 371.696,
    "text": "Some quiet neighbourhoods have found themselves on busy commuter routes."
   },
   {
    "paragraph": 15,
    "start": 371.696,
    "end": 387.827,
    "text": "In early 2018, the small town of Leonia, in New Jersey, close to one of the busiest bridges into New York City, closed about sixty of its streets to drivers from outside the town during rush hours, after navigation apps had sent large numbers of commuters through it."
   },
   {
    "paragraph": 15,
    "start": 387.827,
    "end": 395.564,
    "text": "The rule calmed traffic on those streets, but it also brought complaints from local businesses and from people visiting the town."
   },
   {
    "paragraph": 15,
    "start": 395.564,
    "end": 401.327,
    "text": "It showed that the best route for each driver is not always best for the place they are driving through."
   },
   {
    "paragraph": 16,
    "start": 401.327,
    "end": 410.117,
    "text": "Some systems try to take this into account, for example by spreading drivers across several routes, or by giving extra weight to main roads."
   },
   {
    "paragraph": 16,
    "start": 410.117,
    "end": 415.301,
    "text": "How much each app does this, and how well it works, is not always made public."
   },
   {
    "paragraph": 17,
    "start": 415.301,
    "end": 418.854,
    "text": "None of this means you should ignore your navigation app."
   },
   {
    "paragraph": 17,
    "start": 418.854,
    "end": 424.433,
    "text": "On unfamiliar roads, and in changing traffic, it often knows far more than you do."
   },
   {
    "paragraph": 17,
    "start": 424.433,
    "end": 427.76,
    "text": "But it helps to remember what kind of thing it is."
   },
   {
    "paragraph": 17,
    "start": 427.76,
    "end": 430.933,
    "text": "It is not a local person who knows the area."
   },
   {
    "paragraph": 17,
    "start": 430.933,
    "end": 439.643,
    "text": "It is a calculation: a network of links, a set of time estimates, a forecast, and a definition of \"best\" that someone else chose."
   },
   {
    "paragraph": 18,
    "start": 439.643,
    "end": 444.854,
    "text": "So, when it suggests a strange turn, you can ask a few quick questions."
   },
   {
    "paragraph": 18,
    "start": 444.854,
    "end": 447.696,
    "text": "Is there something ahead that I can't see?"
   },
   {
    "paragraph": 18,
    "start": 447.696,
    "end": 450.959,
    "text": "Is the time saved large, or just a minute?"
   },
   {
    "paragraph": 18,
    "start": 450.959,
    "end": 454.235,
    "text": "Could the map, or my location, be wrong?"
   },
   {
    "paragraph": 18,
    "start": 454.235,
    "end": 458.498,
    "text": "And is the app solving my problem, or only its own version of it?"
   },
   {
    "paragraph": 19,
    "start": 458.498,
    "end": 461.735,
    "text": "Sometimes the right answer is to take the turn."
   },
   {
    "paragraph": 19,
    "start": 461.735,
    "end": 464.88,
    "text": "Sometimes it is to keep going the way you know."
   },
   {
    "paragraph": 19,
    "start": 464.88,
    "end": 468.512,
    "text": "Either way, you are no longer just following a voice."
   },
   {
    "paragraph": 19,
    "start": 468.512,
    "end": 470.906,
    "text": "You are making a decision with it."
   }
  ]
 },
 "learning": {
  "summary": "导航是在一个道路网络上最小化「成本」（多半是预计时间），而时间是靠历史、实时与预测估出来的；奇怪路线可能是看见了你看不见的、几乎打平、数据错误，或它的「最好」不是你的「最好」。",
  "groups": [
   {
    "from": 0,
    "to": 2,
    "gist": "奇怪的右转：是谁错了",
    "start": 3.197,
    "end": 42.537
   },
   {
    "from": 2,
    "to": 7,
    "gist": "地图是网络，最好就是成本最小",
    "start": 42.537,
    "end": 174.986
   },
   {
    "from": 7,
    "to": 10,
    "gist": "难在数字：估算和预测通行时间",
    "start": 174.986,
    "end": 245.881
   },
   {
    "from": 10,
    "to": 15,
    "gist": "四类奇怪的路线",
    "start": 245.881,
    "end": 353.985
   },
   {
    "from": 15,
    "to": 17,
    "gist": "很多人听同一建议时的群体效应",
    "start": 353.985,
    "end": 415.301
   },
   {
    "from": 17,
    "to": 20,
    "gist": "怎样和导航一起做决定",
    "start": 415.301,
    "end": 470.906
   }
  ],
  "passages": [
   {
    "paragraph": 12,
    "title": "几乎打平",
    "rationale": "本段用具体数字和两个视角的对照解释一个抽象概念，结尾句式工整。",
    "structure": "The app has to pick one, and a small change in the data ... can tip it from one to the other. → To the driver, it feels like a dramatic decision. To the system, it was close to a coin toss.",
    "listening": "听 twenty-three minutes against twenty-four 的数字，以及结尾两句 To the ... 的平行节奏。",
    "phrases": [
     {
      "quote": "tip it from one to the other",
      "meaning": "让天平倒向另一边"
     },
     {
      "quote": "a coin toss",
      "meaning": "掷硬币"
     }
    ]
   }
  ]
 }
};
