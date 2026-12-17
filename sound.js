import { createMusic } from './music.js'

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
  const bus = ctx.createGain(), score = ctx.createGain()
  bus.connect(master)
  score.connect(master)
  const levels = { master: 1, effects: 1, music: 0.4 }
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
  const turbo = layer(noise, 'bandpass', 3000, 0.1, 22)
  const downpour = layer(noise, 'highpass', 2600, 0, 0.4)
  const gale = layer(noise, 'bandpass', 420, -0.3, 1.6)
  const crowd = [layer(noise, 'bandpass', 900, -0.2, 1.1), layer(noise, 'bandpass', 1500, 0.2, 1.8)]
  // Straight-cut gears sing in proportion to road speed within each gear.
  const whine = ctx.createOscillator(), whineLevel = ctx.createGain(), whineTone = ctx.createBiquadFilter()
  whine.type = 'triangle'
  whineLevel.gain.value = 0
  whineTone.frequency.value = 2600
  whine.connect(whineTone).connect(whineLevel).connect(bus)
  whine.start()
  const music = createMusic(ctx, score, noise)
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
    nextStone = 0,
    boost = 0,
    lastGas = 0,
    nextPop = 0,
    pops = 0,
    gap = null,
    closing = 0,
    lastTime = 0
  return {
    setLevels(next) {
      Object.assign(levels, next)
      smooth(bus.gain, levels.effects)
      smooth(score.gain, levels.music * 0.8)
    },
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
    update({ speed, gear, rpm, gas, slip, air, travel, stage, view, opponent, revving,
      pitch = 1, spool = 0, rain = 0, gust = 0, cheer = 0, cheerSide = 0, echoes, energy = 0 }) {
      const city = stage === 3,
        now = ctx.currentTime,
        elapsed = Math.min(0.2, Math.max(0.001, now - lastTime))
      lastTime = now
      music.update(energy)
      if (typeof lastGear === 'number' && typeof gear === 'number' && gear !== lastGear) {
        burst(540, 0.8, 0.094)
        if (gear > lastGear) shift = now + 0.095
      }
      lastGear = gear
      const throttle = now < shift ? 0.18 : 0.38 + 0.62 * gas
      const fast = Math.min(speed / 60, 1)
      const spin = revving ? rpm : typeof gear === 'number' ? rpm * 0.61 + (gear > 1 ? 0.27 : 0.11) : rpm * 0.82
      const revs = 0.34 + spin * 1.96 + (air && gas ? 0.42 : 0) + 0.012 * Math.sin(now * 21)
      smooth(master.gain, (view === 2 ? 0.68 : 0.8) * levels.master)
      // Towers answer quickly; canyon walls answer late and softly.
      smooth(echo.gain, echoes ? echoes.level : 0.042)
      smooth(delay.delayTime, echoes ? echoes.delay : 0.087, 0.3)
      for (const layer of [left, right]) {
        smooth(layer.rate, revs * pitch * (layer === left ? 1 : 1.012), 0.061)
        smooth(layer.hz, (310 + revs * 260 + throttle * 710) * (0.6 + 0.4 * pitch))
        smooth(layer.volume, 0.24 + 0.28 * throttle)
      }
      smooth(rival.volume, opponent ? 0.31 * (1 - opponent.distance / 42) ** 2 : 0)
      if (opponent) {
        // Doppler from the change in distance. A jump means a different car.
        const rate = gap === null || Math.abs(opponent.distance - gap) > 3 ? 0 : (opponent.distance - gap) / elapsed
        closing += (rate - closing) * Math.min(1, elapsed * 8)
        const doppler = 340 / (340 + Math.max(-110, Math.min(110, closing * 1.6)))
        gap = opponent.distance
        smooth(rival.rate, (0.54 + Math.abs(opponent.speed) * 0.028) * doppler)
        smooth(rival.pan, Math.tanh(opponent.dx / 5))
      } else gap = null
      // The turbo spools under load, then vents when the throttle shuts.
      boost += ((gas && rpm > 0.35 ? rpm : 0) - boost) * Math.min(1, elapsed * (gas ? 1.6 : 6))
      smooth(turbo.hz, 2200 + 5200 * boost)
      smooth(turbo.volume, spool * boost ** 2 * 1.5)
      if (lastGas > 0.5 && gas < 0.2 && speed > 8) {
        if (spool && boost > 0.45) burst(5200, spool * boost * 1.3, 0.28)
        pops = 2 + Math.floor(Math.random() * 4)
      }
      lastGas = gas
      if (pops && now > nextPop) {
        pops--
        burst(700 + Math.random() * 500, 1.1 + Math.random() * 1.4, 0.07, Math.random() - 0.5)
        nextPop = now + 0.05 + Math.random() * 0.12
      }
      const ratio = typeof gear === 'number' ? 1.5 - gear * 0.13 : 1.4
      smooth(whine.frequency, 90 + speed * 26 * ratio)
      smooth(whineLevel.gain, view === 2 ? 0.02 * fast + 0.012 * gas * fast : 0.012 * fast)
      smooth(downpour.volume, rain * (view === 2 ? 0.16 : 0.11), 0.4)
      smooth(gale.volume, gust * 0.4, 0.3)
      smooth(gale.hz, 340 + 260 * gust, 0.5)
      for (const [i, voice] of crowd.entries()) {
        smooth(voice.volume, cheer * (i ? 0.2 : 0.34) * (0.8 + 0.2 * Math.sin(now * (5 + i * 2.7))), 0.12)
        smooth(voice.pan, Math.max(-1, Math.min(1, cheerSide * 0.8 + (i ? 0.2 : -0.2))))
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
