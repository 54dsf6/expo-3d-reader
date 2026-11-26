# Zotero 论文专架与「游戏王」3D 全息学术卡牌设计方案

- **日期**：2026-11-26
- **状态**：已实现（Implemented）
- **所属项目**：Expo 3D Reader 扩展模块

---

## 1. 功能意图与目标（Intent & Goals）

在现有 3D 空间阅读器中新增独立的 **「Zotero 论文」专架分类**，将用户的学术文献库转化为充满收藏感与互动仪式感的 **「游戏王（Yu-Gi-Oh!）全息稀有度立体卡牌」**：

1. **独立分类隔离与本机 Zotero 按文件夹/增量同步**：
   - **严格专架隔离（Builder Call）**：左侧索引栏新增独立的 `09 · Zotero 论文` 专架（高亮金色卡标）。`category === 'zotero'` 的论文条目**仅在 `Zotero 论文` 专架内展示与计数**，绝不混入普通电子书的 `全部藏书 / 未读 / PDF 专架`，防止几百篇文献淹没日常藏书；在 `Zotero 论文` 专架顶部提供子筛选胶囊（`全部论文`、`1区 / TOP`、`Q1 / CCF-A`、及同步来源的 Zotero 文件夹筛选）。
   - **支持选定 Zotero 文件夹（Collections）与数量上限同步（Builder Call）**：点击 `[同步本机 Zotero]` 打开轻量同步面板，自动拉取桌面端 Zotero 的文件夹树（`/api/zotero/collections`，同时兼容个人库 `users/0` 与群组库 `groups/:groupId`），支持选择**指定 Zotero 分类文件夹**或**最近更新文献（可选 30 / 100 / 全部）**进行增量合并同步（已同步条目按 `itemKey` 更新元数据并保留阅读进度，用户若在 Zotero 中新增了真实文献则可一键隐藏或移除内置的 4 张顶刊示例卡）。
   - 同时兼容 Zotero 内置存储附件（`imported_file`）与坚果云/ZotFile 链接附件（`linked_file`），按需流式拉取本地 PDF 原文并在首次阅读时缓存至 IndexedDB。
   - 内置 4 张经典高引顶刊示例论文卡（涵盖 `Nature`、`CVPR`、`NeurIPS`、`Science`），确保未打开桌面 Zotero 或访问静态网页 Demo 时也能切入 `Zotero 论文` 专架即刻体验完整抽卡与阅读流程。

2. **双向阅读与一键唤醒桌面 Zotero**：
   - **站内直接阅读**：点击「网页阅读」使用站内纯净 2D PDF 阅读器直接阅读论文全文（支持暗夜反色护眼、缩放与页码记忆）；按需首次打开时从本机 Zotero 拉取 PDF 并缓存至本地 IndexedDB。
   - **联动打开 Zotero**：在右侧卡牌面板及站内阅读器顶部同时提供 **「在 Zotero 中打开」** 按钮：
     - 若存在 PDF 附件 `attachmentKey`，触发 `zotero://open-pdf/library/items/<attachmentKey>?page=<当前阅读页码>`，直接唤醒桌面 Zotero 并跳转到同一页；
     - 若无附件或为群组条目，自动适配 `zotero://open-pdf/groups/<groupId>/items/<attachmentKey>` 或回退 `zotero://select/library/items/<itemKey>` 定位选中该文献。

3. **自动解析分区插件数据 + 3D 游戏王立体卡面**：
   - **多插件兼容解析器**：自动从 Zotero 条目的 `extra` 字段与 `tags` 标签中提取主流插件（EasyScholar、茉莉花 Jasminum、缥缈 Ethereal Style、绿青蛙等）写入的**中科院分区（`1区`~`4区` / `TOP`）、JCR 分区（`Q1`~`Q4`）、CCF 等级（`CCF-A/B/C`）与影响因子（`IF`）**；缺失时回退内置常见期刊词典，并允许用户在编辑弹窗手动微调分区与 IF。
   - **选中时的多层 3D 浮雕全息卡牌**：
     - **跑道原位立起**：当选中论文卡时，卡框呈现对应分区的罕贵度金属/全息光泽，头顶与卡角立体浮出 **`[★ 1区 TOP · Q1]`** 与 **`[IF 64.8]`** 悬浮铭牌，并附带快捷 `[阅读]` / `[Zotero]` 入口。
     - **右侧 Three.js 3D 游戏王展示台（`<PaperDuelCard3D />`）**：当选中条目为 Zotero 论文时，右侧舞台自动从“精装厚书”切换为**三层 Z 轴分离的 3D 全息学术决斗卡**：
       1. **底层罕贵度卡板与虹彩闪膜**：使用 `THREE.MeshPhysicalMaterial` 的物理虹彩薄膜（`iridescence` + `clearcoat`），根据分区映射罕贵度配色（`1区/Q1 TOP` 鎏金碎钻闪、`1区/Q1` 皇家金闪、`2区/Q2` 秘银闪、`3区/Q3` 蓝宝石闪、`4区/预印本` 翡翠青铜魔法卡），拖拽旋转时卡面掠过真实彩虹镭射折光；背面绘制学术法阵卡背。
       2. **中层论文卡图窗**：镶嵌论文首页缩略图（同样支持用户点击「自定义卡图」上传论文核心架构图作为卡面主图！）。
       3. **前层 Z 轴立体悬浮部件（真实三维凸出！）**：在卡面前方 `Z +0.10 ~ +0.14` 处独立悬浮建模 **3D 立体等级金星阵列（`★` 数量随分区 2~6 星变化）**、**右上角立体分区属性球（`1区` / `Q1`）** 以及 **右下角凸出金属攻击力铭牌（`IF 64.8`）**，转动卡牌时与底卡产生鲜明的前后立体视差。

---

## 2. 非目标与约束（Non-Goals & Constraints）

- **不做反向修改 Zotero 数据库**：仅读取本机 Zotero 文献与附件并通过 `zotero://` 唤醒客户端，不向用户的 Zotero 库写入或删除数据，确保学术文献库 100% 安全。
- **安全性约束**：Vite 本地转发桥 `/api/zotero/*` 仅绑定 `127.0.0.1` 本地请求；读取本地链接 PDF 时，严格向 `127.0.0.1:23119/api/users/0/items/:attachmentKey` 实时查询校验该附件的 `enclosure.href`（仅允许读取 Zotero 官方返回且后缀为 `.pdf` 的文件路径，绝不接受前端传入任意磁盘路径），杜绝任意文件读取风险。
- **性能约束**：复用现有的单实例 WebGL 策略与 120Hz 单轨跑道，不增加跑道滚动开销。

---

## 3. 数据结构与模块划分

### 3.1 `BookMeta` 扩展字段（`src/types.ts`）
```ts
export type PaperRarity = 'gold-secret' | 'ultra-gold' | 'silver-rare' | 'sapphire-rare' | 'emerald-spell';

export interface ZoteroPaperMeta {
  itemKey: string;              // Zotero 父条目 8 位 Key
  attachmentKey?: string;       // PDF 附件 8 位 Key（用于 zotero://open-pdf 与按需拉取 PDF）
  libraryType?: 'user' | 'group';
  groupId?: number;
  publicationTitle?: string;    // 期刊或会议简称（如 Nature, CVPR）
  year?: string;
  doi?: string;
  quartile?: string;            // 如 "1区 TOP" / "Q1" / "CCF-A"
  jcrQuartile?: string;         // 如 "Q1"
  casQuartile?: string;         // 如 "1区"
  impactFactor?: number;        // 如 64.8
  isTop?: boolean;
  starLevel: number;            // 2 ~ 6 颗立体星
  rarity: PaperRarity;
}
```
在 `BookMeta` 上增加可选字段 `category?: 'book' | 'zotero'` 与 `zotero?: ZoteroPaperMeta`，与既有 `StorageAdapter`（IndexedDB）完全向后兼容。

### 3.2 新增与改动文件清单
1. `vite.config.ts`：新增 `zoteroLocalBridgePlugin` 本地中间件（提供 `/api/zotero/ping`、`/api/zotero/items`、`/api/zotero/file/:attachmentKey` 三个只读安全代理端点）。
2. `src/parsers/zoteroParser.ts`：实现分区插件正则提取器（解析 `extra` 与 `tags` 中的中科院分区、JCR 分区、CCF 等级、影响因子 `IF`）、内置主流期刊词典兜底、Zotero JSON 导入器、以及 `buildZoteroDeepLink(meta, currentPage)` 协议生成器。
3. `src/utils/duelCardGenerator.ts`：为无首页缩略图或刚同步尚未打开 PDF 的论文生成高辨识度「游戏王学术卡图」缩略封面，供跑道与 2D 网格直接展示。
4. `src/components/PaperDuelCard3D.tsx`：右侧 Three.js 三层立体浮雕游戏王全息卡牌组件（物理虹彩 `iridescence` 闪膜 + Z 轴悬浮立体等级金星、分区徽章与 `IF` 金属铭牌 + 双击翻转卡背）。
5. `src/components/ExpoBookshelf.tsx`、`src/components/RunwayBookSlot.tsx`、`src/components/Reader2DView.tsx`：
   - 左侧索引新增 `Zotero 论文` 专架与「同步本机 Zotero」状态按钮；
   - 跑道立起时展示立体分区与 `IF` 悬浮铭牌；
   - 右侧面板与站内 PDF 阅读器顶部新增「在 Zotero 打开（同步当前页码）」按钮及分区/IF 编辑支持。
