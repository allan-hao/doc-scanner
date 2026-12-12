# 墨迹扫描

在线文稿扫描与文档增强工作台。支持拍照/上传图片与 PDF，自动完成四点透视纠偏、阴影消除与黑白锐化，并可导出多页 PDF 或批量下载图片。所有处理均在浏览器本地完成，无需后端服务或 API 密钥。

## 功能

- **多来源导入**：拖拽上传、文件选择、`Ctrl+V` 粘贴图片，或直接调用摄像头拍照扫描
- **PDF 导入**：将 PDF 逐页转换为可处理的图像
- **四点透视纠偏**：自动检测文稿四角，支持手动微调边角与旋转
- **图像增强**：去阴影、黑白扫描、亮度/对比度调整，针对试卷铅笔字迹的清晰化增强
- **批量处理**：一键将当前滤镜应用到全部页面，队列内页面可排序、删除
- **导出**：多页 PDF、多图 ZIP 打包、单页/当前页图片导出
- **示例文稿**：内置两页示例，方便快速体验完整流程

## 技术栈

- React 19 + TypeScript + Vite 8
- Tailwind CSS 4
- jsPDF（PDF 导出）、JSZip（批量打包）、PDF.js（PDF 导入）
- lucide-react（图标）、Motion（动画）

## 本地运行

需要 Node.js 20.19+（或 22.12+）。

```bash
npm install
npm run dev
```

打开 http://localhost:5173/ 。

## 部署到 GitHub Pages

已配置 GitHub Actions 自动部署（`.github/workflows/deploy.yml`）：

1. 在 GitHub 上创建仓库，将代码推送到 `main` 分支。
2. 进入仓库 Settings → Pages → Build and deployment，将 Source 设为 **GitHub Actions**。
3. 之后每次推送到 `main` 都会自动构建并部署。

站点地址为 `https://<用户名>.github.io/<仓库名>/`。构建产物使用相对路径，无需额外配置 base 路径。
开发服务器默认运行在 `http://localhost:5173/`。

> 说明：原模板端口为 3000，但 Windows 将 2978–3077 保留为系统排除端口，绑定 3000 会报 `EACCES`，因此改用 5173。构建产物使用相对资源路径，可部署在任意子路径下。

## 可用脚本

| 命令 | 说明 |
|------|------|
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 生产构建，输出到 `dist/` |
| `npm run preview` | 本地预览构建产物 |
| `npm run clean` | 清理 `dist/` 与 `server.js` |
| `npm run lint` | TypeScript 类型检查 |

## 项目结构

```
├── index.html          # 页面入口
├── metadata.json       # 应用元数据（名称、能力声明）
├── vite.config.ts      # Vite 配置（含构建后资源拷贝插件）
├── tsconfig.json
└── src/
    ├── main.tsx        # React 挂载入口
    ├── App.tsx         # 主应用与状态管理
    ├── index.css       # Tailwind 入口与全局样式
    ├── components/     # UI 组件（顶栏、裁切台、检查面板等）
    ├── types/          # 类型定义
    └── utils/          # 扫描增强、PDF 导入导出、示例生成等工具
```
