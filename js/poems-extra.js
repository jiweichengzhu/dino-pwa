/* ===== 古诗词扩充包：在 75 首课标必背之外，再补 40 首（适合小学中高年级与拓展阅读） =====
 * 格式同 poems-75.js：每行 [id, 标题, 作者, 朝代, 图标, "诗句|逐字拼音||…"]
 * 拼音采用词典读音（"一/不"标原调），标点不计拼音；test/sprite-check.js 会做逐字对齐校验。
 */
(function (root) {
  "use strict";
  var ROWS = [
    ["zyssj", "舟夜书所见", "查慎行", "清", "🏮", "月黑见渔灯|yuè hēi jiàn yú dēng||孤光一点萤|gū guāng yī diǎn yíng||微微风簇浪|wēi wēi fēng cù làng||散作满河星|sàn zuò mǎn hé xīng"],
    ["yss", "夜宿山寺", "李白", "唐", "⭐", "危楼高百尺|wēi lóu gāo bǎi chǐ||手可摘星辰|shǒu kě zhāi xīng chén||不敢高声语|bù gǎn gāo shēng yǔ||恐惊天上人|kǒng jīng tiān shàng rén"],
    ["qx", "秋夕", "杜牧", "唐", "🌌", "银烛秋光冷画屏|yín zhú qiū guāng lěng huà píng||轻罗小扇扑流萤|qīng luó xiǎo shàn pū liú yíng||天阶夜色凉如水|tiān jiē yè sè liáng rú shuǐ||卧看牵牛织女星|wò kàn qiān niú zhī nǚ xīng"],
    ["qq", "乞巧", "林杰", "唐", "🧵", "七夕今宵看碧霄|qī xī jīn xiāo kàn bì xiāo||牵牛织女渡河桥|qiān niú zhī nǚ dù hé qiáo||家家乞巧望秋月|jiā jiā qǐ qiǎo wàng qiū yuè||穿尽红丝几万条|chuān jìn hóng sī jǐ wàn tiáo"],
    ["ce", "嫦娥", "李商隐", "唐", "🌕", "云母屏风烛影深|yún mǔ píng fēng zhú yǐng shēn||长河渐落晓星沉|cháng hé jiàn luò xiǎo xīng chén||嫦娥应悔偷灵药|cháng é yīng huǐ tōu líng yào||碧海青天夜夜心|bì hǎi qīng tiān yè yè xīn"],
    ["cyltwd", "春夜洛城闻笛", "李白", "唐", "🎵", "谁家玉笛暗飞声|shuí jiā yù dí àn fēi shēng||散入春风满洛城|sàn rù chūn fēng mǎn luò chéng||此夜曲中闻折柳|cǐ yè qǔ zhōng wén zhé liǔ||何人不起故园情|hé rén bù qǐ gù yuán qíng"],
    ["yhs2", "咏华山", "寇准", "宋", "⛰️", "只有天在上|zhǐ yǒu tiān zài shàng||更无山与齐|gèng wú shān yǔ qí||举头红日近|jǔ tóu hóng rì jìn||回首白云低|huí shǒu bái yún dī"],
    ["hj", "画鸡", "唐寅", "明", "🐓", "头上红冠不用裁|tóu shàng hóng guān bù yòng cái||满身雪白走将来|mǎn shēn xuě bái zǒu jiāng lái||平生不敢轻言语|píng shēng bù gǎn qīng yán yǔ||一叫千门万户开|yī jiào qiān mén wàn hù kāi"],
    ["tdcnz", "题都城南庄", "崔护", "唐", "🌸", "去年今日此门中|qù nián jīn rì cǐ mén zhōng||人面桃花相映红|rén miàn táo huā xiāng yìng hóng||人面不知何处去|rén miàn bù zhī hé chù qù||桃花依旧笑春风|táo huā yī jiù xiào chūn fēng"],
    ["jj3", "绝句", "杜甫", "唐", "🐦", "江碧鸟逾白|jiāng bì niǎo yú bái||山青花欲燃|shān qīng huā yù rán||今春看又过|jīn chūn kàn yòu guò||何日是归年|hé rì shì guī nián"],
    ["cyh", "春游湖", "徐俯", "宋", "🦆", "双飞燕子几时回|shuāng fēi yàn zǐ jǐ shí huí||夹岸桃花蘸水开|jiā àn táo huā zhàn shuǐ kāi||春雨断桥人不度|chūn yǔ duàn qiáo rén bù dù||小舟撑出柳阴来|xiǎo zhōu chēng chū liǔ yīn lái"],
    ["bld", "白鹿洞二首·其一", "王贞白", "唐", "📚", "读书不觉已春深|dú shū bù jué yǐ chūn shēn||一寸光阴一寸金|yī cùn guāng yīn yī cùn jīn||不是道人来引笑|bù shì dào rén lái yǐn xiào||周情孔思正追寻|zhōu qíng kǒng sī zhèng zhuī xún"],
    ["dydszy", "冬夜读书示子聿", "陆游", "宋", "🕯️", "古人学问无遗力|gǔ rén xué wèn wú yí lì||少壮工夫老始成|shào zhuàng gōng fū lǎo shǐ chéng||纸上得来终觉浅|zhǐ shàng dé lái zhōng jué qiǎn||绝知此事要躬行|jué zhī cǐ shì yào gōng xíng"],
    ["gsyg2", "观书有感·其二", "朱熹", "宋", "🛶", "昨夜江边春水生|zuó yè jiāng biān chūn shuǐ shēng||艨艟巨舰一毛轻|méng chōng jù jiàn yī máo qīng||向来枉费推移力|xiàng lái wǎng fèi tuī yí lì||此日中流自在行|cǐ rì zhōng liú zì zài xíng"],
    ["qx2", "劝学", "颜真卿", "唐", "🕯️", "三更灯火五更鸡|sān gēng dēng huǒ wǔ gēng jī||正是男儿读书时|zhèng shì nán ér dú shū shí||黑发不知勤学早|hēi fà bù zhī qín xué zǎo||白首方悔读书迟|bái shǒu fāng huǐ dú shū chí"],
    ["mrg", "明日歌（节选）", "钱福", "明", "⏳", "明日复明日|míng rì fù míng rì||明日何其多|míng rì hé qí duō||我生待明日|wǒ shēng dài míng rì||万事成蹉跎|wàn shì chéng cuō tuó"],
    ["yx", "咏雪", "郑燮", "清", "❄️", "一片两片三四片|yī piàn liǎng piàn sān sì piàn||五六七八九十片|wǔ liù qī bā jiǔ shí piàn||千片万片无数片|qiān piàn wàn piàn wú shù piàn||飞入梅花总不见|fēi rù méi huā zǒng bù jiàn"],
    ["nmgj", "鸟鸣涧", "王维", "唐", "🌙", "人闲桂花落|rén xián guì huā luò||夜静春山空|yè jìng chūn shān kōng||月出惊山鸟|yuè chū jīng shān niǎo||时鸣春涧中|shí míng chūn jiàn zhōng"],
    ["dzjts", "独坐敬亭山", "李白", "唐", "☁️", "众鸟高飞尽|zhòng niǎo gāo fēi jìn||孤云独去闲|gū yún dú qù xián||相看两不厌|xiāng kàn liǎng bù yàn||只有敬亭山|zhǐ yǒu jìng tíng shān"],
    ["qpg", "秋浦歌", "李白", "唐", "🪞", "白发三千丈|bái fà sān qiān zhàng||缘愁似个长|yuán chóu sì gè cháng||不知明镜里|bù zhī míng jìng lǐ||何处得秋霜|hé chù dé qiū shuāng"],
    ["wlj", "问刘十九", "白居易", "唐", "🔥", "绿蚁新醅酒|lǜ yǐ xīn pēi jiǔ||红泥小火炉|hóng ní xiǎo huǒ lú||晚来天欲雪|wǎn lái tiān yù xuě||能饮一杯无|néng yǐn yī bēi wú"],
    ["yas", "遗爱寺", "白居易", "唐", "🏞️", "弄石临溪坐|nòng shí lín xī zuò||寻花绕寺行|xún huā rào sì xíng||时时闻鸟语|shí shí wén niǎo yǔ||处处是泉声|chù chù shì quán shēng"],
    ["cw", "村晚", "雷震", "宋", "🐂", "草满池塘水满陂|cǎo mǎn chí táng shuǐ mǎn bēi||山衔落日浸寒漪|shān xián luò rì jìn hán yī||牧童归去横牛背|mù tóng guī qù héng niú bèi||短笛无腔信口吹|duǎn dí wú qiāng xìn kǒu chuī"],
    ["sckdz", "桑茶坑道中", "杨万里", "宋", "🌿", "晴明风日雨干时|qíng míng fēng rì yǔ gān shí||草满花堤水满溪|cǎo mǎn huā dī shuǐ mǎn xī||童子柳阴眠正着|tóng zǐ liǔ yīn mián zhèng zháo||一牛吃过柳阴西|yī niú chī guò liǔ yīn xī"],
    ["sxsxgd", "宿新市徐公店", "杨万里", "宋", "🦋", "篱落疏疏一径深|lí luò shū shū yī jìng shēn||树头新绿未成阴|shù tóu xīn lǜ wèi chéng yīn||儿童急走追黄蝶|ér tóng jí zǒu zhuī huáng dié||飞入菜花无处寻|fēi rù cài huā wú chù xún"],
    ["zznb", "稚子弄冰", "杨万里", "宋", "🧊", "稚子金盆脱晓冰|zhì zǐ jīn pén tuō xiǎo bīng||彩丝穿取当银铮|cǎi sī chuān qǔ dāng yín zhēng||敲成玉磬穿林响|qiāo chéng yù qìng chuān lín xiǎng||忽作玻璃碎地声|hū zuò bō lí suì dì shēng"],
    ["qs", "秋思", "张籍", "唐", "✉️", "洛阳城里见秋风|luò yáng chéng lǐ jiàn qiū fēng||欲作家书意万重|yù zuò jiā shū yì wàn chóng||复恐匆匆说不尽|fù kǒng cōng cōng shuō bù jìn||行人临发又开封|xíng rén lín fā yòu kāi fēng"],
    ["hua", "画", "王维", "唐", "🖼️", "远看山有色|yuǎn kàn shān yǒu sè||近听水无声|jìn tīng shuǐ wú shēng||春去花还在|chūn qù huā hái zài||人来鸟不惊|rén lái niǎo bù jīng"],
    ["zgar", "舟过安仁", "杨万里", "宋", "⛵", "一叶渔船两小童|yī yè yú chuán liǎng xiǎo tóng||收篙停棹坐船中|shōu gāo tíng zhào zuò chuán zhōng||怪生无雨都张伞|guài shēng wú yǔ dōu zhāng sǎn||不是遮头是使风|bù shì zhē tóu shì shǐ fēng"],
    ["qplcj", "清平乐·村居", "辛弃疾", "宋", "🏡", "茅檐低小|máo yán dī xiǎo||溪上青青草|xī shàng qīng qīng cǎo||醉里吴音相媚好|zuì lǐ wú yīn xiāng mèi hǎo||白发谁家翁媪|bái fà shuí jiā wēng ǎo||大儿锄豆溪东|dà ér chú dòu xī dōng||中儿正织鸡笼|zhōng ér zhèng zhī jī lóng||最喜小儿亡赖|zuì xǐ xiǎo ér wú lài||溪头卧剥莲蓬|xī tóu wò bāo lián péng"],
    ["xjy", "西江月·夜行黄沙道中", "辛弃疾", "宋", "🌾", "明月别枝惊鹊|míng yuè bié zhī jīng què||清风半夜鸣蝉|qīng fēng bàn yè míng chán||稻花香里说丰年|dào huā xiāng lǐ shuō fēng nián||听取蛙声一片|tīng qǔ wā shēng yī piàn||七八个星天外|qī bā gè xīng tiān wài||两三点雨山前|liǎng sān diǎn yǔ shān qián||旧时茅店社林边|jiù shí máo diàn shè lín biān||路转溪桥忽见|lù zhuǎn xī qiáo hū xiàn"],
    ["croc", "春日偶成", "程颢", "宋", "🌸", "云淡风轻近午天|yún dàn fēng qīng jìn wǔ tiān||傍花随柳过前川|bàng huā suí liǔ guò qián chuān||时人不识余心乐|shí rén bù shí yú xīn lè||将谓偷闲学少年|jiāng wèi tōu xián xué shào nián"],
    ["xm", "雪梅", "卢梅坡", "宋", "❄️", "梅雪争春未肯降|méi xuě zhēng chūn wèi kěn xiáng||骚人阁笔费评章|sāo rén gé bǐ fèi píng zhāng||梅须逊雪三分白|méi xū xùn xuě sān fēn bái||雪却输梅一段香|xuě què shū méi yī duàn xiāng"],
    ["cjx", "从军行", "王昌龄", "唐", "🏹", "青海长云暗雪山|qīng hǎi cháng yún àn xuě shān||孤城遥望玉门关|gū chéng yáo wàng yù mén guān||黄沙百战穿金甲|huáng shā bǎi zhàn chuān jīn jiǎ||不破楼兰终不还|bù pò lóu lán zhōng bù huán"],
    ["jnflgn", "江南逢李龟年", "杜甫", "唐", "🎶", "岐王宅里寻常见|qí wáng zhái lǐ xún cháng jiàn||崔九堂前几度闻|cuī jiǔ táng qián jǐ dù wén||正是江南好风景|zhèng shì jiāng nán hǎo fēng jǐng||落花时节又逢君|luò huā shí jié yòu féng jūn"],
    ["hs", "寒食", "韩翃", "唐", "🕯️", "春城无处不飞花|chūn chéng wú chù bù fēi huā||寒食东风御柳斜|hán shí dōng fēng yù liǔ xié||日暮汉宫传蜡烛|rì mù hàn gōng chuán là zhú||轻烟散入五侯家|qīng yān sàn rù wǔ hóu jiā"],
    ["syyw", "十五夜望月", "王建", "唐", "🌕", "中庭地白树栖鸦|zhōng tíng dì bái shù qī yā||冷露无声湿桂花|lěng lù wú shēng shī guì huā||今夜月明人尽望|jīn yè yuè míng rén jìn wàng||不知秋思落谁家|bù zhī qiū sī luò shuí jiā"],
    ["ms", "马诗", "李贺", "唐", "🐎", "大漠沙如雪|dà mò shā rú xuě||燕山月似钩|yān shān yuè sì gōu||何当金络脑|hé dāng jīn luò nǎo||快走踏清秋|kuài zǒu tà qīng qiū"],
    ["cwjx", "采薇（节选）", "《诗经》", "先秦", "🌿", "昔我往矣|xī wǒ wǎng yǐ||杨柳依依|yáng liǔ yī yī||今我来思|jīn wǒ lái sī||雨雪霏霏|yǔ xuě fēi fēi"]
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

  if (typeof window !== "undefined") { window.POEMS_EXTRA = LIST; }
  if (typeof module !== "undefined" && module.exports) { module.exports = LIST; }
})(this);
