const mix = (a, b, t) => a + (b - a) * t
const poseKeys = ['s', 'x', 'y', 'heading', 'pitch', 'roll', 'tip', 'speed', 'spin']

// Time, not render frames, determines replay speed. Keep the last twelve
// seconds, with room for a final sample between regular recording ticks.
export class Replay {
  constructor() {
    this.frames = new Array(362)
    this.clear()
  }
  clear() {
    this.frames.fill(null)
    this.count = this.head = 0
  }
  at(index) {
    return this.frames[(this.head + index) % this.frames.length]
  }
  get end() { return this.at(this.count - 1)?.time ?? 0 }
  get begin() { return this.at(0)?.time ?? 0 }
  due(time) { return !this.count || time - this.end >= 1 / 30 - 1e-6 }

  add(time, cars, wheels) {
    if (this.count && time <= this.end) return
    while (this.count > 1 && (this.count === this.frames.length || time - this.at(1).time >= 12)) {
      this.head = (this.head + 1) % this.frames.length
      this.count--
    }
    const snapshot = cars.map(p => ({
      id: p.id, name: p.name, color: p.color, brake: p.brake, out: p.out, time: p.time,
      s: p.s, x: p.x, y: p.y, heading: p.heading, pitch: p.pitch, roll: p.roll, tip: p.tip || 0,
      damage: p.damage || 0, speed: p.speed, spin: p.spin || 0,
    }))
    this.frames[(this.head + this.count++) % this.frames.length] = { time, cars: snapshot, wheels }
  }

  sample(seconds) {
    if (!this.count) return null
    const time = Math.max(this.begin, Math.min(this.end, seconds))
    let l = 0, r = this.count - 1
    while (r - l > 1) {
      const m = (l + r) >> 1
      if (this.at(m).time > time) r = m
      else l = m
    }
    const a = this.at(l), b = this.at(r)
    const t = r === l ? 0 : (time - a.time) / (b.time - a.time)
    const cars = a.cars.map((from, i) => {
      const to = b.cars[i]
      const pose = { ...(t < 1 ? from : to) }
      for (const key of poseKeys) pose[key] = mix(from[key], to[key], t)
      return pose
    })
    const wheels = a.wheels.map((value, i) => mix(value, b.wheels[i], t))
    return { time, cars, wheels }
  }
}

export class StageStats {
  constructor() {
    this.splits = []
    this.topSpeed = this.airTime = this.previous = this.lastTime = 0
  }
  update(s, total, elapsed, speed, airborne, dt) {
    this.topSpeed = Math.max(this.topSpeed, Math.abs(speed) * 3.6)
    if (airborne) this.airTime += dt
    while (this.splits.length < 3) {
      const mark = total * (this.splits.length + 1) / 3
      if (s < mark) break
      const fraction = (mark - this.previous) / (s - this.previous)
      this.splits.push(mix(this.lastTime, elapsed, fraction))
    }
    this.previous = s
    this.lastTime = elapsed
  }
  sectors(finishTime) {
    const [first, second] = this.splits
    return [first, second - first, finishTime - second]
  }
}
