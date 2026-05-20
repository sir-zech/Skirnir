export class SpeedAverager {
  private samples: { time: number; bytes: number }[] = []
  private readonly windowSize: number

  constructor(windowSize = 10) {
    this.windowSize = windowSize
  }

  push(bytes: number, time = performance.now()): number {
    this.samples.push({ time, bytes })
    if (this.samples.length > this.windowSize) this.samples.shift()
    if (this.samples.length < 2) return 0
    const first = this.samples[0]
    const last = this.samples[this.samples.length - 1]
    const elapsed = (last.time - first.time) / 1000
    if (elapsed <= 0) return 0
    return (last.bytes - first.bytes) / elapsed
  }

  reset() {
    this.samples = []
  }
}

export function calculateETA(bytesRemaining: number, speedBps: number): number {
  if (speedBps <= 0 || !isFinite(speedBps)) return 0
  return bytesRemaining / speedBps
}

export function formatETA(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return '--'
  if (seconds < 1) return '< 1s'
  if (seconds < 60) return `${Math.ceil(seconds)}s`
  const m = Math.floor(seconds / 60)
  const s = Math.ceil(seconds % 60)
  if (m < 60) return s > 0 ? `${m}m ${s}s` : `${m}m`
  const h = Math.floor(m / 60)
  const rm = m % 60
  return `${h}h ${rm}m`
}
