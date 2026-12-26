export function classifyAdapter(label: string, fallback?: boolean) {
  if (/swiftshader|llvmpipe|lavapipe|software|basic render|\bwarp\b|softpipe/i.test(label)) {
    return 'Software'
  }
  // A fallback adapter can also be a low-performance hardware device.
  if (fallback) return 'Fallback · unverified'
  if (/nvidia|geforce|radeon|\bamd\b|intel|apple|adreno|mali|qualcomm/i.test(label)) {
    return 'Hardware'
  }
  return 'Unknown'
}

export function cleanLabel(label: string) {
  return label.replace(/\s*\(0x[\da-f]+\)/gi, '').replace(/\s+/g, ' ').trim() || 'Undisclosed'
}
