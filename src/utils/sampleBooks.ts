import JSZip from 'jszip';
import { importBookFile } from '../parsers/bookImporter';
import { storage } from '../storage/storageAdapter';
import { generateBlueprintCover } from './coverGenerator';
import { seedZoteroSamplePapersIfEmpty } from './zoteroSamplePapers';

const SEED_KEY = 'expo_3d_reader_seeded_v6_longscroll';
let seedingPromise: Promise<void> | null = null;

async function buildSampleEpubFile(
  fileName: string,
  title: string,
  author: string,
  accentColor: string,
  chapters: { title: string; paras: string[] }[]
): Promise<File> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  const { blob: coverBlob } = await generateBlueprintCover({
    title,
    author,
    format: 'epub',
    accentColor,
  });
  const coverBuf = await coverBlob.arrayBuffer();
  zip.file('OEBPS/images/cover.jpg', coverBuf);

  const manifestItems = chapters
    .map((_, i) => `<item id="ch${i + 1}" href="ch${i + 1}.xhtml" media-type="application/xhtml+xml"/>`)
    .join('\n    ');
  const spineRefs = chapters.map((_, i) => `<itemref idref="ch${i + 1}"/>`).join('\n    ');
  const navLinks = chapters
    .map((c, i) => `<li><a href="ch${i + 1}.xhtml">${c.title}</a></li>`)
    .join('\n        ');

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:${encodeURIComponent(fileName)}</dc:identifier>
    <dc:title>${title}</dc:title>
    <dc:creator>${author}</dc:creator>
    <dc:language>zh-CN</dc:language>
  </metadata>
  <manifest>
    <item id="cover-img" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    ${manifestItems}
  </manifest>
  <spine>
    ${spineRefs}
  </spine>
</package>`
  );

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <head><title>目录</title></head>
  <body><nav epub:type="toc"><ol>${navLinks}</ol></nav></body>
</html>`
  );

  chapters.forEach((ch, idx) => {
    const bodyHtml = ch.paras.map((p) => `<p>${p}</p>`).join('\n    ');
    zip.file(
      `OEBPS/ch${idx + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>${ch.title}</title></head>
  <body>
    <h1>${ch.title}</h1>
    ${bodyHtml}
  </body>
</html>`
    );
  });

  const epubBlob = await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
  return new File([epubBlob], fileName, { type: 'application/epub+zip' });
}

interface CatalogSeed {
  title: string;
  author: string;
  format: 'txt' | 'md' | 'epub';
  accent?: string;
  chapters: { title: string; paras: string[] }[];
}

const SAMPLE_CATALOG: CatalogSeed[] = [
  {
    title: '深空极坐标纪事',
    author: 'Expo Spatial Press',
    format: 'epub',
    accent: '#1D4ED8',
    chapters: [
      {
        title: '第一章 · 倾倒的地平线',
        paras: [
          '当二维平面向后倾倒四十七度，原本拥挤的信息队列便在羊皮手稿底色上延展为一条通往远方的跑道。视线不再被密集的缩略图阵列迫近，而是沿着透视灭点自然铺开，如同步入一座静谧的夜间藏书长廊。',
          '在跑道两侧，三维多面体与啮合齿轮随着你的手指与滚轮静静运转。每一本被选中的藏书都会脱离平面，在原位轻巧立起，露出微凹的棉宣纸书口、环衬飘口与烫金竹节书脊。',
          '我们习惯了在冰冷的列表里检索文字，却常常忘记翻开一本书之前的停顿与凝视，本身就是阅读的一部分。当封面在暖色聚光灯下投出真实的接触阴影，数字文件便重新拥有了器物的分量。',
          '从立体书架步入阅读内页的那一瞬，三维舞台悄然退隐，只留下温润的素宣或青茗纸底。空间服务于陈列，而留白归还给文字。',
        ],
      },
      {
        title: '第二章 · 1500 米同心圆环',
        paras: [
          '观测站的值班日志总是写在最朴素的纸张上。窗外是缓慢旋转的浑天仪环阵，十二道罗马刻度将极夜切分为均匀的扇区；窗内是一盏色温两千七百开的阅读台灯。',
          '值班员在午夜零点翻开旧笔记本，沿着连续不断的长卷向下读去。没有生硬的翻页打断，章节与章节之间只隔着一道极细的墨色分界线，思绪得以像溪流一样顺着段落滑行。',
          '每当视线越过一节的末尾，顶栏边缘那根一像素半的黄铜进度细线便悄然向前推进一分。你不必刻意记住自己读到了第几页，书卷会替你守住每一处停驻的坐标。',
          '深空航行中最珍贵的奢侈品并非燃料，而是几百册无需联网即可随时展开的旧书。无论身处离线舱室还是通勤途中，字句始终安静地躺在本地存储的方寸之间。',
        ],
      },
      {
        title: '第三章 · 铜浑仪与纸页呼吸',
        paras: [
          '文艺复兴时期的制图师喜欢在海图边缘绘制风向玫瑰与比例尺，因为他们深知：没有尺度的空间会令人眩晕，没有呼吸的排版则会令人疲倦。',
          '一行文字容纳三十五至四十二个汉字时，人眼的扫视节律最为从容；行距舒展至一倍八五以上，上下两行之间便有了容纳目光回落的浅滩。',
          '当你在长卷模式下用拇指轻轻上推屏幕，整部书稿便如同一轴徐徐展开的手卷，从序言一路流淌至终章，再无任何阻滞。',
        ],
      },
    ],
  },
  {
    title: '达芬奇手稿·机械与飞行札记',
    author: '列奥纳多·达·芬奇',
    format: 'epub',
    accent: '#B45309',
    chapters: [
      {
        title: '第一卷 · 论鸟类飞行与翼肋结构',
        paras: [
          '鸟类是遵循数学法则运转的精密器械；人类完全有能力复现这一运动，只需掌握空气阻力与翼面曲率的平衡。观察鸢鸟在上升暖流中的盘旋，你会发现它几乎不曾大幅扑动双翼，仅凭翼尖细微的扭转便能借风扶摇。',
          '当翼面下压时，空气被迅速压缩成致密的楔形升力托举躯干；而在翼面回程抬起之际，外侧飞羽微微分叉，令气流顺畅穿过缝隙以消解向下的阻力。',
          '若以轻韧的冷杉木削制主梁，辅以生丝与上浆亚麻布蒙覆内侧，外缘则仿照羽轴设置可单向闭合的活门，机翼便能在往复运动中兼得推力与轻盈。',
        ],
      },
      {
        title: '第二卷 · 论齿轮擒纵与螺旋升力',
        paras: [
          '若以亚麻布制成宽阔的连续螺旋曲面，并用细密木骨绷紧，使外径达八腕尺以上，一旦由发条或人力快速旋动，此螺旋便会在空气中寻得支点，如螺钉旋入木纹一般盘旋上升。',
          '一切机械之美皆源于力的传递路径清晰可见：主动轮的每一枚齿牙咬合从动轮时，摩擦应当极小，比例应当恒定。将发条释放的急促冲力化作指针与页轮平缓均速的旋转，正是精密擒纵机构的奥义所在。',
          '手稿空白处的每一道三十八度斜向排线，都不是多余的修饰，而是为了在平面纸张上忠实记录光影塑造体积的秩序。',
        ],
      },
      {
        title: '第三卷 · 论透视法与光影渐隐',
        paras: [
          '透视共有三类：其一论物体随距离远近而缩小的几何法则；其二论色彩随空气厚度增加而渐趋清淡的变化；其三论远处轮廓较近处更为柔和含蓄的消隐之理。',
          '将这三重透视置入书房之中，近处的精装书册纤毫毕现，远处的书排隐入温润的暗金雾霭，方寸屏幕遂生出幽深的空间尺度。',
        ],
      },
    ],
  },
  {
    title: 'Expo 3D 阅读器使用与设计手册',
    author: 'Open Source Contributors',
    format: 'md',
    chapters: [
      {
        title: '第一节 · 欢迎来到 3D 空间书房',
        paras: [
          '本阅读器内置 **24 本（共 8 排 × 3 列）** 多格式示例藏书与 **4 张全息学术文献决斗卡**，方便你直接体验大规模书架在 120fps 下的纵深穿梭流畅度。',
          '在桌面端，滚轮上下滑动采用零 React 重渲染的 GPU 矩阵直驱架构；在安卓手机端，单手上下滑动屏幕即可触发惯性滑轨穿梭，轻点书封原位立起，再次轻点即可翻开阅读。',
          '点击顶栏氛围按钮，可在 **手稿金棕、星轨蓝图、极光青黛、暗金星盘** 四套深色空间色温与昼间 **羊皮卷浅色** 之间无缝切换，左右毛玻璃边栏也会同步适配色温。',
        ],
      },
      {
        title: '第二节 · 全书无缝长卷滚动与多翻页模式',
        paras: [
          '进入阅读器后，默认启用 **上下滚动（全书连续长卷）** 模式：整本书的所有章节上下自然衔接，手指一路向下滑动即可顺畅连读，无需在每章末尾手动点击「下一章」。',
          '如果你偏爱传统纸书的分页节奏，也可在右上角「排版」面板中一键切换为 **左右滑动** 或 **仿真翻页**，并自由搭配 **素宣、羊皮、青茗、玄墨** 四色护眼纸底，以及 **书卷衬线、清朗黑体、温润楷书** 三款正文字体。',
          '阅读过程中，顶部栏底部的 `1.5px` 进度细线与副标题会随你的滚动位置实时更新；随时切回书架再重新打开，都会精准回到上次停下的章节与段落。',
        ],
      },
    ],
  },
  {
    title: '神圣比例 · 多面体几何图谱',
    author: '卢卡·帕乔利 / 达芬奇绘',
    format: 'epub',
    accent: '#9F1239',
    chapters: [
      {
        title: '第一章 · 黄金分割率 φ 的几何构造',
        paras: [
          '一线段分为大小两段，若全长与大段之比等于大段与小段之比，即得神圣比例 1.61803。此比例既见于五角星的对角交点，亦潜藏于鹦鹉螺壳的等角螺线与书页版心的留白之中。',
          '正十二面体由十二个正五边形围合而成，正二十面体则由二十个正三角形构成；二者互为对偶，其顶点坐标皆暗合三组互相垂直的黄金矩形。',
          '用镂空木框法绘制正多面体时，前后棱线虚实相生，观者无需转动纸面，便能一眼洞悉其内部中空的立体秩序。',
        ],
      },
      {
        title: '第二章 · 书页版心与古典留白法则',
        paras: [
          '中世纪抄本与文艺复兴印本之所以历久耐看，秘诀在于天头、地脚、订口与切口遵循严谨的九宫对角线比例。文字从不填满纸缘，四周宽裕的留白既是手指持握之处，也是目光休憩之所。',
        ],
      },
    ],
  },
  {
    title: '古典山水散文选',
    author: '陶渊明 / 苏轼 / 柳宗元',
    format: 'txt',
    chapters: [
      {
        title: '第一章 桃花源记',
        paras: [
          '晋太元中，武陵人捕鱼为业。缘溪行，忘路之远近。忽逢桃花林，夹岸数百步，中无杂树，芳草鲜美，落英缤纷。渔人甚异之，复前行，欲穷其林。',
          '林尽水源，便得一山，山有小口，仿佛若有光。便舍船，从口入。初极狭，才通人。复行数十步，豁然开朗。土地平旷，屋舍俨然，有良田、美池、桑竹之属。阡陌交通，鸡犬相闻。其中往来种作，男女衣着，悉如外人。黄发垂髫，并怡然自乐。',
          '见渔人，乃大惊，问所从来。具答之。便要还家，设酒杀鸡作食。村中闻有此人，咸来问讯。自云先世避秦时乱，率妻子邑人来此绝境，不复出焉，遂与外人间隔。问今是何世，乃不知有汉，无论魏晋。',
          '既出，得其船，便扶向路，处处志之。及郡下，诣太守，说如此。太守即遣人随其往，寻向所志，遂迷，不复得路。',
        ],
      },
      {
        title: '第二章 记承天寺夜游',
        paras: [
          '元丰六年十月十二日夜，解衣欲睡，月色入户，欣然起行。念无与为乐者，遂至承天寺寻张怀民。怀民亦未寝，相与步于中庭。',
          '庭下如积水空明，水中藻、荇交横，盖竹柏影也。何夜无月？何处无竹柏？但少闲人如吾两人者耳。',
        ],
      },
      {
        title: '第三章 小石潭记',
        paras: [
          '从小丘西行百二十步，隔篁竹，闻水声，如鸣珮环，心乐之。伐竹取道，下见小潭，水尤清冽。全石以为底，近岸，卷石底以出，为坻，为屿，为嵁，为岩。青树翠蔓，蒙络摇缀，参差披拂。',
          '潭中鱼可百许头，皆若空游无所依。日光下澈，影布石上，佁然不动；俶尔远逝，往来翕忽，似与游者相乐。',
          '潭西南而望，斗折蛇行，明灭可见。其岸势犬牙差互，不可知其源。坐潭上，四面竹树环合，寂寥无人，凄神寒骨，悄怆幽邃。以其境过清，不可久居，乃记之而去。',
        ],
      },
    ],
  },
  {
    title: '孙子兵法·十三篇精校',
    author: '孙武',
    format: 'txt',
    chapters: [
      {
        title: '第一章 始计篇',
        paras: [
          '孙子曰：兵者，国之大事，死生之地，存亡之道，不可不察也。故经之以五事，校之以计，而索其情：一曰道，二曰天，三曰地，四曰将，五曰法。',
        ],
      },
      {
        title: '第二章 谋攻篇',
        paras: [
          '是故百战百胜，非善之善者也；不战而屈人之兵，善之善者也。知彼知己，百战不殆。',
        ],
      },
    ],
  },
  {
    title: '天工开物·造物图考',
    author: '宋应星',
    format: 'txt',
    chapters: [
      {
        title: '第一章 乃粒·农耕水利',
        paras: [
          '天覆地载，物数号万，而事亦因之，曲成而不遗。岂人力也哉？筒车激水、风车扬谷，皆顺物理而巧借自然之力。',
        ],
      },
      {
        title: '第二章 杀青·造纸术详考',
        paras: [
          '斩竹漂塘，煮楻足火，荡料入帘，覆帘压纸，透火焙干——片纸非容易，措手七十二道方成书卷。',
        ],
      },
    ],
  },
  {
    title: '梦溪笔谈·格物卷',
    author: '沈括',
    format: 'txt',
    chapters: [
      {
        title: '第一章 活板印刷术',
        paras: [
          '庆历中，有布衣毕昇，又为活板。其法用胶泥刻字，薄如钱唇，每字为一印，火烧令坚。若印数十百千本，则极为神速。',
        ],
      },
      {
        title: '第二章 指南针与磁偏角',
        paras: [
          '方家以磁石磨针锋，则能指南，然常微偏东，不全南也。水浮多荡摇，指爪及碗唇上皆可为之，运转尤速。',
        ],
      },
    ],
  },
  {
    title: '三维透视书架渲染性能手记',
    author: 'Spatial UI Lab',
    format: 'md',
    chapters: [
      {
        title: '第一节 · 为什么滚动必须脱离 React 渲染树',
        paras: [
          '在 60Hz~120Hz 的连续滚轮阻尼动画中，若每一帧都触发组件状态重绘，DOM diff 与大面积 SVG 重排会迅速吞噬帧预算。',
          '通过将滚动偏移保持在原生引用中，直接驱动 GPU 合成层 `translate3d` 与持久 WebGL 上下文，即使藏书上百册也能稳守满帧。',
        ],
      },
    ],
  },
  {
    title: '营造法式·大木作制度',
    author: '李诫',
    format: 'txt',
    chapters: [
      {
        title: '第一章 材分八等',
        paras: [
          '凡构屋之制，皆以材为祖。材有八等，度屋之大小，因而用之。斗栱层叠出跳，既承屋檐深远之重，亦成空间韵律之美。',
        ],
      },
    ],
  },
  {
    title: '几何原本·第一卷公理与命题',
    author: '欧几里得 / 徐光启译',
    format: 'epub',
    accent: '#0E7490',
    chapters: [
      {
        title: '第一章 · 界说与公设',
        paras: [
          '点者，无分。线者，有长无广。面者，止有长有广。凡自一点至他点，皆可引一直线；以任一心、任一距离，皆可作一圆。',
        ],
      },
      {
        title: '第二章 · 勾股毕达哥拉斯命题',
        paras: [
          '凡直角三角形，直角所对弦上所作正方形之面积，必等于夹直角两股上所作两正方形面积之和。',
        ],
      },
    ],
  },
  {
    title: '前赤壁赋与后赤壁赋',
    author: '苏轼',
    format: 'txt',
    chapters: [
      {
        title: '第一章 前赤壁赋',
        paras: [
          '壬戌之秋，七月既望，苏子与客泛舟游于赤壁之下。清风徐来，水波不兴。举酒属客，诵明月之诗，歌窈窕之章。',
          '惟江上之清风，与山间之明月，耳得之而为声，目遇之而成色，取之无禁，用之不竭，是造物者之无尽藏也。',
        ],
      },
    ],
  },
  {
    title: '庄子·内篇逍遥游与齐物论',
    author: '庄周',
    format: 'txt',
    chapters: [
      {
        title: '第一章 逍遥游',
        paras: [
          '北冥有鱼，其名为鲲。鲲之大，不知其几千里也；化而为鸟，其名为鹏。鹏之背，不知其几千里也；怒而飞，其翼若垂天之云。',
        ],
      },
    ],
  },
  {
    title: '道德经·道篇与德篇选读',
    author: '老聃',
    format: 'txt',
    chapters: [
      {
        title: '第一章 道可道非常道',
        paras: [
          '道可道，非常道；名可名，非常名。无名天地之始，有名万物之母。故常无欲，以观其妙；常有欲，以观其徼。',
          '三十辐共一毂，当其无，有车之用。埏埴以为器，当其无，有器之用。凿户牖以为室，当其无，有室之用。',
        ],
      },
    ],
  },
  {
    title: '观星台手札·灵宪浑天录',
    author: '张衡',
    format: 'txt',
    chapters: [
      {
        title: '第一章 灵宪序',
        paras: [
          '昔在先王，将步天路，用定灵轨。寻绪本元，先准之于浑体，是为正仪立度。浑天如鸡子，天体圆如弹丸，地如鸡中黄。',
        ],
      },
    ],
  },
  {
    title: '兰亭集序与归去来兮辞',
    author: '王羲之 / 陶渊明',
    format: 'txt',
    chapters: [
      {
        title: '第一章 兰亭集序',
        paras: [
          '永和九年，岁在癸丑，暮春之初，会于会稽山阴之兰亭，修禊事也。群贤毕至，少长咸集。此地有崇山峻岭，茂林修竹。',
          '仰观宇宙之大，俯察品类之盛，所以游目骋怀，足以极视听之娱，信可乐也。',
        ],
      },
    ],
  },
  {
    title: '岳阳楼记与醉翁亭记',
    author: '范仲淹 / 欧阳修',
    format: 'txt',
    chapters: [
      {
        title: '第一章 岳阳楼记',
        paras: [
          '予观夫巴陵胜状，在洞庭一湖。衔远山，吞长江，浩浩汤汤，横无际涯；朝晖夕阴，气象万千。',
        ],
      },
    ],
  },
  {
    title: '滕王阁序·秋水长天',
    author: '王勃',
    format: 'txt',
    chapters: [
      {
        title: '第一章 滕王阁序',
        paras: [
          '时维九月，序属三秋。潦水尽而寒潭清，烟光凝而暮山紫。落霞与孤鹜齐飞，秋水共长天一色。渔舟唱晚，响穷彭蠡之滨。',
        ],
      },
    ],
  },
  {
    title: '山海经·南山经与海外经',
    author: '先秦佚名',
    format: 'txt',
    chapters: [
      {
        title: '第一章 南山经首',
        paras: [
          '南山经之首曰䧿山。其首曰招摇之山，临于西海之上，多桂，多金玉。有草焉，其状如韭而青华，其名曰祝余，食之不饥。',
        ],
      },
    ],
  },
  {
    title: '考工记·百工审曲面势',
    author: '先秦齐人',
    format: 'txt',
    chapters: [
      {
        title: '第一章 国有六职',
        paras: [
          '天有时，地有气，材有美，工有巧，合此四者，然后可以为良。审曲面势，以饬五材，以辨民器，谓之百工。',
        ],
      },
    ],
  },
  {
    title: '周髀算经·晷影测天录',
    author: '汉代算学汇编',
    format: 'txt',
    chapters: [
      {
        title: '第一章 商高论矩',
        paras: [
          '昔者周公问于商高曰：窃闻乎大夫善数也，请问古者包牺立周天历度。商高曰：数之法出于圆方，圆出于方，方出于矩。',
          '平矩以正绳，偃矩以望高，覆矩以测深，卧矩以知远，环矩以为圆，合矩以为方。',
        ],
      },
    ],
  },
  {
    title: '徐霞客游记·黄山天都峰日记',
    author: '徐弘祖',
    format: 'txt',
    chapters: [
      {
        title: '第一章 游黄山日记',
        paras: [
          '初四日，十五里，至汤口。五里，至汤寺，浴于汤池。扶杖望朱砂庵而登，十里，上黄泥冈。向时云里诸峰，渐渐透出，亦渐渐落吾杖底。',
        ],
      },
    ],
  },
  {
    title: 'Tauri v2 跨平台桌面打包指南',
    author: 'Expo Architecture Docs',
    format: 'md',
    chapters: [
      {
        title: '第一节 · 接入本地文件系统适配器',
        paras: [
          '本项目的数据读写已完全抽象为 `StorageAdapter` 接口。当使用 Tauri 打包 macOS / Windows 客户端时，只需将该接口指向本地目录即可管理海量电子书库。',
        ],
      },
    ],
  },
  {
    title: 'WebGL 线框与手稿美学技术白皮书',
    author: 'Graphics Engineering',
    format: 'md',
    chapters: [
      {
        title: '第一节 · 混合 CSS 3D 与双画布管线',
        paras: [
          '通过将书架文字保留在浏览器原生字体排版层，同时使用轻量 Three.js 线框几何体渲染两侧机械长廊与右侧六面体实体书，兼顾了 100% 字体锐利度与立体空间纵深。',
        ],
      },
    ],
  },
];

function buildCatalogFile(item: CatalogSeed): Promise<File> | File {
  if (item.format === 'epub') {
    return buildSampleEpubFile(
      `${item.title}.epub`,
      item.title,
      item.author,
      item.accent ?? '#1D4ED8',
      item.chapters
    );
  }

  if (item.format === 'md') {
    const mdBody = item.chapters
      .map((c) => `# ${c.title}\n\n${c.paras.join('\n\n')}`)
      .join('\n\n');
    const md = `---\ntitle: ${item.title}\nauthor: ${item.author}\n---\n\n${mdBody}\n`;
    return new File([md], `${item.title}.md`, { type: 'text/markdown' });
  }

  const txtBody = item.chapters
    .map((c) => `${c.title}\n\n${c.paras.join('\n\n')}`)
    .join('\n\n');
  return new File([txtBody], `${item.title}.txt`, { type: 'text/plain;charset=utf-8' });
}

export function seedSampleBooksIfEmpty(): Promise<void> {
  if (seedingPromise) return seedingPromise;
  seedingPromise = (async () => {
    try {
      await seedZoteroSamplePapersIfEmpty();
      if (localStorage.getItem(SEED_KEY) === '1') return;

      const existing = await storage.listBooks();
      const seenTitles = new Set<string>();

      for (const b of existing) {
        if (b.isSample && seenTitles.has(b.title)) {
          await storage.deleteBook(b.id);
        } else {
          seenTitles.add(b.title);
          // Upgrade existing sample books (without user custom covers) to refreshed multi-chapter content & covers!
          if (b.isSample) {
            const matchingSeed = SAMPLE_CATALOG.find((s) => s.title === b.title);
            const freshFile = matchingSeed
              ? await buildCatalogFile(matchingSeed)
              : ((await storage.getBookFile(b.id)) ?? new Blob(['']));
            const nextMetricLabel = matchingSeed
              ? `${matchingSeed.chapters.length} 章 · ${matchingSeed.chapters.reduce(
                  (sum, c) => sum + c.paras.join('').length,
                  0
                )} 字`
              : b.metricLabel;
            if (!b.hasCustomCover) {
              const refreshed = await generateBlueprintCover({
                title: b.title,
                author: b.author,
                format: b.format,
              });
              await storage.saveBook(
                {
                  ...b,
                  accentColor: refreshed.accentColor,
                  fileSize: freshFile.size,
                  metricLabel: nextMetricLabel,
                },
                freshFile,
                refreshed.blob
              );
            } else if (matchingSeed) {
              await storage.saveBookFile(b.id, freshFile);
              await storage.updateBookMeta(b.id, {
                fileSize: freshFile.size,
                metricLabel: nextMetricLabel,
              });
            }
          }
        }
      }

      localStorage.setItem(SEED_KEY, '1');

      // Seed missing sample books in reverse order so item[0] has the newest timestamp and sits at Row 1 Col 1!
      const missing = [...SAMPLE_CATALOG].reverse().filter((item) => !seenTitles.has(item.title));
      const baseTime = Date.now() - missing.length * 100;

      for (let i = 0; i < missing.length; i++) {
        const item = missing[i];
        const file = await buildCatalogFile(item);
        const meta = await importBookFile(file, { isSample: true });
        await storage.updateBookMeta(meta.id, { addedAt: baseTime + i * 100 });
      }
    } catch (err) {
      console.warn('Sample seeding skipped:', err);
    } finally {
      seedingPromise = null;
    }
  })();
  return seedingPromise;
}
