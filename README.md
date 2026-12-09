# 行记 · 个人工作台

面向 **iPhone、iPad 与安卓平板** 的纯前端离线个人工作台（PWA）。  
**免登录打开即用，所有工作进展与项目记录直接存储在用户自己的设备（IndexedDB）中**，不依赖云端数据库，断网也能完整读写与导出。

## 核心设计

- **数据完全归用户本机所有**：使用浏览器原生 IndexedDB 存储记录与项目，自动申请 `navigator.storage.persist()` 防清理保护；提供「本机数据与换机」面板，支持一键导出 JSON 备份、**智能合并导入**（方便手机与平板互传合并）与**完全覆盖还原**。
- **真正离线可用 PWA**：静态导出产物配合 Service Worker 缓存应用外壳与静态资源，在 iPhone Safari / 安卓 Chrome「添加到主屏幕」后，飞行模式下也能秒开、记录、编辑和导出。
- **「行记 · 砚纸」视觉系统**：温润宣纸底色 + 墨松绿主色 + 朱砂点缀，支持 **浅色宣纸 / 深色松夜** 一键切换；顶部离线远山晨日横幅与衬线日期，侧栏/手机端内置 **本周 7 天互动日历**（有记录日带墨点，点击直达当天进展）。
- **高频日常效率**：
  - 首页「一行速记栏」（回车直接记下，也可一键展开补充项目/待办）
  - 按天分组时间线、`今天 / 近7天 / 本月 / 全部 / 按日` 筛选、补记历史日期/时间、删除后 6 秒一键撤销
  - 跟进事项支持 `待跟进 / 已完成` 与 `全部 / 我来处理 / 等对方回复` 快速筛选
  - 快捷键：`⌘K / Ctrl+K` 聚焦搜索、`N` 新建记录、`⌘ / Ctrl + Enter` 保存
- **完整项目管理**：`进行中 / 暂停 / 已归档` 状态流转、重点置顶、一句话现状备注、事务级重命名/合并、待办与逾期徽章。
- **移动端精修**：手机端底部抽屉编辑器（带 `visualViewport` 软键盘高度自适应）、可横滑点选的项目/联系人快捷标签、未保存草稿自动暂存防丢、离线生成与一键复制 Markdown 日报/周报。

---

## 快速部署

因为是 **100% 纯静态前端产物**（`output: "export"` 输出到 `out/`），不需要配置任何环境变量、口令或数据库，有以下两种最简单的部署方式：

### 方式一：Docker Compose（自带轻量 Nginx，推荐自建 VPS / NAS）

```sh
docker compose up -d --build
```

默认监听 `4173` 端口（可通过 `PORT=3000 docker compose up -d --build` 自定义），健康检查地址 `/healthz`。

### 方式二：任意静态托管（Cloudflare Pages / Vercel / GitHub Pages / Nginx / Caddy）

```sh
npm ci
npm run build
```

将生成的 `out/` 目录上传或配置为静态网站根目录即可。

> **HTTPS 建议**：iPhone Safari 与安卓 Chrome/Edge 需要 **HTTPS** 才能注册 Service Worker 离线能力并获得最佳「添加到主屏幕」PWA 体验。自建服务器推荐使用 Caddy（自动 HTTPS）或 Cloudflare Tunnel / Tailscale Serve 反向代理到本容器端口。

---

## 本地开发

需要 Node.js `>= 22.0.0`：

```sh
npm ci
npm run dev       # 本地开发（http://localhost:3000）
npm run typecheck # TypeScript 类型检查
npm run lint      # ESLint 检查
npm run build     # 生成纯静态产物到 out/
npm run preview   # 本地预览 out/ 静态站点
```

---

## 手机与平板安装（PWA）

- **iPhone / iPad（Safari）**：打开网址 → 底部「分享」→「添加到主屏幕」。
- **安卓平板 / 手机（Chrome / Edge）**：打开网址 → 菜单 →「安装应用 / 添加到主屏幕」。
- **跨设备备份与换机**：点击左下角「本机工作台」（手机端顶栏硬盘图标）→「导出 JSON 备份」；在另一台设备选择该文件并点「智能合并」即可无损同步两侧记录。
