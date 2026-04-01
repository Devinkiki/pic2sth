# Image to Text/Table/PDF Converter - Specification Document

## 1. Project Overview

### Project Name
**Pic2Sth** - Local Image Recognition Converter

### Project Type
Desktop Application (Electron-based)

### Core Functionality
A lightweight local image recognition application that converts images to text, tables, and PDF files. Runs entirely offline using Tesseract.js OCR engine, optimized for普通笔记本电脑.

### Target Users
- Office workers needing to extract text from images
- Students digitizing handwritten notes or printed documents
- Small business owners processing invoices and receipts
- Anyone needing quick, private, offline OCR without cloud dependency

---

## 2. UI/UX Specification

### Window Model
- **Main Window**: Single main window (1200x800 default, min 800x600)
- **Modal Dialogs**: Native system dialogs for file selection
- **Alert Dialogs**: Custom modal overlays for status notifications

### Layout Structure
```
┌─────────────────────────────────────────────────────────────┐
│  Header (App Title + Branding)                              │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────────────┐  ┌─────────────────────────────┐   │
│  │   功能选择区        │  │      图片上传区            │   │
│  │   (三按钮横向排列)  │  │   (拖拽+点击选择)          │   │
│  └─────────────────────┘  └─────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              图片预览区                                 │ │
│  │         (选中图片的缩略预览)                            │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                             │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              转换进度展示区 (含进度条)                  │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                             │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              结果提示区 + 文件保存状态                   │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│  Footer: 功能说明区 + 注意事项                              │
└─────────────────────────────────────────────────────────────┘
```

### Visual Design

#### Color Palette
- **Primary**: #2563EB (Royal Blue)
- **Primary Hover**: #1D4ED8
- **Secondary**: #64748B (Slate Gray)
- **Accent Success**: #10B981 (Emerald Green)
- **Accent Warning**: #F59E0B (Amber)
- **Accent Error**: #EF4444 (Red)
- **Background**: #F8FAFC (Cool Gray 50)
- **Surface**: #FFFFFF (White)
- **Border**: #E2E8F0 (Slate 200)
- **Text Primary**: #1E293B (Slate 800)
- **Text Secondary**: #64748B (Slate 500)
- **Text Muted**: #94A3B8 (Slate 400)

#### Typography
- **Font Family**: "Microsoft YaHei", "Segoe UI", system-ui, sans-serif
- **Headings**:
  - H1: 28px, font-weight 700
  - H2: 22px, font-weight 600
  - H3: 18px, font-weight 600
- **Body**: 14px, font-weight 400, line-height 1.6
- **Small**: 12px, font-weight 400

#### Spacing System
- Base unit: 4px
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64px
- Card padding: 24px
- Section margin: 24px
- Component gap: 16px

#### Visual Effects
- **Border Radius**: 8px (cards), 6px (buttons), 4px (inputs)
- **Shadows**:
  - Card: 0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06)
  - Hover: 0 4px 6px rgba(0,0,0,0.1), 0 2px 4px rgba(0,0,0,0.06)
  - Modal: 0 20px 25px rgba(0,0,0,0.15), 0 10px 10px rgba(0,0,0,0.04)
- **Transitions**: 200ms ease-out for all interactive elements
- **Progress Bar Animation**: Stripes moving animation during processing

### Components

#### Function Buttons (功能选择区)
- Three buttons in horizontal row: "转文字" | "转表格" | "转PDF"
- States:
  - Default: bg #2563EB, text white
  - Hover: bg #1D4ED8, shadow appears
  - Active/Selected: bg #1D4ED8, border 2px solid #1D4ED8
  - Disabled: bg #94A3B8, cursor not-allowed

#### File Upload Area
- Dashed border dropzone (2px dashed #CBD5E1)
- Icon: upload cloud icon (centered)
- Text: "点击选择图片文件或拖拽图片到此处"
- Supported formats: JPG, PNG, JPEG
- States:
  - Default: dashed border #CBD5E1
  - Dragover: border #2563EB, bg #EFF6FF
  - Error: border #EF4444, bg #FEF2F2

#### Image Preview
- Max height: 300px
- Object-fit: contain
- Shows filename below
- Close button (X) to clear

#### Progress Section
- Progress bar: height 8px, rounded, gradient fill
- Status text below progress bar
- Percentage display

#### Result Section
- Success: green check icon + "转换成功"
- Error: red X icon + error message
- File info: filename, path, size
- "打开文件夹" button

#### Modal Dialogs
- Semi-transparent dark overlay (rgba(0,0,0,0.5))
- Centered white card
- Title + message + close button
- Animation: fade in + scale up

---

## 3. Functional Specification

### Core Features

#### 3.1 Image Selection
- **File Picker**: Native system dialog via Electron
- **Drag & Drop**: Support drag image files onto upload zone
- **Supported Formats**: JPG, JPEG, PNG, BMP, GIF, WEBP
- **File Size Limit**: 10MB max (show error if exceeded)
- **Preview**: Display selected image with filename

#### 3.2 OCR Text Recognition (转文字)
- **Engine**: Tesseract.js (runs in browser, no server needed)
- **Language**: Chinese (Simplified) + English support
- **Output**: Plain text (.txt) file
- **Process**:
  1. Load image into canvas
  2. Pre-process (grayscale, contrast enhancement)
  3. Run Tesseract OCR
  4. Save result to export folder

#### 3.3 Table Recognition (转表格)
- **Engine**: Tesseract.js with table structure detection
- **Output**: CSV file with tab-separated values
- **Process**:
  1. OCR with table detection
  2. Parse rows and columns
  3. Generate CSV format
  4. Save to export folder

#### 3.4 PDF Generation (转PDF)
- **Engine**: jsPDF library
- **Output**: PDF file with recognized text
- **Process**:
  1. OCR text extraction
  2. Create PDF document
  3. Add text content
  4. Save to export folder

#### 3.5 Export Functionality
- **Export Path**: `{app-root}/export/`
- **Auto-create**: Create export folder if not exists
- **Filename Format**: `{original-name}_{function}_{timestamp}.{ext}`
- **Open Folder**: Button to open export folder in system explorer

### User Interactions & Flows

#### Main Flow
1. User opens application
2. User selects image file (click or drag)
3. Image preview displays
4. User selects function (text/table/pdf)
5. User clicks "开始转换" button
6. Progress bar shows OCR progress
7. On completion, success message + file info
8. User can click "打开文件夹" to view result

#### Error Handling
- Invalid file type → Modal: "仅支持 JPG, PNG, JPEG 格式"
- File too large → Modal: "文件大小超过 10MB 限制"
- OCR failure → Modal: "识别失败，请重试或更换图片"
- Save failure → Modal: "文件保存失败，请检查 export 文件夹权限"
- Model load failure → Modal: "模型加载失败，请重启应用"

### Key Modules Design

#### Main Process (main.js)
- Window management
- IPC handlers for file operations
- App lifecycle management
- Global exception handler with logging

#### Renderer Process (renderer/)
- UI components and interactions
- OCR integration (Tesseract.js)
- File handling
- Progress management

#### Key Functions
```javascript
// File handling
selectImageFile() → Promise<File>
validateImage(file) → boolean | Error
saveToExport(content, filename) → Promise<string>

// OCR
initOCR() → Promise<Tesseract.Worker>
recognizeText(image) → Promise<string>
recognizeTable(image) → Promise<string[][]>

// PDF
generatePDF(text) → Promise<Blob>

// UI
updateProgress(percent, status)
showModal(type, message)
openExportFolder()
```

### Edge Cases
1. **No image selected**: Disable convert button, show hint
2. **Image loading fails**: Show error modal, reset state
3. **OCR timeout**: Show timeout error after 60s, allow retry
4. **Export folder locked**: Show permission error
5. **Duplicate filename**: Append timestamp to filename
6. **Very large image**: Resize before processing (max 2000px width)
7. **Corrupted image**: Show "无法读取图片" error

---

## 4. Acceptance Criteria

### Functional Checkpoints
- [ ] Application launches without errors
- [ ] File picker opens and allows image selection
- [ ] Drag & drop works for image upload
- [ ] Image preview displays correctly
- [ ] All three function buttons work (text/table/pdf)
- [ ] Progress bar updates during OCR
- [ ] Result files save to export folder
- [ ] Export folder auto-creates if missing
- [ ] "打开文件夹" button opens system file explorer
- [ ] Error modals display for all error cases

### Visual Checkpoints
- [ ] UI matches color palette specification
- [ ] Responsive layout works 800px - 1920px width
- [ ] Buttons have proper hover/active states
- [ ] Progress bar animates smoothly
- [ ] Modal overlays have proper backdrop
- [ ] Font renders correctly (Microsoft YaHei)

### Performance Checkpoints
- [ ] Initial load under 3 seconds
- [ ] OCR completes within 30 seconds for standard image
- [ ] Memory usage stays under 500MB during operation
- [ ] No UI freezing during OCR processing

### Packaging Checkpoints
- [ ] Builds to .exe without errors
- [ ] Executable runs on Windows 10/11
- [ ] No missing dependencies at runtime
- [ ] App icon displays correctly

---

## 5. Technical Stack

### Runtime
- **Electron**: v28.x (stable, compatible with Node 18)
- **Node.js**: v18.x LTS

### Frontend
- **HTML5**: Semantic markup
- **CSS3**: CSS Grid + Flexbox, CSS variables
- **JavaScript**: ES6+, async/await

### Libraries (CDN/npm)
- **Tesseract.js**: v5.x - Local OCR engine
- **jsPDF**: v2.x - PDF generation

### Build Tools
- **electron-builder**: Package to .exe
- **electron-log**: Logging

---

## 6. File Structure
```
pic2sth/
├── package.json
├── main.js              # Electron main process
├── preload.js            # Preload script for IPC
├── src/
│   ├── index.html       # Main HTML
│   ├── style.css        # Styles
│   └── script.js        # Renderer logic
├── export/              # Output folder (auto-created)
└── dist/                # Build output
    └── win-unpacked/    # Unpacked app
    └── Pic2Sth Setup.exe # Final executable
```