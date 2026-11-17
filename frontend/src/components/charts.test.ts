import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarChart, WaterfallChart } from './BarCharts'
import { DetailChart, GridLines, XAxis } from './charts'

const render = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el)

describe('chart scaffold', () => {
  it('grid lines carry their value inside on the left', () => {
    expect(render(createElement(GridLines, { ticks: [0, 50], y: (v: number) => 100 - v, width: 200, format: (v: number) => `${v} kg` }))).toBe(
      '<g><line x1="0" x2="200" y1="100" y2="100" class="stroke-line" stroke-width="1"></line><text x="4" y="96" class="fill-muted text-micro tabular-nums">0 kg</text></g>' +
        '<g><line x1="0" x2="200" y1="50" y2="50" class="stroke-line" stroke-width="1"></line><text x="4" y="46" class="fill-muted text-micro tabular-nums">50 kg</text></g>',
    )
  })

  it('x axis: baseline 28 px above the bottom, first label left-, last right-aligned', () => {
    const labels = [10, 20, 30].map((x, k) => ({ key: k, x, text: `L${k}` }))
    expect(render(createElement(XAxis, { width: 200, height: 300, labels }))).toBe(
      '<line x1="0" x2="200" y1="272" y2="272" class="stroke-line" stroke-width="1"></line>' +
        '<text x="10" y="292" text-anchor="start" class="fill-muted text-micro">L0</text>' +
        '<text x="20" y="292" text-anchor="middle" class="fill-muted text-micro">L1</text>' +
        '<text x="30" y="292" text-anchor="end" class="fill-muted text-micro">L2</text>',
    )
  })

  it('every large chart shows "No data yet" at its height without data', () => {
    const empty = '<div class="grid place-items-center text-label text-muted" style="height:200px">No data yet</div>'
    expect(render(createElement(BarChart, { dates: [], stacks: [], format: String, height: 200 }))).toBe(empty)
    expect(render(createElement(DetailChart, { dates: [], main: { values: [], color: 'var(--color-trend)' }, format: String, height: 200 }))).toBe(empty)
  })

  it('the waterfall prints plain tick values and week labels below the baseline', () => {
    const html = render(createElement(WaterfallChart, { wf: { start: 4, current: 2, steps: [] }, color: 'var(--color-trend)', direction: 'lose' }))
    expect(html).toContain('class="fill-muted text-micro tabular-nums">0</text>')
    expect(html).toContain('text-anchor="start" class="fill-muted text-micro">Week 0</text>')
    expect(html).toContain('text-anchor="end" class="fill-muted text-micro">This Week</text>')
  })
})
