// Find the strongest bends between jump calls on the terrain stages.
export function paceNotes(world, length) {
  if (world.notes) return world.notes
  const notes = world.jumps.map((at) => ({ at, type: 'jump' }))
  const span = world.trial ? 10 : 22
  const bends = []
  for (let at = 24; at < length; at += 4) {
    const delta = Math.atan(world.slope(at + span)) - Math.atan(world.slope(at - span))
    const strength = Math.abs(delta)
    if (strength < 0.23) continue
    const type = strength > 0.95 ? 'tight' : strength > 0.55 ? 'sweep' : 'bend'
    bends.push({ at, strength, type, side: Math.sign(delta) })
  }
  bends.sort((a, b) => b.strength - a.strength)
  for (const bend of bends) {
    if (notes.every((n) => Math.abs(bend.at - n.at) >= (world.trial ? 42 : 78))) notes.push(bend)
  }
  return notes.sort((a, b) => a.at - b.at)
}

const arrows = {
  bend: 'M13 42V32Q13 26 18 21L33 6M19 6H33V20',
  sweep: 'M9 42V31Q9 17 23 17H41M31 7L41 17L31 27',
  tight: 'M10 42V10L40 24M35 10L40 24L26 29',
  hairpin: 'M9 42V20A14 14 0 0 1 37 20V37M28 28L37 37L46 28',
  chicane: 'M14 43V37Q14 34 19 32L32 26Q39 22 30 18L18 13V5M8 15L18 5L28 15',
  jump: 'M8 35L24 20L40 35M8 21L24 6L40 21',
}
const colors = {
  bend: '#56f28b', sweep: '#ffdc34', tight: '#ff9137',
  chicane: '#ff9137', hairpin: '#ff5252', jump: '#69dcff',
}

export function coDriver(display) {
  let notes = []
  const path = display.querySelector('path')
  return {
    start(world, length) {
      notes = paceNotes(world, length)
      display.hidden = true
    },
    update(s, speed) {
      const note = notes.find((n) => n.at >= s)
      const distance = note ? Math.ceil(note.at - s) : Infinity
      display.hidden = speed < 0 || distance > Math.max(65, speed * 3.4)
      if (display.hidden) return
      display.style.color = colors[note.type]
      path.setAttribute('d', arrows[note.type])
      path.setAttribute('transform', note.side < 0 ? 'translate(48 0) scale(-1 1)' : '')
    },
  }
}
