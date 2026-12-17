// Multipliers are relative to the original buggy on all-round tyres, which
// the AI pace is tuned against. landing is the impact in m/s soaked up free.
export const vehicles = [
  { id: 'buggy', name: 'Ridgeline', type: 'Desert buggy', price: 0,
    power: 1, top: 1, turn: 1, grip: 1, loose: 1, landing: 8, pitch: 1, turbo: 0.35 },
  { id: 'classic', name: 'Drover', type: 'Classic off-roader', price: 2500,
    power: 0.96, top: 0.93, turn: 0.97, grip: 1, loose: 1.06, landing: 9.5, pitch: 0.78, turbo: 0 },
  { id: 'hatch', name: 'Kestrel', type: 'Rally hatchback', price: 4000,
    power: 1, top: 0.97, turn: 1.1, grip: 1.04, loose: 0.98, landing: 6, pitch: 1.16, turbo: 1 },
  { id: 'truck', name: 'Mule', type: 'Trophy truck', price: 7000,
    power: 1.07, top: 1.05, turn: 0.95, grip: 1, loose: 1.05, landing: 12, pitch: 0.68, turbo: 0.2 },
]
export const paints = ['#ffa309', '#e0321f', '#f2f0e6', '#1f6fe0', '#1fa35c', '#7b3fd0', '#14caf7', '#23272d']
export const accents = ['#181b20', '#f4f1e6', '#ffce08', '#d8321f', '#1f6fe0', '#1fa35c']
export const rims = [['Steel', '#aeb1b5'], ['Gold', '#c9963a'], ['White', '#e9e9e4'], ['Black', '#1c1e22'], ['Red', '#b5261a']]
export const tyres = [
  { name: 'All-round', tarmac: 1, gravel: 1, mud: 1, sand: 1, snow: 1, ice: 1 },
  { name: 'Gravel', tarmac: 0.94, gravel: 1.06, mud: 1.06, sand: 1.04, snow: 0.97, ice: 0.95 },
  { name: 'Tarmac', tarmac: 1.08, gravel: 0.94, mud: 0.87, sand: 0.9, snow: 0.85, ice: 0.85 },
  { name: 'Winter', tarmac: 0.93, gravel: 0.96, mud: 1, sand: 0.96, snow: 1.12, ice: 1.35 },
]
export const suspensions = [
  { name: 'Balanced', spring: 1, landing: 0, turn: 1 },
  { name: 'Soft', spring: 0.78, landing: 2, turn: 0.97 },
  { name: 'Stiff', spring: 1.3, landing: -2, turn: 1.03 },
]
export const gearings = [
  { name: 'Balanced', power: 1, top: 1 },
  { name: 'Short', power: 1.07, top: 0.94 },
  { name: 'Long', power: 0.94, top: 1.05 },
]

// Every choice is an index into its list, so a save stays small and checkable.
export const choices = { paint: paints, accent: accents, rims, tyres, suspension: suspensions, gearing: gearings }
export const stock = { car: 'buggy', number: 7, paint: 0, accent: 0, rims: 0, tyres: 0, suspension: 0, gearing: 0 }

export const vehicle = id => vehicles.find(v => v.id === id) ?? vehicles[0]

export function tune(setup) {
  const car = vehicle(setup.car), gear = gearings[setup.gearing], legs = suspensions[setup.suspension]
  return {
    power: car.power * gear.power, top: car.top * gear.top, turn: car.turn * legs.turn,
    grip: car.grip, loose: car.loose, spring: legs.spring, landing: car.landing + legs.landing,
    tyre: tyres[setup.tyres], pitch: car.pitch, turbo: car.turbo,
  }
}

// Scores out of 100 for the garage bars.
export function ratings(spec) {
  const score = (value, low, high) => Math.round(100 * Math.min(1, Math.max(0.05, (value - low) / (high - low))))
  const { tyre } = spec
  return {
    Speed: score(spec.top, 0.84, 1.12),
    Acceleration: score(spec.power, 0.85, 1.17),
    Handling: score(spec.turn * spec.grip * (tyre.tarmac + 1) / 2, 0.78, 1.22),
    'Off-road': score(spec.loose * (tyre.gravel + tyre.mud + tyre.sand) / 3, 0.86, 1.18),
    Landings: score(spec.landing, 2, 15),
  }
}
