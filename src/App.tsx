import { useState, useRef, useCallback } from 'react'
import ReactCrop, { type Crop, type PixelCrop } from 'react-image-crop'
import 'react-image-crop/dist/ReactCrop.css'
import { scanQrCodes } from './qr'
import './App.css'

type QrCode = { id: string; value: string }

type Format = 'image/png' | 'image/jpeg' | 'image/webp'

const FORMAT_LABELS: Record<Format, string> = {
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
  'image/webp': 'WebP',
}

const FORMAT_EXT: Record<Format, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

const CROP_PRESETS: { label: string; aspect?: number }[] = [
  { label: 'Free' },
  { label: '1:1', aspect: 1 },
  { label: '16:9', aspect: 16 / 9 },
  { label: '9:16', aspect: 9 / 16 },
  { label: '4:3', aspect: 4 / 3 },
  { label: '3:2', aspect: 3 / 2 },
  { label: '5:4', aspect: 5 / 4 },
]

function App() {
  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')
  const [crop, setCrop] = useState<Crop>()
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>()
  const [format, setFormat] = useState<Format>('image/png')
  const [quality, setQuality] = useState(80)
  const [aspect, setAspect] = useState<number | undefined>(undefined)
  const [qrCodes, setQrCodes] = useState<QrCode[]>([])
  const [scanning, setScanning] = useState(false)
  const [scanNotice, setScanNotice] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const imgRef = useRef<HTMLImageElement>(null)

  const loadImage = useCallback((file: File) => {
    setFileName(file.name.replace(/\.[^.]+$/, ''))
    const reader = new FileReader()
    reader.onload = () => {
      setImageSrc(reader.result as string)
      setCrop(undefined)
      setCompletedCrop(undefined)
      setAspect(undefined)
    }
    reader.readAsDataURL(file)
  }, [])

  const scanFiles = useCallback(async (files: File[]) => {
    setScanning(true)
    setScanNotice('')
    try {
      const results = await Promise.all(files.map(scanQrCodes))
      const values = results.flat()
      setQrCodes((prev) => {
        const seen = new Set(prev.map((c) => c.value))
        const added: QrCode[] = []
        for (const value of values) {
          if (seen.has(value)) continue
          seen.add(value)
          added.push({ id: crypto.randomUUID(), value })
        }
        return added.length ? [...prev, ...added] : prev
      })
      setScanNotice(values.length ? '' : 'No QR code found.')
    } finally {
      setScanning(false)
    }
  }, [])

  const handleFiles = useCallback(
    (fileList: FileList | null) => {
      const files = Array.from(fileList ?? []).filter((f) => f.type.startsWith('image/'))
      if (!files.length) return
      loadImage(files[0])
      void scanFiles(files)
    },
    [loadImage, scanFiles],
  )

  const handleCopy = useCallback((code: QrCode) => {
    navigator.clipboard.writeText(code.value).then(
      () => {
        setCopiedId(code.id)
        setTimeout(() => setCopiedId((id) => (id === code.id ? null : id)), 1500)
      },
      () => setScanNotice('Could not copy to the clipboard.'),
    )
  }, [])

  const handleDownload = useCallback(() => {
    const img = imgRef.current
    if (!img) return

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!

    if (completedCrop && completedCrop.width > 0 && completedCrop.height > 0) {
      const scaleX = img.naturalWidth / img.width
      const scaleY = img.naturalHeight / img.height
      canvas.width = completedCrop.width * scaleX
      canvas.height = completedCrop.height * scaleY
      ctx.drawImage(
        img,
        completedCrop.x * scaleX,
        completedCrop.y * scaleY,
        completedCrop.width * scaleX,
        completedCrop.height * scaleY,
        0,
        0,
        canvas.width,
        canvas.height,
      )
    } else {
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      ctx.drawImage(img, 0, 0)
    }

    const qualityArg = format === 'image/png' ? undefined : quality / 100
    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${fileName || 'image'}.${FORMAT_EXT[format]}`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      },
      format,
      qualityArg,
    )
  }, [completedCrop, format, quality, fileName])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      handleFiles(e.dataTransfer.files)
    },
    [handleFiles],
  )

  const handlePreset = useCallback((preset: typeof CROP_PRESETS[number]) => {
    setAspect(preset.aspect)
    if (preset.aspect) {
      const img = imgRef.current
      if (img) {
        const cropWidth = Math.min(img.width * 0.8, img.height * 0.8 * preset.aspect)
        const cropHeight = cropWidth / preset.aspect
        const newCrop: Crop = {
          unit: 'px',
          x: (img.width - cropWidth) / 2,
          y: (img.height - cropHeight) / 2,
          width: cropWidth,
          height: cropHeight,
        }
        setCrop(newCrop)
        setCompletedCrop(newCrop as PixelCrop)
      }
    } else {
      setCrop(undefined)
      setCompletedCrop(undefined)
    }
  }, [])

  const handleReset = useCallback(() => {
    setImageSrc(null)
    setCrop(undefined)
    setCompletedCrop(undefined)
    setFileName('')
    setAspect(undefined)
    setScanNotice('')
  }, [])

  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <header>
        <h1>Image Tools</h1>
        <p className="subtitle">Crop, compress, convert, and read QR codes</p>
      </header>

      {!imageSrc ? (
        <label className="dropzone">
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => handleFiles(e.target.files)}
            hidden
          />
          <div className="dropzone-content">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="m21 15-5-5L5 21" />
            </svg>
            <span className="dropzone-text">Drop an image here or click to upload</span>
            <span className="dropzone-hint">QR codes are decoded automatically</span>
          </div>
        </label>
      ) : (
        <div className="workspace">
          <div className="canvas-area">
            <ReactCrop
              crop={crop}
              onChange={(c) => setCrop(c)}
              onComplete={(c) => setCompletedCrop(c)}
              aspect={aspect}
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Upload"
                className="source-image"
              />
            </ReactCrop>
          </div>

          <aside className="controls">
            <div className="control-group">
              <h2>Crop</h2>
              <div className="preset-options">
                {CROP_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    className={`preset-btn ${aspect === p.aspect ? 'active' : ''}`}
                    onClick={() => handlePreset(p)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {completedCrop && completedCrop.width > 0 ? (
                <p className="crop-dims">
                  {Math.round(completedCrop.width * (imgRef.current ? imgRef.current.naturalWidth / imgRef.current.width : 1))}
                  {' x '}
                  {Math.round(completedCrop.height * (imgRef.current ? imgRef.current.naturalHeight / imgRef.current.height : 1))}
                  px
                </p>
              ) : (
                <p className="crop-hint">Drag on the image to crop</p>
              )}
            </div>

            <div className="control-group">
              <h2>Format</h2>
              <div className="format-options">
                {(Object.keys(FORMAT_LABELS) as Format[]).map((f) => (
                  <button
                    key={f}
                    className={`format-btn ${format === f ? 'active' : ''}`}
                    onClick={() => setFormat(f)}
                  >
                    {FORMAT_LABELS[f]}
                  </button>
                ))}
              </div>
            </div>

            {format !== 'image/png' && (
              <div className="control-group">
                <h2>
                  Quality <span className="quality-value">{quality}%</span>
                </h2>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="quality-slider"
                />
                <div className="quality-labels">
                  <span>Smaller file</span>
                  <span>Higher quality</span>
                </div>
              </div>
            )}

            <div className="actions">
              <button className="btn-download" onClick={handleDownload}>
                Download
              </button>
              <button className="btn-reset" onClick={handleReset}>
                New image
              </button>
            </div>
          </aside>
        </div>
      )}

      {(scanning || scanNotice || qrCodes.length > 0) && (
        <section className="qr-panel">
          <div className="qr-header">
            <h2>QR codes {qrCodes.length > 0 && <span className="qr-count">{qrCodes.length}</span>}</h2>
            {qrCodes.length > 0 && (
              <button className="qr-clear" onClick={() => setQrCodes([])}>
                Clear all
              </button>
            )}
          </div>

          {scanning && <p className="qr-status">Scanning…</p>}
          {!scanning && scanNotice && <p className="qr-status">{scanNotice}</p>}

          <ul className="qr-list">
            {qrCodes.map((code) => (
              <li key={code.id} className="qr-item">
                {/^https?:\/\//i.test(code.value) ? (
                  <a className="qr-value" href={code.value} target="_blank" rel="noreferrer noopener">
                    {code.value}
                  </a>
                ) : (
                  <span className="qr-value">{code.value}</span>
                )}
                <div className="qr-item-actions">
                  <button className="qr-btn" onClick={() => handleCopy(code)}>
                    {copiedId === code.id ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    className="qr-btn qr-btn-danger"
                    onClick={() => setQrCodes((prev) => prev.filter((c) => c.id !== code.id))}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

export default App
