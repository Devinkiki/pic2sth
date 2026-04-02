# Pic2Sth - 本地图像识别转换工具

一个轻量化的本地图像识别应用，支持将图片转换为文字、表格和 PDF 文件。

## 功能特点

- **转文字**: 识别图片中的文字内容，保存为 TXT 文本文件
- **转表格**: 识别图片中的表格结构，保存为 CSV 表格文件  
- **转PDF**: 识别图片内容并生成 PDF 文档

## 技术特性

- 完全本地化运行，无需联网
- 采用 Tesseract.js 轻量级 OCR 引擎
- 支持中英文识别
- 内置图像增强：自动检测模糊图片，通过降噪→锐化→对比度增强提升识别精度
- 适配普通笔记本电脑运行

## 使用方法

### 开发调试

```bash
# 1. 安装依赖（首次运行或 node_modules 被删后执行）
npm install

# 2. 启动应用（开发模式）
npm start

# 可选：打开 DevTools 调试
npx electron . --dev
```

### 打包发布

```bash
# 打包成安装程序（NSIS .exe）
npm run build

# 打包成便携文件夹（无需安装，直接运行）
npm run pack
```

打包产物输出到 `dist/` 目录：
- `dist/Pic2Sth Setup.exe` — 安装程序
- `dist/win-unpacked/Pic2Sth.exe` — 便携版，可复制到任意位置使用

### 运行应用

1. 直接运行 `dist\win-unpacked\Pic2Sth.exe`
2. 或将 `win-unpacked` 文件夹复制到任意位置使用

### 操作流程

1. 点击"选择图片"或拖拽图片到上传区域
2. 选择转换功能（转文字/转表格/转PDF）
3. 点击"开始转换"按钮
4. 转换完成后，结果文件自动保存到 `export` 文件夹
5. 点击"打开文件夹"查看转换结果

## 文件结构

```
pic2sth/
├── package.json          # 项目配置
├── main.js               # Electron 主进程
├── preload.js            # 预加载脚本
├── src/
│   ├── index.html        # 主页面
│   ├── style.css         # 样式文件
│   ├── script.js         # 渲染进程逻辑
│   └── image-enhance.js  # 图像增强模块（模糊检测+预处理）
├── dist/
│   ├── Pic2Sth Setup.exe # 安装程序（npm run build）
│   └── win-unpacked/     # 便携版本（npm run pack）
│       └── Pic2Sth.exe   # 主程序
└── export/               # 转换结果输出目录（自动创建）
```

## 系统要求

- Windows 10/11 (64位)
- 无需额外依赖，直接运行

## 注意事项

1. 首次使用可能需要下载 OCR 语言包（约 20MB）
2. 支持的图片格式: JPG, PNG, JPEG
3. 图片大小限制: 10MB
4. 转换后的文件保存在应用目录的 `export` 文件夹中
5. 内置图像增强功能：自动检测模糊图片并进行降噪、锐化、对比度增强，提升识别精度
6. 打包前需确保 `node_modules` 已安装，且 `build/icon.ico` 图标文件存在（如无图标可在 package.json 中注释 icon 配置）