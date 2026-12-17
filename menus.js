import { vehicles, vehicle, choices, tune, ratings } from './garage.js'
import { cups, cupOf, sponsors, table, rivalOf, unlocked, buy, startSeason } from './career.js'
import { names } from './grid.js'
import { stages } from './world.js'

export const credits = n => n.toLocaleString('en-GB') + ' cr'
const medal = place => ['Gold', 'Silver', 'Bronze'][place - 1] ?? 'P' + place
const html = (parent, text) => parent.insertAdjacentHTML('beforeend', text)

// A row that steps through a list of named options.
function stepper(ui, label, options, get, set) {
  const text = () => `${label} · ${options[get()]}`
  const b = ui.button(text(), () => {
    set((get() + 1) % options.length)
    b.textContent = text()
  })
  b.classList.add('half')
  return b
}

export function garageMenu(ui, save, { paid, preview, done }) {
  const { career } = save, draft = { ...save.garage }
  if (paid) draft.car = career.car
  const available = () => !paid || career.owned.includes(draft.car)
  const heading = document.createElement('div')
  heading.className = 'carName'
  ui.article.append(heading)
  const deal = ui.button('', () => {
    if (available()) {
      done()
    } else if (buy(career, draft.car)) apply()
  })
  const step = d => () => {
    const at = vehicles.findIndex(v => v.id === draft.car)
    draft.car = vehicles[(at + d + vehicles.length) % vehicles.length].id
    apply()
  }
  ui.button('‹ Previous car', step(-1)).classList.add('half')
  ui.button('Next car ›', step(1)).classList.add('half')
  const bars = document.createElement('div')
  bars.className = 'bars'
  ui.article.append(bars)
  for (const [part, label] of [['paint', 'Paint'], ['accent', 'Trim']]) {
    const b = ui.button(label, () => {
      draft[part] = (draft[part] + 1) % choices[part].length
      apply()
    })
    b.classList.add('half', 'swatch')
    b.dataset.part = part
  }
  const option = (part, label, names) => stepper(ui, label, names, () => draft[part], n => { draft[part] = n; apply() })
  option('rims', 'Wheels', choices.rims.map(r => r[0]))
  option('tyres', 'Tyres', choices.tyres.map(t => t.name))
  option('suspension', 'Springs', choices.suspension.map(t => t.name))
  option('gearing', 'Gears', choices.gearing.map(t => t.name))
  ui.slider('Race number', draft.number, 1, 99, 1, n => { draft.number = n; apply() }, n => n)
  function apply() {
    const owned = available(), car = vehicle(draft.car)
    heading.innerHTML = `<strong>${car.name}</strong><span>${car.type}</span><em>${paid ? credits(career.money) : ''}</em>`
    deal.textContent = owned ? 'Use this car' : `Buy · ${credits(car.price)}`
    deal.disabled = !owned && career.money < car.price
    bars.innerHTML = Object.entries(ratings(tune(draft))).map(([name, score]) =>
      `<div><span>${name}</span><i style="--score:${score}%"></i></div>`).join('')
    for (const b of ui.article.querySelectorAll('.swatch'))
      b.style.setProperty('--swatch', choices[b.dataset.part][draft[b.dataset.part]])
    // A car you are only looking at must not become the one you race.
    const { car: id, ...setup } = draft
    Object.assign(save.garage, setup)
    if (owned) (paid ? career : save.garage).car = id
    preview(draft)
  }
  apply()
}

export function careerMenu(ui, save, { race, open, refresh }) {
  const { career } = save, { season } = career
  html(ui.article, `<div class="wallet"><span>${credits(career.money)}</span>
    <em>${cups.filter(c => career.trophies[c.id] <= 3).length} / ${cups.length} podium cups</em></div>`)
  if (season) {
    const cup = cupOf(season), round = cup.rounds[season.round], rival = rivalOf(season)
    const duel = career.duels[rival] ?? [0, 0]
    html(ui.article, `<p><b>${cup.name}</b> · Round ${season.round + 1} of ${cup.rounds.length}<br>
      ${stages[round.stage]} · ${round.weather} · ${round.period} · ${cup.difficulty}<br>
      Rival: <b>${names[rival]}</b>, ${duel[0]}–${duel[1]} head to head</p>`)
    ui.button('Start round ' + (season.round + 1), race)
    html(ui.article, `<div class="points">${table(season).map((id, i) =>
      `<div class="${id ? id === rival ? 'rival' : '' : 'mine'}"><b>${i + 1}</b><span data-driver="${id}"></span><strong>${season.points[id]}</strong></div>`).join('')}</div>`)
    // The driver name is typed by the player, so never build markup from it.
    for (const cell of ui.article.querySelectorAll('[data-driver]'))
      cell.textContent = +cell.dataset.driver ? names[cell.dataset.driver] : save.name
    const quit = ui.button('Abandon season', () => {
      if (!quit.dataset.sure) {
        quit.dataset.sure = quit.textContent = 'Press again to abandon'
        return
      }
      career.season = null
      refresh()
    })
  } else {
    html(ui.article, '<p>Finish a cup on the podium to unlock the next one.</p>')
    for (const cup of cups) {
      const best = career.trophies[cup.id], ready = unlocked(career, cup)
      const b = ui.button('', () => {
        startSeason(career, cup)
        refresh()
      })
      b.className = 'cup'
      b.disabled = !ready
      b.innerHTML = `<strong>${cup.name}</strong><span>${cup.rounds.length} rounds · ${cup.difficulty}</span>
        <em>${best ? medal(best) : ready ? 'Open' : 'Locked'}</em>`
    }
  }
  const sponsor = () => sponsors.find(s => s.id === career.sponsor)
  const deal = ui.button('', () => {
    career.sponsor = sponsors[(sponsors.indexOf(sponsor()) + 1) % sponsors.length].id
    label()
  })
  const label = () => {
    deal.innerHTML = `<strong>${sponsor().name}</strong><span>${sponsor().goal}</span><em>${credits(sponsor().pays)}</em>`
  }
  deal.className = 'cup sponsor'
  label()
  ui.button('Career garage', () => open('Career garage')).classList.add('half')
  ui.text('Driver name', save.name, name => { save.name = name.trim().slice(0, 12) || 'You' })
}

export function audioMenu(ui, save, changed) {
  const percent = n => Math.round(n * 100) + '%'
  for (const [part, label] of [['master', 'Master'], ['effects', 'Car and world'], ['music', 'Music'], ['voice', 'Co-driver voice']]) {
    ui.slider(label, save.audio[part], 0, 1, 0.05, n => {
      save.audio[part] = n
      changed(part)
    }, percent)
  }
  const text = () => `Pace note subtitles · ${save.audio.captions ? 'On' : 'Off'}`
  const b = ui.button(text(), () => {
    save.audio.captions = !save.audio.captions
    b.textContent = text()
    changed('captions')
  })
}
