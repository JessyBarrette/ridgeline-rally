// Synthesize a multi-cycle exhaust recording. Unequal pulse lengths and
// filtered turbulence keep the engine from sounding like a pitched buzzer.
function exhaust(ctx, bank) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, rate, rate)
  const samples = buffer.getChannelData(0)
  const firing = [1, 0.76, 0.89, 0.68, 1, 0.84, 0.72, 0.92]
  for (let i = 0; i < 100; i++) {
    const start = Math.floor((rate * (i + 0.08 * Math.random())) / 100)
    const power = firing[(i + bank * 3) % 8] * (0.83 + 0.17 * Math.random())
    let turbulence = 0
    for (let k = 0; k < rate * 0.042; k++) {
      const t = k / rate
      turbulence = turbulence * 0.82 + (Math.random() - 0.5) * 0.36
      const pulse =
        Math.sin(2 * Math.PI * (92 + bank * 34) * t + 1.2 * (1 - Math.exp(-t * 420))) +
        0.43 * Math.sin(2 * Math.PI * (236 + bank * 29) * t) +
        0.21 * Math.sin(2 * Math.PI * 510 * t)
      samples[(start + k) % rate] += power * Math.exp(-t * 153) * (pulse * 0.54 + turbulence)
    }
  }
  return buffer
}

export function createSound() {
  const ctx = new AudioContext()
  const master = ctx.createGain(),
    limiter = ctx.createDynamicsCompressor()
  master.gain.value = 0
  limiter.threshold.value = -14
  limiter.knee.value = 10
  limiter.ratio.value = 5
  limiter.attack.value = 0.004
  limiter.release.value = 0.18
  master.connect(limiter).connect(ctx.destination)
  const bus = ctx.createGain()
  bus.connect(master)
  const delay = ctx.createDelay(),
    echo = ctx.createGain()
  delay.delayTime.value = 0.087
  echo.gain.value = 0
  bus.connect(delay).connect(echo).connect(master)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  function layer(buffer, filterType, hz, pan = 0, q = 0.8) {
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter()
    const gain = ctx.createGain(),
      stereo = ctx.createStereoPanner()
    gain.gain.value = 0
    src.buffer = buffer
    src.loop = true
    filter.type = filterType
    filter.frequency.value = hz
    filter.Q.value = q
    stereo.pan.value = pan
    src.connect(filter).connect(gain).connect(stereo).connect(bus)
    src.start(0, Math.random() * buffer.duration)
    return { rate: src.playbackRate, volume: gain.gain, hz: filter.frequency, pan: stereo.pan }
  }
  const left = layer(exhaust(ctx, 0), 'lowpass', 600, -0.32)
  const right = layer(exhaust(ctx, 1), 'lowpass', 900, 0.32)
  const rival = layer(exhaust(ctx, 2), 'lowpass', 680)
  const intake = layer(noise, 'bandpass', 580, 0, 2.5)
  const wind = [layer(noise, 'lowpass', 400, -0.87), layer(noise, 'lowpass', 430, 0.87)]
  const tires = layer(noise, 'bandpass', 680, 0, 0.65)
  const scrub = layer(noise, 'bandpass', 1400, 0, 3)
  const squeal = layer(noise, 'bandpass', 1250, 0, 35)
  const rumble = layer(noise, 'lowpass', 105)
  const surf = layer(noise, 'lowpass', 950, 0.76)
  const smooth = (param, value, t = 0.045) => param.setTargetAtTime(value, ctx.currentTime, t)
  function burst(hz, level, duration, pan = 0) {
    const now = ctx.currentTime
    const src = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      env = ctx.createGain()
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    src.buffer = noise
    f.frequency.setValueAtTime(hz, now)
    f.frequency.exponentialRampToValueAtTime(hz * 0.32, now + duration)
    env.gain.setValueAtTime(0, now)
    env.gain.linearRampToValueAtTime(level, now + 0.004)
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    src.connect(f).connect(env).connect(stereo).connect(bus)
    src.start(now, Math.random() * 2, duration)
  }
  let lastGear = 'N',
    shift = 0,
    nextStone = 0
  return {
    resume() {
      if (ctx.state === 'suspended') ctx.resume()
    },
    mute() {
      smooth(master.gain, 0, 0.008)
      lastGear = 'N'
    },
    cue(green) {
      const tone = ctx.createOscillator(), env = ctx.createGain()
      const now = ctx.currentTime, duration = green ? 0.38 : 0.14
      tone.frequency.value = green ? 1050 : 525
      env.gain.setValueAtTime(0, now)
      env.gain.linearRampToValueAtTime(0.24, now + 0.006)
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration)
      tone.connect(env).connect(bus)
      tone.start(now)
      tone.stop(now + duration)
    },
    splash(depth) {
      burst(900, 2.2 * depth, 0.42)
      burst(3600, 0.9 * depth, 0.3)
    },
    hit(strength, crash = false) {
      const power = Math.min(1, strength)
      burst(195, 5 * power, 0.38)
      burst(crash ? 4200 : 1400, power * (crash ? 1.1 : 0.6), 0.22)
    },
    update({ speed, gear, rpm, gas, slip, air, travel, stage, view, opponent, revving }) {
      const city = stage === 3,
        now = ctx.currentTime
      if (typeof lastGear === 'number' && typeof gear === 'number' && gear !== lastGear) {
        burst(540, 0.8, 0.094)
        if (gear > lastGear) shift = now + 0.095
      }
      lastGear = gear
      const throttle = now < shift ? 0.18 : 0.38 + 0.62 * gas
      const fast = Math.min(speed / 60, 1)
      const spin = revving ? rpm : typeof gear === 'number' ? rpm * 0.61 + (gear > 1 ? 0.27 : 0.11) : rpm * 0.82
      const revs = 0.34 + spin * 1.96 + (air && gas ? 0.42 : 0) + 0.012 * Math.sin(now * 21)
      smooth(master.gain, view === 2 ? 0.68 : 0.8)
      smooth(echo.gain, city ? 0.245 : 0.042)
      for (const layer of [left, right]) {
        smooth(layer.rate, revs * (layer === left ? 1 : 1.012), 0.061)
        smooth(layer.hz, 310 + revs * 260 + throttle * 710)
        smooth(layer.volume, 0.24 + 0.28 * throttle)
      }
      smooth(rival.volume, opponent ? 0.31 * (1 - opponent.distance / 42) ** 2 : 0)
      if (opponent) {
        smooth(rival.rate, 0.54 + Math.abs(opponent.speed) * 0.028)
        smooth(rival.pan, Math.tanh(opponent.dx / 5))
      }
      smooth(intake.hz, 235 + revs * 310)
      smooth(intake.volume, 0.34 * throttle * spin)
      for (const side of wind) {
        smooth(side.hz, 260 + fast * 950)
        smooth(side.volume, (view === 2 ? 0.59 : 0.39) * fast ** 1.38)
      }
      const contact = air ? 0 : Math.min(1, speed / 12)
      const slide = Math.min(1, Math.abs(slip) * 0.2) * contact
      smooth(tires.hz, city ? 520 + fast * 470 : 740 + fast * 1140)
      smooth(tires.volume, (city ? 0.095 : 0.18) * contact * (0.5 + fast))
      smooth(scrub.volume, slide * (city ? 0.16 : 0.5))
      smooth(squeal.hz, 920 + 330 * slide + 85 * Math.sin(now * 18))
      smooth(squeal.volume, city ? slide * 0.84 : 0)
      smooth(scrub.pan, Math.tanh(slip * 0.23))
      smooth(rumble.volume, contact * (0.31 + Math.min(1, Math.abs(travel)) * 0.81))
      smooth(surf.volume, stage === 1 ? 0.12 * (0.65 + 0.35 * Math.sin(now * 1.54)) : 0)
      if (!city && contact && now > nextStone) {
        burst(
          1300 + Math.random() * 2700,
          (0.06 + 0.14 * Math.random()) * contact,
          0.045,
          Math.random() * 2 - 1,
        )
        nextStone = now + 0.035 + (Math.random() * 0.22) / (1 + slide + fast)
      }
    },
  }
}
