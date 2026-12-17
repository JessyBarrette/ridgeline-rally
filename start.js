// Offline time advances only while the game is active. In rooms the
// server's countdown owns green, even when a driver skips the camera.
export class RaceStart {
  reset(enabled, flyover) {
    this.enabled = enabled
    this.intro = flyover && enabled ? 1 : 0
    this.remaining = Infinity
    this.signal = 0
    this.ready = !enabled
  }

  skip(live) {
    if (this.intro) this.intro = 0
    else if (!live && this.remaining <= 3) this.remaining = 0
  }

  update(dt, input, roomSeconds) {
    if (!this.enabled) return
    if (roomSeconds !== undefined) {
      this.remaining = -roomSeconds
      this.intro = Math.min(this.intro, Math.max(0, (this.remaining - 3) / 3.5))
    } else {
      this.intro = input ? 0 : Math.max(0, this.intro - dt / 3.5)
      if (input && this.remaining === Infinity) this.remaining = 3
      else this.remaining -= dt
    }
    this.ready = this.remaining <= 0
    this.signal = this.remaining > 3 || this.remaining < -0.8 ? 0 :
      this.ready ? 4 : 4 - Math.ceil(this.remaining)
  }
}
