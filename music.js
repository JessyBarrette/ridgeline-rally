// An original four-bar loop in E minor, sequenced live. Layers join as the
// race heats up, so quiet stretches stay sparse.
const beat = 60 / 128 / 4
const bass = [40, 40, 43, 38]
const arp = [0, 7, 12, 15, 12, 7, 19, 12]
const lead = [76, null, 74, 71, null, 74, 67, null, 71, null, 69, 67, null, 64, 67, null]
const hz = note => 440 * 2 ** ((note - 69) / 12)

export function createMusic(ctx, out, noise) {
  let step = 0, next = 0, energy = 0
  function tone(type, note, at, length, level, cutoff) {
    const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), env = ctx.createGain()
    osc.type = type
    osc.frequency.value = hz(note)
    filter.frequency.setValueAtTime(cutoff, at)
    filter.frequency.exponentialRampToValueAtTime(cutoff * 0.35, at + length)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(level, at + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(filter).connect(env).connect(out)
    osc.start(at)
    osc.stop(at + length)
  }
  function hit(type, cutoff, at, length, level) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = ctx.createGain()
    src.buffer = noise
    filter.type = type
    filter.frequency.value = cutoff
    env.gain.setValueAtTime(level, at)
    env.gain.exponentialRampToValueAtTime(0.0001, at + length)
    src.connect(filter).connect(env).connect(out)
    src.start(at, Math.random() * 2, length)
  }
  function kick(at) {
    const osc = ctx.createOscillator(), env = ctx.createGain()
    osc.frequency.setValueAtTime(150, at)
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.11)
    env.gain.setValueAtTime(0.75, at)
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.24)
    osc.connect(env).connect(out)
    osc.start(at)
    osc.stop(at + 0.25)
  }
  function play(i, at) {
    const bar = (i >> 4) % 4, n = i % 16, root = bass[bar]
    if (n % 8 === 0 || n % 8 === 3 || energy > 0.3 && n % 2 === 0) tone('sawtooth', root, at, beat * 1.8, 0.26, 260 + 700 * energy)
    if (energy > 0.18 && n % 4 === 0) kick(at)
    if (energy > 0.35 && n % 8 === 4) hit('bandpass', 1900, at, 0.16, 0.34)
    if (energy > 0.45 && n % 2) hit('highpass', 7500, at, 0.045, 0.1)
    if (energy > 0.5) tone('square', root + 12 + arp[n % 8], at, beat * 1.5, 0.055, 900 + 1800 * energy)
    if (energy > 0.72 && lead[n]) tone('triangle', lead[n] + (bar === 3 ? -2 : 0), at, beat * 3, 0.16, 3200)
  }
  return {
    // Schedule a little ahead of the clock so slow frames never drop a beat.
    update(target) {
      const now = ctx.currentTime
      energy += (target - energy) * 0.012
      if (next < now) next = now + 0.03
      while (next < now + 0.2) {
        play(step++, next)
        next += beat
      }
    },
  }
}
