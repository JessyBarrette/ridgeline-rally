export const orbitLength = 5700
export const lengths = [3200, 2800, 3600, 3000, 800, orbitLength, 3600, 2700]
export const humanSeats = 4
export const colors = ['#ffa309', '#14caf7', '#ff365e', '#9bee43', '#996aff', '#ff762f', '#2de4ab', '#f4efff']
export const names = ['Vega', 'Blake', 'Reyes', 'Sato', 'Moreau', 'Silva', 'Chen', 'Brooks']
export const periods = ['Day', 'Sunset', 'Night']

export function grid(id) {
  return { s: Math.floor(id / 2) * 8, lane: id % 2 ? 2.1 : -2.1 }
}

export function compare(a, b) {
  return Number(!!a.out) - Number(!!b.out) ||
    (a.time ?? Infinity) - (b.time ?? Infinity) || b.s - a.s || a.id - b.id
}

export const difficulties = ['Rookie', 'Sport', 'Pro']
export const defaultDifficulty = 'Sport'
