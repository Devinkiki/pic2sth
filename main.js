/**
 * Pic2Sth - Electron 主进程
 * 处理窗口管理、IPC通信、文件操作
 */

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const log = require('electron-log');

// ============================================
// 初始化日志配置
// ============================================
log.transports.file.level = 'info';
log.transports.file.maxSize = 5 * 1024 * 1024; // 5MB
log.transports.console.level = 'debug';

// 全局异常捕获
process.on('uncaughtException', (error) => {
  log.error('未捕获的异常:', error);
  app.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  log.error('未处理的Promise拒绝:', reason);
});

log.info('应用启动中...');

// ============================================
// 窗口管理
// ============================================
let mainWindow = null;

function createWindow() {
  log.info('创建主窗口...');
  
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'Pic2Sth - 图像识别转换工具',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    show: false,
    backgroundColor: '#F8FAFC'
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  // 窗口准备就绪后显示
  mainWindow.once('ready-to-show', () => {
    log.info('窗口准备就绪，显示窗口');
    mainWindow.show();
  });

  // 窗口关闭时清理
  mainWindow.on('closed', () => {
    log.info('主窗口关闭');
    mainWindow = null;
  });

  // 开发环境打开开发者工具
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }
}

// ============================================
// 应用生命周期
// ============================================
app.whenReady().then(() => {
  log.info('应用准备就绪');
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  log.info('所有窗口已关闭');
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// ============================================
// IPC 处理器 - 文件操作
// ============================================

// 选择图片文件
ipcMain.handle('select-image', async () => {
  log.info('打开文件选择对话框...');
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择图片文件',
      filters: [
        { name: '图片文件', extensions: ['jpg', 'jpeg', 'png', 'bmp', 'gif', 'webp'] }
      ],
      properties: ['openFile']
    });

    if (result.canceled || result.filePaths.length === 0) {
      log.info('用户取消文件选择');
      return { canceled: true };
    }

    const filePath = result.filePaths[0];
    log.info('已选择文件:', filePath);

    // 读取文件并转换为 Base64
    const fileBuffer = fs.readFileSync(filePath);
    const base64 = fileBuffer.toString('base64');
    const ext = path.extname(filePath).toLowerCase().slice(1);
    const mimeType = getMimeType(ext);

    return {
      canceled: false,
      data: `data:${mimeType};base64,${base64}`,
      name: path.basename(filePath),
      path: filePath,
      size: fileBuffer.length
    };
  } catch (error) {
    log.error('文件选择失败:', error);
    return { error: error.message };
  }
});

// 获取 export 目录路径
ipcMain.handle('get-export-path', async () => {
  const appBasePath = getAppBasePath();
  const exportPath = path.join(appBasePath, 'export');
  log.info('Export 路径:', exportPath);
  return exportPath;
});

// 保存文件到 export 目录
// 获取应用根目录（兼容打包后的应用）
function getAppBasePath() {
  // 打包后的应用：resources/app.asar 的父目录的父目录
  if (app.isPackaged) {
    return path.dirname(path.dirname(path.dirname(process.resourcesPath)));
  }
  // 开发模式
  return app.getAppPath();
}

ipcMain.handle('save-file', async (event, { filename, content, type }) => {
  log.info('保存文件:', filename, '类型:', type);
  
  try {
    const appBasePath = getAppBasePath();
    const exportPath = path.join(appBasePath, 'export');
    
    log.info('应用基础路径:', appBasePath);
    log.info('导出路径:', exportPath);
    
    // 确保 export 目录存在
    if (!fs.existsSync(exportPath)) {
      log.info('创建 export 目录');
      fs.mkdirSync(exportPath, { recursive: true });
    }

    // 生成带时间戳的文件名
    const timestamp = Date.now();
    const nameWithoutExt = path.basename(filename, path.extname(filename));
    const ext = type === 'pdf' ? 'pdf' : type === 'table' ? 'csv' : 'txt';
    const newFilename = `${nameWithoutExt}_${type}_${timestamp}.${ext}`;
    const filePath = path.join(exportPath, newFilename);

    // 根据类型保存文件
    if (type === 'pdf') {
      // PDF 是 base64 编码的
      const pdfBuffer = Buffer.from(content.replace(/^data:application\/pdf;base64,/, ''), 'base64');
      fs.writeFileSync(filePath, pdfBuffer);
    } else {
      // 文本和表格是普通字符串
      fs.writeFileSync(filePath, content, 'utf8');
    }

    log.info('文件保存成功:', filePath);
    return { success: true, path: filePath, name: newFilename };
  } catch (error) {
    log.error('文件保存失败:', error);
    return { error: error.message };
  }
});

// 打开 export 文件夹
ipcMain.handle('open-export-folder', async () => {
  log.info('打开 export 文件夹...');
  try {
    const appBasePath = getAppBasePath();
    const exportPath = path.join(appBasePath, 'export');
    
    // 确保目录存在
    if (!fs.existsSync(exportPath)) {
      fs.mkdirSync(exportPath, { recursive: true });
    }

    shell.openPath(exportPath);
    return { success: true };
  } catch (error) {
    log.error('打开文件夹失败:', error);
    return { error: error.message };
  }
});

// ============================================
// 辅助函数
// ============================================

function getMimeType(ext) {
  const mimeTypes = {
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'gif': 'image/gif',
    'bmp': 'image/bmp',
    'webp': 'image/webp'
  };
  return mimeTypes[ext] || 'image/jpeg';
}

log.info('主进程初始化完成');