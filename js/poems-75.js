/* ===== 《小学生必背古诗词 75 首》· 新增 63 首（已有 12 首在 data.js） =====
 * 格式：每行 [id, 标题, 作者, 朝代, 图标, "诗句|逐字拼音||诗句|逐字拼音…"]
 * 拼音采用词典读音（"一/不"标原调），标点不计拼音。
 * 校验：node test/logic-test.js 会逐字对齐拼音与汉字数量。
 */
(function (root) {
  "use strict";
  var ROWS = [
    ["jn", "江南", "汉乐府", "汉", "🪷", "江南可采莲|jiāng nán kě cǎi lián||莲叶何田田|lián yè hé tián tián||鱼戏莲叶间|yú xì lián yè jiān||鱼戏莲叶东|yú xì lián yè dōng||鱼戏莲叶西|yú xì lián yè xī||鱼戏莲叶南|yú xì lián yè nán||鱼戏莲叶北|yú xì lián yè běi"],
    ["cgx", "长歌行（节选）", "汉乐府", "汉", "🌻", "青青园中葵|qīng qīng yuán zhōng kuí||朝露待日晞|zhāo lù dài rì xī||阳春布德泽|yáng chūn bù dé zé||万物生光辉|wàn wù shēng guāng huī||常恐秋节至|cháng kǒng qiū jié zhì||焜黄华叶衰|kūn huáng huá yè shuāi||百川东到海|bǎi chuān dōng dào hǎi||何时复西归|hé shí fù xī guī||少壮不努力|shào zhuàng bù nǔ lì||老大徒伤悲|lǎo dà tú shāng bēi"],
    ["clg", "敕勒歌", "北朝民歌", "北朝", "🐎", "敕勒川|chì lè chuān||阴山下|yīn shān xià||天似穹庐|tiān sì qióng lú||笼盖四野|lǒng gài sì yě||天苍苍|tiān cāng cāng||野茫茫|yě máng máng||风吹草低见牛羊|fēng chuī cǎo dī xiàn niú yáng"],
    ["f", "风", "李峤", "唐", "🍂", "解落三秋叶|jiě luò sān qiū yè||能开二月花|néng kāi èr yuè huā||过江千尺浪|guò jiāng qiān chǐ làng||入竹万竿斜|rù zhú wàn gān xié"],
    ["yl", "咏柳", "贺知章", "唐", "🌿", "碧玉妆成一树高|bì yù zhuāng chéng yī shù gāo||万条垂下绿丝绦|wàn tiáo chuí xià lǜ sī tāo||不知细叶谁裁出|bù zhī xì yè shuí cái chū||二月春风似剪刀|èr yuè chūn fēng sì jiǎn dāo"],
    ["hxos", "回乡偶书", "贺知章", "唐", "🏠", "少小离家老大回|shào xiǎo lí jiā lǎo dà huí||乡音无改鬓毛衰|xiāng yīn wú gǎi bìn máo cuī||儿童相见不相识|ér tóng xiāng jiàn bù xiāng shí||笑问客从何处来|xiào wèn kè cóng hé chù lái"],
    ["lzc1", "凉州词", "王之涣", "唐", "🏔️", "黄河远上白云间|huáng hé yuǎn shàng bái yún jiān||一片孤城万仞山|yī piàn gū chéng wàn rèn shān||羌笛何须怨杨柳|qiāng dí hé xū yuàn yáng liǔ||春风不度玉门关|chūn fēng bù dù yù mén guān"],
    ["lzc2", "凉州词", "王翰", "唐", "🍷", "葡萄美酒夜光杯|pú táo měi jiǔ yè guāng bēi||欲饮琵琶马上催|yù yǐn pí pa mǎ shàng cuī||醉卧沙场君莫笑|zuì wò shā chǎng jūn mò xiào||古来征战几人回|gǔ lái zhēng zhàn jǐ rén huí"],
    ["cs", "出塞", "王昌龄", "唐", "🌙", "秦时明月汉时关|qín shí míng yuè hàn shí guān||万里长征人未还|wàn lǐ cháng zhēng rén wèi huán||但使龙城飞将在|dàn shǐ lóng chéng fēi jiàng zài||不教胡马度阴山|bù jiào hú mǎ dù yīn shān"],
    ["frl", "芙蓉楼送辛渐", "王昌龄", "唐", "❄️", "寒雨连江夜入吴|hán yǔ lián jiāng yè rù wú||平明送客楚山孤|píng míng sòng kè chǔ shān gū||洛阳亲友如相问|luò yáng qīn yǒu rú xiāng wèn||一片冰心在玉壶|yī piàn bīng xīn zài yù hú"],
    ["lz", "鹿柴", "王维", "唐", "🌲", "空山不见人|kōng shān bù jiàn rén||但闻人语响|dàn wén rén yǔ xiǎng||返景入深林|fǎn yǐng rù shēn lín||复照青苔上|fù zhào qīng tái shàng"],
    ["syesa", "送元二使安西", "王维", "唐", "🍶", "渭城朝雨浥轻尘|wèi chéng zhāo yǔ yì qīng chén||客舍青青柳色新|kè shè qīng qīng liǔ sè xīn||劝君更尽一杯酒|quàn jūn gèng jìn yī bēi jiǔ||西出阳关无故人|xī chū yáng guān wú gù rén"],
    ["jyj", "九月九日忆山东兄弟", "王维", "唐", "🎋", "独在异乡为异客|dú zài yì xiāng wéi yì kè||每逢佳节倍思亲|měi féng jiā jié bèi sī qīn||遥知兄弟登高处|yáo zhī xiōng dì dēng gāo chù||遍插茱萸少一人|biàn chā zhū yú shǎo yī rén"],
    ["glyx", "古朗月行（节选）", "李白", "唐", "🌕", "小时不识月|xiǎo shí bù shí yuè||呼作白玉盘|hū zuò bái yù pán||又疑瑶台镜|yòu yí yáo tái jìng||飞在青云端|fēi zài qīng yún duān"],
    ["hhl", "黄鹤楼送孟浩然之广陵", "李白", "唐", "🚢", "故人西辞黄鹤楼|gù rén xī cí huáng hè lóu||烟花三月下扬州|yān huā sān yuè xià yáng zhōu||孤帆远影碧空尽|gū fān yuǎn yǐng bì kōng jìn||唯见长江天际流|wéi jiàn cháng jiāng tiān jì liú"],
    ["wtms", "望天门山", "李白", "唐", "⛰️", "天门中断楚江开|tiān mén zhōng duàn chǔ jiāng kāi||碧水东流至此回|bì shuǐ dōng liú zhì cǐ huí||两岸青山相对出|liǎng àn qīng shān xiāng duì chū||孤帆一片日边来|gū fān yī piàn rì biān lái"],
    ["bdd", "别董大", "高适", "唐", "🎵", "千里黄云白日曛|qiān lǐ huáng yún bái rì xūn||北风吹雁雪纷纷|běi fēng chuī yàn xuě fēn fēn||莫愁前路无知己|mò chóu qián lù wú zhī jǐ||天下谁人不识君|tiān xià shuí rén bù shí jūn"],
    ["jj2", "绝句", "杜甫", "唐", "🌞", "迟日江山丽|chí rì jiāng shān lì||春风花草香|chūn fēng huā cǎo xiāng||泥融飞燕子|ní róng fēi yàn zǐ||沙暖睡鸳鸯|shā nuǎn shuì yuān yāng"],
    ["jpdx", "江畔独步寻花", "杜甫", "唐", "🌸", "黄四娘家花满蹊|huáng sì niáng jiā huā mǎn xī||千朵万朵压枝低|qiān duǒ wàn duǒ yā zhī dī||留连戏蝶时时舞|liú lián xì dié shí shí wǔ||自在娇莺恰恰啼|zì zài jiāo yīng qià qià tí"],
    ["fqyb", "枫桥夜泊", "张继", "唐", "🌉", "月落乌啼霜满天|yuè luò wū tí shuāng mǎn tiān||江枫渔火对愁眠|jiāng fēng yú huǒ duì chóu mián||姑苏城外寒山寺|gū sū chéng wài hán shān sì||夜半钟声到客船|yè bàn zhōng shēng dào kè chuán"],
    ["czxj", "滁州西涧", "韦应物", "唐", "🌧️", "独怜幽草涧边生|dú lián yōu cǎo jiàn biān shēng||上有黄鹂深树鸣|shàng yǒu huáng lí shēn shù míng||春潮带雨晚来急|chūn cháo dài yǔ wǎn lái jí||野渡无人舟自横|yě dù wú rén zhōu zì héng"],
    ["zcsb", "早春呈水部张十八员外", "韩愈", "唐", "🌱", "天街小雨润如酥|tiān jiē xiǎo yǔ rùn rú sū||草色遥看近却无|cǎo sè yáo kàn jìn què wú||最是一年春好处|zuì shì yī nián chūn hǎo chù||绝胜烟柳满皇都|jué shèng yān liǔ mǎn huáng dū"],
    ["ygz", "渔歌子", "张志和", "唐", "🎣", "西塞山前白鹭飞|xī sài shān qián bái lù fēi||桃花流水鳜鱼肥|táo huā liú shuǐ guì yú féi||青箬笠|qīng ruò lì||绿蓑衣|lǜ suō yī||斜风细雨不须归|xié fēng xì yǔ bù xū guī"],
    ["sxs", "塞下曲", "卢纶", "唐", "🏹", "月黑雁飞高|yuè hēi yàn fēi gāo||单于夜遁逃|chán yú yè dùn táo||欲将轻骑逐|yù jiāng qīng qí zhú||大雪满弓刀|dà xuě mǎn gōng dāo"],
    ["wdt", "望洞庭", "刘禹锡", "唐", "🌊", "湖光秋月两相和|hú guāng qiū yuè liǎng xiāng hé||潭面无风镜未磨|tán miàn wú fēng jìng wèi mó||遥望洞庭山水翠|yáo wàng dòng tíng shān shuǐ cuì||白银盘里一青螺|bái yín pán lǐ yī qīng luó"],
    ["lts", "浪淘沙", "刘禹锡", "唐", "⛰️", "九曲黄河万里沙|jiǔ qū huáng hé wàn lǐ shā||浪淘风簸自天涯|làng táo fēng bǒ zì tiān yá||如今直上银河去|rú jīn zhí shàng yín hé qù||同到牵牛织女家|tóng dào qiān niú zhī nǚ jiā"],
    ["fdg", "赋得古原草送别", "白居易", "唐", "🌾", "离离原上草|lí lí yuán shàng cǎo||一岁一枯荣|yī suì yī kū róng||野火烧不尽|yě huǒ shāo bù jìn||春风吹又生|chūn fēng chuī yòu shēng||远芳侵古道|yuǎn fāng qīn gǔ dào||晴翠接荒城|qíng cuì jiē huāng chéng||又送王孙去|yòu sòng wáng sūn qù||萋萋满别情|qī qī mǎn bié qíng"],
    ["cs2", "池上", "白居易", "唐", "🛶", "小娃撑小艇|xiǎo wá chēng xiǎo tǐng||偷采白莲回|tōu cǎi bái lián huí||不解藏踪迹|bù jiě cáng zōng jì||浮萍一道开|fú píng yī dào kāi"],
    ["yjn", "忆江南", "白居易", "唐", "🌈", "江南好|jiāng nán hǎo||风景旧曾谙|fēng jǐng jiù céng ān||日出江花红胜火|rì chū jiāng huā hóng shèng huǒ||春来江水绿如蓝|chūn lái jiāng shuǐ lǜ rú lán||能不忆江南|néng bù yì jiāng nán"],
    ["xecd", "小儿垂钓", "胡令能", "唐", "🎣", "蓬头稚子学垂纶|péng tóu zhì zǐ xué chuí lún||侧坐莓苔草映身|cè zuò méi tái cǎo yìng shēn||路人借问遥招手|lù rén jiè wèn yáo zhāo shǒu||怕得鱼惊不应人|pà dé yú jīng bù yìng rén"],
    ["mn2", "悯农（其二）", "李绅", "唐", "🌾", "春种一粒粟|chūn zhòng yī lì sù||秋收万颗子|qiū shōu wàn kē zǐ||四海无闲田|sì hǎi wú xián tián||农夫犹饿死|nóng fū yóu è sǐ"],
    ["xyzb", "寻隐者不遇", "贾岛", "唐", "☁️", "松下问童子|sōng xià wèn tóng zǐ||言师采药去|yán shī cǎi yào qù||只在此山中|zhǐ zài cǐ shān zhōng||云深不知处|yún shēn bù zhī chù"],
    ["sx", "山行", "杜牧", "唐", "🍁", "远上寒山石径斜|yuǎn shàng hán shān shí jìng xié||白云生处有人家|bái yún shēng chù yǒu rén jiā||停车坐爱枫林晚|tíng chē zuò ài fēng lín wǎn||霜叶红于二月花|shuāng yè hóng yú èr yuè huā"],
    ["qm", "清明", "杜牧", "唐", "☔", "清明时节雨纷纷|qīng míng shí jié yǔ fēn fēn||路上行人欲断魂|lù shàng xíng rén yù duàn hún||借问酒家何处有|jiè wèn jiǔ jiā hé chù yǒu||牧童遥指杏花村|mù tóng yáo zhǐ xìng huā cūn"],
    ["jnc", "江南春", "杜牧", "唐", "🏯", "千里莺啼绿映红|qiān lǐ yīng tí lǜ yìng hóng||水村山郭酒旗风|shuǐ cūn shān guō jiǔ qí fēng||南朝四百八十寺|nán cháo sì bǎi bā shí sì||多少楼台烟雨中|duō shǎo lóu tái yān yǔ zhōng"],
    ["f2", "蜂", "罗隐", "唐", "🐝", "不论平地与山尖|bù lùn píng dì yǔ shān jiān||无限风光尽被占|wú xiàn fēng guāng jìn bèi zhàn||采得百花成蜜后|cǎi dé bǎi huā chéng mì hòu||为谁辛苦为谁甜|wèi shuí xīn kǔ wèi shuí tián"],
    ["jysz", "江上渔者", "范仲淹", "宋", "🐟", "江上往来人|jiāng shàng wǎng lái rén||但爱鲈鱼美|dàn ài lú yú měi||君看一叶舟|jūn kàn yī yè zhōu||出没风波里|chū mò fēng bō lǐ"],
    ["yr", "元日", "王安石", "宋", "🧨", "爆竹声中一岁除|bào zhú shēng zhōng yī suì chú||春风送暖入屠苏|chūn fēng sòng nuǎn rù tú sū||千门万户曈曈日|qiān mén wàn hù tóng tóng rì||总把新桃换旧符|zǒng bǎ xīn táo huàn jiù fú"],
    ["bcgz", "泊船瓜洲", "王安石", "宋", "🚤", "京口瓜洲一水间|jīng kǒu guā zhōu yī shuǐ jiān||钟山只隔数重山|zhōng shān zhǐ gé shù chóng shān||春风又绿江南岸|chūn fēng yòu lǜ jiāng nán àn||明月何时照我还|míng yuè hé shí zhào wǒ huán"],
    ["shx", "书湖阴先生壁", "王安石", "宋", "🏡", "茅檐长扫净无苔|máo yán cháng sǎo jìng wú tái||花木成畦手自栽|huā mù chéng qí shǒu zì zāi||一水护田将绿绕|yī shuǐ hù tián jiāng lǜ rào||两山排闼送青来|liǎng shān pái tà sòng qīng lái"],
    ["lyys", "六月二十七日望湖楼醉书", "苏轼", "宋", "⚡", "黑云翻墨未遮山|hēi yún fān mò wèi zhē shān||白雨跳珠乱入船|bái yǔ tiào zhū luàn rù chuán||卷地风来忽吹散|juǎn dì fēng lái hū chuī sàn||望湖楼下水如天|wàng hú lóu xià shuǐ rú tiān"],
    ["yhs", "饮湖上初晴后雨", "苏轼", "宋", "🌊", "水光潋滟晴方好|shuǐ guāng liàn yàn qíng fāng hǎo||山色空蒙雨亦奇|shān sè kōng méng yǔ yì qí||欲把西湖比西子|yù bǎ xī hú bǐ xī zǐ||淡妆浓抹总相宜|dàn zhuāng nóng mǒ zǒng xiāng yí"],
    ["hccj", "惠崇春江晚景", "苏轼", "宋", "🦆", "竹外桃花三两枝|zhú wài táo huā sān liǎng zhī||春江水暖鸭先知|chūn jiāng shuǐ nuǎn yā xiān zhī||蒌蒿满地芦芽短|lóu hāo mǎn dì lú yá duǎn||正是河豚欲上时|zhèng shì hé tún yù shàng shí"],
    ["txlb", "题西林壁", "苏轼", "宋", "🏔️", "横看成岭侧成峰|héng kàn chéng lǐng cè chéng fēng||远近高低各不同|yuǎn jìn gāo dī gè bù tóng||不识庐山真面目|bù shí lú shān zhēn miàn mù||只缘身在此山中|zhǐ yuán shēn zài cǐ shān zhōng"],
    ["xrjj", "夏日绝句", "李清照", "宋", "⚔️", "生当作人杰|shēng dāng zuò rén jié||死亦为鬼雄|sǐ yì wéi guǐ xióng||至今思项羽|zhì jīn sī xiàng yǔ||不肯过江东|bù kěn guò jiāng dōng"],
    ["sqdz", "三衢道中", "曾几", "宋", "🍑", "梅子黄时日日晴|méi zǐ huáng shí rì rì qíng||小溪泛尽却山行|xiǎo xī fàn jìn què shān xíng||绿阴不减来时路|lǜ yīn bù jiǎn lái shí lù||添得黄鹂四五声|tiān dé huáng lí sì wǔ shēng"],
    ["se", "示儿", "陆游", "宋", "🕯️", "死去元知万事空|sǐ qù yuán zhī wàn shì kōng||但悲不见九州同|dàn bēi bù jiàn jiǔ zhōu tóng||王师北定中原日|wáng shī běi dìng zhōng yuán rì||家祭无忘告乃翁|jiā jì wú wàng gào nǎi wēng"],
    ["qyjx", "秋夜将晓出篱门迎凉有感", "陆游", "宋", "🌌", "三万里河东入海|sān wàn lǐ hé dōng rù hǎi||五千仞岳上摩天|wǔ qiān rèn yuè shàng mó tiān||遗民泪尽胡尘里|yí mín lèi jìn hú chén lǐ||南望王师又一年|nán wàng wáng shī yòu yī nián"],
    ["styx25", "四时田园杂兴（其二十五）", "范成大", "宋", "🍑", "梅子金黄杏子肥|méi zǐ jīn huáng xìng zǐ féi||麦花雪白菜花稀|mài huā xuě bái cài huā xī||日长篱落无人过|rì cháng lí luò wú rén guò||惟有蜻蜓蛱蝶飞|wéi yǒu qīng tíng jiá dié fēi"],
    ["styx31", "四时田园杂兴（其三十一）", "范成大", "宋", "🧺", "昼出耘田夜绩麻|zhòu chū yún tián yè jì má||村庄儿女各当家|cūn zhuāng ér nǚ gè dāng jiā||童孙未解供耕织|tóng sūn wèi jiě gōng gēng zhī||也傍桑阴学种瓜|yě bàng sāng yīn xué zhòng guā"],
    ["xc", "小池", "杨万里", "宋", "🪷", "泉眼无声惜细流|quán yǎn wú shēng xī xì liú||树阴照水爱晴柔|shù yīn zhào shuǐ ài qíng róu||小荷才露尖尖角|xiǎo hé cái lù jiān jiān jiǎo||早有蜻蜓立上头|zǎo yǒu qīng tíng lì shàng tóu"],
    ["xczs", "晓出净慈寺送林子方", "杨万里", "宋", "🌺", "毕竟西湖六月中|bì jìng xī hú liù yuè zhōng||风光不与四时同|fēng guāng bù yǔ sì shí tóng||接天莲叶无穷碧|jiē tiān lián yè wú qióng bì||映日荷花别样红|yìng rì hé huā bié yàng hóng"],
    ["cr", "春日", "朱熹", "宋", "🌸", "胜日寻芳泗水滨|shèng rì xún fāng sì shuǐ bīn||无边光景一时新|wú biān guāng jǐng yī shí xīn||等闲识得东风面|děng xián shí dé dōng fēng miàn||万紫千红总是春|wàn zǐ qiān hóng zǒng shì chūn"],
    ["gsys", "观书有感", "朱熹", "宋", "📖", "半亩方塘一鉴开|bàn mǔ fāng táng yī jiàn kāi||天光云影共徘徊|tiān guāng yún yǐng gòng pái huái||问渠那得清如许|wèn qú nǎ dé qīng rú xǔ||为有源头活水来|wèi yǒu yuán tóu huó shuǐ lái"],
    ["tla", "题临安邸", "林升", "宋", "🏯", "山外青山楼外楼|shān wài qīng shān lóu wài lóu||西湖歌舞几时休|xī hú gē wǔ jǐ shí xiū||暖风熏得游人醉|nuǎn fēng xūn dé yóu rén zuì||直把杭州作汴州|zhí bǎ háng zhōu zuò biàn zhōu"],
    ["yybz", "游园不值", "叶绍翁", "宋", "🚪", "应怜屐齿印苍苔|yīng lián jī chǐ yìn cāng tái||小扣柴扉久不开|xiǎo kòu chái fēi jiǔ bù kāi||春色满园关不住|chūn sè mǎn yuán guān bù zhù||一枝红杏出墙来|yī zhī hóng xìng chū qiáng lái"],
    ["xcsy", "乡村四月", "翁卷", "宋", "🌾", "绿遍山原白满川|lǜ biàn shān yuán bái mǎn chuān||子规声里雨如烟|zǐ guī shēng lǐ yǔ rú yān||乡村四月闲人少|xiāng cūn sì yuè xián rén shǎo||才了蚕桑又插田|cái liǎo cán sāng yòu chā tián"],
    ["mh", "墨梅", "王冕", "元", "🖌️", "吾家洗砚池头树|wú jiā xǐ yàn chí tóu shù||个个花开淡墨痕|gè gè huā kāi dàn mò hén||不要人夸好颜色|bù yào rén kuā hǎo yán sè||只留清气满乾坤|zhǐ liú qīng qì mǎn qián kūn"],
    ["shy", "石灰吟", "于谦", "明", "⬜", "千锤万凿出深山|qiān chuí wàn záo chū shēn shān||烈火焚烧若等闲|liè huǒ fén shāo ruò děng xián||粉骨碎身浑不怕|fěn gǔ suì shēn hún bù pà||要留清白在人间|yào liú qīng bái zài rén jiān"],
    ["zs", "竹石", "郑燮", "清", "🎍", "咬定青山不放松|yǎo dìng qīng shān bù fàng sōng||立根原在破岩中|lì gēn yuán zài pò yán zhōng||千磨万击还坚劲|qiān mó wàn jī hái jiān jìng||任尔东西南北风|rèn ěr dōng xī nán běi fēng"],
    ["sj", "所见", "袁枚", "清", "🐮", "牧童骑黄牛|mù tóng qí huáng niú||歌声振林樾|gē shēng zhèn lín yuè||意欲捕鸣蝉|yì yù bǔ míng chán||忽然闭口立|hū rán bì kǒu lì"],
    ["cj", "村居", "高鼎", "清", "🪁", "草长莺飞二月天|cǎo zhǎng yīng fēi èr yuè tiān||拂堤杨柳醉春烟|fú dī yáng liǔ zuì chūn yān||儿童散学归来早|ér tóng sàn xué guī lái zǎo||忙趁东风放纸鸢|máng chèn dōng fēng fàng zhǐ yuān"],
    ["jhz", "己亥杂诗", "龚自珍", "清", "🌩️", "九州生气恃风雷|jiǔ zhōu shēng qì shì fēng léi||万马齐喑究可哀|wàn mǎ qí yīn jiū kě āi||我劝天公重抖擞|wǒ quàn tiān gōng chóng dǒu sǒu||不拘一格降人才|bù jū yī gé jiàng rén cái"]
  ];

  var LIST = ROWS.map(function (r) {
    return {
      id: r[0], title: r[1], author: r[2], dynasty: r[3], motif: r[4],
      lines: r[5].split("||").map(function (pair) {
        var i = pair.indexOf("|");
        return { t: pair.slice(0, i), p: pair.slice(i + 1) };
      })
    };
  });

  if (typeof window !== "undefined") { window.POEMS75 = LIST; }
  if (typeof module !== "undefined" && module.exports) { module.exports = LIST; }
})(this);
