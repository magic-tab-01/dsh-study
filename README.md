# @magic_01/dsh-study

DSH 左侧栏「学习」插件：**B站视频 + 本地视频 + 文档 + PDF/幻灯片阅读**，边看边记笔记，一键把画面变成笔记。

源码与问题反馈：[github.com/magic-tab-01/dsh-study](https://github.com/magic-tab-01/dsh-study)

## 它能做什么

- **左侧栏入口**：主区域整页替换成学习面板，与「插件」「自动化任务」同级
- **B站播放**：宿主代理视频流，面板内 `<video>` 播放；登录后可 1080P（DASH + MSE 合流），未登录 720P 单文件流；支持分P、倍速 0.5×–3×、拖动跳转
- **本地视频**：文档页点开视频文件直接播放（H.264/AAC 的 mp4 最稳），同样支持倍速、跳转、记笔记
- **B站缓存导入**：选中 B站客户端下载目录（含 `*-*-*.m4s`），自动去 9 字节头 + 合并音视频轨 + 按缓存元数据命名（`BV1xx-P2-标题.mp4`）
- **自动记笔记**：从视频流/本地文件按时间点抽帧（ffmpeg，保留原始分辨率），交给支持图片输入的模型解析成「画面要点」，帧图以原始分辨率一并保存
- **笔记管理**：时间戳跳转、编辑、删除、重新解析、复制帧图、导出 Markdown / 自包含 HTML（含视频链接与可点时间戳）
- **字幕**：读取 B站 CC/AI 字幕，整条分P 可浏览、点行跳转
- **文档**：浏览本地目录，Markdown 渲染阅读，支持文档笔记
- **PDF 阅读**：内置 pdf.js（随包发布），连续滚动、缩放、页码跟随；文本层可选中
- **划词批注**：高亮 / 下划线 / 批注 / 提问，5 种颜色，右侧栏按页列出、可写批注、跳转、删除；坐标归一化，缩放不跑位
- **划词翻译**：单词给出音标、词性释义与双语例句；句子给出中文译文；结果可复制或存为笔记
- **PPT / PDF 转图**（旧路径）：PPT 用本机 PowerPoint 导出成图逐页浏览；PDF 也可用 poppler 渲染成图
- **播放位置记忆**：切走再回来，自动回到上次的视频与进度，暂停等待点击播放
- **给 AI 用的工具**：`study_capture`、`study_notes`、`study_library`

## 安装

```bash
dsh plugin --profile desktop add @magic_01/dsh-study
```

安装后重启一次 DSH，左侧栏会出现「学习」。

## 依赖

| 依赖 | 说明 |
|---|---|
| **ffmpeg** | 必需。放在 PATH 里，或在插件配置里填绝对路径（`ffmpeg` 字段） |
| **支持图片输入的模型** | 自动记笔记需要；插件会自动挑一个声明了 image 输入的路由（例如 `deepseek-flash`），也可在配置里固定 |
| **B站登录（可选）** | 面板内扫码登录，解锁 1080P 与字幕；不登录按 720P/480P 可用 |

## 配置

插件行（`cordis.patch.yml`）可改：

| 字段 | 默认 | 说明 |
|---|---|---|
| `ffmpeg` | `ffmpeg` | ffmpeg 可执行文件路径 |
| `frameWidth` | `0` | 抽帧宽度；`0` = 保留视频原始分辨率 |
| `frameFormat` | `png` | 帧图格式：`png` 无损原图 / `jpeg` 体积更小 |
| `pdftoppm` / `pdfinfo` | PATH 同名 | 可选：旧版「PDF 转图」接口用；新阅读器用内置 pdf.js，不需要 |
| `sessdata` | 空 | 兜底的 B站登录态（界面扫码保存的值优先） |
| `docsRoot` | 空 | 文档页默认目录 |
| `vision.provider` / `vision.model` | 空 | 固定解析画面的模型 |
| `insecureMediaTls` | `true` | 媒体 CDN 的 TLS 校验开关（见下） |

## 数据在哪

`%USERPROFILE%\.dsh\storages\study\`：`videos.json`、`notes/<key>.json`、`frames/<key>/<秒>.png`、`annotations/<key>.json`、`slides/<指纹>/`、`prefs.json`、`credential.json`、`client.log`。

笔记里的帧图是**原始分辨率**的 PNG（`frameFormat: jpeg` 可换回体积更小的 JPEG），所以笔记可以当截图素材直接复用。

## 已知限制

- 1080P 依赖你的账号档位（1080P60 / 4K / HDR 需会员），插件只报告**实际拿到**的高度。
- 720P 降级走单文件 MP4，其索引在文件尾部，跳转可能不精确；1080P 的 MSE 路径时间轴精确到秒。
- `insecureMediaTls: true` 是因为部分环境下 ffmpeg 无法访问系统证书库（DSH 沙箱内会如此）；媒体 URL 本身来自经过校验的 B站 API，属于二次跳转。介意可设为 `false`。
- 自动字幕（`ai-zh`）对英文讲解的视频基本不可用；上传者提供的 `zh` 轨质量最好。
- B站缓存的分轨文件必须来自完整的下载目录；`m4s` 头部被写入 9 字节占位符，插件会自动处理。
- 批注按**文件路径 hash** 存储：重命名或移动 PDF 会丢关联；坐标归一化到 0–1，极端缩放边缘可能有 1px 偏差。
- 划词依赖 PDF 的文字层：扫描件（纯图片）没有文字层，无法选中、批注或翻译。

## 许可

MIT。内置二维码生成器 `lib/vendor/qrcode.mjs` 为 [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)（MIT, © Kazuhiko Arase），保留原版权头。
