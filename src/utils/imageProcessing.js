function readNumberEnv(name, fallback, options = {}) {
  const rawValue = import.meta.env?.[name]
  const parsedValue = Number(rawValue)

  if (!Number.isFinite(parsedValue)) {
    return fallback
  }

  const min = Number.isFinite(options.min) ? options.min : -Infinity
  const max = Number.isFinite(options.max) ? options.max : Infinity
  const clampedValue = Math.min(max, Math.max(min, parsedValue))

  return options.integer ? Math.round(clampedValue) : clampedValue
}

const DEFAULT_IMAGE_OPTIONS = {
  maxWidth: readNumberEnv('VITE_CMS_IMAGE_MAX_WIDTH', 1000, {
    integer: true,
    min: 1,
  }),
  maxHeight: readNumberEnv('VITE_CMS_IMAGE_MAX_HEIGHT', 1000, {
    integer: true,
    min: 1,
  }),
  maxBytes: readNumberEnv('VITE_CMS_IMAGE_MAX_BYTES', 140 * 1024, {
    integer: true,
    min: 1024,
  }),
  preferredType: 'image/webp',
  quality: readNumberEnv('VITE_CMS_IMAGE_QUALITY', 0.78, {
    min: 0.05,
    max: 1,
  }),
  minQuality: readNumberEnv('VITE_CMS_IMAGE_MIN_QUALITY', 0.45, {
    min: 0.05,
    max: 1,
  }),
  qualityStep: readNumberEnv('VITE_CMS_IMAGE_QUALITY_STEP', 0.08, {
    min: 0.01,
    max: 0.5,
  }),
  scaleStep: readNumberEnv('VITE_CMS_IMAGE_SCALE_STEP', 0.85, {
    min: 0.1,
    max: 0.99,
  }),
  maxAttempts: readNumberEnv('VITE_CMS_IMAGE_MAX_ATTEMPTS', 6, {
    integer: true,
    min: 1,
  }),
}

export const TEMP_DB_INLINE_IMAGE_OPTIONS = Object.freeze({
  ...DEFAULT_IMAGE_OPTIONS,
  maxWidth: readNumberEnv('VITE_CMS_INLINE_IMAGE_MAX_WIDTH', 1000, {
    integer: true,
    min: 1,
  }),
  maxHeight: readNumberEnv('VITE_CMS_INLINE_IMAGE_MAX_HEIGHT', 1000, {
    integer: true,
    min: 1,
  }),
  maxBytes: readNumberEnv('VITE_CMS_INLINE_IMAGE_MAX_BYTES', 140 * 1024, {
    integer: true,
    min: 1024,
  }),
})

export const TEMP_DB_THUMBNAIL_IMAGE_OPTIONS = Object.freeze({
  ...DEFAULT_IMAGE_OPTIONS,
  maxWidth: readNumberEnv('VITE_CMS_THUMBNAIL_IMAGE_MAX_WIDTH', 1000, {
    integer: true,
    min: 1,
  }),
  maxHeight: readNumberEnv('VITE_CMS_THUMBNAIL_IMAGE_MAX_HEIGHT', 700, {
    integer: true,
    min: 1,
  }),
  maxBytes: readNumberEnv('VITE_CMS_THUMBNAIL_IMAGE_MAX_BYTES', 120 * 1024, {
    integer: true,
    min: 1024,
  }),
})

const DATA_IMAGE_SOURCE_PATTERN =
  /^data:image\/(?:avif|gif|jpeg|jpg|png|webp);base64,/i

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

  if (!blob || blob.size > options.maxBytes) {
    throw new Error('Optimized image is still larger than the configured limit')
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
    blob: optimizedBlob,
    dataUrl,
    mimeType: optimizedBlob.type,
    byteSize: optimizedBlob.size,
  }
}

export async function normalizeEmbeddedImages(
  html,
  rawOptions = {},
  replaceOptimizedImage
) {
  if (typeof html !== 'string' || !html.includes('<img')) {
    return html
  }

  const options = mergeOptions(rawOptions)
  const shouldReplaceWithUrl = typeof replaceOptimizedImage === 'function'
  const parser = new DOMParser()
  const doc = parser.parseFromString(html, 'text/html')
  const images = Array.from(doc.querySelectorAll('img[src]'))

  for (const image of images) {
    const src = image.getAttribute('src')?.trim()

    if (!src) {
      continue
    }

    const isBlobImage = src.startsWith('blob:')
    const isInlineImage = DATA_IMAGE_SOURCE_PATTERN.test(src)
    const isLargeInlineImage =
      isInlineImage && estimateDataUrlBytes(src) > options.maxBytes

    if (
      !isBlobImage &&
      !isLargeInlineImage &&
      !(shouldReplaceWithUrl && isInlineImage)
    ) {
      continue
    }

    const optimized = await optimizeImageSource(src, options)
    const nextSource = shouldReplaceWithUrl
      ? await replaceOptimizedImage(optimized)
      : optimized.dataUrl

    image.setAttribute('src', nextSource)
    image.setAttribute('loading', 'lazy')
    image.removeAttribute('srcset')
  }

  return doc.body.innerHTML
}
