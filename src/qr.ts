import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

const MAX_CODES = 20

let readerModule: Promise<typeof import('zxing-wasm/reader')> | null = null

/** The wasm reader is ~1MB, so it only loads the first time an image is scanned. */
function loadReader() {
  readerModule ??= import('zxing-wasm/reader').then((mod) => {
    // Serve the wasm from our own bundle instead of the default CDN.
    mod.prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) =>
          path.endsWith('.wasm') ? wasmUrl : prefix + path,
      },
    })
    return mod
  })
  return readerModule
}

/** Decodes every QR code found in an image file. Returns [] when there is none. */
export async function scanQrCodes(file: File): Promise<string[]> {
  try {
    const { readBarcodes } = await loadReader()
    const results = await readBarcodes(file, {
      formats: ['QRCode', 'MicroQRCode', 'RMQRCode'],
      tryHarder: true,
      maxNumberOfSymbols: MAX_CODES,
    })
    return results.filter((r) => r.isValid && r.text).map((r) => r.text)
  } catch {
    return []
  }
}
