// Raise if a worn stick drifts; lower for a twitchier centre.
const DEADZONE = 0.15
const trim = (v) => (Math.sign(v) * Math.max(0, Math.abs(v) - DEADZONE)) / (1 - DEADZONE)

// 8BitDo SN30 Pro+ in D-input mode, which browsers leave unmapped.
// Keyed by standard index; face buttons follow the printed A/B/X/Y labels.
const sn30 = (pad) => /2dc8.*6102/i.test(pad?.id)
const SN30_BUTTONS = { 0: 0, 1: 1, 2: 3, 3: 4, 4: 6, 5: 7, 6: 8, 7: 9, 8: 10, 9: 11 }
function fromSN30({ axes, buttons }) {
  const mapped = []
  for (const i in SN30_BUTTONS) mapped[i] = buttons[SN30_BUTTONS[i]]
  // The D-pad is one axis: eight clockwise steps from up. It reads 0 before
  // first use and above 1 at rest, neither of which is a step.
  const step = (axes[9] + 1) * 3.5
  const points = (...steps) => ({ value: Number(steps.some((s) => Math.abs(step - s) < 0.1)) })
  mapped[12] = points(7, 0, 1)
  mapped[13] = points(3, 4, 5)
  mapped[14] = points(5, 6, 7)
  mapped[15] = points(1, 2, 3)
  return { axes, buttons: mapped }
}

// ponytail: other unmapped pads are ignored, add a remapping screen if more turn up.
export const supported = (pad) => pad?.mapping === 'standard' || sn30(pad)
export function readPad(pad) {
  if (sn30(pad) && pad.mapping !== 'standard') pad = fromSN30(pad)
  const value = (i) => pad?.buttons[i]?.value ?? 0
  const down = (i) => value(i) > 0.5
  const [stickX = 0, stickY = 0] = pad?.axes ?? []
  return {
    steer: Math.max(-1, Math.min(1, trim(stickX) + value(15) - value(14))),
    gas: Math.max(0, trim(value(7))),
    brake: Math.max(0, trim(value(6))),
    hand: down(0),
    pressed: {
      Enter: down(0),
      Escape: down(1),
      KeyC: down(3),
      KeyR: down(8),
      KeyP: down(9),
      ArrowUp: down(12) || stickY < -0.5,
      ArrowDown: down(13) || stickY > 0.5,
      ArrowLeft: down(14) || stickX < -0.5,
      ArrowRight: down(15) || stickX > 0.5,
      Trigger: down(7),
    },
  }
}
