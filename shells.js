import * as T from 'three'

// Alternative bodies for the shared chassis. The nose points toward -z, wheels
// sit at x ±1.15, and each shell supplies the same three loose panels.
export function bodywork(kit) {
  const { box, cyl, rod, panel, batch, plate, glowAt, resume, mats } = kit
  const { paint, accent, dark, frame, steel, glass, white, lamp } = mats
  const lights = (y, z, width = 0.36, height = 0.16, gap = 0.54) => {
    for (const s of [-1, 1]) {
      box(frame, s * gap, y, z + 0.02, width + 0.08, height + 0.08, 0.06)
      box(white, s * gap, y, z - 0.02, width, height, 0.03)
    }
  }
  const tails = (y, z, width = 0.32, height = 0.16, gap = 0.6) => {
    for (const s of [-1, 1]) {
      box(frame, s * gap, y, z - 0.02, width + 0.07, height + 0.07, 0.06)
      box(lamp, s * gap, y, z + 0.02, width, height, 0.03)
      glowAt(s * gap, y, z + 0.06)
    }
  }
  const arches = (mat, y, width = 0.34) => {
    for (const s of [-1, 1]) for (const z of [-1.2, 1.27]) {
      box(mat, s * 1.02, y, z, width, 0.05, 0.86)
      for (const d of [-1, 1]) box(mat, s * 1.02, y - 0.11, z + d * 0.5, width, 0.05, 0.3).rotation.x = d * 0.8
    }
  }
  const sidePanel = (x, y, z, h, l) => {
    const left = panel('left', -x, y + h / 2, z)
    box(paint, 0, -h / 2, 0, 0.07, h, l)
    batch(left)
    resume()
    box(paint, x, y, z, 0.07, h, l)
  }

  function hatch() {
    box(dark, 0, 0.64, 0, 1.46, 0.34, 3.5)
    box(paint, 0, 0.97, 0.12, 1.6, 0.36, 3.2)
    sidePanel(0.83, 0.98, 0.2, 0.34, 1.5)
    const bonnet = panel('bonnet', 0, 1.2, -0.66)
    box(paint, 0, -0.02, -0.52, 1.5, 0.13, 1.06).rotation.x = -0.1
    box(frame, 0, 0.07, -0.42, 0.5, 0.04, 0.34).rotation.x = -0.1
    for (const s of [-1, 1]) box(accent, s * 0.5, 0.052, -0.52, 0.16, 0.02, 1.02).rotation.x = -0.1
    batch(bonnet)
    resume()
    box(dark, 0, 1.4, 0.36, 1.34, 0.6, 1.72)
    box(glass, 0, 1.45, -0.6, 1.36, 0.66, 0.04).rotation.x = 0.62
    for (const s of [-1, 1]) {
      box(glass, s * 0.7, 1.46, 0.32, 0.04, 0.4, 1.5)
      rod(paint, [s * 0.7, 1.2, -0.82], [s * 0.68, 1.75, -0.38], 0.045)
      box(paint, s * 0.71, 1.44, 0.42, 0.06, 0.48, 0.11)
      box(paint, s * 0.71, 1.46, 1.2, 0.07, 0.54, 0.26)
      box(frame, s * 0.9, 1.36, -0.5, 0.2, 0.13, 0.1)
      box(accent, s * 0.87, 0.86, 0.2, 0.02, 0.08, 1.5)
      box(dark, s * 1.06, 0.42, 1.86, 0.36, 0.42, 0.03)
      plate(s * 0.875, 1.02, 0.34, 0.42, 0.3, s * Math.PI / 2)
    }
    box(paint, 0, 1.755, 0.44, 1.42, 0.08, 1.72)
    for (const s of [-1, 1]) box(accent, s * 0.5, 1.8, 0.44, 0.16, 0.012, 1.7)
    box(frame, 0, 1.83, 0, 0.34, 0.09, 0.4)
    box(glass, 0, 1.47, 1.31, 1.28, 0.44, 0.04).rotation.x = -0.2
    box(paint, 0, 1.12, 1.58, 1.56, 0.4, 0.34)
    box(frame, 0, 0.8, 1.72, 1.5, 0.22, 0.18)
    tails(1.2, 1.76)
    box(frame, 0, 0.84, -1.6, 1.52, 0.28, 0.2)
    box(dark, 0, 1.02, -1.5, 0.64, 0.12, 0.06)
    lights(1.04, -1.49)
    for (const x of [-0.36, -0.12, 0.12, 0.36]) {
      cyl(frame, x, 1.2, -1.6, 0.12, 0.09).rotation.x = Math.PI / 2
      cyl(white, x, 1.2, -1.655, 0.095, 0.02).rotation.x = Math.PI / 2
    }
    arches(paint, 1.22)
    const wing = panel('wing', 0, 1.92, 1.4)
    box(accent, 0, 0, 0, 1.5, 0.05, 0.4).rotation.x = -0.18
    for (const s of [-1, 1]) {
      box(paint, s * 0.76, -0.02, 0, 0.04, 0.2, 0.46)
      box(frame, s * 0.45, -0.1, -0.06, 0.05, 0.18, 0.2)
    }
    batch(wing)
    resume()
  }

  function classic() {
    box(dark, 0, 0.64, 0, 1.4, 0.34, 3.5)
    box(paint, 0, 1.06, 0.1, 1.56, 0.5, 3.25)
    sidePanel(0.81, 1.08, 0.26, 0.46, 1.02)
    const bonnet = panel('bonnet', 0, 1.36, -0.72)
    box(paint, 0, -0.01, -0.42, 1.36, 0.12, 0.86)
    box(frame, 0, 0.06, -0.42, 0.04, 0.03, 0.8)
    batch(bonnet)
    resume()
    box(dark, 0, 1.56, 0.5, 1.36, 0.52, 1.9)
    box(glass, 0, 1.6, -0.5, 1.36, 0.46, 0.04).rotation.x = 0.12
    box(accent, 0, 1.86, 0.48, 1.52, 0.09, 2.1)
    for (const s of [-1, 1]) {
      box(glass, s * 0.7, 1.6, 0.02, 0.04, 0.36, 0.72)
      box(glass, s * 0.7, 1.6, 0.98, 0.04, 0.32, 0.82)
      for (const z of [-0.44, 0.48, 1.46]) box(accent, s * 0.71, 1.6, z, 0.07, 0.5, 0.1)
      box(frame, s * 0.9, 1.5, -0.46, 0.2, 0.18, 0.07)
      box(accent, s * 0.852, 1.2, 0.1, 0.02, 0.07, 3.1)
      rod(frame, [s * 0.92, 0.56, -0.62], [s * 0.92, 0.56, 0.7], 0.05)
      plate(s * 0.86, 1.06, 0.28, 0.4, 0.28, s * Math.PI / 2)
      // Roof rack rails.
      rod(frame, [s * 0.66, 2.02, -0.4], [s * 0.66, 2.02, 1.36], 0.025)
      for (const z of [-0.36, 0.5, 1.32]) rod(frame, [s * 0.66, 1.9, z], [s * 0.66, 2.02, z], 0.02)
    }
    for (let i = 0; i < 7; i++) rod(frame, [-0.66, 2.0, -0.36 + i * 0.28], [0.66, 2.0, -0.36 + i * 0.28], 0.018)
    box(dark, -0.3, 2.11, 0.3, 0.52, 0.2, 0.6)
    box(steel, 0.34, 2.1, 0.86, 0.3, 0.2, 0.42)
    box(dark, 0, 1.12, -1.54, 0.8, 0.4, 0.05)
    for (let i = -4; i <= 4; i++) box(steel, i * 0.085, 1.12, -1.57, 0.025, 0.36, 0.03)
    for (const s of [-1, 1]) {
      cyl(steel, s * 0.6, 1.14, -1.54, 0.16, 0.06).rotation.x = Math.PI / 2
      cyl(white, s * 0.6, 1.14, -1.58, 0.13, 0.03).rotation.x = Math.PI / 2
      box(lamp, s * 0.68, 1.1, 1.75, 0.14, 0.26, 0.03)
      glowAt(s * 0.68, 1.1, 1.8)
    }
    box(steel, 0, 0.78, -1.68, 1.66, 0.16, 0.1)
    box(steel, 0, 0.78, 1.78, 1.6, 0.14, 0.1)
    rod(frame, [-0.4, 0.82, -1.74], [-0.4, 1.2, -1.7], 0.035)
    rod(frame, [0.4, 0.82, -1.74], [0.4, 1.2, -1.7], 0.035)
    rod(frame, [-0.4, 1.2, -1.7], [0.4, 1.2, -1.7], 0.035)
    arches(dark, 1.24, 0.3)
    // The tailgate spare stands in for a wing.
    const wing = panel('wing', 0, 1.36, 1.76)
    cyl(dark, 0, 0, 0.1, 0.36, 0.2).rotation.x = Math.PI / 2
    cyl(steel, 0, 0, 0.21, 0.17, 0.03).rotation.x = Math.PI / 2
    batch(wing)
    resume()
  }

  function truck() {
    box(dark, 0, 0.64, 0, 1.46, 0.36, 3.6)
    box(paint, 0, 1.03, -1.02, 1.6, 0.44, 1.3)
    const bonnet = panel('bonnet', 0, 1.32, -0.72)
    box(paint, 0, -0.02, -0.48, 1.5, 0.16, 0.98).rotation.x = -0.08
    box(accent, 0, 0.068, -0.48, 0.52, 0.02, 0.96).rotation.x = -0.08
    batch(bonnet)
    resume()
    box(paint, 0, 1.06, 0.12, 1.6, 0.5, 1.2)
    sidePanel(0.83, 1.06, 0.1, 0.44, 1)
    box(dark, 0, 1.52, 0.02, 1.36, 0.5, 1.02)
    box(glass, 0, 1.57, -0.58, 1.38, 0.54, 0.04).rotation.x = 0.5
    box(glass, 0, 1.58, 0.56, 1.28, 0.36, 0.04)
    box(paint, 0, 1.84, 0.06, 1.44, 0.09, 1.02)
    box(accent, 0, 1.892, 0.06, 0.52, 0.012, 1)
    box(dark, 0, 0.92, 1.24, 1.4, 0.2, 1.1)
    for (const s of [-1, 1]) {
      box(glass, s * 0.71, 1.56, 0.04, 0.04, 0.36, 0.8)
      box(paint, s * 0.72, 1.56, 0.5, 0.07, 0.5, 0.12)
      rod(paint, [s * 0.72, 1.32, -0.74], [s * 0.7, 1.82, -0.42], 0.045)
      box(frame, s * 0.92, 1.46, -0.46, 0.22, 0.18, 0.09)
      box(paint, s * 0.8, 1.14, 1.26, 0.07, 0.36, 1.02)
      box(accent, s * 0.842, 1.14, 1.26, 0.02, 0.1, 1)
      plate(s * 0.875, 1.08, 0.12, 0.46, 0.33, s * Math.PI / 2)
      // Bed cage over the long rear springs.
      rod(frame, [s * 0.66, 1.0, 0.72], [s * 0.66, 2.0, 0.7], 0.05)
      rod(frame, [s * 0.66, 2.0, 0.7], [s * 0.66, 1.32, 1.72], 0.05)
      rod(frame, [s * 0.66, 1.5, 0.71], [s * 0.66, 1.02, 1.5], 0.035)
    }
    rod(frame, [-0.66, 2.0, 0.7], [0.66, 2.0, 0.7], 0.05)
    rod(frame, [-0.66, 1.02, 0.72], [0.66, 1.98, 0.7], 0.03)
    cyl(dark, 0, 1.2, 1.24, 0.44, 0.22).rotation.x = -0.5
    cyl(steel, 0, 1.31, 1.18, 0.2, 0.04).rotation.x = -0.5
    for (let i = -2; i <= 2; i++) {
      cyl(frame, i * 0.25, 2.05, 0.6, 0.11, 0.1).rotation.x = Math.PI / 2
      cyl(white, i * 0.25, 2.05, 0.54, 0.088, 0.02).rotation.x = Math.PI / 2
    }
    box(frame, 0, 1.08, -1.69, 1.34, 0.28, 0.05)
    for (let i = 0; i < 4; i++) box(dark, 0, 0.99 + i * 0.06, -1.72, 0.62, 0.025, 0.03)
    lights(1.1, -1.7, 0.28, 0.2)
    box(steel, 0, 0.66, -1.76, 1.1, 0.3, 0.06).rotation.x = -0.5
    rod(frame, [-0.7, 0.84, -1.8], [0.7, 0.84, -1.8], 0.055)
    tails(1.16, 1.79, 0.14, 0.28, 0.76)
    arches(paint, 1.28, 0.4)
    const wing = panel('wing', 0, 1.14, 1.78)
    box(paint, 0, 0, 0, 1.36, 0.36, 0.05)
    box(accent, 0, 0, 0.03, 1.2, 0.1, 0.012)
    batch(wing)
    resume()
  }
  return { hatch, classic, truck }
}

// One shared race-number plate per car, redrawn when the number changes.
export function numberPlate(number) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 184
  const ctx = canvas.getContext('2d'), map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const draw = n => {
    ctx.fillStyle = '#f5f3ea'
    ctx.fillRect(0, 0, 256, 184)
    ctx.strokeStyle = '#14181d'
    ctx.lineWidth = 12
    ctx.strokeRect(6, 6, 244, 172)
    ctx.fillStyle = '#14181d'
    ctx.font = 'italic 900 148px Arial'
    ctx.textAlign = 'center'
    ctx.fillText(n, 122, 145)
    map.needsUpdate = true
  }
  draw(number)
  return { map, draw }
}
