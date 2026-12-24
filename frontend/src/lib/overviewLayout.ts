/**
 * Layout of the Overview below its fixed head (day card, up next, weekly report): which sections are shown in
 * which order, and which cards inside each section. Cards stay in their own section (headings and "See all" keep
 * matching their content); only the order and visibility change. Stored as `settings.overviewLayout` (synced);
 * absent = the default below.
 */

export const OVERVIEW_SECTIONS = {
  week: ['weekList', 'monthReview'],
  trends: ['trendWeight', 'expenditure', 'energyBalance', 'goalProgress', 'balance30'],
  consistency: ['weighIns', 'foodLogging'],
  nutrients: ['protein', 'fiber', 'sugars', 'micros', 'macros'],
  body: ['scaleWeight', 'bodyFat', 'steps'],
} as const

export type OverviewSectionId = keyof typeof OVERVIEW_SECTIONS
export type OverviewCardId = (typeof OVERVIEW_SECTIONS)[OverviewSectionId][number]

export interface OverviewCardLayout {
  id: OverviewCardId
  hidden?: true
}
export interface OverviewSectionLayout {
  id: OverviewSectionId
  hidden?: true
  cards: OverviewCardLayout[]
}
export interface OverviewLayout {
  sections: OverviewSectionLayout[]
}

const SECTION_IDS = Object.keys(OVERVIEW_SECTIONS) as OverviewSectionId[]

/** Cards that span both columns of the tile grid. */
export const WIDE_CARDS: ReadonlySet<OverviewCardId> = new Set<OverviewCardId>(['weekList', 'monthReview', 'balance30'])

export function defaultOverviewLayout(): OverviewLayout {
  return { sections: SECTION_IDS.map((id) => ({ id, cards: OVERVIEW_SECTIONS[id].map((c) => ({ id: c })) })) }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Turns whatever is stored (absent, from an older/newer version, from sync or an import) into a complete layout:
 * unknown ids and duplicates are dropped, a card listed under the wrong section is ignored there, and sections or
 * cards missing from the stored layout are appended in their default order (visible).
 */
export function normalizeOverviewLayout(raw: unknown): OverviewLayout {
  const stored = isObject(raw) && Array.isArray(raw.sections) ? raw.sections : []
  const seen = new Set<string>()
  const sections: OverviewSectionLayout[] = []
  for (const s of stored) {
    if (!isObject(s) || typeof s.id !== 'string' || !(s.id in OVERVIEW_SECTIONS) || seen.has(s.id)) continue
    const id = s.id as OverviewSectionId
    seen.add(id)
    const allowed: readonly string[] = OVERVIEW_SECTIONS[id]
    const seenCards = new Set<string>()
    const cards: OverviewCardLayout[] = []
    for (const c of Array.isArray(s.cards) ? s.cards : []) {
      if (!isObject(c) || typeof c.id !== 'string' || !allowed.includes(c.id) || seenCards.has(c.id)) continue
      seenCards.add(c.id)
      cards.push(c.hidden === true ? { id: c.id as OverviewCardId, hidden: true } : { id: c.id as OverviewCardId })
    }
    for (const c of OVERVIEW_SECTIONS[id]) if (!seenCards.has(c)) cards.push({ id: c })
    sections.push(s.hidden === true ? { id, hidden: true, cards } : { id, cards })
  }
  for (const id of SECTION_IDS) if (!seen.has(id)) sections.push({ id, cards: OVERVIEW_SECTIONS[id].map((c) => ({ id: c })) })
  return { sections }
}

/** True when the layout equals the default (then nothing needs to be stored). */
export function isDefaultOverviewLayout(layout: OverviewLayout): boolean {
  return JSON.stringify(normalizeOverviewLayout(layout)) === JSON.stringify(defaultOverviewLayout())
}

function moveItem<T>(xs: T[], from: number, to: number): T[] {
  if (from < 0 || from >= xs.length) return xs
  const target = Math.max(0, Math.min(xs.length - 1, to))
  if (target === from) return xs
  const next = [...xs]
  const [item] = next.splice(from, 1)
  next.splice(target, 0, item)
  return next
}

/** Moves a section to position `to` (clamped). */
export function moveSection(layout: OverviewLayout, id: OverviewSectionId, to: number): OverviewLayout {
  const l = normalizeOverviewLayout(layout)
  return {
    sections: moveItem(
      l.sections,
      l.sections.findIndex((s) => s.id === id),
      to,
    ),
  }
}

/** Moves a card to position `to` (clamped) inside its own section. */
export function moveCard(layout: OverviewLayout, id: OverviewCardId, to: number): OverviewLayout {
  const l = normalizeOverviewLayout(layout)
  return {
    sections: l.sections.map((s) => {
      const from = s.cards.findIndex((c) => c.id === id)
      return from < 0 ? s : { ...s, cards: moveItem(s.cards, from, to) }
    }),
  }
}

export function setSectionVisible(layout: OverviewLayout, id: OverviewSectionId, visible: boolean): OverviewLayout {
  const l = normalizeOverviewLayout(layout)
  return { sections: l.sections.map((s) => (s.id !== id ? s : visible ? { id: s.id, cards: s.cards } : { ...s, hidden: true })) }
}

export function setCardVisible(layout: OverviewLayout, id: OverviewCardId, visible: boolean): OverviewLayout {
  const l = normalizeOverviewLayout(layout)
  return {
    sections: l.sections.map((s) =>
      s.cards.some((c) => c.id === id) ? { ...s, cards: s.cards.map((c) => (c.id !== id ? c : visible ? { id: c.id } : { id: c.id, hidden: true })) } : s,
    ),
  }
}

/** What the Overview renders: visible sections with their visible cards; a section without visible cards is left out. */
export function visibleOverview(layout: unknown): { id: OverviewSectionId; cards: OverviewCardId[] }[] {
  return normalizeOverviewLayout(layout)
    .sections.filter((s) => !s.hidden)
    .map((s) => ({ id: s.id, cards: s.cards.filter((c) => !c.hidden).map((c) => c.id) }))
    .filter((s) => s.cards.length > 0)
}
