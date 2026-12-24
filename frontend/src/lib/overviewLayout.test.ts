import { describe, expect, it } from 'vitest'
import {
  defaultOverviewLayout,
  isDefaultOverviewLayout,
  moveCard,
  moveSection,
  normalizeOverviewLayout,
  OVERVIEW_SECTIONS,
  setCardVisible,
  setSectionVisible,
  visibleOverview,
} from './overviewLayout'

const order = (l: ReturnType<typeof defaultOverviewLayout>) => l.sections.map((s) => s.id)
const cardsOf = (l: ReturnType<typeof defaultOverviewLayout>, id: string) => l.sections.find((s) => s.id === id)!.cards.map((c) => c.id)

describe('overview layout', () => {
  it('defaults to every section and card in the built-in order', () => {
    const l = defaultOverviewLayout()
    expect(order(l)).toEqual(['week', 'trends', 'consistency', 'nutrients', 'body'])
    expect(cardsOf(l, 'trends')).toEqual(OVERVIEW_SECTIONS.trends)
    expect(normalizeOverviewLayout(undefined)).toEqual(l)
    expect(isDefaultOverviewLayout(l)).toBe(true)
  })

  it('survives garbage from sync or an import', () => {
    for (const raw of [null, 42, 'x', [], { sections: 'no' }, { sections: [null, 1, { id: 7 }, { id: 'nope' }] }]) {
      expect(normalizeOverviewLayout(raw)).toEqual(defaultOverviewLayout())
    }
  })

  it('drops duplicates and cards from other sections, appends missing ones', () => {
    const l = normalizeOverviewLayout({
      sections: [
        { id: 'body', cards: [{ id: 'steps' }, { id: 'protein' }, { id: 'steps', hidden: true }, { id: 'unknown' }] },
        { id: 'body', hidden: true, cards: [] },
        { id: 'week', hidden: true },
      ],
    })
    expect(order(l)).toEqual(['body', 'week', 'trends', 'consistency', 'nutrients'])
    expect(cardsOf(l, 'body')).toEqual(['steps', 'scaleWeight', 'bodyFat'])
    expect(l.sections[0].hidden).toBeUndefined()
    expect(l.sections[1]).toEqual({ id: 'week', hidden: true, cards: [{ id: 'weekList' }, { id: 'monthReview' }] })
  })

  it('moves sections and cards (clamped, cards stay in their section)', () => {
    let l = moveSection(defaultOverviewLayout(), 'nutrients', 0)
    expect(order(l)).toEqual(['nutrients', 'week', 'trends', 'consistency', 'body'])
    l = moveSection(l, 'nutrients', 99)
    expect(order(l).at(-1)).toBe('nutrients')
    l = moveCard(l, 'goalProgress', 1)
    expect(cardsOf(l, 'trends')).toEqual(['trendWeight', 'goalProgress', 'expenditure', 'energyBalance', 'balance30'])
    l = moveCard(l, 'trendWeight', -5)
    expect(cardsOf(l, 'trends')[0]).toBe('trendWeight')
  })

  it('hides and shows; an emptied section disappears from the Overview', () => {
    let l = setCardVisible(defaultOverviewLayout(), 'sugars', false)
    l = setSectionVisible(l, 'week', false)
    l = setCardVisible(l, 'weighIns', false)
    l = setCardVisible(l, 'foodLogging', false)
    const v = visibleOverview(l)
    expect(v.map((s) => s.id)).toEqual(['trends', 'nutrients', 'body'])
    expect(v.find((s) => s.id === 'nutrients')!.cards).toEqual(['protein', 'fiber', 'micros', 'macros'])
    expect(isDefaultOverviewLayout(l)).toBe(false)
    l = setSectionVisible(l, 'week', true)
    l = setCardVisible(setCardVisible(setCardVisible(l, 'sugars', true), 'weighIns', true), 'foodLogging', true)
    expect(isDefaultOverviewLayout(l)).toBe(true)
  })
})
