/**
 * dsh-study — browser half.
 *
 * Contributes the left-sidebar entry `学习` (`sidebar.panellist`) and the central
 * panel with the same id (`main`), so selecting the entry swaps the main column.
 * Two sections: Bilibili (player, library, timestamped notes, one-click capture)
 * and documents (a folder browser with a Markdown/text reader).
 *
 * Every Host interaction goes to `/study/api`; the Desktop shell forwards that
 * path to the Host with the session cookie, the Web profile is same-origin.
 */
window.__ModuleLoader__.load({
  id: '@magic_01/dsh-study',
  factory(require) {
    const React = require('react');
    const { useState, useEffect, useCallback, useRef, useMemo } = React;
    const h = React.createElement;

    const PANEL_ID = 'study';
    const NS = 'study';
    const API = '/study/api';

    // ---- copy -------------------------------------------------------------

    const EN = {
      panel: 'Study',
      sub: 'Bilibili videos and documents, with notes',
      tabBili: 'Bilibili',
      tabDocs: 'Documents',
      addPlaceholder: 'Paste a Bilibili link or BV id',
      add: 'Add',
      adding: 'Adding…',
      emptyLibrary: 'No videos yet. Paste a link above.',
      emptyStage: 'Pick a video on the left.',
      autoNote: 'Auto note',
      autoNoteBusy: 'Reading the frame…',
      addNote: 'Note',
      notePlaceholder: 'Write a note…',
      save: 'Save',
      jump: 'Jump',
      at: 'at',
      delete: 'Delete',
      duplicate: 'Same picture as the last note — skipped.',
      captured: 'Note captured from',
      fromFrame: 'the video frame',
      fromSprite: 'the storyboard (low resolution)',
      noVision: 'No image-capable model is configured, so only the frame was saved.',
      captureFailed: 'Could not capture the frame',
      loadFailed: 'Failed to load',
      docsPath: 'Folder',
      open: 'Open',
      up: 'Up',
      reloadList: 'Reload',
      emptyDocs: 'This folder has no entries.',
      pickDoc: 'Pick a file to read it here.',
      binaryDoc: 'This file is not text, so it is not shown here.',
      largeDoc: 'This file is too large to preview.',
      notes: 'notes',
      sourceSprite: 'sprite',
      sourceFrame: 'frame',
      sourceManual: 'manual',
      reprocess: 'Re-parse',
      capabilities: 'Capabilities',
      ffmpegOk: 'ffmpeg ready',
      ffmpegMissing: 'ffmpeg missing',
      visionModel: 'vision',
      noVisionModel: 'no image model',
      sessdataOn: 'logged in',
      sessdataOff: 'anonymous (480P)',
      frameTime: 'Frame time',
      quality: 'quality',
      login: 'Bilibili login',
      qrHint: 'Scan with the Bilibili mobile app to sign in. Your password is never entered here; only the session cookie is stored on this machine.',
      qrWaiting: 'Waiting for the scan…',
      qrScanned: 'Scanned — confirm on your phone',
      qrExpired: 'The QR code expired',
      qrRefresh: 'New QR code',
      qrStarting: 'Preparing the QR code…',
      qrError: 'Login failed',
      manualCookie: 'Paste cookie instead',
      manualCookieHide: 'Hide cookie field',
      loginHint: 'Higher quality and CC/AI subtitles need your Bilibili login. Scan the code, or paste SESSDATA from a browser where you are logged in (F12 → Application → Cookies → bilibili.com).',
      loginPlaceholder: 'Paste SESSDATA',
      loginSave: 'Save',
      loginCancel: 'Close',
      loginOk: 'Signed in',
      loginFailed: 'Could not verify this cookie',
      logout: 'Sign out',
      loggedInAs: 'logged in',
      anonymous: '480P',
      streamError: 'This video has no playable stream (paid, region-locked or copyrighted).',
      play: 'Play',
      pause: 'Pause',
      buffering: 'Buffering 1080P…',
      use720: 'Use 720P instead',
      seeking: 'Jumping to',
      jumped: 'Jumped to',
      subs: 'Subtitles',
      speed: 'Speed',
      edit: 'Edit',
      reparse: 'Re-parse',
      cancelEdit: 'Cancel',
      reparseFailed: 'Re-parse failed',
      copyImage: 'Copy image',
      copied: 'Image copied to clipboard',
      copyFailed: 'Could not copy the image',
      copiedFallback: 'Clipboard unavailable, saved the image instead',
      exportNotes: 'Export Markdown',
      exportHtml: 'Export HTML',
      preparingSeek: 'Preparing a seekable copy…',
      renderingSlides: 'Rendering slides with PowerPoint…',
      annoHighlight: 'Highlight',
      annoUnderline: 'Underline',
      annoNote: 'Note',
      annoQuestion: 'Question',
      annoEmpty: 'Select text on the page to highlight or annotate it.',
      annoPlaceholder: 'Write a note…',
      annoFailed: 'Could not save the annotation',
      translate: 'Translate',
      translating: 'Translating…',
      translateFailed: 'Translation failed',
      transWord: 'Dictionary',
      transText: 'Translation',
      saveAsNote: 'Save to note',
      savedToNote: 'Added to the note box',
      copy: 'Copy',
      copySource: 'Copy text',
      resumed: 'Resumed at',
      spaceHint: 'Space to play/pause',
      starsHint: 'Stars: how much this video is worth studying',
      watched: 'Watched',
      copyTranslation: 'Copy translation',
      copiedText: 'Copied',
      chars: 'chars',
      slidesFailed: 'Could not render slides',
      noSlides: 'No slides found',
      prevSlide: 'Previous',
      nextSlide: 'Next',
      pageText: 'Page text (selectable)',
      copyText: 'Copy text',
      exporting: 'Packaging…',
      cacheFound: '{n} Bilibili track files found — merge them into one playable video?',
      importAction: 'Merge & play',
      importing: 'Merging…',
      imported: 'Merged',
      importFailed: 'Merge failed',
      exported: 'Exported',
      exportFailed: 'Export failed',
      loadingSubs: 'Loading subtitles…',
      noSubs: 'This video has no readable subtitles.',
      subError: 'Could not read subtitles',
      part: 'Part',
    };

    const ZH = {
      panel: '学习',
      sub: 'B站视频与文档，边看边记',
      tabBili: 'B站',
      tabDocs: '文档',
      addPlaceholder: '粘贴 B 站链接或 BV 号',
      add: '添加',
      adding: '添加中…',
      emptyLibrary: '还没有视频，先在上方粘贴一条链接。',
      emptyStage: '在左边选一条视频。',
      autoNote: '自动记笔记',
      autoNoteBusy: '正在读画面…',
      addNote: '记笔记',
      notePlaceholder: '写一条笔记…',
      save: '保存',
      jump: '跳转',
      at: '约',
      delete: '删除',
      duplicate: '和上一条画面一样，已跳过。',
      captured: '已记一条，来源：',
      fromFrame: '视频画面',
      fromSprite: '分镜图（低清）',
      noVision: '没有配置支持图片的模型，只保存了画面。',
      captureFailed: '画面抓取失败',
      loadFailed: '加载失败',
      docsPath: '目录',
      open: '打开',
      up: '上一级',
      reloadList: '刷新',
      emptyDocs: '这个目录是空的。',
      pickDoc: '选一个文件在这里阅读。',
      binaryDoc: '这不是文本文件，不在这里展示。',
      largeDoc: '文件太大，不做预览。',
      notes: '条笔记',
      sourceSprite: '分镜图',
      sourceFrame: '抽帧',
      sourceManual: '手记',
      reprocess: '重新解析',
      capabilities: '能力',
      ffmpegOk: 'ffmpeg 就绪',
      ffmpegMissing: 'ffmpeg 缺失',
      visionModel: '视觉',
      noVisionModel: '无图片模型',
      sessdataOn: '已登录',
      sessdataOff: '匿名（480P）',
      frameTime: '画面时间',
      quality: '清晰度',
      login: 'B站登录',
      qrHint: '用 B站手机 App 扫一扫即可登录。这里不需要密码，只在本机保存登录会话；登录后能拿 720P/1080P 和字幕。',
      qrWaiting: '等待扫码…',
      qrScanned: '已扫码，请在手机上确认',
      qrExpired: '二维码已过期',
      qrRefresh: '刷新二维码',
      qrStarting: '正在生成二维码…',
      qrError: '登录失败',
      manualCookie: '手动粘贴 Cookie',
      manualCookieHide: '收起 Cookie 输入',
      loginHint: '想要更高清晰度和 CC/AI 字幕，需要登录 B站。扫码最省事；也可以从已登录的浏览器里复制 SESSDATA（F12 → 应用 → Cookie → bilibili.com）。',
      loginPlaceholder: '粘贴 SESSDATA',
      loginSave: '保存',
      loginCancel: '关闭',
      loginOk: '已登录',
      loginFailed: '这个 Cookie 验证不通过',
      logout: '退出登录',
      loggedInAs: '已登录',
      anonymous: '480P',
      streamError: '这条视频拿不到可播放的流（付费、地区或版权限制）。',
      play: '播放',
      pause: '暂停',
      buffering: '正在缓冲 1080P…',
      use720: '改用 720P',
      seeking: '跳转到',
      jumped: '已跳到',
      subs: '字幕',
      speed: '倍速',
      edit: '编辑',
      reparse: '重新解析',
      cancelEdit: '取消',
      reparseFailed: '重新解析失败',
      copyImage: '复制图片',
      copied: '图片已复制到剪贴板',
      copyFailed: '复制图片失败',
      copiedFallback: '剪贴板不可用，已改为保存图片',
      exportNotes: '导出 Markdown',
      exportHtml: '导出 HTML',
      preparingSeek: '正在准备可跳转的视频…',
      renderingSlides: '正在用 PowerPoint 渲染幻灯片…',
      renderingPdf: '正在渲染这一页…',
      annoHighlight: '高亮',
      annoUnderline: '下划线',
      annoNote: '批注',
      annoQuestion: '提问',
      annoEmpty: '在页面上选中文字，就可以高亮或批注。',
      annoPlaceholder: '写点批注…',
      annoFailed: '保存批注失败',
      translate: '翻译',
      translating: '正在翻译…',
      translateFailed: '翻译失败',
      transWord: '词典',
      transText: '译文',
      saveAsNote: '存为笔记',
      savedToNote: '已加入笔记框',
      copy: '复制',
      copySource: '复制原文',
      resumed: '已恢复上次位置',
      spaceHint: '空格 播放/暂停',
      starsHint: '星标：这个视频值得学习的程度',
      watched: '已看',
      copyTranslation: '复制译文',
      copiedText: '已复制',
      chars: '字',
      slidesFailed: '幻灯片渲染失败',
      noSlides: '没有找到幻灯片',
      prevSlide: '上一张',
      nextSlide: '下一张',
      pageText: '本页文字（可选中复制）',
      copyText: '复制文字',
      exporting: '正在打包…',
      cacheFound: '检测到 {n} 个 B站分轨文件，合并成一个可播放视频？',
      importAction: '合并并播放',
      importing: '正在合并…',
      imported: '已合并',
      importFailed: '合并失败',
      exported: '已导出',
      exportFailed: '导出失败',
      loadingSubs: '读取字幕…',
      noSubs: '这条视频没有可读取的字幕。',
      subError: '读取字幕失败',
      part: '分P',
    };

    const CSS = [
      '.dss-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px}',
      '.dss-head{flex:none;display:flex;align-items:center;gap:16px;padding:14px 20px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.dss-title{font-size:16px;font-weight:600;margin:0}',
      '.dss-tabs{display:flex;gap:4px;background:var(--dsw-alias-bg-layer-1);padding:3px;border-radius:9px}',
      '.dss-tab{height:28px;padding:0 14px;border-radius:7px;border:none;background:transparent;color:var(--dsw-alias-label-secondary);font-size:13px;cursor:pointer}',
      '.dss-tab.on{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:500}',
      '.dss-caps{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}',
      '.dss-chip{font-size:11px;line-height:18px;padding:0 8px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary)}',
      '.dss-chip.good{color:var(--dsw-alias-state-success-primary);border-color:currentColor}',
      '.dss-chip.bad{color:var(--dsw-alias-state-error-primary);border-color:currentColor}',
      '.dss-chip.btn{background:transparent;cursor:pointer}',
      '.dss-chip.btn:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dss-overlay{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.32)}',
      '.dss-modal{width:min(540px,92vw);border-radius:12px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);padding:18px 20px;box-shadow:0 16px 48px rgba(0,0,0,.3)}',
      '.dss-modal h3{margin:0 0 10px;font-size:15px;font-weight:600}',
      '.dss-modal p{margin:0 0 10px;font-size:12px;line-height:1.7;color:var(--dsw-alias-label-secondary)}',
      '.dss-modal textarea{width:100%;min-height:66px;padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12px;font-family:ui-monospace,Consolas,monospace;box-sizing:border-box;resize:vertical}',
      '.dss-modal .row{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}',
      '.dss-qr{display:flex;justify-content:center;margin:6px 0 10px}',
      '.dss-qr-box{width:188px;height:188px;padding:10px;border-radius:10px;background:#fff;border:1px solid var(--dsw-alias-border-l1)}',
      '.dss-qr-box svg{display:block;width:100%;height:100%}',
      '.dss-qr-state{text-align:center;font-size:12px;margin:0}',
      '.dss-qr-state.ok{color:var(--dsw-alias-state-success-primary)}',
      '.dss-qr-state.err{color:var(--dsw-alias-state-error-primary)}',
      '.dss-modal .row.left{justify-content:flex-start}',
      '.dss-body{flex:1;min-height:0;display:flex}',
      '.dss-lib{flex:none;width:288px;border-right:1px solid var(--dsw-alias-border-l1);display:flex;flex-direction:column;min-height:0}',
      '.dss-add{display:flex;gap:6px;padding:12px}',
      '.dss-input{flex:1;min-width:0;height:32px;padding:0 10px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;box-sizing:border-box}',
      '.dss-input:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}',
      '.dss-btn{flex:none;height:32px;padding:0 12px;border-radius:7px;border:none;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-inverted);font-size:13px;font-weight:500;cursor:pointer;white-space:nowrap}',
      '.dss-btn:hover{background:var(--dsw-alias-button-primary-hover)}',
      '.dss-btn:disabled{opacity:.55;cursor:default}',
      '.dss-btn.ghost{background:transparent;color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2)}',
      '.dss-btn.ghost:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dss-list{flex:1;min-height:0;overflow:auto;padding:0 8px 12px;display:flex;flex-direction:column;gap:4px}',
      '.dss-vrow{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border-radius:8px;cursor:pointer;border:1px solid transparent}',
      '.dss-vrow:hover{background:var(--dsw-alias-bg-layer-1)}',
      '.dss-vrow.on{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1)}',
      '.dss-vrow-main{flex:1;min-width:0}',
      '.dss-vtitle{font-size:13px;font-weight:500;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
      '.dss-vmeta{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:3px}',
      '.dss-del{flex:none;border:none;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11px;cursor:pointer;padding:2px 4px;border-radius:5px}',
      '.dss-del:hover{color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-layer-2)}',
      '.dss-stage{flex:1;min-width:0;min-height:0;overflow:auto;padding:16px 20px 28px;display:flex;flex-direction:column;gap:14px}',
      '.dss-player{flex:none;position:relative;width:100%;max-width:1080px;aspect-ratio:16/9;min-height:240px;background:#000;border-radius:10px;overflow:hidden;border:1px solid var(--dsw-alias-border-l1)}',
      '.dss-player iframe{position:absolute;inset:0;width:100%;height:100%;border:0}',
      '.dss-video{position:absolute;inset:0;width:100%;height:100%;background:#000;object-fit:contain}',
      '.dss-player-tip{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:18px;text-align:center;font-size:13px;color:#e8e8e8;background:rgba(0,0,0,.6)}',
      '.dss-player-tip.err{color:#ffb4b4}',
      '.dss-player-detail{font-size:11px;opacity:.75;max-width:90%;word-break:break-word}',
      '.dss-controls{flex:none;display:flex;align-items:center;gap:10px;width:100%;max-width:1080px}',
      '.dss-range{flex:1;min-width:120px;height:20px;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}',
      '.dss-time-text{flex:none;font-size:12px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
      '.dss-select{flex:none;height:28px;padding:0 6px;max-width:220px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12px}',
      '.dss-stars{display:inline-flex;align-items:center;gap:1px;flex:none}',
      '.dss-star{border:0;background:none;padding:0 1px;font-size:13px;line-height:1;cursor:pointer;color:var(--dsw-alias-label-tertiary);opacity:.55}',
      '.dss-star:hover{opacity:1;transform:scale(1.1)}',
      '.dss-star.on{color:#f5b301;opacity:1}',
      '.dss-progress{display:inline-flex;align-items:center;gap:6px;margin-left:8px;flex:none}',
      '.dss-progress-track{display:block;width:56px;height:4px;border-radius:2px;background:var(--dsw-alias-border-l2);overflow:hidden}',
      '.dss-progress-fill{display:block;height:100%;background:var(--dsw-alias-state-success-primary,#3fb950);border-radius:2px}',
      '.dss-progress-text{font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
      '.dss-import{display:flex;align-items:center;gap:8px;margin:0 6px 10px;padding:8px 10px;border:1px dashed var(--dsw-alias-border-l2);border-radius:8px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dss-import span{flex:1;min-width:0}',
      '.dss-subs{flex:none;width:100%;max-width:1080px;max-height:240px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);padding:6px 10px}',
      '.dss-sub-line{display:flex;gap:10px;font-size:12px;line-height:1.8;padding:2px 4px;border-radius:4px;cursor:pointer}',
      '.dss-sub-line:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dss-sub-line.on{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-brand-primary)}',
      '.dss-sub-time{flex:none;font-size:11px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}',
      '.dss-bar{flex:none;display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.dss-time{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dss-time input{width:76px;height:28px;text-align:center;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12px;font-variant-numeric:tabular-nums}',
      '.dss-note-editor{flex:none;display:flex;flex-direction:column;gap:8px;max-width:1080px}',
      '.dss-textarea{width:100%;min-height:76px;padding:10px 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.6;resize:vertical;box-sizing:border-box;font-family:inherit}',
      '.dss-textarea:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}',
      '.dss-notes{flex:none;display:flex;flex-direction:column;gap:10px;max-width:1080px}',
      '.dss-note{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);padding:12px 14px}',
      '.dss-note-head{display:flex;align-items:center;gap:8px;margin-bottom:8px}',
      '.dss-stamp{font-size:12px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2);border:none;border-radius:6px;padding:2px 8px;cursor:pointer}',
      '.dss-tag{font-size:11px;color:var(--dsw-alias-label-secondary);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:0 6px;line-height:16px}',
      '.dss-note-body{font-size:13px;line-height:1.7;word-break:break-word}',
      '.dss-note-body h1,.dss-note-body h2,.dss-note-body h3{font-size:14px;margin:10px 0 6px}',
      '.dss-note-body p{margin:6px 0}',
      '.dss-note-body ul{margin:6px 0;padding-left:20px}',
      '.dss-note-body code{font-size:12px;background:var(--dsw-alias-bg-layer-2);border-radius:4px;padding:1px 4px}',
      '.dss-note-body pre{background:var(--dsw-alias-bg-layer-2);border-radius:8px;padding:10px;overflow:auto;font-size:12px}',
      '.dss-note-body pre code{background:none;padding:0}',
      '.dss-note-body blockquote{margin:6px 0;padding-left:10px;border-left:2px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}',
      '.dss-note-actions{margin-left:auto;display:flex;align-items:center;gap:4px}',
      '.dss-mini{height:22px;padding:0 8px;border-radius:5px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);font-size:11px;cursor:pointer;white-space:nowrap}',
      '.dss-mini:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}',
      '.dss-mini:disabled{opacity:.5;cursor:default}',
      '.dss-note-edit{display:flex;flex-direction:column;gap:8px}',
      '.dss-notes-bar{flex:none;display:flex;align-items:center;gap:8px;max-width:1080px;padding:2px 0}',
      '.dss-notes-count{font-size:12px;color:var(--dsw-alias-label-secondary);margin-right:auto}',
      '.dss-thumb{margin-top:10px;max-width:320px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);display:block}',
      '.dss-status{flex:none;font-size:12px;min-height:18px}',
      '.dss-status-line{flex:none;padding:7px 20px;font-size:12px;border-bottom:1px solid var(--dsw-alias-border-l1);cursor:pointer;background:var(--dsw-alias-bg-layer-1)}',
      '.dss-status-line.err{color:var(--dsw-alias-state-error-primary)}',
      '.dss-status-line.ok{color:var(--dsw-alias-state-success-primary)}',
      '.dss-status-line.info{color:var(--dsw-alias-label-secondary)}',
      '.dss-status.ok{color:var(--dsw-alias-state-success-primary)}',
      '.dss-status.err{color:var(--dsw-alias-state-error-primary)}',
      '.dss-status.info{color:var(--dsw-alias-label-secondary)}',
      '.dss-empty{color:var(--dsw-alias-label-secondary);font-size:13px;padding:24px 0;text-align:center}',
      '.dss-docs{flex:1;min-width:0;display:flex;min-height:0}',
      '.dss-tree{flex:none;width:320px;border-right:1px solid var(--dsw-alias-border-l1);display:flex;flex-direction:column;min-height:0}',
      '.dss-pathbar{display:flex;gap:6px;padding:10px 12px}',
      '.dss-entries{flex:1;min-height:0;overflow:auto;padding:0 6px 12px}',
      '.dss-entry{display:flex;gap:8px;align-items:center;padding:5px 8px;border-radius:6px;cursor:pointer;font-size:13px}',
      '.dss-entry:hover{background:var(--dsw-alias-bg-layer-1)}',
      '.dss-entry.on{background:var(--dsw-alias-bg-layer-2)}',
      '.dss-entry .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dss-entry .s{flex:none;font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.dss-reader{flex:1;min-width:0;min-height:0;overflow:auto;padding:16px 22px}',
      '.dss-reader h1,.dss-reader h2,.dss-reader h3{font-size:15px;margin:14px 0 8px}',
      '.dss-reader p{margin:8px 0;line-height:1.75}',
      '.dss-reader ul{margin:8px 0;padding-left:22px;line-height:1.75}',
      '.dss-reader pre{background:var(--dsw-alias-bg-layer-1);border-radius:8px;padding:12px;overflow:auto;font-size:12px;line-height:1.6}',
      '.dss-reader code{font-size:12px;background:var(--dsw-alias-bg-layer-1);border-radius:4px;padding:1px 4px}',
      '.dss-reader pre code{background:none;padding:0}',
      '.dss-reader blockquote{margin:8px 0;padding-left:10px;border-left:2px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}',
      '.dss-reader .plain{white-space:pre-wrap;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.6}',
      '.dss-localplayer{position:relative;width:100%;max-width:900px;aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);margin-bottom:12px}',
      '.dss-slides{width:100%;max-width:900px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;overflow:hidden;background:var(--dsw-alias-bg-layer-1);margin-bottom:12px}',
      '.dss-slide-img{display:block;width:100%;height:auto}',
      '.dss-pdf-scroll{position:relative;flex:1;min-height:0;overflow:auto;padding:14px 0;background:var(--dsw-alias-bg-layer-2);border-radius:10px}',
      '.dss-pdf-wrap{display:flex;gap:12px;height:calc(100vh - 250px);min-height:420px}',
      '.dss-pdf-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}',
      '.dss-pdf-side{flex:none;width:320px;min-height:0;display:flex;flex-direction:column}',
      '.dss-pdf-page{position:relative;margin:0 auto 14px;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.18);overflow:hidden}',
      '.dss-pdf-page canvas{display:block}',
      '.dss-pdf-text{position:absolute;inset:0;overflow:clip;line-height:1;text-align:initial;opacity:1}',
      '.dss-pdf-text span,.dss-pdf-text br{position:absolute;color:transparent;white-space:pre;transform-origin:0 0;cursor:text;user-select:text}',
      '.dss-pdf-text ::selection{background:rgba(64,132,255,.35)}',
      '.dss-anno-layer{position:absolute;inset:0;pointer-events:none}',
      '.dss-anno-rect{position:absolute;border-radius:2px;pointer-events:auto}',
      '.dss-anno-rect.highlight{opacity:.35;background:#ffd54a}',
      '.dss-anno-rect.highlight.green{background:#7ee08a}',
      '.dss-anno-rect.highlight.blue{background:#79c0ff}',
      '.dss-anno-rect.highlight.pink{background:#ff9ec4}',
      '.dss-anno-rect.highlight.purple{background:#c3a6ff}',
      '.dss-anno-rect.underline{border-bottom:2px solid #ffd54a;border-radius:0}',
      '.dss-anno-rect.underline.green{border-color:#7ee08a}',
      '.dss-anno-rect.underline.blue{border-color:#79c0ff}',
      '.dss-anno-rect.underline.pink{border-color:#ff9ec4}',
      '.dss-anno-rect.underline.purple{border-color:#c3a6ff}',
      '.dss-anno-rect.note{background:rgba(126,224,138,.25);border:1px dashed #4bbf5e}',
      '.dss-anno-rect.question{background:rgba(255,158,196,.25);border:1px dashed #e0578f}',
      '.dss-anno-bar{position:fixed;z-index:60;display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:10px;background:var(--dsw-alias-bg-overlay,#1f2328);border:1px solid var(--dsw-alias-border-l2);box-shadow:0 6px 24px rgba(0,0,0,.28)}',
      '.dss-anno-kind{height:24px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;cursor:pointer}',
      '.dss-anno-kind:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dss-anno-kind.primary{background:var(--dsw-alias-bg-accent,#2f6fdb);border-color:transparent;color:#fff}',
      '.dss-trans-card{position:fixed;z-index:61;width:420px;max-width:calc(100vw - 32px);max-height:60vh;display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:12px;background:var(--dsw-alias-bg-overlay,#1f2328);border:1px solid var(--dsw-alias-border-l2);box-shadow:0 10px 32px rgba(0,0,0,.32)}',
      '.dss-trans-head{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dss-trans-title{font-weight:600}',
      '.dss-trans-body{overflow:auto;min-height:0;font-size:13px;line-height:1.7}',
      '.dss-anno-sep{width:1px;height:18px;background:var(--dsw-alias-border-l2)}',
      '.dss-anno-dot{width:16px;height:16px;border-radius:50%;border:1px solid rgba(0,0,0,.2);cursor:pointer;padding:0}',
      '.dss-anno-dot.yellow{background:#ffd54a}.dss-anno-dot.green{background:#7ee08a}.dss-anno-dot.blue{background:#79c0ff}.dss-anno-dot.pink{background:#ff9ec4}.dss-anno-dot.purple{background:#c3a6ff}',
      '.dss-anno-panel{display:flex;flex-direction:column;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--dsw-alias-border-l1);margin-bottom:10px}',
      '.dss-anno-stats{font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dss-anno-empty{font-size:12px;color:var(--dsw-alias-label-tertiary)}',
      '.dss-anno-list{display:flex;flex-direction:column;gap:8px;max-height:320px;overflow:auto}',
      '.dss-anno-item{border-left:3px solid #ffd54a;padding:4px 0 4px 8px;display:flex;flex-direction:column;gap:4px}',
      '.dss-anno-item.green{border-color:#7ee08a}.dss-anno-item.blue{border-color:#79c0ff}.dss-anno-item.pink{border-color:#ff9ec4}.dss-anno-item.purple{border-color:#c3a6ff}',
      '.dss-anno-head{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dss-anno-jump{flex:none;font-size:11px;padding:1px 6px;border-radius:4px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}',
      '.dss-anno-snip{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dss-anno-comment{width:100%;min-height:26px;resize:vertical;font-size:12px;line-height:1.5;padding:4px 6px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}',
      '.dss-page-text{max-width:900px;margin-top:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:10px 12px;background:var(--dsw-alias-bg-layer-1)}',
      '.dss-page-text-pre{white-space:pre-wrap;font-size:13px;line-height:1.7;margin:6px 0 0;max-height:340px;overflow:auto;user-select:text;font-family:inherit}',
      '.dss-localplayer .dss-video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}',
      '.dss-docnotes{flex:none;width:300px;min-height:0;overflow:auto;border-left:1px solid var(--dsw-alias-border-l1);padding:14px 14px 20px;display:flex;flex-direction:column;gap:8px}',
      '.dss-docnotes-inline{width:100%;max-width:900px;margin-top:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:12px 14px;overflow:visible;min-height:0}',
      '.dss-docnotes-head{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary);overflow:hidden}',
      '.dss-docnotes-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '@media (max-width:900px){.dss-lib{width:220px}.dss-tree{width:220px}}',
    ].join('\n');

    // ---- helpers ----------------------------------------------------------

    function clock(seconds) {
      const total = Math.max(0, Math.floor(Number(seconds) || 0));
      const hh = Math.floor(total / 3600);
      const mm = Math.floor((total % 3600) / 60);
      const ss = total % 60;
      const pad = (n) => String(n).padStart(2, '0');
      return hh > 0 ? hh + ':' + pad(mm) + ':' + pad(ss) : pad(mm) + ':' + pad(ss);
    }

    function parseClock(text) {
      const parts = String(text || '').split(':').map((p) => Number(p));
      if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
      if (parts.length === 1) return Math.floor(parts[0]);
      if (parts.length === 2) return Math.floor(parts[0] * 60 + parts[1]);
      if (parts.length === 3) return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2]);
      return null;
    }

    function shortBytes(n) {
      if (!Number.isFinite(n)) return '';
      if (n < 1024) return n + ' B';
      if (n < 1024 * 1024) return Math.round(n / 102.4) / 10 + ' KB';
      return Math.round(n / 104857.6) / 10 + ' MB';
    }

    function endpoint(action, params) {
      // A relative path is what both shells want: same-origin in Web, and the
      // `dsh-app://app` protocol handler forwards it to the Host on Desktop.
      const query = new URLSearchParams({ action });
      Object.entries(params || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
      });
      return API + '?' + query.toString();
    }

    async function getJson(action, params) {
      const res = await fetch(endpoint(action, params), { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.message || data.detail || data.error || ('HTTP ' + res.status));
      return data;
    }

    async function postJson(action, payload) {
      const res = await fetch(endpoint(action), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        const error = new Error(data.detail || data.hint || data.error || ('HTTP ' + res.status));
        error.payload = data;
        throw error;
      }
      return data;
    }

    // ---- minimal markdown -------------------------------------------------

    function inline(text, keyPrefix) {
      const nodes = [];
      const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
      let last = 0;
      let match;
      let i = 0;
      while ((match = pattern.exec(text)) !== null) {
        if (match.index > last) nodes.push(text.slice(last, match.index));
        const token = match[0];
        if (token.startsWith('**')) nodes.push(h('strong', { key: keyPrefix + i++ }, token.slice(2, -2)));
        else if (token.startsWith('`')) nodes.push(h('code', { key: keyPrefix + i++ }, token.slice(1, -1)));
        else {
          const link = /\[([^\]]+)\]\(([^)]+)\)/.exec(token);
          nodes.push(h('a', { key: keyPrefix + i++, href: link[2], target: '_blank', rel: 'noreferrer' }, link[1]));
        }
        last = match.index + token.length;
      }
      if (last < text.length) nodes.push(text.slice(last));
      return nodes;
    }

    function markdown(text, className) {
      const lines = String(text || '').split(/\r?\n/);
      const blocks = [];
      let list = null;
      let fence = null;
      let fenceLines = [];
      const flushList = () => { if (list) { blocks.push(h('ul', { key: 'ul' + blocks.length }, list)); list = null; } };
      lines.forEach((raw, index) => {
        const line = raw.replace(/\s+$/, '');
        if (fence !== null) {
          if (line.startsWith('```')) {
            blocks.push(h('pre', { key: 'pre' + index }, h('code', null, fenceLines.join('\n'))));
            fence = null;
            fenceLines = [];
          } else fenceLines.push(raw);
          return;
        }
        if (line.startsWith('```')) { flushList(); fence = line.slice(3); return; }
        if (!line.trim()) { flushList(); return; }
        const heading = /^(#{1,6})\s+(.*)$/.exec(line);
        if (heading) {
          flushList();
          const level = Math.min(3, heading[1].length);
          blocks.push(h('h' + level, { key: 'h' + index }, inline(heading[2], 'h' + index)));
          return;
        }
        if (/^>\s?/.test(line)) { flushList(); blocks.push(h('blockquote', { key: 'q' + index }, inline(line.replace(/^>\s?/, ''), 'q' + index))); return; }
        if (/^[-*+]\s+/.test(line)) {
          if (list === null) list = [];
          list.push(h('li', { key: 'li' + index }, inline(line.replace(/^[-*+]\s+/, ''), 'li' + index)));
          return;
        }
        flushList();
        blocks.push(h('p', { key: 'p' + index }, inline(line, 'p' + index)));
      });
      if (fence !== null) blocks.push(h('pre', { key: 'pre-end' }, h('code', null, fenceLines.join('\n'))));
      flushList();
      return h('div', { className: className || 'dss-note-body' }, blocks);
    }

    // ---- components -------------------------------------------------------

    function StudyIcon({ size }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 64 64', 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 3.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        h('path', { d: 'M6 25.5 32 13l26 12.5L32 38 6 25.5Z' }),
        h('path', { d: 'M15 30v11.5c0 3.6 7.6 6.5 17 6.5s17-2.9 17-6.5V30' }),
        h('path', { d: 'M53 28v11' }));
    }

    /**
     * Feed one ffmpeg-remuxed DASH stream to MSE.
     * The stream starts at zero while `base` is the real position it began at,
     * so the panel always shows `base + video.currentTime`.
     */
    function createMseSession(video, { url, mime, mimes, base, duration, onReady, onError }) {
      const media = new MediaSource();
      const objectUrl = URL.createObjectURL(media);
      const queue = [];
      const candidates = (mimes && mimes.length ? mimes : [mime]).filter(Boolean);
      let reader = null;
      let stopped = false;
      let ended = false;
      let buffer = null;
      let appended = 0;
      // A silent ffmpeg failure must surface instead of spinning forever.
      const watchdog = setTimeout(() => {
        if (stopped) return;
        if (buffer === null) { onError(new Error('sourceopen timeout')); stop(); }
      }, 20000);

      video.src = objectUrl;

      function stop() {
        if (stopped) return;
        stopped = true;
        clearTimeout(watchdog);
        try { if (reader) reader.cancel(); } catch (error) { /* already closed */ }
        try { if (buffer && buffer.updating) buffer.abort(); } catch (error) { /* already detached */ }
        try { URL.revokeObjectURL(objectUrl); } catch (error) { /* already revoked */ }
        try { video.removeAttribute('src'); video.load(); } catch (error) { /* element gone */ }
      }

      /** Seconds of media buffered ahead of the playhead. */
      function bufferedAhead() {
        if (buffer === null) return 0;
        try {
          const ranges = buffer.buffered;
          const now = video.currentTime;
          for (let i = 0; i < ranges.length; i += 1) {
            if (ranges.start(i) <= now + 0.5 && ranges.end(i) >= now) return ranges.end(i) - now;
          }
        } catch (error) { /* ranges unavailable while initializing */ }
        return 0;
      }

      function drain() {
        if (stopped || buffer === null || buffer.updating) return;
        // Drop media the playhead has passed: a long lecture would otherwise
        // keep every byte it ever played in the SourceBuffer.
        try {
          const ranges = buffer.buffered;
          if (ranges.length > 0 && video.currentTime > 60 && ranges.start(0) < video.currentTime - 30) {
            buffer.remove(0, video.currentTime - 30);
            return;
          }
        } catch (error) { /* buffered ranges unavailable while initializing */ }
        if (queue.length > 0) {
          const chunk = queue[0];
          try {
            buffer.appendBuffer(chunk);
            queue.shift();
            appended += chunk.byteLength;
          } catch (error) {
            if (error && error.name === 'QuotaExceededError') {
              // Free space and retry this same chunk on the next updateend.
              try { buffer.remove(0, Math.max(1, video.currentTime - 5)); } catch (inner) { /* nothing else to do */ }
              return;
            }
            onError(error);
            stop();
            return;
          }
          return;
        }
        if (ended) { try { media.endOfStream(); } catch (error) { /* already ended */ } }
      }

      async function pump() {
        while (!stopped) {
          // ffmpeg produces far faster than realtime; keep ~40 s ahead instead
          // of filling the SourceBuffer's quota.
          if (bufferedAhead() > 40) {
            await new Promise((resolve) => setTimeout(resolve, 250));
            continue;
          }
          let result;
          try { result = await reader.read(); } catch (error) { if (!stopped) onError(error); return; }
          if (stopped) return;
          if (result.done) {
            ended = true;
            // An init segment alone means the CDN ignored the seek range.
            if (appended < 200 * 1024) { onError(new Error('empty stream')); stop(); return; }
            drain();
            return;
          }
          queue.push(result.value);
          drain();
        }
      }

      media.addEventListener('sourceopen', () => {
        let lastError = null;
        for (const candidate of candidates) {
          try {
            buffer = media.addSourceBuffer(candidate);
            break;
          } catch (error) { lastError = error; }
        }
        if (buffer === null) {
          onError(lastError || new Error('no supported codec: ' + candidates.join(' | ')));
          stop();
          return;
        }
        try {
          media.duration = Math.max(1, duration);
          buffer.mode = 'segments';
          buffer.addEventListener('updateend', drain);
          onReady();
        } catch (error) { onError(error); stop(); }
      }, { once: true });

      void (async () => {
        try {
          const response = await fetch(url);
          const type = String(response.headers.get('content-type') || '');
          if (!response.ok || response.body === null || !type.startsWith('video/')) {
            // The Host answers with JSON when no CDN node served the range.
            const detail = type.includes('json') ? await response.json().catch(() => ({})) : {};
            throw new Error(detail.message || detail.detail || detail.error || ('HTTP ' + response.status));
          }
          reader = response.body.getReader();
          void pump();
        } catch (error) { if (!stopped) onError(error); }
      })();

      return { stop, base };
    }

    /**
     * Progressive playback has no MSE timeline to offset, so the seek has to
     * land on the element itself. Metadata can arrive before or after the
     * listener attaches, so retry briefly instead of trusting one event.
     */
    function seekElement(video, target) {
      const apply = (attempt) => {
        if (Math.abs(video.currentTime - target) < 2) return;
        try { video.currentTime = target; } catch (error) { /* metadata not ready yet */ }
        if (attempt < 2) setTimeout(() => apply(attempt + 1), 700);
      };
      apply(0);
    }

    /** Best-effort browser-side diagnostics the Host appends to client.log. */
    function report(message, detail, extra) {
      try {
        void fetch('/study/api?action=clientlog', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ message, detail, extra }),
        }).catch(() => {});
      } catch (error) { /* never break playback for a log line */ }
    }

    /** Save text through a temporary object URL. */
    function downloadText(name, text, type) {
      try {
        const blob = new Blob([text], { type: type || 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        return true;
      } catch (error) {
        return false;
      }
    }

    /**
     * Put one frame on the clipboard. Chromium only accepts PNG in a
     * ClipboardItem, so the JPEG is redrawn through a canvas first; the frame is
     * same-origin, so the canvas stays untainted.
     */
    async function copyImageToClipboard(url) {
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const blob = await response.blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw new Error('canvas toBlob failed');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    }

    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, (character) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      }[character]));
    }

    function inlineHtml(text) {
      let out = escapeHtml(text);
      out = out.replace(/`([^`]+)`/g, (_, code) => `<code>${code}</code>`);
      out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" rel="noreferrer">$1</a>');
      return out;
    }

    /** The same Markdown subset the panel renders, as standalone HTML. */
    function markdownToHtml(text) {
      const lines = String(text ?? '').split(/\r?\n/);
      const output = [];
      let inList = false;
      let inFence = false;
      let fenceLines = [];
      const closeList = () => { if (inList) { output.push('</ul>'); inList = false; } };
      for (const raw of lines) {
        if (inFence) {
          if (raw.startsWith('```')) {
            output.push(`<pre><code>${escapeHtml(fenceLines.join('\n'))}</code></pre>`);
            inFence = false;
            fenceLines = [];
          } else fenceLines.push(raw);
          continue;
        }
        if (raw.startsWith('```')) { closeList(); inFence = true; continue; }
        const line = raw.replace(/\s+$/, '');
        if (!line.trim()) { closeList(); continue; }
        const heading = /^(#{1,6})\s+(.*)$/.exec(line);
        if (heading) {
          closeList();
          const level = Math.min(3, heading[1].length);
          output.push(`<h${level}>${inlineHtml(heading[2])}</h${level}>`);
          continue;
        }
        if (/^>\s?/.test(line)) { closeList(); output.push(`<blockquote>${inlineHtml(line.replace(/^>\s?/, ''))}</blockquote>`); continue; }
        if (/^[-*+]\s+/.test(line)) {
          if (!inList) { output.push('<ul>'); inList = true; }
          output.push(`<li>${inlineHtml(line.replace(/^[-*+]\s+/, ''))}</li>`);
          continue;
        }
        closeList();
        output.push(`<p>${inlineHtml(line)}</p>`);
      }
      closeList();
      if (inFence) output.push(`<pre><code>${escapeHtml(fenceLines.join('\n'))}</code></pre>`);
      return output.join('\n');
    }

    /** Deep link into the Bilibili page, optionally at a page and a moment. */
    function biliVideoUrl(bvid, page, t) {
      const base = `https://www.bilibili.com/video/${bvid}/`;
      const params = [];
      if (Number(page) > 1) params.push(`p=${Number(page)}`);
      if (Number.isFinite(Number(t)) && Number(t) > 0) params.push(`t=${Math.floor(Number(t))}`);
      return params.length > 0 ? `${base}?${params.join('&')}` : base;
    }

    function buildHtmlDocument({ title, meta, link, items }) {
      const style = [
        ':root{color-scheme:light dark}',
        'body{font:14px/1.75 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;max-width:880px;margin:40px auto;padding:0 22px;background:#fff;color:#1f2328}',
        'h1{font-size:22px;margin:0 0 8px}h2,h3{font-size:15px;margin:14px 0 6px}',
        '.meta{color:#6a737d;font-size:13px;margin-bottom:24px}',
        'section{border-top:1px solid #eaecef;padding:18px 0}',
        '.head{display:flex;align-items:center;gap:8px;margin-bottom:8px}',
        '.time{font-size:12px;font-variant-numeric:tabular-nums;color:#0b6bcb;background:#eef5ff;border-radius:4px;padding:1px 8px;text-decoration:none;display:inline-block}',
        '.time:hover{text-decoration:underline}',
        '.meta a{color:#0b6bcb}',
        '.tag{font-size:11px;color:#6a737d;border:1px solid #dfe2e5;border-radius:9px;padding:0 7px}',
        'p{margin:6px 0}ul{margin:6px 0;padding-left:22px}',
        'pre{background:#f6f8fa;padding:12px;border-radius:8px;overflow:auto}',
        'code{background:#f6f8fa;padding:1px 4px;border-radius:4px;font-size:12px}',
        'pre code{background:none;padding:0}',
        'blockquote{margin:8px 0;padding-left:12px;border-left:3px solid #dfe2e5;color:#6a737d}',
        'img{max-width:100%;border:1px solid #eaecef;border-radius:8px;margin-top:10px;display:block}',
        '@media (prefers-color-scheme:dark){body{background:#16181d;color:#e6e6e6}section{border-color:#2a2d34}.meta,.tag,blockquote{color:#9aa4ae}.time{background:#12233a;color:#79b8ff}.tag{border-color:#2f343c}pre,code{background:#1d2026}img{border-color:#2a2d34}}',
      ].join('\n');
      const body = items.map((item) => [
        '<section>',
        `<div class="head"><a class="time" href="${escapeHtml(item.href || link || '#')}" target="_blank" rel="noreferrer">${escapeHtml(item.time)}</a>${item.source ? `<span class="tag">${escapeHtml(item.source)}</span>` : ''}</div>`,
        markdownToHtml(item.body),
        item.image ? `<img alt="画面" src="${item.image}">` : '',
        '</section>',
      ].join('\n')).join('\n');
      return [
        '<!doctype html>',
        '<html lang="zh-CN"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width,initial-scale=1">',
        `<title>${escapeHtml(title)}</title>`,
        `<style>\n${style}\n</style></head><body>`,
        `<h1>${escapeHtml(title)}</h1>`,
        `<div class="meta">${escapeHtml(meta)}${link ? ` · <a href="${escapeHtml(link)}" target="_blank" rel="noreferrer">打开视频</a>` : ''}</div>`,
        body,
        '</body></html>',
      ].join('\n');
    }

    /** Read one frame as a data URL so the exported HTML stays self-contained. */
    async function imageDataUrl(url) {
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const blob = await response.blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('read failed'));
        reader.readAsDataURL(blob);
      });
    }

    /**
     * pdf.js is loaded from the plugin's own static prefix so its relative
     * sibling imports resolve; the module and worker are cached for the session.
     */
    let pdfjsModulePromise = null;
    function loadPdfjs() {
      if (pdfjsModulePromise === null) {
        const base = new URL('/study/pdfjs/', window.location.href);
        pdfjsModulePromise = import(new URL('build/pdf.min.mjs', base).href)
          .then((module) => {
            module.GlobalWorkerOptions.workerSrc = new URL('build/pdf.worker.min.mjs', base).href;
            return module;
          })
          .catch((error) => {
            pdfjsModulePromise = null;
            throw error;
          });
      }
      return pdfjsModulePromise;
    }

    function StudyPanel({ t }) {
      const [tab, setTab] = useState('bili');
      const [videos, setVideos] = useState([]);
      const [notes, setNotes] = useState({});
      const [caps, setCaps] = useState(null);
      const [docsRoot, setDocsRoot] = useState('');
      const [status, setStatus] = useState({ kind: '', text: '' });
      const [busy, setBusy] = useState('');
      const [loginOpen, setLoginOpen] = useState(false);
      const [sessInput, setSessInput] = useState('');
      const [loginBusy, setLoginBusy] = useState(false);
      const [loginMsg, setLoginMsg] = useState('');
      const [qr, setQr] = useState(null);
      const [qrState, setQrState] = useState('');
      const [qrMessage, setQrMessage] = useState('');
      const [manualOpen, setManualOpen] = useState(false);

      const [input, setInput] = useState('');
      const [current, setCurrent] = useState('');
      const [detail, setDetail] = useState(null);
      const [page, setPage] = useState(1);
      const [startAt, setStartAt] = useState(0);
      const [autoPlayOnLoad, setAutoPlayOnLoad] = useState(true);
      const [pos, setPos] = useState(0);
      const [playing, setPlaying] = useState(false);
      const [playState, setPlayState] = useState('idle');
      const [quality, setQuality] = useState('');
      const [playError, setPlayError] = useState('');
      const [scrub, setScrub] = useState(0);
      const [dragging, setDragging] = useState(false);
      const [subOpen, setSubOpen] = useState(false);
      const [subLines, setSubLines] = useState([]);
      const [subLoading, setSubLoading] = useState(false);
      const [subNone, setSubNone] = useState(false);
      const [subError, setSubError] = useState('');
      const [rate, setRate] = useState(1);
      const [editingId, setEditingId] = useState('');
      const [editDraft, setEditDraft] = useState('');
      const [editBusy, setEditBusy] = useState(false);
      const [timeText, setTimeText] = useState('');
      const [draft, setDraft] = useState('');
      const notesRef = useRef(null);
      const stageRef = useRef(null);
      const videoRef = useRef(null);
      const playerRef = useRef(null);
      const sessionRef = useRef(null);
      const baseRef = useRef(0);
      const seekTimer = useRef(0);
      const rangeRef = useRef(null);
      const draggingRef = useRef(false);
      const rateRef = useRef(1);

      const say = useCallback((kind, text) => setStatus({ kind, text }), []);

      const loadState = useCallback(async () => {
        try {
          const data = await getJson('state');
          setVideos(data.videos || []);
          setNotes(data.notes || {});
          setCaps(data.capabilities || null);
          if (data.docsRoot) setDocsRoot(data.docsRoot);
          if (Number(data.playbackRate) > 0) {
            rateRef.current = Number(data.playbackRate);
            setRate(Number(data.playbackRate));
          }
          if (Number(data.port) > 0) setDirectPort(Number(data.port));
          return data;
        } catch (error) {
          say('err', t('loadFailed') + ': ' + error.message);
          return null;
        }
      }, [say, t]);

      useEffect(() => {
        void (async () => {
          const data = await loadState();
          const last = data?.last;
          if (!last?.bvid) return;
          const known = (data.videos || []).some((video) => video.bvid === last.bvid);
          if (!known) return;
          // Return to the video that was playing and stay paused on its position.
          setAutoPlayOnLoad(false);
          void selectVideo(last.bvid, { page: last.page, t: last.t });
          say('info', t('resumed') + ' ' + clock(last.t));
        })();
      }, [loadState]);

      const saveLogin = useCallback(async () => {
        const value = sessInput.trim();
        if (!value) return;
        setLoginBusy(true);
        setLoginMsg('');
        try {
          const data = await postJson('credential', { sessdata: value });
          setLoginOpen(false);
          setSessInput('');
          await loadState();
          if (current) await selectVideo(current);
          say('ok', t('loginOk') + (data.uname ? ' · ' + data.uname : ''));
        } catch (error) {
          setLoginMsg(error.payload?.message || error.message || t('loginFailed'));
        } finally {
          setLoginBusy(false);
        }
      }, [sessInput, loadState, current, say, t]);

      const logout = useCallback(async () => {
        setLoginBusy(true);
        try {
          await postJson('credential', { clear: true });
          setLoginOpen(false);
          await loadState();
          if (current) await selectVideo(current);
        } catch (error) {
          setLoginMsg(error.message);
        } finally {
          setLoginBusy(false);
        }
      }, [loadState, current, t]);

      const startQr = useCallback(async () => {
        setQrState('starting');
        setQrMessage('');
        setQr(null);
        try {
          const data = await postJson('qr.start', {});
          setQr({ key: data.key, svg: data.svg });
          setQrState('waiting');
        } catch (error) {
          setQrState('error');
          setQrMessage(error.message);
        }
      }, []);

      const rateVideo = useCallback(async (bvid, stars) => {
        try {
          const data = await postJson('rate', { bvid, stars });
          if (!data.ok) throw new Error(data.error || 'failed');
          setVideos((prev) => prev.map((video) => (video.bvid === bvid ? { ...video, stars: data.stars } : video)));
        } catch (error) {
          say('err', error.message);
        }
      }, [say]);

      /** Five stars; clicking the current value clears the rating. */
      const starRow = (value, onPick) => h('span', { className: 'dss-stars', title: t('starsHint') },
        [1, 2, 3, 4, 5].map((n) => h('button', {
          key: n,
          type: 'button',
          className: 'dss-star' + (n <= value ? ' on' : ''),
          title: n + ' / 5',
          onClick: (event) => { event.stopPropagation(); onPick(n === value ? 0 : n); },
        }, '★')));

      /** Watch progress for one library row, across parts. */
      const progressBadge = (video) => {
        const progress = video.progress ?? null;
        const seconds = Number(progress?.t ?? 0);
        if (progress === null || !(seconds > 0)) return null;
        const pages = Array.isArray(video.pages) ? video.pages : [];
        const durations = pages.map((part) => Number(part.duration) || 0);
        const total = durations.reduce((sum, value) => sum + value, 0) || Number(video.duration || 0);
        const pageIndex = Math.max(1, Number(progress.page) || 1);
        const before = durations.slice(0, pageIndex - 1).reduce((sum, value) => sum + value, 0);
        const position = before + seconds;
        if (!(total > 0)) return null;
        const percent = Math.max(1, Math.min(100, Math.round((position / total) * 100)));
        return h('span', {
          className: 'dss-progress',
          title: clock(position) + ' / ' + clock(total),
        },
          h('span', { className: 'dss-progress-track' },
            h('span', { className: 'dss-progress-fill', style: { width: percent + '%' } })),
          h('span', { className: 'dss-progress-text' }, t('watched') + ' ' + percent + '%'));
      };

      const selectVideo = useCallback(async (bvid, opts) => {
        setCurrent(bvid);
        setBusy('video');
        try {
          const data = await getJson('video', { bvid, page: opts && opts.page ? opts.page : 1 });
          // `pageDuration`, `dash` and `stream` are siblings of `video` in the
          // response; fold them in so the player reads one object.
          setDetail({ ...data.video, pageDuration: data.pageDuration, dash: data.dash, stream: data.stream, cid: data.cid });
          setPage(data.page || 1);
          const raw = opts && Number.isFinite(opts.t) ? opts.t : (data.video.lastT || 0);
          const pageDuration = Math.max(1, Math.floor(data.pageDuration || data.video.duration || 0));
          const start = Math.min(Math.max(0, Math.floor(raw)), pageDuration - 1);
          setStartAt(start);
          setPos(start);
          setScrub(start);
          setNotes((prev) => ({ ...prev, [bvid]: prev[bvid] || [] }));
          if (opts && opts.focus) say('ok', '');
        } catch (error) {
          say('err', error.message);
        } finally {
          setBusy('');
        }
      }, [say]);


      // Poll the QR while the login dialog shows a live code.
      useEffect(() => {
        if (!loginOpen || !qr || !qr.key) return undefined;
        if (qrState !== 'waiting' && qrState !== 'scanned') return undefined;
        let stopped = false;
        const stop = () => { stopped = true; clearInterval(timer); };
        const timer = setInterval(() => {
          if (stopped) return;
          void (async () => {
            try {
              const data = await getJson('qr.poll', { key: qr.key });
              if (stopped) return;
              if (data.state === 'scanned') setQrState('scanned');
              else if (data.state === 'expired') setQrState('expired');
              else if (data.state === 'error') { setQrState('error'); setQrMessage(data.message || ''); }
              else if (data.state === 'ok') {
                setQrState('ok');
                stop();
                setLoginOpen(false);
                await loadState();
                if (current) await selectVideo(current);
                say('ok', t('loginOk') + (data.uname ? ' · ' + data.uname : ''));
              }
            } catch { /* transient: keep polling */ }
          })();
        }, 2000);
        return stop;
      }, [loginOpen, qr, qrState, loadState, current, selectVideo, say, t]);

      const addVideo = useCallback(async () => {
        const text = input.trim();
        if (!text) return;
        setBusy('add');
        say('', '');
        try {
          const data = await postJson('add', { input: text });
          setInput('');
          await loadState();
          await selectVideo(data.video.bvid, { page: data.page || 1, t: data.t || 0 });
        } catch (error) {
          const msg = error.payload && error.payload.error === 'no_bvid' ? '没有识别出 BV 号' : error.message;
          say('err', msg);
        } finally {
          setBusy('');
        }
      }, [input, loadState, say, selectVideo]);

      const removeVideo = useCallback(async (bvid) => {
        try {
          await postJson('remove', { bvid });
          if (bvid === current) { setCurrent(''); setDetail(null); }
          await loadState();
        } catch (error) { say('err', error.message); }
      }, [current, loadState, say]);

      // The panel owns the player, so the position is exact: DASH sessions run
      // from a base offset, progressive playback runs on the element's timeline.
      const currentT = useCallback(() => Math.floor(baseRef.current + (videoRef.current?.currentTime ?? 0)), []);

      const startPlayback = useCallback((at, options) => {
        const video = videoRef.current;
        if (!video || !detail) return;
        // A multi-part video reports the whole series' duration; one page is
        // what actually plays, so every position lives inside that page.
        const pageDuration = Math.max(1, Math.floor(detail.pageDuration || detail.duration || 0));
        const target = Math.min(Math.max(0, Math.floor(at)), Math.max(0, pageDuration - 10));
        if (sessionRef.current) { sessionRef.current.stop(); sessionRef.current = null; }
        setPos(target);
        setScrub(target);
        setStartAt(target);
        if (rangeRef.current) rangeRef.current.value = String(target);
        setPlayState('loading');
        setPlayError('');
        baseRef.current = target;
        const autoplay = !options || options.autoplay !== false;
        const mime = detail.dash && detail.dash.mime;
        // Do not pre-judge with isTypeSupported: an unsupported codec string is
        // reported by addSourceBuffer anyway, and the ladder below covers the
        // profile spelling differences.
        const canDash = Boolean(mime);
        report('seek', canDash ? 'dash' : 'progressive', { bvid: detail.bvid, page, target, mime });
        if (canDash) {
          setQuality(detail.dash.label || '1080P');
          sessionRef.current = createMseSession(video, {
            url: endpoint('dash', { bvid: detail.bvid, page, t: target }),
            mime,
            mimes: [
              mime,
              'video/mp4; codecs="avc1.640028,mp4a.40.2"',
              'video/mp4; codecs="avc1.42E01E,mp4a.40.2"',
            ],
            base: target,
            duration: Math.max(1, pageDuration - target),
            onReady: () => {
              setPlayState('ready');
              try { video.playbackRate = rateRef.current; } catch (error) { /* unsupported rate */ }
              say('ok', t('jumped') + ' ' + clock(target) + ' · ' + (detail.dash.label || '1080P'));
              if (autoplay) void video.play().catch(() => {});
            },
            onError: (error) => {
              const message = String((error && error.message) || error || '');
              setPlayError(message);
              setPlayState('error');
              report('mse-error', message, { bvid: detail.bvid, page, target, mime });
            },
          });
          return;
        }
        setQuality((detail.stream && detail.stream.label) || '720P');
        // Attach the seek before assigning src: a stale readyState from the
        // previous media would otherwise swallow it and playback restarts at 0.
        video.addEventListener('loadedmetadata', () => seekElement(video, target), { once: true });
        video.src = endpoint('stream', { bvid: detail.bvid, page });
        setPlayState('ready');
        sessionRef.current = { stop: () => { try { video.removeAttribute('src'); video.load(); } catch (error) { /* gone */ } } };
        seekElement(video, target);
        say('ok', t('jumped') + ' ' + clock(target) + ' · 720P');
        if (autoplay) void video.play().catch(() => {});
      }, [detail, page]);

      const jumpTo = useCallback((seconds) => {
        startPlayback(Math.max(0, Math.floor(seconds)));
        // Bring the player back into view so the jump is visible.
        stageRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }, [startPlayback]);

      // Dragging commits on release, but a released-outside or an odd pointer
      // sequence must not swallow the seek: the debounce guarantees it lands.
      const seekTo = useCallback((value) => {
        const target = Math.max(0, Math.floor(value));
        setScrub(target);
        draggingRef.current = true;
        setDragging(true);
        say('info', t('seeking') + ' ' + clock(target));
        clearTimeout(seekTimer.current);
        seekTimer.current = setTimeout(() => {
          draggingRef.current = false;
          setDragging(false);
          startPlayback(target);
        }, 320);
      }, [startPlayback, say, t]);

      useEffect(() => () => clearTimeout(seekTimer.current), []);

      const togglePlay = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) void video.play().catch(() => {});
        else video.pause();
      }, []);

      const changeRate = useCallback((value) => {
        const next = Number(value);
        rateRef.current = Number.isFinite(next) && next > 0 ? next : 1;
        setRate(rateRef.current);
        const video = videoRef.current;
        if (video) { try { video.playbackRate = rateRef.current; } catch (error) { /* unsupported rate */ } }
        void postJson('prefs', { playbackRate: rateRef.current }).catch(() => {});
      }, []);

      const useProgressive = useCallback((at) => {
        const video = videoRef.current;
        if (!video || !detail) return;
        if (sessionRef.current) { sessionRef.current.stop(); sessionRef.current = null; }
        const target = Math.max(0, Math.floor(at ?? pos));
        baseRef.current = 0;
        setQuality((detail.stream && detail.stream.label) || '720P');
        video.addEventListener('loadedmetadata', () => seekElement(video, target), { once: true });
        video.src = endpoint('stream', { bvid: detail.bvid, page });
        setPlayState('ready');
        seekElement(video, target);
        setPos(target);
        setScrub(target);
        void video.play().catch(() => {});
      }, [detail, page, pos]);

      const toggleSubs = useCallback(async () => {
        if (!detail) return;
        if (subOpen) { setSubOpen(false); return; }
        setSubOpen(true);
        if (subLines.length > 0 && !subNone) return;
        setSubLoading(true);
        setSubNone(false);
        setSubError('');
        try {
          const data = await getJson('subtitle', { bvid: detail.bvid, cid: detail.cid, t: 0, full: 1 });
          setSubLines((data.lines || []).slice(0, 1200));
          setSubNone(!data.available || (data.lines || []).length === 0);
        } catch (error) {
          setSubNone(true);
          setSubError(error.message);
          say('err', error.message);
        } finally {
          setSubLoading(false);
        }
      }, [detail, subOpen, subLines.length, subNone, say]);

      // Space toggles the player that owns the current tab. Text fields keep
      // their space, and the PDF reader keeps its scrolling.
      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.code !== 'Space' && event.key !== ' ') return;
          if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
          const target = event.target;
          const tag = target?.tagName ?? '';
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
          const video = tab === 'bili' ? videoRef.current : docVideoRef.current;
          if (!video) return;
          event.preventDefault();
          if (video.paused) void video.play().catch(() => {});
          else video.pause();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
      }, [tab]);

      useEffect(() => {
        if (!detail) return undefined;
        // Restored sessions start paused: the user resumes with the play button.
        startPlayback(startAt, { autoplay: autoPlayOnLoad });
        setAutoPlayOnLoad(true);
        return () => {
          if (sessionRef.current) { sessionRef.current.stop(); sessionRef.current = null; }
        };
      }, [detail && detail.bvid, page]);

      const capture = useCallback(async () => {
        if (!current || !detail) return;
        setBusy('capture');
        say('info', t('autoNoteBusy'));
        const at = currentT();
        try {
          const data = await postJson('capture', { bvid: current, tSec: at, page });
          if (data.duplicate) say('info', t('duplicate'));
          else {
            const where = data.source === 'sprite' ? t('fromSprite') : t('fromFrame');
            say(data.warning ? 'info' : 'ok', t('captured') + where + (data.warning ? ' · ' + data.warning : ''));
          }
          const fresh = await getJson('video', { bvid: current, page });
          setDetail({ ...fresh.video, pageDuration: fresh.pageDuration, dash: fresh.dash, stream: fresh.stream, cid: fresh.cid });
          if (data.note) {
            setNotes((prev) => ({ ...prev, [current]: [...(prev[current] || []), data.note] }));
            // Bring the fresh note into view without moving the player.
            setTimeout(() => {
              const container = notesRef.current;
              if (container && container.lastElementChild) {
                container.lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
              }
            }, 80);
          }
        } catch (error) {
          const payload = error.payload || {};
          say('err', t('captureFailed') + ': ' + (payload.detail || error.message));
        } finally {
          setBusy('');
        }
      }, [current, detail, currentT, page, say, t]);

      const saveNote = useCallback(async () => {
        const body = draft.trim();
        if (!current || !body) return;
        setBusy('note');
        try {
          const data = await postJson('note.add', { bvid: current, tSec: currentT(), body });
          setDraft('');
          setNotes((prev) => ({ ...prev, [current]: [...(prev[current] || []), data.note] }));
          say('ok', '');
        } catch (error) {
          say('err', error.message);
        } finally {
          setBusy('');
        }
      }, [current, draft, currentT, say]);

      const deleteNote = useCallback(async (id) => {
        if (!current) return;
        try {
          await postJson('note.delete', { bvid: current, id });
          setNotes((prev) => ({ ...prev, [current]: (prev[current] || []).filter((n) => n.id !== id) }));
        } catch (error) { say('err', error.message); }
      }, [current, say]);

      const startEdit = useCallback((note) => {
        setEditingId(note.id);
        setEditDraft(note.body || '');
      }, []);

      const saveEdit = useCallback(async (note) => {
        if (!current) return;
        const body = editDraft.trim();
        if (!body) return;
        setEditBusy(true);
        try {
          const data = await postJson('note.update', { bvid: current, id: note.id, body });
          const updated = data.note || { ...note, body };
          setNotes((prev) => ({
            ...prev,
            [current]: (prev[current] || []).map((item) => (item.id === note.id ? updated : item)),
          }));
          setEditingId('');
          say('ok', '');
        } catch (error) {
          say('err', error.message);
        } finally {
          setEditBusy(false);
        }
      }, [current, editDraft, say]);

      const reparse = useCallback(async (note) => {
        if (!current) return;
        setEditBusy(true);
        say('info', t('autoNoteBusy'));
        try {
          const data = await postJson('reparse', { bvid: current, id: note.id });
          if (!data.ok) throw new Error(data.error || 'reparse failed');
          const updated = data.note;
          setNotes((prev) => ({
            ...prev,
            [current]: (prev[current] || []).map((item) => (item.id === note.id ? updated : item)),
          }));
          say('ok', '');
        } catch (error) {
          say('err', t('reparseFailed') + ': ' + error.message);
        } finally {
          setEditBusy(false);
        }
      }, [current, say, t]);

      const copyFrame = useCallback(async (note) => {
        if (!current) return;
        const url = endpoint('frame', { bvid: current, t: note.tSec });
        try {
          await copyImageToClipboard(url);
          say('ok', t('copied'));
        } catch (error) {
          // The clipboard API can be unavailable in an embedded renderer; fall
          // back to handing the user the image file instead of a dead button.
          try {
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `${current}-${note.tSec}.jpg`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            say('info', t('copiedFallback') + ' (' + error.message + ')');
          } catch (inner) {
            say('err', t('copyFailed') + ': ' + error.message);
          }
        }
      }, [current, say, t]);

      const exportNotes = useCallback(() => {
        if (!detail) return;
        const list = notes[current] || [];
        const lines = [
          `# ${detail.title || detail.bvid}`,
          '',
          `- 链接: ${biliVideoUrl(detail.bvid, page, 0)}`,
          `- BV: ${detail.bvid}`,
          ...(detail.pages && detail.pages.length > 1 ? [`- 分P: P${page}`] : []),
          `- 导出时间: ${new Date().toLocaleString()}`,
          `- 笔记数: ${list.length}`,
          '',
        ];
        for (const note of list) {
          lines.push(`## [${clock(note.tSec)}](${biliVideoUrl(detail.bvid, page, note.tSec)})${note.source ? ` · ${note.source}` : ''}`);
          lines.push('');
          lines.push(note.body || '');
          if (note.frame) lines.push('', `![画面](${note.frame})`);
          lines.push('');
        }
        const ok = downloadText(`${detail.bvid}-notes.md`, lines.join('\n'));
        say(ok ? 'ok' : 'err', ok ? t('exported') : t('exportFailed'));
      }, [detail, notes, current, page, say, t]);

      const exportHtml = useCallback(async () => {
        if (!detail) return;
        const list = notes[current] || [];
        say('info', t('exporting'));
        try {
          const items = [];
          for (const note of list) {
            let image = '';
            if (note.frame) {
              try { image = await imageDataUrl(endpoint('frame', { bvid: current, t: note.tSec })); } catch { image = ''; }
            }
            items.push({ time: clock(note.tSec), source: note.source, body: note.body, image, href: biliVideoUrl(detail.bvid, page, note.tSec) });
          }
          const html = buildHtmlDocument({
            title: detail.title || detail.bvid,
            meta: `BV: ${detail.bvid} · 导出时间 ${new Date().toLocaleString()} · ${list.length} 条笔记`,
            link: biliVideoUrl(detail.bvid, page, 0),
            items,
          });
          const ok = downloadText(`${detail.bvid}-notes.html`, html, 'text/html;charset=utf-8');
          say(ok ? 'ok' : 'err', ok ? t('exported') : t('exportFailed'));
        } catch (error) {
          say('err', t('exportFailed') + ': ' + error.message);
        }
      }, [detail, notes, current, page, say, t]);

      const applyTimeEdit = useCallback(() => {
        const parsed = parseClock(timeText);
        if (parsed === null) return;
        jumpTo(parsed);
        setTimeText('');
      }, [timeText, jumpTo]);

      const list = notes[current] || [];

      // ---- Bilibili view --------------------------------------------------

      const mediaDuration = Math.max(1, Math.floor((detail && (detail.pageDuration || detail.duration)) || 0));

      const biliView = h('div', { className: 'dss-body' },
        h('div', { className: 'dss-lib' },
          h('div', { className: 'dss-add' },
            h('input', {
              className: 'dss-input', type: 'text', placeholder: t('addPlaceholder'),
              value: input, onChange: (e) => setInput(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') void addVideo(); },
            }),
            h('button', { type: 'button', className: 'dss-btn', disabled: busy === 'add', onClick: () => void addVideo() },
              busy === 'add' ? t('adding') : t('add'))),
          videos.length === 0
            ? h('div', { className: 'dss-empty' }, t('emptyLibrary'))
            : h('div', { className: 'dss-list' }, videos.map((video) => h('div', {
                key: video.bvid,
                className: 'dss-vrow' + (video.bvid === current ? ' on' : ''),
                onClick: () => void selectVideo(video.bvid),
              },
                h('div', { className: 'dss-vrow-main' },
                  h('div', { className: 'dss-vtitle' }, video.title || video.bvid),
                  h('div', { className: 'dss-vmeta' },
                    clock(video.duration || 0) + ' · ' + (notes[video.bvid] || []).length + ' ' + t('notes') + ' · ' + video.bvid),
                  starRow(video.stars || 0, (value) => void rateVideo(video.bvid, value)),
                  progressBadge(video)),
                h('button', {
                  type: 'button', className: 'dss-del', title: t('delete'),
                  onClick: (e) => { e.stopPropagation(); void removeVideo(video.bvid); },
                }, '×'))))),

        h('div', { className: 'dss-stage', ref: stageRef },
          detail === null
            ? h('div', { className: 'dss-empty' }, t('emptyStage'))
            : [
              h('div', { key: 'player', className: 'dss-player', ref: playerRef },
                h('video', {
                  ref: videoRef,
                  className: 'dss-video',
                  playsInline: true,
                  onClick: togglePlay,
                  onLoadedMetadata: (event) => {
                    try { event.currentTarget.playbackRate = rateRef.current; } catch (error) { /* unsupported rate */ }
                  },
                  onPlay: () => setPlaying(true),
                  onPause: () => setPlaying(false),
                  onSeeking: (event) => {
                    const video = event.currentTarget;
                    report('bili-seeking', `element=${video.currentTime.toFixed(1)} base=${baseRef.current}`
                      + ` seekable=${video.seekable.length}${video.seekable.length > 0 ? '@' + video.seekable.end(0).toFixed(1) : ''}`
                      + ` buffered=${video.buffered.length}`);
                  },
                  onSeeked: (event) => {
                    const video = event.currentTarget;
                    report('bili-seeked', `element=${video.currentTime.toFixed(1)} display=${Math.floor(baseRef.current + video.currentTime)}`);
                  },
                  onTimeUpdate: (event) => {
                    const video = event.currentTarget;
                    const now = Math.floor(baseRef.current + video.currentTime);
                    setPos(now);
                    if (!draggingRef.current && rangeRef.current) rangeRef.current.value = String(now);
                  },
                  onError: (event) => {
                    const media = event.currentTarget.error;
                    setPlayError(media ? 'media error ' + media.code : 'media error');
                    setPlayState('error');
                    report('video-element-error', media ? String(media.code) + ' ' + String(media.message || '') : '', { page });
                  },
                }),
                playState === 'loading' ? h('div', { className: 'dss-player-tip' }, t('buffering')) : null,
                playState === 'error'
                  ? h('div', { className: 'dss-player-tip err' },
                      h('span', null, t('streamError')),
                      playError ? h('span', { className: 'dss-player-detail' }, playError) : null,
                      h('button', { type: 'button', className: 'dss-btn ghost', onClick: () => useProgressive(pos) }, t('use720')))
                  : null),
              h('div', { key: 'controls', className: 'dss-controls' },
                h('button', { type: 'button', className: 'dss-btn ghost', onClick: togglePlay }, playing ? t('pause') : t('play')),
                h('button', { type: 'button', className: 'dss-btn ghost', onClick: () => jumpTo(pos - 10) }, '−10s'),
                h('button', { type: 'button', className: 'dss-btn ghost', onClick: () => jumpTo(pos + 10) }, '+10s'),
                h('input', {
                  // Uncontrolled: a controlled value would fight the browser's
                  // own thumb drag and swallow the click position.
                  ref: rangeRef,
                  className: 'dss-range', type: 'range', min: 0,
                  max: mediaDuration,
                  defaultValue: Math.floor(pos),
                  onChange: (event) => seekTo(Number(event.target.value)),
                  onPointerDown: () => { draggingRef.current = true; setDragging(true); },
                  onPointerUp: (event) => {
                    clearTimeout(seekTimer.current);
                    draggingRef.current = false;
                    setDragging(false);
                    startPlayback(Number(event.currentTarget.value));
                  },
                }),
                h('span', { className: 'dss-time-text' }, clock(dragging ? scrub : pos) + ' / ' + clock(mediaDuration)),
                quality ? h('span', { className: 'dss-tag' }, quality) : null,
                h('span', { className: 'dss-tag' }, t('spaceHint')),
                starRow(videos.find((video) => video.bvid === current)?.stars || 0, (value) => void rateVideo(current, value)),
                h('select', {
                  className: 'dss-select', value: rate, title: t('speed'),
                  onChange: (event) => changeRate(event.target.value),
                }, [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map((value) => h('option', { key: value, value }, value + '×'))),
                h('button', { type: 'button', className: 'dss-btn ghost', onClick: () => void toggleSubs() }, t('subs'))),
              subOpen
                ? h('div', { key: 'subs', className: 'dss-subs' },
                    subLoading
                      ? h('div', { className: 'dss-empty' }, t('loadingSubs'))
                      : subNone
                        ? h('div', { className: 'dss-empty' }, subError ? t('subError') + '：' + subError : t('noSubs'))
                        : subLines.map((line, index) => h('div', {
                            key: index,
                            className: 'dss-sub-line' + (pos >= line.from && pos < line.to ? ' on' : ''),
                            onClick: () => jumpTo(line.from),
                          },
                            h('span', { className: 'dss-sub-time' }, clock(line.from)),
                            h('span', null, line.text))))
                : null,
              h('div', { key: 'bar', className: 'dss-bar' },
                detail.pages && detail.pages.length > 1
                  ? h('select', {
                      className: 'dss-select', value: page,
                      title: t('part'),
                      onChange: (event) => void selectVideo(detail.bvid, { page: Number(event.target.value), t: 0 }),
                    }, detail.pages.map((item) => h('option', { key: item.page, value: item.page },
                      'P' + item.page + (item.part ? ' · ' + item.part : ''))))
                  : null,
                h('div', { className: 'dss-time' },
                  h('input', {
                    type: 'text', value: timeText, placeholder: 'mm:ss',
                    onChange: (e) => setTimeText(e.target.value),
                    onKeyDown: (e) => { if (e.key === 'Enter') applyTimeEdit(); },
                  }),
                  h('button', { type: 'button', className: 'dss-btn ghost', onClick: applyTimeEdit }, t('jump'))),
                h('button', { type: 'button', className: 'dss-btn', disabled: busy === 'capture', onClick: () => void capture() },
                  busy === 'capture' ? t('autoNoteBusy') : t('autoNote'))),
              h('div', { key: 'editor', className: 'dss-note-editor' },
                h('textarea', {
                  className: 'dss-textarea', placeholder: t('notePlaceholder'),
                  value: draft, onChange: (e) => setDraft(e.target.value),
                }),
                h('div', { className: 'dss-bar' },
                  h('button', { type: 'button', className: 'dss-btn', disabled: !draft.trim() || busy === 'note', onClick: () => void saveNote() },
                    t('save')))),
              list.length > 0
                ? h('div', { key: 'notesbar', className: 'dss-notes-bar' },
                    h('span', { className: 'dss-notes-count' }, list.length + ' ' + t('notes')),
                    h('button', { type: 'button', className: 'dss-mini', onClick: exportNotes }, t('exportNotes')),
                    h('button', { type: 'button', className: 'dss-mini', onClick: () => void exportHtml() }, t('exportHtml')))
                : null,
              h('div', { key: 'notes', className: 'dss-notes', ref: notesRef }, list.map((note) => h('div', { key: note.id, className: 'dss-note' },
                h('div', { className: 'dss-note-head' },
                  h('button', { type: 'button', className: 'dss-stamp', onClick: () => jumpTo(note.tSec) }, clock(note.tSec)),
                  note.source === 'manual' ? h('span', { className: 'dss-tag' }, t('sourceManual'))
                    : h('span', { className: 'dss-tag' }, note.source === 'sprite' ? t('sourceSprite') : t('sourceFrame')),
                  note.warning ? h('span', { className: 'dss-tag' }, note.warning.slice(0, 40)) : null,
                  h('span', { className: 'dss-note-actions' },
                    note.frame
                      ? h('button', { type: 'button', className: 'dss-mini', onClick: () => void copyFrame(note) }, t('copyImage'))
                      : null,
                    h('button', { type: 'button', className: 'dss-mini', onClick: () => startEdit(note) }, t('edit')),
                    note.frame
                      ? h('button', { type: 'button', className: 'dss-mini', disabled: editBusy, onClick: () => void reparse(note) }, t('reparse'))
                      : null,
                    h('button', { type: 'button', className: 'dss-del', onClick: () => void deleteNote(note.id) }, '×'))),
                editingId === note.id
                  ? h('div', { className: 'dss-note-edit' },
                      h('textarea', {
                        className: 'dss-textarea', value: editDraft,
                        onChange: (event) => setEditDraft(event.target.value),
                      }),
                      h('div', { className: 'dss-bar' },
                        h('button', {
                          type: 'button', className: 'dss-btn',
                          disabled: editBusy || !editDraft.trim(),
                          onClick: () => void saveEdit(note),
                        }, t('save')),
                        h('button', {
                          type: 'button', className: 'dss-btn ghost',
                          onClick: () => setEditingId(''),
                        }, t('cancelEdit'))))
                  : markdown(note.body),
                note.frame
                  ? h('img', {
                      className: 'dss-thumb', loading: 'lazy', alt: '',
                      src: endpoint('frame', { bvid: current, t: note.tSec }),
                      onError: (e) => { e.currentTarget.style.display = 'none'; },
                    })
                  : null))),
            ]));

      // ---- documents view -------------------------------------------------

      const [entries, setEntries] = useState([]);
      const [docPath, setDocPath] = useState('');
      const [doc, setDoc] = useState(null);
      const [docBusy, setDocBusy] = useState(false);
      const [docNotes, setDocNotes] = useState([]);
      const [docDraft, setDocDraft] = useState('');
      const [docSaving, setDocSaving] = useState(false);
      const [docPos, setDocPos] = useState(0);
      const [docDuration, setDocDuration] = useState(0);
      const [importing, setImporting] = useState(false);
      const [docBlobUrl, setDocBlobUrl] = useState('');
      const [slides, setSlides] = useState([]);
      const [slideIndex, setSlideIndex] = useState(0);
      const [slidesBusy, setSlidesBusy] = useState(false);
      const [slidesError, setSlidesError] = useState('');
      const [pdfTotal, setPdfTotal] = useState(0);
      const [pdfPage, setPdfPage] = useState(1);
      const [pdfZoom, setPdfZoom] = useState(1.35);
      const [pdfBusy, setPdfBusy] = useState(false);
      const [pdfError, setPdfError] = useState('');
      const [pdfVersion, setPdfVersion] = useState(0);
      const [pdfDebug, setPdfDebug] = useState('');
      const [annos, setAnnos] = useState([]);
      const [annoStats, setAnnoStats] = useState({ total: 0, highlights: 0, notes: 0, questions: 0 });
      const [annoSel, setAnnoSel] = useState(null);
      const [annoBusy, setAnnoBusy] = useState(false);
      const [trans, setTrans] = useState(null);
      const paintAnnosRef = useRef(null);
      const paintPdfPageRef = useRef(null);
      const pdfContainerRef = useRef(null);
      const pdfDocRef = useRef(null);
      const pdfPagesRef = useRef(new Map());
      const pdfObserverRef = useRef(null);
      const pdfZoomRef = useRef(1.35);
      const annosRef = useRef([]);
      const [directPort, setDirectPort] = useState(0);
      const blobModeRef = useRef(false);
      const pendingSeekRef = useRef(null);
      const pendingPlayRef = useRef(false);
      const docVideoRef = useRef(null);
      annosRef.current = annos;
      const progressRef = useRef({ bvid: '', page: 1, t: 0 });
      progressRef.current = { bvid: current, page, t: pos };

      // Remember the watch position so leaving the panel does not lose it.
      useEffect(() => {
        if (!current) return undefined;
        const flush = () => {
          const snapshot = progressRef.current;
          if (!snapshot.bvid) return;
          void postJson('progress', { bvid: snapshot.bvid, page: snapshot.page, t: snapshot.t }).catch(() => {});
        };
        const timer = setInterval(flush, 5000);
        const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
        document.addEventListener('visibilitychange', onHide);
        return () => {
          clearInterval(timer);
          document.removeEventListener('visibilitychange', onHide);
          flush();
        };
      }, [current]);

      /** Loopback URL for a host file route: the shell's forward drops the length hints. */
      const localFileUrl = useCallback((action, path) => {
        if (!path) return '';
        if (directPort > 0) {
          return `http://127.0.0.1:${directPort}/study/api?action=${action}&path=${encodeURIComponent(path)}`;
        }
        return endpoint(action, { path });
      }, [directPort]);

      const localMediaUrl = useCallback((path) => localFileUrl('local', path), [localFileUrl]);

      const loadDocNotes = useCallback(async (key) => {
        try {
          const data = await getJson('notes', { key });
          setDocNotes(data.notes || []);
        } catch { setDocNotes([]); }
      }, []);

      const addDocNote = useCallback(async () => {
        const body = docDraft.trim();
        if (!doc?.key || !body) return;
        setDocSaving(true);
        try {
          let frame = '';
          if (doc.kind === 'video' && doc.path) {
            // A note taken while watching should carry the picture it refers to.
            try {
              const snap = await postJson('snapshot', { path: doc.path, tSec: docPos });
              if (snap.ok) frame = snap.frame;
            } catch { /* the note is still worth saving without a picture */ }
          }
          const data = await postJson('note.add', { key: doc.key, tSec: docPos, body, frame });
          setDocNotes((prev) => [...prev, data.note]);
          setDocDraft('');
        } catch (error) {
          say('err', error.message);
        } finally { setDocSaving(false); }
      }, [doc, docDraft, docPos, say]);

      const deleteDocNote = useCallback(async (id) => {
        if (!doc?.key) return;
        try {
          await postJson('note.delete', { key: doc.key, id });
          setDocNotes((prev) => prev.filter((n) => n.id !== id));
        } catch (error) { say('err', error.message); }
      }, [doc, say]);

      const openDocs = useCallback(async (path) => {
        setDocBusy(true);
        try {
          const data = await getJson('docs', { path: path || docsRoot });
          setEntries(data.entries || []);
          setDocsRoot(data.path);
          setDoc(null);
          if (data.path) void postJson('prefs', { docsRoot: data.path }).catch(() => {});
        } catch (error) {
          say('err', error.message);
        } finally { setDocBusy(false); }
      }, [docsRoot, say]);

      const localCapture = useCallback(async () => {
        if (!doc || doc.kind !== 'video') return;
        const video = docVideoRef.current;
        const at = Math.floor(video?.currentTime ?? 0);
        setDocSaving(true);
        say('info', t('autoNoteBusy'));
        try {
          const data = await postJson('localcapture', { path: doc.path, tSec: at });
          if (!data.ok) throw new Error(data.detail || data.error || 'capture failed');
          if (data.note && !data.duplicate) setDocNotes((prev) => [...prev, data.note]);
          say(data.duplicate ? 'info' : 'ok', data.duplicate ? t('duplicate') : t('captured') + t('fromFrame'));
        } catch (error) {
          say('err', t('captureFailed') + ': ' + error.message);
          report('localcapture-error', String(error.message || error), { path: doc.path, at });
        } finally {
          setDocSaving(false);
        }
      }, [doc, say, t]);

      const loadSlides = useCallback(async (path) => {
        setSlidesBusy(true);
        setSlidesError('');
        setSlides([]);
        setSlideIndex(0);
        try {
          const data = await postJson('slides', { path });
          if (!data.ok) throw new Error(data.error || 'export failed');
          setSlides(data.slides || []);
        } catch (error) {
          setSlidesError(String(error.message || error));
          say('err', t('slidesFailed') + ': ' + String(error.message || error));
        } finally {
          setSlidesBusy(false);
        }
      }, [say, t]);

      // ---- pdf.js viewer ---------------------------------------------------
      const paintPdfPage = useCallback(async (index) => {
        const entry = pdfPagesRef.current.get(index);
        const document_ = pdfDocRef.current;
        if (!entry || entry.rendered || document_ === null) return;
        entry.rendered = true;
        try {
          const pdfjs = await loadPdfjs();
          const page = entry.page ?? await document_.getPage(index);
          entry.page = page;
          const viewport = page.getViewport({ scale: pdfZoomRef.current });
          entry.viewport = viewport;
          // The placeholder used an estimated size; adopt the real one.
          entry.holder.style.width = `${Math.round(viewport.width)}px`;
          entry.holder.style.height = `${Math.round(viewport.height)}px`;

          const { holder } = entry;
          const ratio = Math.min(2, window.devicePixelRatio || 1);
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * ratio);
          canvas.height = Math.floor(viewport.height * ratio);
          canvas.style.width = `${Math.round(viewport.width)}px`;
          canvas.style.height = `${Math.round(viewport.height)}px`;
          holder.appendChild(canvas);
          await page.render({
            canvasContext: canvas.getContext('2d'),
            viewport,
            transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
          }).promise;
          setPdfDebug((prev) => `${prev} painted#${index}`);
          paintAnnotations(annosRef.current);

          const textDiv = document.createElement('div');
          textDiv.className = 'dss-pdf-text';
          holder.appendChild(textDiv);
          const layer = new pdfjs.TextLayer({
            textContentSource: page.streamTextContent(),
            container: textDiv,
            viewport,
          });
          await layer.render();
        } catch (error) {
          entry.rendered = false;
          setPdfDebug((prev) => `${prev} ERR#${index}:${String(error?.message ?? error).slice(0, 80)}`);
          report('pdf-page-error', `page=${index} ${String(error?.message ?? error)}`);
        }
      }, []);
      paintPdfPageRef.current = paintPdfPage;

      const layoutPdf = useCallback(async (document_, zoom) => {
        const container = pdfContainerRef.current;
        if (!document_ || container === null) return;
        if (pdfObserverRef.current !== null) {
          pdfObserverRef.current.disconnect();
          pdfObserverRef.current = null;
        }
        container.innerHTML = '';
        pdfPagesRef.current = new Map();
        // One page's geometry stands in for the rest so the whole document lays
        // out at once; each page corrects its own size when it is painted.
        const first = await document_.getPage(1);
        const firstViewport = first.getViewport({ scale: zoom });
        const estimatedWidth = Math.round(firstViewport.width);
        const estimatedHeight = Math.round(firstViewport.height);
        for (let index = 1; index <= document_.numPages; index += 1) {
          const holder = document.createElement('div');
          holder.className = 'dss-pdf-page';
          holder.dataset.page = String(index);
          holder.style.width = `${estimatedWidth}px`;
          holder.style.height = `${estimatedHeight}px`;
          container.appendChild(holder);
          pdfPagesRef.current.set(index, {
            holder,
            page: index === 1 ? first : null,
            viewport: null,
            rendered: false,
          });
        }
        // Viewport-rooted: the reader pane scrolls, not this box, so measuring
        // against the pane would miss every page.
        const observer = new IntersectionObserver((entries) => {
          let firstVisible = 0;
          for (const entry of entries) {
            const index = Number(entry.target.dataset.page);
            if (entry.isIntersecting) {
              void paintPdfPage(index);
              if (firstVisible === 0 || index < firstVisible) firstVisible = index;
            }
          }
          if (firstVisible > 0) setPdfPage(firstVisible);
        }, { root: null, rootMargin: '600px 0px' });
        pdfObserverRef.current = observer;
        for (const { holder } of pdfPagesRef.current.values()) observer.observe(holder);
        report('pdf-layout', `pages=${document_.numPages} box=${container.clientWidth}x${container.clientHeight}`
          + ` connected=${container.isConnected} parent=${container.parentElement?.className ?? '-'}`);
        setPdfDebug(`box=${container.clientWidth}x${container.clientHeight} pages=${document_.numPages}`
          + ` connected=${container.isConnected}`);
        // The observer only fires for pages near the viewport; paint the first
        // one unconditionally so the reader is never blank.
        void paintPdfPage(1);
        paintAnnosRef.current?.(annosRef.current);
      }, [paintPdfPage]);

      const openPdf = useCallback(async (path) => {
        setPdfBusy(true);
        setPdfError('');
        setPdfTotal(0);
        setPdfPage(1);
        pdfDocRef.current = null;
        try {
          const pdfjs = await loadPdfjs();
          const base = new URL('/study/pdfjs/', window.location.href);
          const options = {
            url: localFileUrl('pdf', path),
            cMapUrl: new URL('cmaps/', base).href,
            cMapPacked: true,
            standardFontDataUrl: new URL('standard_fonts/', base).href,
            wasmUrl: new URL('wasm/', base).href,
            rangeChunkSize: 1 << 20,
          };
          let document_
          try {
            document_ = await pdfjs.getDocument({ ...options }).promise;
          } catch (workerError) {
            // An embedded worker may be blocked; retry on the main thread.
            report('pdfjs-worker-fallback', String(workerError?.message ?? workerError));
            pdfjs.GlobalWorkerOptions.workerSrc = '';
            document_ = await pdfjs.getDocument({ ...options }).promise;
          }
          pdfDocRef.current = document_;
          setPdfTotal(document_.numPages);
          setPdfVersion((value) => value + 1);
          report('pdfjs-ok', `pages=${document_.numPages} worker=${pdfjs.GlobalWorkerOptions.workerSrc !== ''}`);
        } catch (error) {
          setPdfError(String(error?.message ?? error));
          report('pdfjs-fail', String(error?.message ?? error));
          say('err', t('slidesFailed') + ': ' + String(error?.message ?? error));
        } finally {
          setPdfBusy(false);
        }
      }, [layoutPdf, pdfZoom, localFileUrl, say, t]);

      const onPdfScroll = useCallback(() => {
        const container = pdfContainerRef.current;
        if (container === null) return;
        const top = container.scrollTop + 80;
        let current = 1;
        for (const [index, entry] of pdfPagesRef.current) {
          if (entry.holder.offsetTop <= top) current = index;
          else break;
        }
        setPdfPage(current);
      }, []);

      // Layout runs after the pane has committed, so the container has a real box.
      useEffect(() => {
        const document_ = pdfDocRef.current;
        pdfZoomRef.current = pdfZoom;
        if (document_ && pdfVersion > 0) void layoutPdf(document_, pdfZoom);
      }, [pdfVersion, pdfZoom, layoutPdf]);

      // ---- annotations -----------------------------------------------------
      const loadAnnotations = useCallback(async (key) => {
        if (!key) return;
        try {
          const data = await getJson('annotations', { key });
          setAnnos(data.items || []);
          setAnnoStats(data.stats || { total: 0, highlights: 0, notes: 0, questions: 0 });
        } catch {
          setAnnos([]);
        }
      }, []);

      /** Draw every annotation rectangle onto its page's overlay. */
      const paintAnnotations = useCallback((items) => {
        for (const entry of pdfPagesRef.current.values()) {
          const layer = entry.holder.querySelector('.dss-anno-layer');
          if (layer !== null) layer.innerHTML = '';
        }
        for (const item of items) {
          const entry = pdfPagesRef.current.get(Number(item.page));
          if (entry === undefined) continue;
          let layer = entry.holder.querySelector('.dss-anno-layer');
          if (layer === null) {
            layer = document.createElement('div');
            layer.className = 'dss-anno-layer';
            entry.holder.appendChild(layer);
          }
          for (const rect of item.rects ?? []) {
            const mark = document.createElement('div');
            mark.className = `dss-anno-rect ${item.kind} ${item.color}`;
            mark.style.left = `${rect.x * 100}%`;
            mark.style.top = `${rect.y * 100}%`;
            mark.style.width = `${rect.w * 100}%`;
            mark.style.height = `${rect.h * 100}%`;
            mark.title = item.comment || item.quote || '';
            layer.appendChild(mark);
          }
        }
      }, []);
      paintAnnosRef.current = paintAnnotations;

      const createAnnotation = useCallback(async (kind, color) => {        if (!doc?.key || !annoSel) return;
        setAnnoBusy(true);
        try {
          const data = await postJson('annotate.add', {
            key: doc.key,
            page: annoSel.page,
            kind,
            color: color || 'yellow',
            rects: annoSel.rects,
            quote: annoSel.quote,
            comment: '',
          });
          if (!data.ok) throw new Error(data.error || 'failed');
          const items = data.items || [];
          setAnnos(items);
          setAnnoStats(data.stats);
          paintAnnotations(items);
          setAnnoSel(null);
          window.getSelection()?.removeAllRanges();
          if (kind === 'note' || kind === 'question') {
            const freshId = data.item?.id;
            requestAnimationFrame(() => {
              const field = document.querySelector(`.dss-anno-item textarea[data-anno="${freshId}"]`);
              if (field) {
                field.scrollIntoView({ block: 'nearest' });
                field.focus();
              }
            });
          }
        } catch (error) {
          say('err', t('annoFailed') + ': ' + error.message);
        } finally {
          setAnnoBusy(false);
        }
      }, [doc, annoSel, paintAnnotations, say, t]);

      const removeAnnotation = useCallback(async (id) => {
        if (!doc?.key) return;
        try {
          const data = await postJson('annotate.remove', { key: doc.key, id });
          if (!data.ok) throw new Error(data.error || 'failed');
          setAnnos(data.items || []);
          setAnnoStats(data.stats);
          paintAnnotations(data.items || []);
        } catch (error) {
          say('err', error.message);
        }
      }, [doc, paintAnnotations, say]);

      const updateAnnotationComment = useCallback(async (id, comment) => {
        if (!doc?.key) return;
        try {
          const data = await postJson('annotate.update', { key: doc.key, id, comment });
          if (!data.ok) throw new Error(data.error || 'failed');
          setAnnos(data.items || []);
        } catch (error) {
          say('err', error.message);
        }
      }, [doc, say]);

      /** Translate the current selection; single words get the dictionary form. */
      const runTranslate = useCallback(async () => {
        if (!annoSel) return;
        const text = (annoSel.full ?? annoSel.quote).trim();
        if (text === '') return;
        setTrans({ status: 'loading', text });
        try {
          const data = await postJson('translate', { text });
          if (!data.ok) throw new Error(data.reason || data.detail || 'translate failed');
          setTrans({ status: 'ready', kind: data.kind, output: data.output, text, cached: Boolean(data.cached) });
        } catch (error) {
          setTrans({ status: 'error', text, error: String(error.message || error) });
        }
      }, [annoSel]);

      const saveTranslationNote = useCallback(() => {
        if (!trans?.output) return;
        setDocDraft((prev) => (prev ? `${prev}\n\n${trans.output}` : trans.output));
        say('ok', t('savedToNote'));
      }, [trans, say, t]);

      /**
       * Rebuild the selected text from the text-layer spans instead of trusting
       * `Selection.toString()`, which flattens the absolutely positioned spans
       * into one run and loses line breaks (and sometimes whole items).
       */
      const selectedTextFromSpans = useCallback((range) => {
        const parts = [];
        for (const entry of pdfPagesRef.current.values()) {
          const spans = entry.holder.querySelectorAll('.dss-pdf-text span');
          for (const span of spans) {
            let hit = false;
            try { hit = range.intersectsNode(span); } catch { hit = false; }
            if (!hit) continue;
            let text = span.textContent ?? '';
            const startNode = range.startContainer;
            const endNode = range.endContainer;
            if (span.contains(startNode) && startNode.nodeType === 3) text = text.slice(range.startOffset);
            if (span.contains(endNode) && endNode.nodeType === 3) text = text.slice(0, Math.max(0, range.endOffset));
            if (text === '') continue;
            const box = span.getBoundingClientRect();
            const fontPx = Number.parseFloat(span.style.fontSize || '0') || 0;
            parts.push({ text, top: span.style.top || '', left: box.left, right: box.right, fontPx });
          }
        }
        // Rebuild lines. The text layer positions glyphs individually for many
        // PDFs, so a gap only means "word space" when it exceeds ~0.22em; a
        // smaller gap is letter kerning and must not become a space.
        let output = '';
        let lastTop = null;
        let lastRight = null;
        let lastFont = 0;
        for (const part of parts) {
          if (lastTop !== null && part.top !== lastTop) {
            output += '\n';
            lastRight = null;
          } else if (lastRight !== null) {
            const gap = part.left - lastRight;
            const unit = part.fontPx || lastFont || 12;
            const previous = output.slice(-1);
            if (gap > unit * 0.22 && previous !== ' ' && previous !== '\n' && !/^\s/.test(part.text)) {
              output += ' ';
            }
          }
          output += part.text;
          lastTop = part.top;
          lastRight = part.right;
          lastFont = part.fontPx || lastFont;
        }
        return output.trim();
      }, []);

      const handlePdfMouseUp = useCallback(() => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
          setAnnoSel(null);
          return;
        }
        const range = selection.getRangeAt(0);
        let node = range.startContainer;
        while (node && !(node.classList && node.classList.contains('dss-pdf-page'))) node = node.parentNode;
        if (!node) { setAnnoSel(null); return; }
        const pageRect = node.getBoundingClientRect();
        if (pageRect.width === 0 || pageRect.height === 0) { setAnnoSel(null); return; }
        const rects = [];
        for (const rect of range.getClientRects()) {
          const w = rect.width / pageRect.width;
          const h = rect.height / pageRect.height;
          if (w < 0.002 || h < 0.002) continue;
          rects.push({
            x: (rect.left - pageRect.left) / pageRect.width,
            y: (rect.top - pageRect.top) / pageRect.height,
            w,
            h,
          });
          if (rects.length >= 60) break;
        }
        if (rects.length === 0) { setAnnoSel(null); return; }
        const naive = selection.toString().trim();
        const rebuilt = selectedTextFromSpans(range);
        const full = (rebuilt.length > 0 ? rebuilt : naive);
        if (full === '') { setAnnoSel(null); return; }
        // A selection can span pages whose text layer has not been painted yet;
        // those pages would contribute nothing to the copied text.
        let endNode = range.endContainer;
        while (endNode && !(endNode.classList && endNode.classList.contains('dss-pdf-page'))) endNode = endNode.parentNode;
        const startPage = Number(node.dataset.page);
        const endPage = Number(endNode?.dataset.page ?? startPage);
        for (let pageNumber = Math.min(startPage, endPage); pageNumber <= Math.max(startPage, endPage); pageNumber += 1) {
          void paintPdfPageRef.current?.(pageNumber);
        }
        const first = range.getClientRects()[0] ?? pageRect;
        setAnnoSel({
          page: startPage,
          endPage,
          rects,
          quote: full.slice(0, 4000),
          full: full.slice(0, 20000),
          top: Math.max(8, first.top - 46),
          left: Math.max(8, Math.min(first.left, window.innerWidth - 360)),
        });
        report('sel', `len=${full.length} naive=${naive.length} pages=${startPage}-${endPage} rects=${rects.length}`);
      }, [selectedTextFromSpans]);

      const openDoc = useCallback(async (path) => {
        setDocPath(path);
        setDocBusy(true);
        try {
          const data = await getJson('doc', { path });
          setDoc(data);
          setDocNotes([]);
          setDocDraft('');
          setDocBlobUrl('');
          setSlides([]);
          setSlidesError('');
          setSlideIndex(0);
          setPdfTotal(0);
          setPdfPage(1);
          setPdfError('');
          setAnnos([]);
          setAnnoStats({ total: 0, highlights: 0, notes: 0, questions: 0 });
          setAnnoSel(null);
          blobModeRef.current = false;
          pendingSeekRef.current = null;
          pendingPlayRef.current = false;
          if (data.kind === 'slides') void loadSlides(data.path);
          if (data.kind === 'pdf') void openPdf(data.path);
          if (data.key) {
            void loadDocNotes(data.key);
            if (data.kind === 'pdf') void loadAnnotations(data.key);
          }
        } catch (error) { say('err', error.message); } finally { setDocBusy(false); }
      }, [say, loadDocNotes, loadSlides, openPdf, loadAnnotations]);

      // Declared after openDoc: the dependency array is evaluated at render time.
      /**
       * The desktop shell streams a media response without a length the element
       * can seek within (`seekable` collapses to [0,0]), so a streamed local file
       * plays but cannot be scrubbed. Reading the file into a Blob gives the
       * element a precisely known size and full seekability; the size cap keeps
       * memory bounded for huge files.
       */
      /**
       * Local files are best fetched straight from the host port: the desktop
       * shell forwards `dsh-app://` media without the length information the
       * element needs to seek, while a direct loopback request keeps it.
       */
      const switchToBlob = useCallback(async (video) => {
        if (!doc?.path || blobModeRef.current) return;
        if (Number(doc.bytes || 0) > 800 * 1024 * 1024) {
          report('blob-skip', `bytes=${doc.bytes}`);
          return;
        }
        blobModeRef.current = true;
        const at = video.currentTime;
        const playing = !video.paused;
        say('info', t('preparingSeek'));
        try {
          const response = await fetch(localMediaUrl(doc.path));
          if (!response.ok) throw new Error('HTTP ' + response.status);
          const blob = await response.blob();
          pendingSeekRef.current = at;
          pendingPlayRef.current = playing;
          setDocBlobUrl(URL.createObjectURL(blob));
          report('blob-mode', `bytes=${blob.size} seek=${at.toFixed(1)}`);
        } catch (error) {
          report('blob-fail', String(error.message || error));
          say('err', t('streamError'));
        }
      }, [doc, localMediaUrl, say, t]);

      const importBili = useCallback(async () => {
        if (!docsRoot || importing) return;
        setImporting(true);
        say('info', t('importing'));
        try {
          const data = await postJson('importbili', { dir: docsRoot });
          if (!data.ok) throw new Error(data.error || 'import failed');
          await openDocs(docsRoot);
          const first = (data.outputs || [])[0];
          if (first) {
            await openDoc(first.path);
            say('ok', t('imported') + ' · ' + first.name);
          }
        } catch (error) {
          say('err', t('importFailed') + ': ' + error.message);
        } finally {
          setImporting(false);
        }
      }, [docsRoot, importing, openDocs, openDoc, say, t]);

      const copyDocFrame = useCallback(async (note) => {
        if (!doc || !doc.key) return;
        const url = endpoint('frame', { key: doc.key, t: note.tSec });
        try {
          await copyImageToClipboard(url);
          say('ok', t('copied'));
        } catch (error) {
          say('err', t('copyFailed') + ': ' + error.message);
        }
      }, [doc, say, t]);

      const exportDocNotes = useCallback(() => {        if (!doc || !doc.key) return;
        const lines = [
          `# ${doc.name || doc.path || doc.key}`,
          '',
          `- 路径: ${doc.path || ''}`,
          `- 导出时间: ${new Date().toLocaleString()}`,
          '',
        ];
        for (const note of docNotes) {
          lines.push(`## ${new Date(note.createdAt).toLocaleString()}`, '', note.body || '', '');
        }
        const safe = String(doc.name || 'doc').replace(/[\\/:*?"<>|]/g, '_');
        const ok = downloadText(`${safe}-notes.md`, lines.join('\n'));
        say(ok ? 'ok' : 'err', ok ? t('exported') : t('exportFailed'));
      }, [doc, docNotes, say, t]);

      const exportDocHtml = useCallback(async () => {
        if (!doc || !doc.key) return;
        const safe = String(doc.name || 'doc').replace(/[\\/:*?"<>|]/g, '_');
        const items = docNotes.map((note) => ({
          time: new Date(note.createdAt).toLocaleString(),
          source: '',
          body: note.body,
          image: '',
        }));
        const html = buildHtmlDocument({
          title: doc.name || doc.path || doc.key,
          meta: `路径: ${doc.path || ''} · 导出时间 ${new Date().toLocaleString()} · ${items.length} 条笔记`,
          items,
        });
        const ok = downloadText(`${safe}-notes.html`, html, 'text/html;charset=utf-8');
        say(ok ? 'ok' : 'err', ok ? t('exported') : t('exportFailed'));
      }, [doc, docNotes, say, t]);

      useEffect(() => { if (tab === 'docs' && entries.length === 0) void openDocs(docsRoot); }, [tab]);
      // A Blob source stays alive only while it is the current one.
      useEffect(() => () => { if (docBlobUrl) URL.revokeObjectURL(docBlobUrl); }, [docBlobUrl]);

      // One notes panel, two placements: a right column for text, and below the
      // player (full width) for video — a narrow side column squeezes the video.
      /** Selectable page text under a rendered page/PDF image. */
      const pageTextPanel = (text) => (text
        ? h('div', { className: 'dss-page-text' },
            h('div', { className: 'dss-notes-bar' },
              h('span', { className: 'dss-notes-count' }, t('pageText')),
              h('button', {
                type: 'button', className: 'dss-mini',
                onClick: () => {
                  void navigator.clipboard.writeText(text)
                    .then(() => say('ok', t('copied')))
                    .catch((error) => say('err', t('copyFailed') + ': ' + error.message));
                },
              }, t('copyText'))),
            h('pre', { className: 'dss-page-text-pre' }, text))
        : null);

      const docNotesPanel = (inline) => h('div', { className: 'dss-docnotes' + (inline ? ' dss-docnotes-inline' : '') },
        doc?.kind === 'pdf'
          ? h('div', { className: 'dss-anno-panel' },
              h('div', { className: 'dss-anno-stats' },
                `${t('annoHighlight')} ${annoStats.highlights} · ${t('annoNote')} ${annoStats.notes} · ${t('annoQuestion')} ${annoStats.questions}`),
              annos.length === 0
                ? h('div', { className: 'dss-anno-empty' }, t('annoEmpty'))
                : h('div', { className: 'dss-anno-list' },
                    [...annos].sort((a, b) => a.page - b.page).map((item) => h('div', { key: item.id, className: `dss-anno-item ${item.kind} ${item.color}` },
                      h('div', { className: 'dss-anno-head' },
                        h('button', {
                          type: 'button', className: 'dss-anno-jump',
                          onClick: () => pdfPagesRef.current.get(Number(item.page))?.holder.scrollIntoView({ block: 'start', behavior: 'smooth' }),
                        }, 'p.' + item.page),
                        h('span', { className: 'dss-anno-snip' }, (item.quote || '').slice(0, 60)),
                        h('button', {
                          type: 'button', className: 'dss-del',
                          onClick: () => void removeAnnotation(item.id),
                        }, '×')),
                      h('textarea', {
                        className: 'dss-anno-comment',
                        'data-anno': item.id,
                        rows: 2,
                        placeholder: t('annoPlaceholder'),
                        defaultValue: item.comment || '',
                        onBlur: (event) => {
                          const value = event.target.value.trim();
                          if (value !== (item.comment || '')) void updateAnnotationComment(item.id, value);
                        },
                      })))))
          : null,
        h('div', { className: 'dss-docnotes-head' },
          h('span', { className: 'dss-docnotes-name' }, (doc?.name || '') + ' · ' + docNotes.length + ' ' + t('notes')),
          docNotes.length > 0
            ? h('button', { type: 'button', className: 'dss-mini', onClick: exportDocNotes }, t('exportNotes'))
            : null,
          docNotes.length > 0
            ? h('button', { type: 'button', className: 'dss-mini', onClick: () => void exportDocHtml() }, t('exportHtml'))
            : null),
        h('textarea', {
          className: 'dss-textarea', placeholder: t('notePlaceholder'),
          value: docDraft, onChange: (event) => setDocDraft(event.target.value),
        }),
        h('div', { className: 'dss-bar' },
          h('button', {
            type: 'button', className: 'dss-btn',
            disabled: !docDraft.trim() || docSaving,
            onClick: () => void addDocNote(),
          }, t('save'))),
        h('div', { className: 'dss-notes' }, docNotes.map((note) => h('div', { key: note.id, className: 'dss-note' },
          h('div', { className: 'dss-note-head' },
            h('span', { className: 'dss-tag' }, new Date(note.createdAt).toLocaleString()),
            note.frame
              ? h('button', {
                  type: 'button', className: 'dss-mini',
                  onClick: () => void copyDocFrame(note),
                }, t('copyImage'))
              : null,
            h('button', { type: 'button', className: 'dss-del', style: { marginLeft: 'auto' }, onClick: () => void deleteDocNote(note.id) }, '×')),
          markdown(note.body),
          note.frame
            ? h('img', {
                className: 'dss-thumb', loading: 'lazy', alt: '',
                src: endpoint('frame', { key: doc?.key, t: note.tSec }),
              })
            : null))));

      const m4sCount = entries.filter((entry) => /\.m4s$/i.test(entry.name)).length;

      const docsView = h('div', { className: 'dss-docs' },        h('div', { className: 'dss-tree' },
          h('div', { className: 'dss-pathbar' },
            h('input', {
              className: 'dss-input', value: docsRoot,
              onChange: (e) => setDocsRoot(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') void openDocs(docsRoot); },
            }),
            h('button', { type: 'button', className: 'dss-btn ghost', disabled: docBusy, onClick: () => void openDocs(docsRoot) }, t('reloadList'))),
          m4sCount > 0
            ? h('div', { className: 'dss-import' },
                h('span', null, t('cacheFound').replace('{n}', String(m4sCount))),
                h('button', {
                  type: 'button', className: 'dss-mini', disabled: importing,
                  onClick: () => void importBili(),
                }, importing ? t('importing') : t('importAction')))
            : null,
          entries.length === 0
            ? h('div', { className: 'dss-empty' }, t('emptyDocs'))
            : h('div', { className: 'dss-entries' }, entries.map((entry) => h('div', {
                key: entry.path,
                className: 'dss-entry' + (entry.path === docPath ? ' on' : ''),
                title: entry.path,
                onClick: () => {
                  if (entry.dir) { void openDocs(entry.path); return; }
                  if (/\.m4s$/i.test(entry.name)) { void importBili(); return; }
                  void openDoc(entry.path);
                },
              },
                h('span', null, entry.dir ? '📁' : '📄'),
                h('span', { className: 'n' }, entry.name),
                entry.dir ? null : h('span', { className: 's' }, shortBytes(entry.size)))))),
        h('div', { className: 'dss-reader' },
          doc === null
            ? h('div', { className: 'dss-empty' }, t('pickDoc'))
            : doc.kind === 'video'
              ? h('div', null,
                  h('div', { className: 'dss-localplayer' },
                    h('video', {
                      ref: docVideoRef,
                      className: 'dss-video',
                      controls: true,
                      playsInline: true,
                      src: docBlobUrl || localMediaUrl(doc.path),
                      onLoadedMetadata: (event) => {
                        const video = event.currentTarget;
                        try { video.playbackRate = rateRef.current; } catch (error) { /* unsupported rate */ }
                        setDocDuration(Math.floor(video.duration || 0));
                        if (pendingSeekRef.current !== null) {
                          const target = pendingSeekRef.current;
                          const resume = pendingPlayRef.current;
                          pendingSeekRef.current = null;
                          pendingPlayRef.current = false;
                          try { video.currentTime = target; } catch (error) { /* ignore */ }
                          if (resume) void video.play().catch(() => {});
                          return;
                        }
                        const span = video.seekable.length > 0
                          ? video.seekable.end(video.seekable.length - 1) - video.seekable.start(0)
                          : 0;
                        report('local-meta', `duration=${(video.duration || 0).toFixed(1)}`
                          + ` seekable=${video.seekable.length}`
                          + `${video.seekable.length > 0 ? '@' + video.seekable.start(0).toFixed(1) + '-' + video.seekable.end(0).toFixed(1) : ''}`
                          + ` ready=${video.readyState} blob=${docBlobUrl !== ''} direct=${directPort}`);
                        // A streamed response may be unseekable; take a Blob copy then.
                        if (docBlobUrl === '' && video.duration > 5 && span < video.duration * 0.5) {
                          void switchToBlob(video);
                        }
                      },
                      onTimeUpdate: (event) => setDocPos(Math.floor(event.currentTarget.currentTime || 0)),
                      onSeeking: (event) => {
                        const video = event.currentTarget;
                        report('local-seek', `t=${video.currentTime.toFixed(1)} seekable=${video.seekable.length}`
                          + `${video.seekable.length > 0 ? '@' + video.seekable.end(0).toFixed(1) : ''}`
                          + ` buffered=${video.buffered.length}`
                          + `${video.buffered.length > 0 ? '@' + video.buffered.end(video.buffered.length - 1).toFixed(1) : ''}`
                          + ` ready=${video.readyState}`);
                      },
                      onSeeked: (event) => report('local-seeked', `t=${event.currentTarget.currentTime.toFixed(1)}`),
                      onError: () => {
                        const video = docVideoRef.current;
                        const code = video?.error?.code ?? 0;
                        const message = video?.error?.message ?? '';
                        say('err', t('streamError') + ` (code ${code})`);
                        report('local-video-error', `code=${code} message=${message} src=${video?.currentSrc ?? ''}`);
                      },
                    })),
                  h('div', { className: 'dss-bar' },
                    h('span', { className: 'dss-time-text' }, clock(docPos) + ' / ' + clock(docDuration)),
                    h('button', {
                      type: 'button', className: 'dss-btn',
                      disabled: docSaving || editBusy,
                      onClick: () => void localCapture(),
                    }, docSaving ? t('autoNoteBusy') : t('autoNote')),
                    h('span', { className: 'dss-tag' }, doc.mime ? doc.mime.replace('video/', '') : 'video'),
                    h('span', { className: 'dss-tag' }, t('spaceHint'))),
                  docNotesPanel(true))
              : doc.kind === 'slides'
                ? h('div', null,
                    slidesBusy
                      ? h('div', { className: 'dss-empty' }, t('renderingSlides'))
                      : slidesError
                        ? h('div', { className: 'dss-empty' }, t('slidesFailed') + '：' + slidesError)
                        : slides.length === 0
                          ? h('div', { className: 'dss-empty' }, t('noSlides'))
                          : h('div', null,
                              h('div', { className: 'dss-slides' },
                                h('img', {
                                  className: 'dss-slide-img',
                                  alt: '',
                                  src: endpoint('slidefile', { path: slides[Math.min(slideIndex, slides.length - 1)].path }),
                                })),
                              h('div', { className: 'dss-bar' },
                                h('button', {
                                  type: 'button', className: 'dss-btn ghost',
                                  disabled: slideIndex <= 0,
                                  onClick: () => setSlideIndex((value) => Math.max(0, value - 1)),
                                }, t('prevSlide')),
                                h('span', { className: 'dss-time-text' },
                                  `${Math.min(slideIndex + 1, slides.length)} / ${slides.length}`),
                                h('button', {
                                  type: 'button', className: 'dss-btn ghost',
                                  disabled: slideIndex >= slides.length - 1,
                                  onClick: () => setSlideIndex((value) => Math.min(slides.length - 1, value + 1)),
                                }, t('nextSlide')),
                                h('span', { className: 'dss-tag' }, (doc.name.split('.').pop() || '').toLowerCase())),
                              pageTextPanel(slides[Math.min(slideIndex, slides.length - 1)]?.text),
                              docNotesPanel(true)))
                : doc.kind === 'pdf'
                  ? h('div', { className: 'dss-pdf-wrap' },
                      pdfError !== ''
                        ? h('div', { className: 'dss-empty' }, t('slidesFailed') + '：' + pdfError)
                        : h('div', { className: 'dss-pdf-main' },
                            h('div', { className: 'dss-bar' },
                              h('button', {
                                type: 'button', className: 'dss-btn ghost',
                                disabled: pdfBusy || pdfPage <= 1,
                                onClick: () => {
                                  const target = pdfPagesRef.current.get(Math.max(1, pdfPage - 1));
                                  target?.holder.scrollIntoView({ block: 'start', behavior: 'smooth' });
                                },
                              }, t('prevSlide')),
                              h('span', { className: 'dss-time-text' }, pdfPage + ' / ' + (pdfTotal || '?')),
                              h('button', {
                                type: 'button', className: 'dss-btn ghost',
                                disabled: pdfBusy || (pdfTotal > 0 && pdfPage >= pdfTotal),
                                onClick: () => {
                                  const target = pdfPagesRef.current.get(pdfPage + 1);
                                  target?.holder.scrollIntoView({ block: 'start', behavior: 'smooth' });
                                },
                              }, t('nextSlide')),
                              h('select', {
                                className: 'dss-select', value: String(pdfZoom),
                                onChange: (event) => setPdfZoom(Number(event.target.value)),
                              }, [1, 1.35, 1.8, 2.4].map((value) => h('option', { key: value, value: String(value) }, Math.round(value * 100) + '%'))),
                              h('span', { className: 'dss-tag' }, pdfBusy ? 'pdf …' : 'pdf'),
                              pdfDebug ? h('span', { className: 'dss-tag' }, pdfDebug.slice(0, 70)) : null),
                            h('div', { className: 'dss-pdf-scroll', ref: pdfContainerRef, onMouseUp: handlePdfMouseUp },
                              pdfBusy && pdfTotal === 0 ? h('div', { className: 'dss-empty' }, t('renderingPdf')) : null),
                            annoSel
                              ? h('div', { className: 'dss-anno-bar', style: { top: annoSel.top + 'px', left: annoSel.left + 'px' } },
                                  h('button', {
                                    type: 'button', className: 'dss-anno-kind primary',
                                    onClick: () => void runTranslate(),
                                  }, t('translate')),
                                  h('button', {
                                    type: 'button', className: 'dss-anno-kind',
                                    onClick: () => {
                                      // `full` is rebuilt from the text-layer
                                      // spans, so line breaks survive.
                                      const text = (annoSel.full || annoSel.quote).trim();
                                      void navigator.clipboard.writeText(text)
                                        .then(() => say('ok', t('copiedText') + ' · ' + text.length + ' ' + t('chars')))
                                        .catch((error) => say('err', t('copyFailed') + ': ' + error.message));
                                    },
                                  }, t('copySource')),
                                  h('span', { className: 'dss-anno-sep' }),
                                  [
                                    ['highlight', t('annoHighlight')],
                                    ['underline', t('annoUnderline')],
                                    ['note', t('annoNote')],
                                    ['question', t('annoQuestion')],
                                  ].map(([kind, label]) => h('button', {
                                    key: kind, type: 'button', className: 'dss-anno-kind',
                                    disabled: annoBusy,
                                    onClick: () => void createAnnotation(kind, null),
                                  }, label)),
                                  h('span', { className: 'dss-anno-sep' }),
                                  ['yellow', 'green', 'blue', 'pink', 'purple'].map((color) => h('button', {
                                    key: color, type: 'button', className: `dss-anno-dot ${color}`,
                                    title: color,
                                    onClick: () => void createAnnotation('highlight', color),
                                  }, '')))
                              : null,
                            trans
                              ? h('div', { className: 'dss-trans-card', style: { top: (annoSel?.top ?? 60) + 52 + 'px', left: (annoSel?.left ?? 60) + 'px' } },
                                  h('div', { className: 'dss-trans-head' },
                                    h('span', { className: 'dss-trans-title' },
                                      trans.status === 'ready'
                                        ? (trans.kind === 'word' ? t('transWord') : t('transText'))
                                        : t('translate')),
                                    trans.cached ? h('span', { className: 'dss-tag' }, 'cache') : null,
                                    h('button', { type: 'button', className: 'dss-del', style: { marginLeft: 'auto' }, onClick: () => setTrans(null) }, '×')),
                                  trans.status === 'loading'
                                    ? h('div', { className: 'dss-anno-empty' }, t('translating'))
                                    : trans.status === 'error'
                                      ? h('div', { className: 'dss-empty' }, t('translateFailed') + '：' + trans.error)
                                      : h('div', { className: 'dss-trans-body' }, markdown(trans.output)),
                                  trans.status === 'ready'
                                    ? h('div', { className: 'dss-bar' },
                                        h('button', { type: 'button', className: 'dss-btn', onClick: saveTranslationNote }, t('saveAsNote')),
                                        h('button', {
                                          type: 'button', className: 'dss-btn ghost',
                                          onClick: () => {
                                            void navigator.clipboard.writeText(trans.output)
                                              .then(() => say('ok', t('copied')))
                                              .catch((error) => say('err', t('copyFailed') + ': ' + error.message));
                                          },
                                        }, t('copyTranslation')))
                                    : null)
                              : null),
                      h('div', { className: 'dss-pdf-side' }, docNotesPanel(false)))
                : doc.kind === 'text'
                ? (doc.markdown ? markdown(doc.text, 'dss-reader') : h('div', { className: 'plain' }, doc.text))
                : h('div', { className: 'dss-empty' }, doc.kind === 'binary' ? t('binaryDoc') : t('largeDoc'))),
        doc && doc.kind === 'text' ? docNotesPanel(false) : null);

      // ---- shell ----------------------------------------------------------

      const capChips = caps
        ? [
            h('span', { key: 'ff', className: 'dss-chip ' + (caps.ffmpegReady ? 'good' : 'bad') },
              caps.ffmpegReady ? t('ffmpegOk') : t('ffmpegMissing')),
            h('span', { key: 'vi', className: 'dss-chip ' + (caps.vision ? 'good' : 'bad') },
              caps.vision ? t('visionModel') + ' ' + caps.vision.model : t('noVisionModel')),
            h('button', {
              key: 'se', type: 'button',
              className: 'dss-chip btn ' + (caps.loggedIn ? 'good' : ''),
              title: t('login'),
              onClick: () => {
                setLoginOpen(true); setLoginMsg(''); setSessInput(''); setManualOpen(false);
                if (!caps.loggedIn) void startQr();
              },
            }, caps.loggedIn ? ((caps.uname || t('loggedInAs')) + ' · ' + (caps.quality || '1080P')) : t('anonymous')),
          ]
        : null;

      return h('div', { className: 'dss-root' },
        h('style', null, CSS),
        h('div', { className: 'dss-head' },
          h('h2', { className: 'dss-title' }, t('panel')),
          h('div', { className: 'dss-tabs' },
            h('button', { type: 'button', className: 'dss-tab' + (tab === 'bili' ? ' on' : ''), onClick: () => setTab('bili') }, t('tabBili')),
            h('button', { type: 'button', className: 'dss-tab' + (tab === 'docs' ? ' on' : ''), onClick: () => setTab('docs') }, t('tabDocs'))),
          h('div', { className: 'dss-caps' }, capChips)),
        status.text
          ? h('div', {
              className: 'dss-status-line ' + (status.kind === 'err' ? 'err' : status.kind === 'ok' ? 'ok' : 'info'),
              onClick: () => say('', ''),
              title: 'click to dismiss',
            }, status.text)
          : null,
        tab === 'bili' ? biliView : docsView,
        loginOpen ? h('div', {
          className: 'dss-overlay',
          onClick: (event) => { if (event.target === event.currentTarget) setLoginOpen(false); },
        },
          h('div', { className: 'dss-modal' },
            h('h3', null, t('login')),
            caps && caps.loggedIn
              ? h('div', null,
                  h('p', null, t('loggedInAs') + (caps.uname ? ' · ' + caps.uname : '') + ' · ' + (caps.quality || '1080P')),
                  h('div', { className: 'row' },
                    h('button', { type: 'button', className: 'dss-btn ghost', disabled: loginBusy, onClick: () => void logout() }, t('logout')),
                    h('button', { type: 'button', className: 'dss-btn', onClick: () => setLoginOpen(false) }, t('loginCancel'))))
              : h('div', null,
                  h('p', null, t('loginHint')),
                  h('div', { className: 'dss-qr' },
                    qr
                      ? h('div', {
                          className: 'dss-qr-box',
                          // Host-generated SVG for Bilibili's own login URL; no user input enters it.
                          dangerouslySetInnerHTML: { __html: qr.svg },
                        })
                      : h('div', { className: 'dss-qr-box dss-empty' }, qrState === 'starting' ? t('qrStarting') : '…')),
                  h('p', {
                    className: 'dss-qr-state '
                      + (qrState === 'ok' ? 'ok' : qrState === 'error' || qrState === 'expired' ? 'err' : ''),
                  },
                    qrState === 'scanned' ? t('qrScanned')
                      : qrState === 'expired' ? t('qrExpired')
                        : qrState === 'error' ? (qrMessage || t('qrError'))
                          : qrState === 'ok' ? t('loginOk')
                            : t('qrWaiting')),
                  h('div', { className: 'row' },
                    h('button', { type: 'button', className: 'dss-btn ghost', onClick: () => void startQr() }, t('qrRefresh')),
                    h('button', { type: 'button', className: 'dss-btn ghost', onClick: () => setManualOpen(!manualOpen) }, manualOpen ? t('manualCookieHide') : t('manualCookie')),
                    h('button', { type: 'button', className: 'dss-btn ghost', onClick: () => setLoginOpen(false) }, t('loginCancel'))),
                  manualOpen
                    ? h('div', null,
                        h('textarea', {
                          value: sessInput, placeholder: t('loginPlaceholder'),
                          onChange: (event) => setSessInput(event.target.value),
                        }),
                        h('div', { className: 'row' },
                          h('button', {
                            type: 'button', className: 'dss-btn',
                            disabled: loginBusy || !sessInput.trim(),
                            onClick: () => void saveLogin(),
                          }, t('loginSave'))))
                    : null,
                  loginMsg ? h('p', { className: 'dss-qr-state err' }, loginMsg) : null))) : null);
    }

    // Exposed for the render/export smoke test; harmless in the browser.
    if (typeof window !== 'undefined') {
      window.__STUDY_EXPORT__ = { buildHtmlDocument, markdownToHtml };
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'dsh-study: dictionaries');
        const t = ctx.locale.bind(NS);
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS }, StudyPanel));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 26, label: () => t('panel'), locale: NS,
        }, StudyIcon));
      },
    };
  },
});
