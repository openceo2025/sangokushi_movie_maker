import reedSeal from './assets/reed-seal.png'
import sailSeal from './assets/sail-seal.png'
import { addEvent, addRelation, addWarlord, placeAt, updateEvent, updateWarlord, upsertCountryKey } from './edit'
import { makeProject } from './project'

/** Original fictional vignette, not a reconstruction of a historical event or geography.
 * Built using the same editable keys and clips as an ordinary user's project. Never writes to storage. */
export function makeFeatured() {
  let p = makeProject({ title: '三国の渡し場', granularity: 'day', startYear: 230, startMonth: 4, startDay: 1, stepCount: 18, countryCount: 3 })
  p = { ...p, stepSeconds: .9, durationKeys: [{ t: 0, seconds: .9 }, { t: 6, seconds: 1.2 }, { t: 12, seconds: .9 }],
    eras: ['一通の書簡', '渡し場の会談', '開かれた市'].map((name, i) => ({ id: 'era' + i, name, start: i * 6, end: (i + 1) * 6 })),
    captions: [
      '渇いた春。蜀から呉へ、船を貸してほしいと書簡が届く。',
      '渡し場で二人が会う。蜀は紙を、呉は船を持ち寄る。',
      '魏からも荷が届いた。境の渡し場に、小さな市が立つ。',
    ].map((text, i) => ({ id: 'cap' + i, text, start: i * 6, end: (i + 1) * 6 })) }
  for (const [i, [name, color, x, y, first, last]] of ([
    ['魏', '#4b7595', 82, 25, 60, 53],
    ['蜀', '#547e68', 49, 53, 48, 63],
    ['呉', '#ac6655', 115, 52, 58, 52],
  ] as const).entries()) {
    p = upsertCountryKey(p, 'c' + i, 0, { name, color, seed: { x, y }, power: first })
    p = upsertCountryKey(p, 'c' + i, 14, { power: last })
  }
  const cast: string[] = []
  for (const [name, x, y, x2, y2] of [['季青', 41, 48, 55, 57], ['陸舟', 122, 48, 101, 58]] as const) {
    const add = addWarlord(p); cast.push(add.id)
    p = updateWarlord(add.project, add.id, { name, icon: cast.length === 1 ? reedSeal : sailSeal })
    p = placeAt(p, { type: 'warlord', id: add.id }, 0, { x, y }, .86)
    p = placeAt(p, { type: 'warlord', id: add.id }, 7, { x: x2, y: y2 }, .86)
  }
  p = addRelation(p, cast[0], cast[1], 'trust', 6)
  const event = addEvent(p, 'alliance', 12, { x: 80, y: 34 })
  p = updateEvent(event.project, event.id, { label: '市が開く' })
  return p
}
