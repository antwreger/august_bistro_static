const DEFAULT_IMAGE_OPTIONS = {
  maxWidth: 1600,
  maxHeight: 1600,
  maxBytes: 220 * 1024,
  preferredType: 'image/webp',
  quality: 0.82,
  minQuality: 0.5,
  qualityStep: 0.08,
  scaleStep: 0.85,
  maxAttempts: 6,
}

export const TEMP_DB_INLINE_IMAGE_OPTIONS = Object.freeze({
  ...DEFAULT_IMAGE_OPTIONS,
  maxWidth: 1600,
  maxHeight: 1600,
  maxBytes: 220 * 1024,
})

export const TEMP_DB_THUMBNAIL_IMAGE_OPTIONS = Object.freeze({
  ...DEFAULT_IMAGE_OPTIONS,
  maxWidth: 1280,
  maxHeight: 1280,
  maxBytes: 180 * 1024,
})

function mergeOptions(options = {}) {
  return { ...DEFAULT_IMAGE_OPTIONS, ...options }
}

function getFallbackType(sourceType) {
  if (sourceType === 'image/png') {
    return 'image/png'
  }

  return 'image/jpeg'
}

function fitWithin(width, height, maxWidth, maxHeight) {
  const scale = Math.min(1, maxWidth / width, maxHeight / height)

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function readBlobAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Failed to read image blob'))

    reader.readAsDataURL(blob)
  })
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to export image as ${type}`))
          return
        }

        resolve(blob)
      },
      type,
      quality
    )
  })
}

function loadImageFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob)
    const image = new Image()

    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(image)
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Failed to decode image'))
    }

    image.src = objectUrl
  })
}

async function sourceToBlob(source) {
  if (source instanceof Blob) {
    return source
  }

  if (typeof source === 'string') {
    const response = await fetch(source)

    if (!response.ok) {
      throw new Error(`Failed to read image source (${response.status})`)
    }

    return response.blob()
  }

  throw new Error('Unsupported image source')
}

async function renderOptimizedBlob(image, sourceType, options) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Canvas 2D context is unavailable')
  }

  let { width, height } = fitWithin(
    image.naturalWidth,
    image.naturalHeight,
    options.maxWidth,
    options.maxHeight
  )
  let quality = options.quality
  let blob = null
  const fallbackType = getFallbackType(sourceType)

  for (let attempt = 0; attempt <= options.maxAttempts; attempt += 1) {
    canvas.width = width
    canvas.height = height
    context.clearRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)

    try {
      blob = await canvasToBlob(canvas, options.preferredType, quality)
    } catch {
      blob = await canvasToBlob(canvas, fallbackType, quality)
    }

    if (blob.size <= options.maxBytes) {
      break
    }

    if (quality > options.minQuality) {
      quality = Math.max(options.minQuality, quality - options.qualityStep)
      continue
    }

    const nextWidth = Math.max(1, Math.round(width * options.scaleStep))
    const nextHeight = Math.max(1, Math.round(height * options.scaleStep))

    if (nextWidth === width && nextHeight === height) {
      break
    }

    width = nextWidth
    height = nextHeight
  }

  return blob
}

export function estimateDataUrlBytes(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    return 0
  }

  const commaIndex = dataUrl.indexOf(',')

  if (commaIndex === -1) {
    return 0
  }

  const base64 = dataUrl.slice(commaIndex + 1)
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0

  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding)
}

export async function optimizeImageSource(source, rawOptions = {}) {
  const options = mergeOptions(rawOptions)
  const sourceBlob = await sourceToBlob(source)

  if (!sourceBlob.type.startsWith('image/')) {
    throw new Error('Only image uploads are supported')
  }

  const image = await loadImageFromBlob(sourceBlob)
  const optimizedBlob = await renderOptimizedBlob(
    image,
    sourceBlob.type,
    options
  )
  const dataUrl = await readBlobAsDataUrl(optimizedBlob)

  return {
    dataUrl,
    mimeType: optimizedBlob.type,
    byteSize: optimizedBlob.size,
  }
}

export async function normalizeEmbeddedImages(html, rawOptions = {}) {
  if (typeof html !== 'string' || !html.includes('<img')) {
    return html
  }

  const options = mergeOptions(rawOptions)
  const parser = new DOMParser()
  const doc = parser.parseFromString(html, 'text/html')
  const images = Array.from(doc.querySelectorAll('img[src]'))

  for (const image of images) {
    const src = image.getAttribute('src')?.trim()

    if (!src) {
      continue
    }

    const isBlobImage = src.startsWith('blob:')
    const isLargeInlineImage =
      src.startsWith('data:image/') &&
      estimateDataUrlBytes(src) > options.maxBytes

    if (!isBlobImage && !isLargeInlineImage) {
      continue
    }

    const optimized = await optimizeImageSource(src, options)

    image.setAttribute('src', optimized.dataUrl)
    image.setAttribute('loading', 'lazy')
    image.removeAttribute('srcset')
  }

  return doc.body.innerHTML
}
