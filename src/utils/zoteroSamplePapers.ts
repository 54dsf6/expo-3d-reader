import type { BookMeta, ZoteroPaperMeta } from '../types';
import { formatZoteroMetricLabel } from '../parsers/zoteroParser';
import { storage } from '../storage/storageAdapter';
import { buildSampleAcademicPdfBlob, generateDuelCardCover } from './duelCardGenerator';

const ZOTERO_SEED_KEY = 'expo_3d_reader_zotero_seeded_v1';

interface SampleZoteroSeed {
  id: string;
  title: string;
  author: string;
  zotero: ZoteroPaperMeta;
  abstractEn: string;
  summaryZh: string;
  highlights: string[];
}

const SAMPLE_ZOTERO_PAPERS: SampleZoteroSeed[] = [
  {
    id: 'zotero-sample-nature-alphafold',
    title: 'Highly accurate protein structure prediction with AlphaFold',
    author: 'John Jumper, Demis Hassabis et al.',
    zotero: {
      itemKey: 'NAT21AF2',
      attachmentKey: 'PDFNAT21',
      libraryType: 'user',
      collectionNames: ['AI for Science', '顶刊精选'],
      publicationTitle: 'Nature',
      year: '2021',
      doi: '10.1038/s41586-021-03819-2',
      abstractNote:
        'AlphaFold2 融合几何演化约束与 Evoformer 注意力架构，首次在原子级精度上破解困扰生物学界五十年的蛋白质三维折叠难题。',
      quartile: '1区 TOP · Q1',
      jcrQuartile: 'Q1',
      casQuartile: '1区',
      impactFactor: 64.8,
      isTop: true,
      starLevel: 6,
      rarity: 'gold-secret',
    },
    abstractEn:
      'Proteins are essential to life, and understanding their structure can facilitate a mechanistic understanding of their function. Here we provide the first computational method that can regularly predict protein structures with atomic accuracy even in cases in which no similar structure is known.',
    summaryZh:
      '本文提出全新的深度学习蛋白质结构预测系统 AlphaFold2，在 CASP14 国际盲测中实现了中位骨架误差仅 0.96 Å 的原子级精度，将多序列比对演化信息与三维等变结构模块深度耦合。',
    highlights: [
      '提出 Evoformer 双轨注意力机制，联合交换多序列比对（MSA）与氨基酸残基对几何图表示。',
      '引入 SE(3) 等变结构模块（Invariant Point Attention），直接端到端回归三维原子坐标。',
    ],
  },
  {
    id: 'zotero-sample-neurips-transformer',
    title: 'Attention Is All You Need',
    author: 'Ashish Vaswani, Noam Shazeer et al.',
    zotero: {
      itemKey: 'NIPS17TR',
      attachmentKey: 'PDFNIP17',
      libraryType: 'user',
      collectionNames: ['Foundation Models', '顶刊精选'],
      publicationTitle: 'NeurIPS',
      year: '2017',
      doi: '10.48550/arXiv.1706.03762',
      abstractNote:
        '完全摒弃循环与卷积结构，仅凭多头自注意力机制（Multi-Head Self-Attention）构建 Transformer，奠定当代大语言模型基石。',
      quartile: 'CCF-A · TOP · Q1',
      jcrQuartile: 'Q1',
      ccfRank: 'CCF-A',
      impactFactor: 28.5,
      isTop: true,
      starLevel: 6,
      rarity: 'gold-secret',
    },
    abstractEn:
      'The dominant sequence transduction models are based on complex recurrent or convolutional neural networks. We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.',
    summaryZh:
      '提出彻底摒弃 RNN 循环依赖的纯自注意力架构 Transformer，通过缩放点积注意力与多头并行子空间映射实现高并行训练与长程语义建模，开启预训练基础模型时代。',
    highlights: [
      'Scaled Dot-Product Attention 与 Multi-Head Attention 使序列任意位置交互路径缩短至 O(1)。',
      '正弦/余弦位置编码与残差层归一化结合，兼具海量语料并行吞吐与卓越泛化能力。',
    ],
  },
  {
    id: 'zotero-sample-science-graphcast',
    title: 'Learning skillful medium-range global weather forecasting',
    author: 'Remi Lam, Alvaro Sanchez-Gonzalez et al.',
    zotero: {
      itemKey: 'SCI23GC1',
      attachmentKey: 'PDFSCI23',
      libraryType: 'user',
      collectionNames: ['AI for Science', '顶刊精选'],
      publicationTitle: 'Science',
      year: '2023',
      doi: '10.1126/science.adi2336',
      abstractNote:
        'GraphCast 基于多尺度二十面体图神经网络，在单机一分钟内生成全球 0.25° 未来十天高精度气象预报，全面超越传统数值天气预报。',
      quartile: '1区 TOP · Q1',
      jcrQuartile: 'Q1',
      casQuartile: '1区',
      impactFactor: 56.9,
      isTop: true,
      starLevel: 6,
      rarity: 'gold-secret',
    },
    abstractEn:
      'Global medium-range weather forecasting is critical to decision-making across societal and economic domains. We introduce GraphCast, a machine learning-based method trained directly from reanalysis data that predicts hundreds of weather variables over 10 days at 0.25 degree resolution globally in under one minute.',
    summaryZh:
      'GraphCast 采用编码-多尺度网格图消息传递-解码架构，在欧洲中期天气预报中心（ECMWF）ERA5 历史再分析数据上训练，在 90% 以上的气象评估目标与气旋路径预测上超越 HRES 数值系统。',
    highlights: [
      '构建六级细分二十面体多尺度球面图（Multi-Mesh），均匀覆盖全球经纬极区无畸变。',
      '单台 TPU v4 仅需 60 秒即可推演全球未来 10 天高分辨率大气状态场。',
    ],
  },
  {
    id: 'zotero-sample-cvpr-resnet',
    title: 'Deep Residual Learning for Image Recognition',
    author: 'Kaiming He, Xiangyu Zhang, Shaoqing Ren, Jian Sun',
    zotero: {
      itemKey: 'CVPR16RN',
      attachmentKey: 'PDFCVP16',
      libraryType: 'user',
      collectionNames: ['Computer Vision', '顶刊精选'],
      publicationTitle: 'CVPR',
      year: '2016',
      doi: '10.1109/CVPR.2016.90',
      abstractNote:
        '引入恒等快捷连接（Identity Shortcut）残差学习框架 ResNet，彻底解决极深神经网络退化难题，斩获 CVPR 最佳论文。',
      quartile: 'CCF-A · Q1',
      jcrQuartile: 'Q1',
      ccfRank: 'CCF-A',
      impactFactor: 19.2,
      isTop: false,
      starLevel: 5,
      rarity: 'ultra-gold',
    },
    abstractEn:
      'Deeper neural networks are more difficult to train. We present a residual learning framework to ease the training of networks that are substantially deeper than those used previously. We explicitly reformulate the layers as learning residual functions with reference to the layer inputs.',
    summaryZh:
      '针对深度卷积网络随层数加深出现的训练退化现象，提出残差映射 F(x) + x 恒等跳连结构，成功训练高达 152 层的极深视觉骨干网络并横扫 ImageNet 与 COCO 多项冠军。',
    highlights: [
      '零额外参数与计算开销的恒等跨层跳连（Identity Shortcut），畅通反向传播梯度流。',
      '残差连接思想成为后续 Transformer、Diffusion UNet 等几乎全部现代深度模型的通用基础组件。',
    ],
  },
];

export async function seedZoteroSamplePapersIfEmpty(): Promise<void> {
  try {
    if (localStorage.getItem(ZOTERO_SEED_KEY) === '1') return;

    const existing = await storage.listBooks();
    const existingIds = new Set(existing.map((b) => b.id));
    const baseTime = Date.now();

    for (let i = 0; i < SAMPLE_ZOTERO_PAPERS.length; i++) {
      const seed = SAMPLE_ZOTERO_PAPERS[i];
      if (existingIds.has(seed.id)) continue;

      const pdfBlob = await buildSampleAcademicPdfBlob({
        title: seed.title,
        author: seed.author,
        venue: seed.zotero.publicationTitle || 'Journal',
        year: seed.zotero.year || '2024',
        doi: seed.zotero.doi || '',
        quartile: seed.zotero.quartile || 'Q1',
        impactFactor: seed.zotero.impactFactor,
        abstractEn: seed.abstractEn,
        summaryZh: seed.summaryZh,
        highlights: seed.highlights,
      });

      const { blob: coverBlob, accentColor } = await generateDuelCardCover({
        title: seed.title,
        author: seed.author,
        zotero: seed.zotero,
      });

      const addedAt = baseTime - i * 100;
      const meta: BookMeta = {
        id: seed.id,
        title: seed.title,
        author: seed.author,
        description: seed.zotero.abstractNote,
        format: 'pdf',
        category: 'zotero',
        zotero: seed.zotero,
        fileSize: pdfBlob.size,
        metricLabel: formatZoteroMetricLabel(seed.zotero),
        thicknessRatio: 0.14,
        accentColor,
        hasBuiltInCover: true,
        hasCustomCover: false,
        progress: {
          percentage: 0,
          chapterIndex: 0,
          scrollRatio: 0,
          pdfPage: 1,
          pdfScale: 1.15,
          updatedAt: addedAt,
        },
        status: 'unread',
        isSample: true,
        addedAt,
      };

      await storage.saveBook(meta, pdfBlob, coverBlob);
    }

    localStorage.setItem(ZOTERO_SEED_KEY, '1');
  } catch (err) {
    console.warn('Zotero sample seeding skipped:', err);
  }
}
