<h1 align="center">CertGen Studio</h1>

<p align="center"><strong>用一张模板和一份名单，在浏览器里批量制作奖状。</strong></p>

<p align="center">
  <a href="https://keaix7.pages.dev/"><strong>打开在线工作台</strong></a>
  &nbsp;·&nbsp;
  <a href="#本地运行">本地运行</a>
  &nbsp;·&nbsp;
  <a href="docs/REBUILD.md">重建与部署</a>
  &nbsp;·&nbsp;
  <a href="docs/ARCHITECTURE.md">架构说明</a>
</p>

<p align="center"><small>单文件前端 &nbsp;·&nbsp; 原尺寸导出 &nbsp;·&nbsp; 可选 AI 小助手</small></p>

[![CertGen Studio 深紫主题工作台，左侧为名单、字体与导出设置，右侧实时预览城东校区的奖状](docs/media/workbench.png)](https://keaix7.pages.dev/)

## 从名单到奖状

1. **选模板，导入名单。** 直接粘贴姓名，或导入 TXT、CSV、DOCX、XLSX。含多张工作表时，可以先选要导入的表。
2. **排好文字，逐张核对。** 在预览中拖动姓名，或填入坐标精确定位。长姓名和特殊版面可以单独调整字体、字号和位置。
3. **生成并下载。** 以模板原始像素输出 JPG、PNG 或 WebP。单张下载图片，批量下载 ZIP，大批次自动分包。

手机和电脑使用同一套工作台。关闭前只要有模板和名单，通常就能在下次打开时恢复草稿，包括每张奖状的单独调整。草稿能否保留取决于当前浏览器的本地存储。

## 让小助手帮你排版

连接站点默认模型或使用自己的 API Key 后，可以让小助手读当前布局、查横线、改文字、翻页和发起批量导出。

> 帮我把这批姓名放在横线正上方居中，保留当前字号。

小助手会根据模型能力使用文字测量或奖状预览。执行期间，气泡外圈显示流光，结束后自动回到聊天窗口查看实际操作报告。

## 本地运行

把 `GPTindexindex.html`、`favicon.png` 和 `apple-touch-icon.png` 放在同一个目录。可以直接打开 HTML，也可以启动本地静态服务器。

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

打开 [本地工作台](http://127.0.0.1:8080/GPTindexindex.html)。静态前端无需构建。DOCX 和 XLSX 解析器在第一次使用相应导入功能时联网加载。

## 源码与部署

| 内容 | 位置 |
| --- | --- |
| 前端主源码 | `GPTindexindex.html` |
| 现有 GitHub 仓库的发布首页 | `v2/index.html`，发布时使用最新版主源码 |
| 浏览器图标 | `favicon.png` 和 `apple-touch-icon.png`，与发布首页同级 |
| 站点默认 AI | [v2/functions/api](https://github.com/Iessnx/CertGen-Studio/tree/main/v2/functions/api) 下的 `config.js`、`chat.js`，以及 Cloudflare Pages 的环境变量 |

需要从空目录复原、配置默认模型或验收一次发布，按 [重建手册](docs/REBUILD.md) 操作。要修改坐标、单张设置、草稿或 AI 工具，先看 [架构与行为规范](docs/ARCHITECTURE.md)。

<details>
<summary><strong>使用范围与数据</strong></summary>

单批名单最多 500 条。模板文件上限为 32 MiB，名单文件上限为 5 MiB。浏览器内存、编码能力和多文件下载权限会影响大图及批量导出。设备所装字体不同，字形也可能不同。

普通制作流程在浏览器内处理模板和名单。使用 AI 时，本次聊天和所调用工具返回的数据可能发往所选模型服务。个人 Key 保存在当前浏览器，站点密钥由服务端配置。

</details>
