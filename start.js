export class RaceStart {
  reset(enabled, flyover) {
    this.enabled = enabled
    this.intro = flyover && enabled ? 1 : 0
    this.remaining = Infinity
    this.signal = 0
    this.ready = !enabled
  }

  skip() {
    if (this.intro) this.intro = 0
    else if (this.remaining <= 3) this.remaining = 0
  }

  update(dt, input) {
    if (!this.enabled) return
    this.intro = input ? 0 : Math.max(0, this.intro - dt / 3.5)
    if (input && this.remaining === Infinity) this.remaining = 3
    else this.remaining -= dt
    this.ready = this.remaining <= 0
    this.signal = this.remaining > 3 || this.remaining < -0.8 ? 0 :
      this.ready ? 4 : 4 - Math.ceil(this.remaining)
  }
}
