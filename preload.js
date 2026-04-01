/**
 * Preload Script - 预加载脚本
 * 在渲染进程中安全地暴露 IPC 方法
 */

const { contextBridge, ipcRenderer } = require('electron');

// 向渲染进程暴露安全的 API
contextBridge.exposeInMainWorld('electronAPI', {
  // 选择图片文件
  selectImage: () => ipcRenderer.invoke('select-image'),
  
  // 获取 export 目录路径
  getExportPath: () => ipcRenderer.invoke('get-export-path'),
  
  // 保存文件
  saveFile: (data) => ipcRenderer.invoke('save-file', data),
  
  // 打开 export 文件夹
  openExportFolder: () => ipcRenderer.invoke('open-export-folder')
});

console.log('Preload script loaded - electronAPI exposed');