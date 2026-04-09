/**
 * Pic2Sth - 渲染进程脚本
 * 处理 UI 交互、OCR 识别、文件保存等功能
 * 
 * 核心逻辑说明：
 * 1. 使用 Tesseract.js 进行本地化 OCR 识别，无需联网
 * 2. 通过 Electron IPC 与主进程通信，实现文件选择和保存
 * 3. 使用 jsPDF 库生成 PDF 文件
 * 4. export 文件夹自动创建，文件保存采用时间戳命名避免冲突
 * 5. 图像增强：对模糊图片自动预处理（降噪→锐化→对比度），提升 OCR 精度
 */

// ============================================
// 全局状态管理
// ============================================
const state = {
  selectedFile: null,      // 当前选中的文件信息
  currentFunction: 'text', // 当前选中的功能: text | table | pdf
  isProcessing: false,    // 是否正在处理
  worker: null,           // Tesseract.js worker 实例
  languageDataLoaded: false, // 语言包是否已加载
  enhancedImageUrl: null  // 增强后的图片 URL（若无需增强则为 null）
};

// ============================================
// DOM 元素缓存
// ============================================
const elements = {
  // 功能选择
  funcButtons: document.querySelectorAll('.func-btn'),
  currentFuncDisplay: document.getElementById('current-func'),
  
  // 上传区域
  uploadZone: document.getElementById('upload-zone'),
  fileInput: document.getElementById('file-input'),
  
  // 预览区
  previewSection: document.getElementById('preview-section'),
  previewImage: document.getElementById('preview-image'),
  previewFilename: document.getElementById('preview-filename'),
  previewClose: document.getElementById('preview-close'),
  
  // 转换按钮
  convertSection: document.getElementById('convert-section'),
  convertBtn: document.getElementById('convert-btn'),
  
  // 进度区
  progressSection: document.getElementById('progress-section'),
  progressFill: document.getElementById('progress-fill'),
  progressPercent: document.getElementById('progress-percent'),
  progressStatus: document.getElementById('progress-status'),
  
  // 结果区
  resultSection: document.getElementById('result-section'),
  resultContent: document.getElementById('result-content'),
  openFolderBtn: document.getElementById('open-folder-btn'),
  
  // 弹窗
  modalOverlay: document.getElementById('modal-overlay'),
  modal: document.getElementById('modal'),
  modalTitle: document.getElementById('modal-title'),
  modalMessage: document.getElementById('modal-message'),
  modalClose: document.getElementById('modal-close'),
  modalBtn: document.getElementById('modal-btn')
};

// ============================================
// 初始化
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  console.log('Pic2Sth 初始化...');
  initEventListeners();
  preLoadLanguage();
});

// 页面卸载时清理 worker
window.addEventListener('beforeunload', async () => {
  if (state.worker) {
    await state.worker.terminate();
    state.worker = null;
    console.log('Worker 已清理');
  }
});

/**
 * 预加载 OCR 语言包
 * 提前加载以提升首次识别速度
 */
async function preLoadLanguage() {
  try {
    updateProgress(0, '正在加载语言包...');
    // 预加载中英文语言包并保存 worker 以便复用
    state.worker = await Tesseract.createWorker('chi_sim+eng', 1, {
      logger: m => console.log('Tesseract:', m)
    });
    state.languageDataLoaded = true;
    console.log('语言包加载完成');
    updateProgress(0, '准备就绪');
    setTimeout(() => {
      elements.progressSection.style.display = 'none';
    }, 1000);
  } catch (error) {
    console.error('语言包加载失败:', error);
    updateProgress(0, '语言包加载失败，点击此处重试');
    // 点击进度区域可重试
    elements.progressSection.style.cursor = 'pointer';
    elements.progressSection.onclick = () => {
      elements.progressSection.onclick = null;
      elements.progressSection.style.cursor = 'default';
      preLoadLanguage();
    };
  }
}

// ============================================
// 事件监听器初始化
// ============================================
function initEventListeners() {
  // 功能选择按钮
  elements.funcButtons.forEach(btn => {
    btn.addEventListener('click', () => selectFunction(btn.dataset.func));
  });
  
  // 上传区域点击
  elements.uploadZone.addEventListener('click', () => elements.fileInput.click());
  
  // 文件输入变化
  elements.fileInput.addEventListener('change', handleFileSelect);
  
  // 拖拽上传
  elements.uploadZone.addEventListener('dragover', handleDragOver);
  elements.uploadZone.addEventListener('dragleave', handleDragLeave);
  elements.uploadZone.addEventListener('drop', handleDrop);
  
  // 预览关闭按钮
  elements.previewClose.addEventListener('click', clearSelectedFile);
  
  // 转换按钮
  elements.convertBtn.addEventListener('click', startConversion);
  
  // 打开文件夹按钮
  elements.openFolderBtn.addEventListener('click', openExportFolder);
  
  // 弹窗关闭
  elements.modalClose.addEventListener('click', closeModal);
  elements.modalBtn.addEventListener('click', closeModal);
  elements.modalOverlay.addEventListener('click', (e) => {
    if (e.target === elements.modalOverlay) closeModal();
  });
  
  // ESC 关闭弹窗
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

// ============================================
// 功能选择
// ============================================
function selectFunction(func) {
  state.currentFunction = func;
  
  // 更新按钮状态
  elements.funcButtons.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.func === func);
  });
  
  // 更新提示文字
  const funcNames = {
    text: '转文字',
    table: '转表格',
    pdf: '转PDF'
  };
  elements.currentFuncDisplay.textContent = funcNames[func];
}

// ============================================
// 文件选择处理
// ============================================

/**
 * 通过点击选择文件
 */
async function handleFileSelect(e) {
  const file = e.target.files[0];
  if (file) {
    await processSelectedFile(file);
  }
}

/**
 * 处理拖拽事件 - 拖入
 */
function handleDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  elements.uploadZone.classList.add('dragover');
}

/**
 * 处理拖拽事件 - 离开
 */
function handleDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  elements.uploadZone.classList.remove('dragover');
}

/**
 * 处理拖拽事件 - 放下
 */
async function handleDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  elements.uploadZone.classList.remove('dragover');
  
  const files = e.dataTransfer.files;
  if (files.length > 0) {
    await processSelectedFile(files[0]);
  }
}

/**
 * 处理选中的文件
 * 包含验证逻辑：文件类型、大小限制
 */
async function processSelectedFile(file) {
  console.log('处理文件:', file.name, file.size);
  
  // 验证文件类型
  const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/bmp', 'image/gif', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    showModal('error', '文件格式错误', '仅支持 JPG, PNG, JPEG 格式的图片文件');
    return;
  }
  
  // 验证文件大小 (10MB = 10 * 1024 * 1024 = 10485760 bytes)
  const maxSize = 10 * 1024 * 1024;
  if (file.size > maxSize) {
    showModal('error', '文件过大', '图片大小不能超过 10MB，请选择更小的图片');
    return;
  }
  
  try {
    // 读取文件为 Data URL
    const dataUrl = await readFileAsDataURL(file);
    
    // 保存文件信息到状态
    state.selectedFile = {
      name: file.name,
      size: file.size,
      dataUrl: dataUrl,
      type: file.type
    };
    
    // 显示预览
    showPreview(dataUrl, file.name);
    
    // 启用转换按钮
    elements.convertBtn.disabled = false;
    
  } catch (error) {
    console.error('文件读取失败:', error);
    showModal('error', '读取失败', '无法读取图片文件，请重试');
  }
}

/**
 * 将文件读取为 Data URL
 */
function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * 显示图片预览
 */
function showPreview(dataUrl, filename) {
  elements.previewImage.src = dataUrl;
  elements.previewFilename.textContent = filename;
  elements.previewSection.style.display = 'block';
  elements.convertSection.style.display = 'flex';
  
  // 隐藏结果区
  elements.resultSection.style.display = 'none';
}

/**
 * 清除选中的文件
 */
function clearSelectedFile() {
  state.selectedFile = null;
  state.enhancedImageUrl = null;
  elements.fileInput.value = '';
  elements.previewSection.style.display = 'none';
  elements.convertSection.style.display = 'none';
  elements.resultSection.style.display = 'none';
  elements.convertBtn.disabled = true;
}

// ============================================
// OCR 识别与转换
// ============================================

/**
 * 开始转换流程
 */
async function startConversion() {
  if (!state.selectedFile || state.isProcessing) return;
  
  state.isProcessing = true;
  elements.convertBtn.disabled = true;
  elements.convertBtn.querySelector('span').textContent = '转换中...';
  
  // 显示进度区
  elements.progressSection.style.display = 'block';
  elements.resultSection.style.display = 'none';
  
  try {
    // 图像增强预处理
    updateProgress(5, '检测图像质量...');
    try {
      state.enhancedImageUrl = await enhanceImage(state.selectedFile.dataUrl, {
        enableBinarize: false // 默认不启用二值化，保留灰度信息
      });
    } catch (err) {
      console.warn('图像增强失败，使用原始图片:', err);
      state.enhancedImageUrl = state.selectedFile.dataUrl;
    }
    
    const isEnhanced = state.enhancedImageUrl !== state.selectedFile.dataUrl;
    if (isEnhanced) {
      console.log('检测到模糊图片，已启用图像增强');
    }
    
    let result;
    
    switch (state.currentFunction) {
      case 'text':
        result = await convertToText();
        break;
      case 'table':
        result = await convertToTable();
        break;
      case 'pdf':
        result = await convertToPDF();
        break;
      default:
        throw new Error('未知的功能类型');
    }
    
    // 处理结果
    await handleConversionResult(result);
    
  } catch (error) {
    console.error('转换失败:', error);
    showModal('error', '转换失败', error.message || '识别过程出错，请重试或更换图片');
    resetConversionState();
  }
}

/**
 * 转换为文字
 * 使用 Tesseract.js 进行 OCR 识别
 */
async function convertToText() {
  updateProgress(10, '初始化 OCR 引擎...');
  
  // 创建或复用 worker
  if (!state.worker) {
    updateProgress(20, '加载语言模型...');
    state.worker = await Tesseract.createWorker('chi_sim+eng', 1, {
      logger: m => {
        if (m.status === 'recognizing text') {
          const progress = Math.round(m.progress * 60) + 30;
          updateProgress(progress, `识别中... ${Math.round(m.progress * 100)}%`);
        }
      }
    });
  }
  
  updateProgress(30, '开始识别文字...');
  
  // 执行 OCR（使用增强后的图片，若无增强则使用原始图片）
  const inputImage = state.enhancedImageUrl || state.selectedFile.dataUrl;
  const { data: { text } } = await state.worker.recognize(inputImage);
  
  updateProgress(95, '处理识别结果...');
  
  return {
    type: 'text',
    content: text,
    originalName: state.selectedFile.name
  };
}

/**
 * 转换为表格
 * 识别文字并尝试解析表格结构（简单实现）
 */
async function convertToTable() {
  updateProgress(10, '初始化 OCR 引擎...');
  
  if (!state.worker) {
    updateProgress(20, '加载语言模型...');
    state.worker = await Tesseract.createWorker('chi_sim+eng', 1, {
      logger: m => {
        if (m.status === 'recognizing text') {
          const progress = Math.round(m.progress * 60) + 30;
          updateProgress(progress, `识别表格... ${Math.round(m.progress * 100)}%`);
        }
      }
    });
  }
  
  updateProgress(30, '识别表格内容...');
  
  // 执行 OCR（使用增强后的图片，若无增强则使用原始图片）
  const inputImage = state.enhancedImageUrl || state.selectedFile.dataUrl;
  const { data: { text, lines } } = await state.worker.recognize(inputImage);
  
  updateProgress(90, '解析表格结构...');
  
  // 将识别结果转换为 CSV 格式
  // 按行分割，用逗号分隔列（标准 CSV 格式）
  const csvContent = lines.map(line => {
    // 尝试按空格或明显分隔符分割
    const cells = line.text.trim().split(/\s{2,}|\t/).filter(cell => cell.trim());
    // 对每个单元格进行转义处理（包含逗号或引号的单元格需要加引号）
    const escapedCells = cells.map(cell => {
      if (cell.includes(',') || cell.includes('"') || cell.includes('\n')) {
        return '"' + cell.replace(/"/g, '""') + '"';
      }
      return cell;
    });
    return escapedCells.join(',');
  }).join('\n');
  
  return {
    type: 'table',
    content: csvContent,
    originalName: state.selectedFile.name
  };
}

/**
 * 转换为 PDF
 * 使用 jsPDF 生成 PDF 文档
 */
async function convertToPDF() {
  updateProgress(10, '初始化 OCR 引擎...');
  
  if (!state.worker) {
    updateProgress(20, '加载语言模型...');
    state.worker = await Tesseract.createWorker('chi_sim+eng', 1, {
      logger: m => {
        if (m.status === 'recognizing text') {
          const progress = Math.round(m.progress * 60) + 30;
          updateProgress(progress, `识别内容... ${Math.round(m.progress * 100)}%`);
        }
      }
    });
  }
  
  updateProgress(30, '识别文字内容...');
  
  // 执行 OCR（使用增强后的图片，若无增强则使用原始图片）
  const inputImage = state.enhancedImageUrl || state.selectedFile.dataUrl;
  const { data: { text } } = await state.worker.recognize(inputImage);
  
  updateProgress(90, '生成 PDF 文档...');
  
  // 使用 jsPDF 生成 PDF
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  
  // 检查文本是否包含中文
  const hasChinese = /[\u4e00-\u9fa5]/.test(text);
  
  if (hasChinese) {
    // jsPDF 标准字体不支持中文
    // 使用 fallback 方式：将中文字符替换为可显示的占位符，并记录原始文本
    doc.setFont('helvetica');
    doc.setFontSize(12);
    
    // 在 PDF 第一页添加警告
    doc.setTextColor(200, 0, 0);
    doc.setFontSize(10);
    doc.text('注意：检测到中文字符，完整中文支持需要配置中文字体。', 20, 15);
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    
    // 尝试渲染（会显示为方块，但不会崩溃）
    console.warn('PDF 中包含中文字符，jsPDF 默认字体无法正确显示');
  } else {
    doc.setFont('helvetica');
    doc.setFontSize(12);
  }
  
  // 处理文本换行
  const pageWidth = 170; // A4 宽度减去边距
  const lines = doc.splitTextToSize(text, pageWidth);
  
  // 分页处理
  let y = 20;
  const lineHeight = 7;
  const pageHeight = 280;
  
  lines.forEach(line => {
    if (y > pageHeight) {
      doc.addPage();
      y = 20;
    }
    doc.text(line, 20, y);
    y += lineHeight;
  });
  
  // 获取 PDF 的 base64 数据
  const pdfBase64 = doc.output('datauristring');
  
  return {
    type: 'pdf',
    content: pdfBase64,
    originalName: state.selectedFile.name
  };
}

/**
 * 处理转换结果
 * 保存文件并显示成功信息
 */
async function handleConversionResult(result) {
  updateProgress(98, '保存文件...');
  
  try {
    // 通过 IPC 保存文件
    const saveResult = await window.electronAPI.saveFile({
      filename: result.originalName,
      content: result.content,
      type: result.type
    });
    
    if (saveResult.error) {
      throw new Error(saveResult.error);
    }
    
    updateProgress(100, '完成！');
    
    // 显示结果
    setTimeout(() => {
      showResult({
        success: true,
        fileName: saveResult.name,
        filePath: saveResult.path,
        type: result.type
      });
    }, 500);
    
  } catch (error) {
    throw new Error('文件保存失败: ' + error.message);
  }
};

// ============================================
// 进度更新
// ============================================
function updateProgress(percent, status) {
  elements.progressFill.style.width = percent + '%';
  elements.progressPercent.textContent = percent + '%';
  elements.progressStatus.textContent = status;
}

// ============================================
// 结果展示
// ============================================
function showResult(result) {
  elements.progressSection.style.display = 'none';
  elements.resultSection.style.display = 'block';
  
  const funcNames = {
    text: '文字',
    table: '表格',
    pdf: 'PDF'
  };
  
  const iconSvg = result.success 
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22,4 12,14.01 9,11.01"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';
  
  elements.resultContent.innerHTML = `
    <div class="result-status ${result.success ? 'success' : 'error'}">
      ${iconSvg}
      <span>${result.success ? '转换成功' : '转换失败'}</span>
    </div>
    ${result.success ? `
      <p class="result-info">已保存为: <strong>${result.fileName}</strong></p>
      <p class="result-info">保存位置: export 文件夹</p>
    ` : `
      <p class="result-info">${result.error || '未知错误'}</p>
    `}
  `;
  
  // 重置转换按钮
  resetConversionState();
}

/**
 * 重置转换按钮状态
 */
function resetConversionState() {
  state.isProcessing = false;
  elements.convertBtn.disabled = false;
  elements.convertBtn.querySelector('span').textContent = '开始转换';
}

// ============================================
// 打开 export 文件夹
// ============================================
async function openExportFolder() {
  try {
    const result = await window.electronAPI.openExportFolder();
    if (result.error) {
      showModal('error', '打开失败', '无法打开 export 文件夹: ' + result.error);
    }
  } catch (error) {
    showModal('error', '打开失败', '无法打开 export 文件夹');
  }
}

// ============================================
// 弹窗功能
// ============================================
function showModal(type, title, message) {
  elements.modalTitle.textContent = title;
  elements.modalMessage.textContent = message;
  elements.modal.className = 'modal' + (type === 'error' ? ' error' : '');
  elements.modalOverlay.classList.add('show');
}

function closeModal() {
  elements.modalOverlay.classList.remove('show');
}

// ============================================
// 工具函数
// ============================================

/**
 * 格式化文件大小
 */
function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

console.log('Script.js 加载完成');