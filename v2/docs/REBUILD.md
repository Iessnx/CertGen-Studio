# CertGen Studio 重建与部署手册

[项目首页](../README.md) · [架构与行为规范](ARCHITECTURE.md)

本手册从空目录开始。先重建静态工作台，再按需接入站点默认 AI。要恢复某一历史版本，请使用同一个提交的 HTML、PNG 和 Functions，并单独恢复部署环境变量。

**最新版主源码是本地的 `GPTindexindex.html`。** 重建前端、核对功能和更新文档都以这份文件为准。把它上传为 `v2/index.html` 并完成部署后，线上才会显示这次更新。2026-12-04 核对时，[线上站点](https://keaix7.pages.dev/) 仍在使用另一份 HTML，`/api/config` 报告的 `glm-4-flash-250414` 是当时的线上模型配置。

站点默认 AI 另需 [v2/functions/api](https://github.com/Iessnx/CertGen-Studio/tree/main/v2/functions/api) 里的 `config.js`、`chat.js` 和 Cloudflare 环境变量。已把你提供的两个文件与 GitHub 源码按 SHA-256 核对。本文的后端步骤基于这两个原版文件，固定版本见第 3 节。

## 1. 源码、资源与部署目录

```text
CertGen-Studio/
  README.md
  docs/
    REBUILD.md
    ARCHITECTURE.md
  v1/
  v2/
    index.html
    apple-touch-icon.png
    favicon.png
    functions/
      api/
        config.js
        chat.js
```

| 本地文件 | 发布位置 | 核对方式 |
| --- | --- | --- |
| `GPTindexindex.html` | `v2/index.html` | 应是同一份 HTML，发布时使用 `index.html` 作为首页 |
| `apple-touch-icon.png` | `v2/apple-touch-icon.png` | 180 × 180，不透明灰白底，资源与首页同级 |
| `favicon.png` | `v2/favicon.png` | 48 × 48，普通标签页图标 |
| 原版 Functions | `v2/functions/api/` | 第 3 节提供固定提交的下载地址和校验值 |

原有 `v1` 目录可保留在同一个仓库，本手册只对应 `v2`。新建单版本仓库时，可以把 `v2/` 下的文件直接作为项目根目录的内容。

快照校验值（SHA-256）

| 文件 | 哈希 |
| --- | --- |
| `GPTindexindex.html` | `FC4842D7B1D2A47884202C7BB751C4DD75AF6B93E89B683E5701B3AA3EA50896` |
| `apple-touch-icon.png` | `39E3F54CF9777EB08FB66E59F32F134CA2BD52FF30EB6D85B7A51EA810890071` |
| `favicon.png` | `C812489C13B702A86F244B6ECEFEF3CE52C82AC3B439A3C43130B92ED4709F49` |

以后发布时重新记录哈希与 Git 提交号。浏览器需要支持 Canvas 2D、Blob、Object URL、IndexedDB 和现代 JavaScript。静态版没有编译步骤和 npm 依赖。DOCX 和 XLSX 初次导入时通过网络加载解析器。版本、资源地址与 SRI 见 [架构文档](ARCHITECTURE.md#9-外部依赖)。

## 2. 从空目录恢复静态版

在当前三个本地源码和图标文件所在目录运行下列 PowerShell。脚本把文件放进一个新的临时目录，便于独立验收。

```powershell
$target = Join-Path ([System.IO.Path]::GetTempPath()) ('CertGen-Rebuild-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $target | Out-Null
Copy-Item -LiteralPath './GPTindexindex.html' -Destination (Join-Path $target 'index.html')
Copy-Item -LiteralPath './apple-touch-icon.png','./favicon.png' -Destination $target
Set-Location -LiteralPath $target
Get-FileHash -Algorithm SHA256 -LiteralPath './index.html','./apple-touch-icon.png','./favicon.png'
python -m http.server 8080 --bind 127.0.0.1
```

打开 [本地首页](http://127.0.0.1:8080/) 并验证三个 URL。

```powershell
curl.exe -fsSI http://127.0.0.1:8080/
curl.exe -fsSI http://127.0.0.1:8080/apple-touch-icon.png
curl.exe -fsSI http://127.0.0.1:8080/favicon.png
```

首页的 `Content-Type` 应为 HTML，图标应为 `image/png`。部分静态托管会把缺失路径回退到首页，只看 HTTP 200 容易漏掉图标缺失。

从 [GitHub 仓库](https://github.com/Iessnx/CertGen-Studio/tree/main) 恢复时，克隆 `https://github.com/Iessnx/CertGen-Studio.git`，用 `git switch --detach <commit>` 选择要恢复的历史提交，然后从 `v2/` 启动相同的静态服务器。要恢复本手册对应的本地最新版，使用第 2 节里的 `GPTindexindex.html`。直接双击原始 HTML 也可试用工作台。HTTP 方式更适合排查与真实部署有关的存储和权限问题。Python 静态服务器不会执行 Pages Functions。

## 3. 恢复站点默认 AI

### 3.1 接口和配置

| 路由 | 方法 | 约定 |
| --- | --- | --- |
| `/api/config` | 前端使用 GET | `available` 取决于是否配置 `DEFAULT_API_KEY`。已设置 `DEFAULT_MODEL` 时同时返回模型 ID。此接口不会验证模型能否连通 |
| `/api/chat` | 前端使用 POST | 原版读取 JSON 并将请求转给上游，返回上游的 HTTP 状态和文本，响应标为 `application/json`。无服务端密钥时返回 503，JSON 格式错误时返回 400，上游连接失败或超时返回 502 |

前端从 `/api/config` 读取 `DEFAULT_MODEL` 并把模型 ID 放进聊天请求。原版根据收到的模型 ID 前缀选择部分平台的上游地址。未匹配时使用 `DEFAULT_API_URL`，再回退到智谱 Chat Completions。`chat.js` 对等待上游响应设置了 15 秒计时。更换模型时，核对配置的 Key 属于实际选中的上游。站点代理目前按 JSON 响应验收。

| 变量 | 类型 | 用途 |
| --- | --- | --- |
| `DEFAULT_API_KEY` | Secret | 站点服务端模型密钥 |
| `DEFAULT_MODEL` | Text | 已开通的实际模型 ID |
| `DEFAULT_API_URL` | Text，可选 | 原版代理的备用上游完整地址。模型前缀命中平台规则时优先使用该平台地址。地址为空时默认使用智谱 Chat Completions |

`Bearer __default__` 只是前端的路由标记。当前原版后端没有验证调用者，也没有将上游固定在服务端选定的供应商。对外开放默认 AI 时，应在服务端固定模型与上游、限制请求体并增加访问控制或限流。若使用未加固的原版，先放在受保护的环境里验收。

### 3.2 本地启动 Functions

从原仓库复制 `v2/functions/api/`。需要从空目录取回同一版文件时，使用下面已核对的固定提交 `07960fc2a9bbf9e732725edb68aaaf68dc72f528`。

| 文件 | 原版源码 | SHA-256 |
| --- | --- | --- |
| `functions/api/config.js` | [固定提交的 config.js](https://raw.githubusercontent.com/Iessnx/CertGen-Studio/07960fc2a9bbf9e732725edb68aaaf68dc72f528/v2/functions/api/config.js) | `0B162E6B332E1B63E50F0CBFB445394A3F2A53E5F20DAFBD7EDC8AAD935B4162` |
| `functions/api/chat.js` | [固定提交的 chat.js](https://raw.githubusercontent.com/Iessnx/CertGen-Studio/07960fc2a9bbf9e732725edb68aaaf68dc72f528/v2/functions/api/chat.js) | `CE6A1DE3D422104443BD03AA0CA268EC0756DB79BFD60D77FA8C555AD1EBA61C` |

用自己的本地测试值创建 `.dev.vars`，并确保 Git 忽略它。正式生产密钥在 Cloudflare Secrets 中配置。运行下一段前需要在工作机安装带 npm 和 npx 的 Node.js LTS；仅内置 Node 运行时的环境可能没有 npx。

```dotenv
DEFAULT_API_KEY=replace-with-your-provider-secret
DEFAULT_MODEL=replace-with-an-available-model-id
```

```powershell
# 从包含 index.html 和 functions/ 的目录运行
node --version
npx wrangler --version
npx wrangler pages dev .
```

打开 [Wrangler 本地站点](http://localhost:8788/)。先验证发现接口，再发一次最小模型请求。最后一条会消耗自己账号的模型额度。

```powershell
$base = 'http://localhost:8788'
$config = Invoke-RestMethod "$base/api/config"
$config | Select-Object available, model
$payload = @{ model = $config.model; messages = @(@{ role = 'user'; content = '请只回复 OK' }); max_tokens = 128 } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Method Post -Uri "$base/api/chat" -Headers @{ Authorization = 'Bearer __default__' } -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($payload))
```

前端验收还要检查连接状态、回复内容、文字值是否实际变更。记录本次通过测试的 Node 和 Wrangler 版本。 [Functions 本地开发](https://developers.cloudflare.com/pages/functions/local-development/) · [Secrets 配置](https://developers.cloudflare.com/pages/functions/bindings/#secrets)

## 4. 部署及回退

1. 将前端、图标、文档与所需的 Functions 提交到 Git。现有仓库以 `v2/index.html` 为发布入口。检查提交列表中没有 `.dev.vars`、真实名单、私用模板或密钥。
2. 在 Cloudflare Pages 连接 Git 仓库。从后台核对生产分支。按上面的推荐目录树创建新项目时，将根目录设为 `v2`，以 `.` 为输出目录。单版本仓库则使用仓库根目录。
3. 静态前端无需编译。Cloudflare 的静态 HTML 指南给带 Functions 的项目提供 `exit 0` 构建命令示例。部署后确认日志发现了 Functions，再检查两个 API 的响应。保留已有且已验证的目录配置。
4. 只在需要站点默认 AI 的环境写入 Key 和模型。生产与预览的变量分别验证。环境变量更新后重新部署。
5. 在预览部署跑完下节验收，再发布到生产。记录当前提交号、源码哈希、模型 ID、部署目标和验收设备。
6. 回退时让 HTML、图标和 Functions 回到同一已验收提交，并复核 Cloudflare 当前的 Secrets 和模型。回退源码和恢复配置是两步。

[Cloudflare 构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [静态 HTML 部署](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/) · [文件路由规则](https://developers.cloudflare.com/pages/functions/routing/)

## 5. 可重做的验收

用虚构资料完成这一组测试。建议记录操作系统、浏览器版本、设备、导出格式、输入像素、名单数量和 ZIP 数量。

| 项目 | 具体动作和通过标准 |
| --- | --- |
| 冷启动与主题 | 用新的浏览器配置打开首页。能看到首屏和启动招呼；未上传时显示空闲；带 `#theme=dark-purple` 访问能用深紫主题 |
| 坏图后重试 | 上传正常 PNG，再选一个损坏的图片文件。报告错误，原模板仍保留，之后可以继续选图 |
| 名单 | 导入下方 CSV，应得到 3 条姓名；测试 TXT 和多工作表 XLSX；DOCX/XLSX 失败时核查解析器加载和网络 |
| 逐张预览 | 第二张开启单独调整，修改字号、位置、颜色、粗体。关闭模式并翻页，第一张不变，返回时第二张仍显示覆盖后的样式 |
| 单张和批量 | 分别输出单张图片和多张 ZIP。用文件属性或读取图像头核对原图尺寸，核对 ZIP 条目数量及重名是否各有一份 |
| 自动分包 | 用高细节大图和较大的名单跨过单包上限。一次点生成，一次点下载，核对浏览器收到了所有包及完整名单。真机可能要求批准多文件下载 |
| 分包中断 | 在隔离测试中模拟第二包存储失败。应提示实际保存的张数，并能下载已封存的第一包 |
| 草稿 | 模板、名单、单张设置、聊天一起保存。刷新选择恢复，逐项核对。另测丢弃后的重新打开，以及双标签页覆盖保护 |
| AI 聊天 | 分别测站点默认与个人 Key、配置缺失、连接超时和限流。纯聊天留在窗口，工作台操作中收起，完成后自动重开 |
| AI 横线对齐 | 说「帮我把字放在横线上居中，使用原字号」。核对正确横线和最终文字位置；试「下面那条」，确认可以换线 |
| AI 对象绑定 | 第 1 张发出「调整当前这张」，等回复时手动翻到第 2 张。工具仍指第 1 张；模型主动翻页时才更新对象 |
| 读取失败 | 模拟预览编码失败和上游拒图。应能用数值继续分析；任何展示示例的混合正文不应直接驱动工具 |
| 触屏真机 | 验证日志和下拉滚动、输入框键盘位置、语音权限、Safari 收藏图标和多 ZIP 下载 |

CSV 示例可保存为 UTF-8 的 `roster.csv`。

```csv
日期,2026-12-04,说明
序号,学生姓名,班级
1,城东校区,一班
2,城西校区,二班
3,示例市示例区第三实验校区,三班
```

在自己本地页面的开发者控制台运行下面的示例，可以生成一张可公开的 5025 × 3456 测试模板。它只在浏览器里绘制并下载。

```javascript
const sample = document.createElement('canvas');
sample.width = 5025;
sample.height = 3456;
const ink = sample.getContext('2d');
ink.fillStyle = '#fff8e9';
ink.fillRect(0, 0, 5025, 3456);
ink.strokeStyle = '#a87422';
ink.lineWidth = 14;
ink.strokeRect(55, 55, 4915, 3346);
ink.fillStyle = '#562f1c';
ink.font = '160px sans-serif';
ink.textAlign = 'center';
ink.fillText('奖状生成验收样例', 2512.5, 850);
ink.fillStyle = '#84201d';
ink.fillRect(650, 1380, 2450, 12);
sample.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'certgen-smoke-template.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}, 'image/png');
```

示例姓名线目标中点约 X＝1875。检测会执行采样和字形补偿，数值允许小幅变化。测试图背景简单，50 张也可能达不到分包条件。分包验收应使用更高细节且有权使用的模板，或者在隔离环境中使用更低的测试上限。当前正式阈值见 [架构文档](ARCHITECTURE.md#5-导出与分包)。

**本手册的重建验收记录。** 从临时空目录复制首页及图标，用模拟模型验证了前端完整流程。示例 CSV 导入 3 项；横线对齐后第一张为 X＝1879、Y＝1297，字号仍为 28；最终 ZIP 含 3 个条目。原版后端另外验证了模型发现、缺少密钥、无效 JSON、模拟聊天成功、上游 429 和上游连接失败。真实模型账号、Cloudflare 部署和 iPhone Safari 需在目标环境验收。

## 6. 故障定位

| 现象 | 检查 |
| --- | --- |
| 本地对，线上仍是旧版 | 对照生产提交、Pages 根目录与输出目录，以及 `index.html` 的 SHA-256 |
| 线上图标发黑或旧图 | 直开 PNG 路径核对文件和 Content-Type，检查大图是否全幅不透明。图标 URL 变更后在 iPhone 上核对实际收藏展示 |
| 默认模型没有更新 | 比较线上 `/api/config` 和生产环境 `DEFAULT_MODEL`。确认新变量所在环境已部署 |
| 个人 Key 连接失败 | 看连接设置的错误和运行日志。区分密钥、模型权限、跨域和网络。验证站点代理时检查自己的两个 API |
| 能预览却不能出图 | 先看像素尺寸。保护线按原图像素估算；还要核查浏览器画布、编码能力和设备资源 |
| 只收到一个分包 | 检查浏览器多文件下载许可和实际下载列表。运行日志记录的是发起动作 |
| 草稿不见了 | 确认当时有模板及姓名，核对域名、端口、浏览器配置、无痕模式和另一标签页的保存提示 |
