/**
 * Pic2Sth - 图像增强模块
 * 
 * 功能：对模糊/低质量图片进行预处理，提升 OCR 识别精度
 * 技术方案：
 *   1. 模糊检测 - Laplacian 方差法评估图像清晰度
 *   2. 增强管线 - 降噪 → 锐化 → 对比度增强 → 自适应阈值
 * 
 * 设计原则：
 *   - 零外部依赖，纯 Canvas 2D 操作
 *   - 仅在检测到模糊时才启用增强，避免过度处理
 *   - 轻量化，适配普通笔记本性能
 */

// ============================================
// 模糊检测 - Laplacian 方差法
// ============================================

/**
 * 计算图像 Laplacian 方差，评估清晰度
 * @param {ImageData} imageData - 图像像素数据
 * @param {number} width - 图像宽度
 * @param {number} height - 图像高度
 * @returns {number} Laplacian 方差值，值越高越清晰
 */
function computeLaplacianVariance(imageData, width, height) {
  const data = imageData.data;
  let sum = 0;
  let sumSq = 0;
  let count = 0;

  // Laplacian 核: [0,1,0; 1,-4,1; 0,1,0]
  // 遍历内部像素（跳过边缘）
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      // 转灰度
      const center = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const top = 0.299 * data[((y - 1) * width + x) * 4] + 0.587 * data[((y - 1) * width + x) * 4 + 1] + 0.114 * data[((y - 1) * width + x) * 4 + 2];
      const bottom = 0.299 * data[((y + 1) * width + x) * 4] + 0.587 * data[((y + 1) * width + x) * 4 + 1] + 0.114 * data[((y + 1) * width + x) * 4 + 2];
      const left = 0.299 * data[(y * width + (x - 1)) * 4] + 0.587 * data[(y * width + (x - 1)) * 4 + 1] + 0.114 * data[(y * width + (x - 1)) * 4 + 2];
      const right = 0.299 * data[(y * width + (x + 1)) * 4] + 0.587 * data[(y * width + (x + 1)) * 4 + 1] + 0.114 * data[(y * width + (x + 1)) * 4 + 2];

      const laplacian = top + bottom + left + right - 4 * center;
      sum += laplacian;
      sumSq += laplacian * laplacian;
      count++;
    }
  }

  const mean = sum / count;
  return (sumSq / count) - (mean * mean);
}

/**
 * 判断图像是否模糊
 * @param {number} variance - Laplacian 方差
 * @param {number} threshold - 阈值，默认 100
 * @returns {boolean} true 表示模糊
 */
function isBlurry(variance, threshold = 100) {
  return variance < threshold;
}

// ============================================
// 图像增强管线
// ============================================

/**
 * 3x3 卷积核操作
 * @param {Uint8ClampedArray} src - 源像素
 * @param {Uint8ClampedArray} dst - 目标像素
 * @param {number} width - 图像宽度
 * @param {number} height - 图像高度
 * @param {number[]} kernel - 3x3 卷积核（9 个元素）
 */
function convolve3x3(src, dst, width, height, kernel) {
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let r = 0, g = 0, b = 0;
      let k = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const idx = ((y + ky) * width + (x + kx)) * 4;
          const w = kernel[k++];
          r += src[idx] * w;
          g += src[idx + 1] * w;
          b += src[idx + 2] * w;
        }
      }
      const idx = (y * width + x) * 4;
      dst[idx] = clamp(r);
      dst[idx + 1] = clamp(g);
      dst[idx + 2] = clamp(b);
      dst[idx + 3] = src[idx + 3]; // alpha 不变
    }
  }
  // 复制边缘像素，避免黑边
  for (let x = 0; x < width; x++) {
    for (let c = 0; c < 4; c++) {
      dst[x * 4 + c] = src[x * 4 + c]; // 顶行
      dst[((height - 1) * width + x) * 4 + c] = src[((height - 1) * width + x) * 4 + c]; // 底行
    }
  }
  for (let y = 0; y < height; y++) {
    for (let c = 0; c < 4; c++) {
      dst[(y * width) * 4 + c] = src[(y * width) * 4 + c]; // 左列
      dst[(y * width + width - 1) * 4 + c] = src[(y * width + width - 1) * 4 + c]; // 右列
    }
  }
}

/**
 * 像素值钳制
 */
function clamp(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * 轻量降噪 - 3x3 均值滤波
 */
function denoise(src, dst, width, height) {
  const avgKernel = [
    1 / 9, 1 / 9, 1 / 9,
    1 / 9, 1 / 9, 1 / 9,
    1 / 9, 1 / 9, 1 / 9
  ];
  convolve3x3(src, dst, width, height, avgKernel);
}

/**
 * 锐化 - Unsharp Mask 简化版
 * 使用增强型锐化核提升边缘清晰度
 */
function sharpen(src, dst, width, height) {
  // 锐化核：中心增强，周围抑制
  const sharpKernel = [
    0,   -0.5,  0,
    -0.5,  3,  -0.5,
    0,   -0.5,  0
  ];
  convolve3x3(src, dst, width, height, sharpKernel);
}

/**
 * 对比度增强 - 线性拉伸
 * @param {Uint8ClampedArray} data - 像素数据
 * @param {number} factor - 对比度系数（>1 增强，<1 减弱）
 * @param {number} brightness - 亮度偏移（-50~50）
 */
function enhanceContrast(data, factor = 1.3, brightness = 10) {
  for (let i = 0; i < data.length; i += 4) {
    data[i]     = clamp(factor * (data[i] - 128) + 128 + brightness);
    data[i + 1] = clamp(factor * (data[i + 1] - 128) + 128 + brightness);
    data[i + 2] = clamp(factor * (data[i + 2] - 128) + 128 + brightness);
  }
}

/**
 * 自适应阈值二值化 - 适用于文字为主的图片
 * 使用积分图优化，O(n) 复杂度，对光照不均的图片效果更好
 * @param {Uint8ClampedArray} data - 像素数据
 * @param {number} width - 图像宽度
 * @param {number} height - 图像高度
 */
function adaptiveThreshold(data, width, height) {
  // 先转灰度
  const gray = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    gray[j] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }

  // 构建积分图（Summed Area Table），实现 O(1) 区域求和
  const integral = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      rowSum += gray[y * width + x];
      integral[(y + 1) * (width + 1) + (x + 1)] = integral[y * (width + 1) + (x + 1)] + rowSum;
    }
  }

  const windowSize = 15;
  const half = Math.floor(windowSize / 2);
  const thresholdOffset = -10;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const y1 = Math.max(0, y - half);
      const x1 = Math.max(0, x - half);
      const y2 = Math.min(height, y + half + 1);
      const x2 = Math.min(width, x + half + 1);

      // 积分图 O(1) 查询区域和
      const area = (y2 - y1) * (x2 - x1);
      const sum = integral[y2 * (width + 1) + x2]
                - integral[y1 * (width + 1) + x2]
                - integral[y2 * (width + 1) + x1]
                + integral[y1 * (width + 1) + x1];

      const mean = sum / area + thresholdOffset;
      const idx = (y * width + x) * 4;
      const val = gray[y * width + x] > mean ? 255 : 0;
      data[idx] = data[idx + 1] = data[idx + 2] = val;
    }
  }
}

// ============================================
// 主入口函数
// ============================================

/**
 * 图像增强处理主函数
 * @param {string} dataUrl - 原始图片 Data URL
 * @param {Object} options - 配置选项
 * @param {boolean} options.forceEnhance - 强制增强（跳过模糊检测）
 * @param {boolean} options.enableBinarize - 是否启用二值化（默认 false，适合文字类图片）
 * @returns {Promise<string>} 处理后的 Data URL（若无需增强则返回原始 dataUrl）
 */
async function enhanceImage(dataUrl, options = {}) {
  const { forceEnhance = false, enableBinarize = false } = options;

  // 加载图片到 Canvas
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const img = await loadImage(dataUrl);

  // 限制处理尺寸，保持性能
  const maxSize = 2000;
  let { width, height } = img;
  if (width > maxSize || height > maxSize) {
    const scale = maxSize / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(img, 0, 0, width, height);

  // 模糊检测
  const imageData = ctx.getImageData(0, 0, width, height);
  const variance = computeLaplacianVariance(imageData, width, height);
  const blurry = isBlurry(variance);

  console.log(`图像增强检测: Laplacian方差=${variance.toFixed(1)}, 模糊=${blurry}`);

  // 不模糊且非强制模式 → 直接返回原图
  if (!blurry && !forceEnhance) {
    return dataUrl;
  }

  // 创建处理缓冲区
  const src = new Uint8ClampedArray(imageData.data);
  const dst = new Uint8ClampedArray(imageData.data.length);

  // Step 1: 轻量降噪
  denoise(src, dst, width, height);
  src.set(dst);

  // Step 2: 锐化增强
  sharpen(src, dst, width, height);
  src.set(dst);

  // Step 3: 对比度增强
  enhanceContrast(src, 1.3, 10);

  // Step 4: 可选二值化（文字类图片效果更好）
  if (enableBinarize) {
    adaptiveThreshold(src, width, height);
  }

  // 写回 Canvas
  const resultData = new ImageData(src, width, height);
  ctx.putImageData(resultData, 0, 0);

  // 导出为 PNG Data URL
  return canvas.toDataURL('image/png');
}

/**
 * 加载图片为 HTMLImageElement
 */
function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

// 导出供 script.js 使用
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { enhanceImage, computeLaplacianVariance, isBlurry };
}
