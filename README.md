# Expo 3D Reader · 立体藏书阁与 Zotero 全息学术决斗卡架

> Open-source 3D spatial e-book reader (`EPUB` / `PDF` / `TXT` / `Markdown`) & **Zotero Yu-Gi-Oh! 3D Holographic Academic Card Deck**, inspired by *Shopify Editions (Expo Mode)* & Renaissance manuscript draftsmanship.

一款融合 **120Hz 透视书架跑道 + 达芬奇手稿空间线框 + Three.js 实体精装书 / 游戏王 3D 全息学术卡牌** 的开源本地阅读器。平时以充满收藏仪式感的三维空间打理藏书与学术文献，点击进入后回归 **纯净无干扰的 2D 专注阅读视图**。

![Zotero 3D 全息学术决斗卡专架](./docs/screenshots/02-zotero-duel-cards.jpg)

---

## 📸 界面实机预览（Screenshots）

| 1. 达芬奇手稿 3D 透视书架跑道 + 右侧精装实体书 | 2. Zotero 论文专架 +「游戏王」3D 全息学术决斗卡 |
| :---: | :---: |
| ![3D 透视书架跑道](./docs/screenshots/01-3d-expo-bookshelf.jpg) | ![Zotero 3D 全息决斗卡](./docs/screenshots/02-zotero-duel-cards.jpg) |
| **3. 一键切换 2D 平铺书架网格 (`~` 快捷键)** | **4. 纯净 2D 阅读器（滚动 / 左右滑动 / 仿真翻页）** |
| ![2D 平铺书架网格](./docs/screenshots/03-2d-shelf-grid.jpg) | ![2D 多模式阅读界面](./docs/screenshots/04-reader-modes.jpg) |

---

## ✨ 核心特性

### 1. 120FPS 空间透视书架跑道（3D Expo Runway ↔ 2D 平铺网格）
- 按键盘 `~` 键或点击顶部按钮，随时在 **3D 倾倒透视跑道** 与 **2D 平铺网格** 间无缝切换。
- 单轨 GPU 矩阵合成（滚轮滚动零 React 重渲染），两侧配有随滚动机械联动的 **达芬奇三维线框装置**（正十二面体、啮合齿轮、空气螺旋桨、扑翼桁架等）与 4 套空间背景主题（达芬奇手稿 / 星轨蓝图 / 极光青空 / 暗金星盘）。
- 选中书籍原位立起，并由动态折线（SVG Leader Line）实时牵引至右侧 Three.js 3D 检视舞台。

### 2. Zotero 论文专架与「游戏王」3D 全息学术卡牌（`09 · Zotero 论文`）
- **严格专架隔离**：左侧索引独立提供 `09 · Zotero 论文` 专架，绝不混入普通电子书分类，顶部支持按 `★ 1区 / TOP`、`Q1 / CCF-A` 及同步来源的 **Zotero 文件夹** 胶囊筛选（内置 4 张高引顶刊示例卡，未安装 Zotero 也可直接体验）。
- **本机 Zotero 文件夹增量同步**：只读连接桌面端 Zotero 本地接口（`127.0.0.1:23119`），支持个人库与群组库分类树选择、按数量增量合并（保留既有阅读进度），同时兼容 Zotero 内置存储与 `attachments:` 根目录链接附件（如坚果云 / ZotFile），也支持离线导入导出的 CSL-JSON 文件。
- **多插件自动解析 & 真实期刊封面抓取**：
  - 自动提取 EasyScholar、茉莉花 (Jasminum)、缥缈 (Ethereal Style)、绿青蛙等插件写入的 **中科院分区（`1区`~`4区` / `TOP`）、JCR 分区（`Q1`~`Q4`）、CCF 等级（`CCF-A/B/C`）与影响因子（`IF`）**，映射 5 档全息闪膜配色与 `2~6 ★` 星级，也支持手动编辑微调实时重铸卡面。
  - 自动按期刊 `ISSN` / 刊名联网拉取并本地缓存 **真实原版期刊封面**（亦可上传论文核心架构图作为自定义卡图）。
- **三层 Z 轴分离的 Three.js 全息卡牌舞台 + 跑道全息投影标题**：
  - 跑道选中论文卡时，卡顶向上投射 **3D 全息悬浮标题与分区面板**，底端前侧悬浮 `[阅读]` 与 `[Zotero]` 快捷入口；
  - 右侧 Three.js 舞台采用物理虹彩薄膜（`MeshPhysicalMaterial` `iridescence` + 碎钻斜向光栅），前层独立三维凸出建模 **通栏标题铭牌、立体五角金星、横向分区铭牌与 `IF` 金属铭牌**，支持拖拽折射彩虹光泽与双击翻转学术法阵卡背。
- **双向阅读与页码级唤醒跳转**：既可在站内直接阅读 PDF 原文，也可在书架或阅读器顶部点击 **「在 Zotero 中打开」**，通过 `zotero://open-pdf/...?page=<当前页码>` 直接唤醒桌面端 Zotero 并精准跳转到同一页。

### 3. 四格式纯净 2D 专注阅读器（支持三种翻页交互模式）
- 原生支持 `.epub`、`.pdf`、`.txt`（自动识别 `UTF-8` / `UTF-16` / 中文 `GB18030` / `GBK` 编码并智能分章）、`.md` / `.markdown`。
- **三种翻页模式一键切换**：
  - **上下滚动**：PDF 支持基于虚拟视口按需渲染的多页连续纵向长卷滚动；流式书籍支持顺滑纵向阅读。
  - **左右滑动**：流式文本基于浏览器原生 CSS 多栏排版实现零截断水平分页，PDF 支持单页聚焦滑动；同时支持 **鼠标/触屏横向拖拽跟手滑动、触控板手势、点击屏幕左右边缘翻页与方向键翻页**，并在章节首尾自动跨章衔接。
  - **仿真翻页**：在水平分页基础上叠加三维透视翻书动效。
- 支持章节目录抽屉（TOC）、阅读进度百分比与页码自动持久化、字号 / 行距 / 版心宽度调节，以及 **亮白 / 暖纸 / 暗夜** 三大护眼主题（PDF 支持暗夜反色护眼）。

---

## 🚀 快速开始

### 环境要求
- **Node.js** `>= 18`
- （可选）**Zotero 7 / 8 桌面端**：若需同步本机真实文献库，请在 Zotero 顶部菜单打开 **「设置 → 高级」**，勾选 **「允许此电脑上的其他应用程序与 Zotero 通信」**。

### 安装与运行

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器（含本机 Zotero 安全只读代理桥）
npm run dev

# 3. 运行单元测试
npm test

# 4. 构建静态生产包 (dist/)
npm run build
```

---

## 📱 安卓手机端 (APK) 与移动端支持

本项目在**完整保留桌面端三栏空间体验**的基础上，原生内置 **Capacitor Android 工程 (`android/`)** 与 **移动端单手触控交互**（3D 书排触控惯性穿梭、底部悬浮藏书坞、上滑式 3D 展台抽屉、刘海屏安全区与安卓物理返回键栈拦截）：

### 方式一：GitHub Actions 云端一键生成 `.apk` 安装包（无需本机安装 Android Studio）
仓库已预置 [`.github/workflows/build-android-apk.yml`](./.github/workflows/build-android-apk.yml) 自动打包工作流：
1. 将代码推送到 GitHub `main` 分支（或在仓库 **Actions → Build Android APK** 页面点击 **Run workflow**）；
2. 构建完成后，在当次 Workflow 底部的 **Artifacts** 中下载 `Expo-3D-Reader-Android-APK`（解压即得 `Expo-3D-Reader-Android.apk`，可直接发给安卓手机安装）；
3. 若推送 `v*` 版本标签（如 `git tag v0.3.0 && git push origin v0.3.0`），工作流会自动创建 **GitHub Release** 并附上 `.apk` 直链。

### 方式二：手机浏览器 PWA 离线安装
若将 `npm run build` 生成的 `dist/` 部署至任意 HTTPS 静态托管（如 Vercel / Cloudflare Pages / GitHub Pages），安卓或 iOS 手机使用浏览器访问并点击 **「添加到主屏幕 / 安装应用」** 即可全屏离线使用。

### 方式三：本地编译 APK（若本机已安装 JDK 21 与 Android SDK）
```bash
npm run android:sync
cd android && ./gradlew assembleDebug
```

---

## ⌨️ 快捷键一览

| 快捷键 | 场景 | 功能说明 |
| :--- | :--- | :--- |
| `~` / `` ` `` | 书架视图 | 一键切换 **3D 透视跑道** 与 **2D 平铺网格** |
| `↑` `↓` `←` `→` / `h` `j` `k` `l` | 书架视图 | 在书排与卡牌矩阵间移动焦点并自动滑行对齐 |
| `Enter` | 书架视图 | 打开当前选中书籍 / 论文进入 2D 阅读器 |
| `←` / `→` / `空格` | 2D 阅读器 | 切换上一页/下一页（滚动模式下切换上一章/下一章） |
| `Esc` | 2D 阅读器 | 关闭目录/设置浮层，或返回 3D 书架 |

---

## 🔒 安全与隐私设计

- **100% 本地存储**：导入的电子书、自定义封面与阅读进度全部保存在浏览器本地 `IndexedDB`（接口抽象于 [`src/storage/storageAdapter.ts`](./src/storage/storageAdapter.ts)，便于无缝迁移至 Tauri v2 桌面端）。
- **零写入只读 Zotero 桥**：`/api/zotero/*` 仅响应本机 `127.0.0.1` 回环的 `GET` 请求，绝不向用户的 `zotero.sqlite` 写入或删除任何数据；读取本地 PDF 时严格通过 Zotero 官方条目元数据校验 `.pdf` 附件路径，杜绝任意文件读取与自定义协议注入。
- **EPUB / Markdown 内容净化**：基于 `DOMPurify` 严格过滤内嵌脚本与危险协议链接。

---

## 📋 更新日志（Changelog）

最新 **v0.3.0** 已上线 **Android 原生客户端（Capacitor APK）、3D 书排手机触屏惯性穿梭、底部悬浮藏书坞与上滑 3D 展台、多空间色温全局同步及四色护眼/三款正文字体排版面板**。完整版本历史请查看 [`CHANGELOG.md`](./CHANGELOG.md)。

---

## 📄 开源许可证

本项目基于 [MIT License](./LICENSE) 开源。
