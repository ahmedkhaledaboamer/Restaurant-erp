/**
 * Short WebAudio chimes for new tickets and table calls. Browsers only allow audio
 * after a user gesture, so a failed or suspended context is silently ignored.
 */
let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume().catch(() => undefined)
    return context
  } catch {
    return null
  }
}

/** Unlock audio on the first tap (call from a click handler). */
export function unlockChime() {
  audio()
}

export function chime(kind: 'ticket' | 'call' | 'ready' = 'ticket', volume = 0.25) {
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const notes = kind === 'ticket' ? [880, 1175] : kind === 'call' ? [660, 880, 660] : [1046, 1318]
  notes.forEach((frequency, i) => {
    const start = ctx.currentTime + i * 0.16
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15)
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.16)
  })
}
