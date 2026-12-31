import { describe, expect, it } from 'vitest'

import {
  buildReportData,
  isReportDay,
  reportCsv,
  reportFileName,
  reportHtml,
  sprintsOverlapping,
  type CompletedItem
} from './metricsReport.js'

const localIso = (year: number, month: number, day: number, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).toISOString()

const item = (number: number, title: string, closedAt: string, extra: Partial<CompletedItem> = {}): CompletedItem => ({
  number,
  title,
  closedAt,
  ...extra
})

describe('buildReportData', () => {
  it('buckets by the local day, even late in the evening', () => {
    const data = buildReportData({
      items: [item(1, 'Late', localIso(2026, 6, 9, 23, 50)), item(2, 'Early', localIso(2026, 6, 10, 0, 10))],
      today: '2026-06-10'
    })
    expect(data.days.map((day) => [day.day, day.items.map((entry) => entry.number)])).toEqual([
      ['2026-06-09', [1]],
      ['2026-06-10', [2]]
    ])
  })

  it('sorts out-of-order items by day, then by ticket number', () => {
    const items = [item(9, 'C', localIso(2026, 7, 2)), item(3, 'B', localIso(2026, 7, 2)), item(5, 'A', localIso(2026, 7, 1))]
    const data = buildReportData({ items, today: '2026-07-02' })
    expect(data.days.map((day) => [day.day, day.items.map((entry) => entry.number)])).toEqual([
      ['2026-07-01', [5]],
      ['2026-07-02', [3, 9]]
    ])
  })

  it('dates an item by its PR merge before its close', () => {
    const merged = item(1, 'Merged', localIso(2026, 6, 12), { pullRequestMergedAt: localIso(2026, 6, 10) })
    const data = buildReportData({ items: [merged], today: '2026-06-12' })
    expect(data.days.find((day) => day.items.length > 0)?.day).toBe('2026-06-10')
  })

  it('keeps the range inclusive and open-ended on an unset side', () => {
    const items = [1, 5, 9].map((day) => item(day, `Item ${day}`, localIso(2026, 7, day)))
    const numbersFor = (start?: string, end?: string) =>
      buildReportData({ items, start, end, today: '2026-07-20' }).days.flatMap((day) => day.items.map((entry) => entry.number))
    expect(numbersFor()).toEqual([1, 5, 9])
    expect(numbersFor('2026-07-05')).toEqual([5, 9])
    expect(numbersFor(undefined, '2026-07-05')).toEqual([1, 5])
    expect(numbersFor('2026-07-05', '2026-07-05')).toEqual([5])
  })

  it('fills empty days with zero for the chart but leaves them out of the tables', () => {
    const data = buildReportData({
      items: [item(1, 'One', localIso(2026, 7, 1)), item(2, 'Two', localIso(2026, 7, 4))],
      pullRequests: { openedAt: [localIso(2026, 7, 2)], mergedAt: [localIso(2026, 7, 2), localIso(2026, 7, 3)] },
      today: '2026-07-04'
    })
    expect(data.days.map((day) => [day.day, day.items.length, day.opened, day.merged])).toEqual([
      ['2026-07-01', 1, 0, 0],
      ['2026-07-02', 0, 1, 1],
      ['2026-07-03', 0, 0, 1],
      ['2026-07-04', 1, 0, 0]
    ])
    expect(reportCsv(data).trim().split('\n')).toEqual(['Day,Items,Summary', '2026-07-01,1,One', '2026-07-04,1,Two'])
  })

  it('runs to today when no end is set', () => {
    const data = buildReportData({ items: [item(1, 'One', localIso(2026, 7, 1))], today: '2026-07-03' })
    expect(data.range).toEqual({ start: '2026-07-01', end: '2026-07-03' })
  })
})

describe('sprintsOverlapping', () => {
  it('counts 14-day sprints from the first commit', () => {
    const sprints = sprintsOverlapping('2026-06-09', { start: '2026-06-22', end: '2026-06-23' })
    expect(sprints).toEqual([
      { number: 1, start: '2026-06-09', end: '2026-06-22' },
      { number: 2, start: '2026-06-23', end: '2026-07-06' }
    ])
  })

  it('puts day 1 and day 14 in the same sprint', () => {
    expect(sprintsOverlapping('2026-06-09', { start: '2026-06-09', end: '2026-06-09' }).map((s) => s.number)).toEqual([1])
    expect(sprintsOverlapping('2026-06-09', { start: '2026-06-22', end: '2026-06-22' }).map((s) => s.number)).toEqual([1])
  })
})

describe('reportCsv', () => {
  it('quotes commas, quotes and newlines and joins titles with semicolons', () => {
    const day = localIso(2026, 8, 1)
    const data = buildReportData({
      items: [item(1, 'Fix a, b', day), item(2, 'Say "hi"', day), item(3, 'Two\nlines', day)],
      today: '2026-08-01'
    })
    expect(reportCsv(data)).toBe('Day,Items,Summary\n2026-08-01,3,"Fix a, b; Say ""hi""; Two\nlines"\n')
  })

  it('keeps a title that starts like a formula from running in a spreadsheet', () => {
    const day = localIso(2026, 8, 1)
    const data = buildReportData({ items: [item(1, '=HYPERLINK("x")', day)], today: '2026-08-01' })
    expect(reportCsv(data)).toBe('Day,Items,Summary\n2026-08-01,1,"\'=HYPERLINK(""x"")"\n')
  })
})

describe('reportHtml', () => {
  const data = buildReportData({
    items: [
      item(7, '<script>alert(1)</script>', localIso(2026, 8, 1), { pullRequestUrl: 'https://github.com/o/r/pull/42' }),
      item(8, 'Plain', localIso(2026, 8, 3))
    ],
    pullRequests: { openedAt: [], mergedAt: [] },
    firstCommitDay: '2026-07-28',
    today: '2026-08-03'
  })

  it('escapes titles and lists ticket and PR numbers', () => {
    const html = reportHtml(data, 'A & B')
    expect(html).not.toContain('<script>alert')
    expect(html).toContain('A &amp; B — Completed work report')
    expect(html).toContain('#7 &lt;script&gt;alert(1)&lt;/script&gt; — PR #42')
    expect(html).toContain('<li>#8 Plain</li>')
  })

  it('totals the items and draws all three series with sprint bands', () => {
    const html = reportHtml(data, 'Project')
    expect(html).toMatch(/<th>Total<\/th><th class="count">2<\/th>/)
    expect(html.match(/<polyline/g)).toHaveLength(3)
    expect(html).toContain('stroke-dasharray="6 4"')
    expect(html).toContain('PRs merged')
    expect(html).toContain('Sprint 1 · Jul 28 – Aug 10')
  })

  it('names the requested range', () => {
    const rangeOf = (start?: string, end?: string, items = [item(1, 'One', localIso(2026, 8, 1))]) => {
      const html = reportHtml(buildReportData({ items, start, end, today: '2026-08-03' }), 'Project')
      return html.match(/<p class="range">(.*?)<\/p>/)?.[1]
    }
    expect(rangeOf()).toBe('All time')
    expect(rangeOf('2026-07-30')).toBe('Jul 30, 2026 – Aug 3, 2026')
    expect(rangeOf(undefined, '2026-08-02')).toBe('Aug 1, 2026 – Aug 2, 2026')
    expect(rangeOf(undefined, '2026-08-02', [])).toBe('Until Aug 2, 2026')
  })

  it('says so when nothing was completed instead of drawing a chart', () => {
    const html = reportHtml(buildReportData({ items: [], today: '2026-08-03' }), 'Project')
    expect(html).toContain('<p>No completed items.</p>')
    expect(html).not.toContain('<svg')
  })

  it('centres a single day in the chart', () => {
    const oneDay = buildReportData({ items: [item(1, 'One', localIso(2026, 8, 3))], today: '2026-08-03' })
    const html = reportHtml(oneDay, 'Project')
    expect(html).toContain('<polyline points="372,34"')
    expect(html).not.toContain('NaN')
  })

  it('adds the year to chart dates only when the range crosses one', () => {
    const crossing = buildReportData({ items: [], start: '2025-12-31', end: '2026-01-01', today: '2026-01-01' })
    expect(reportHtml(crossing, 'Project')).toContain('class="tick">Dec 31, 2025</text>')
    expect(reportHtml(data, 'Project')).toContain('class="tick">Aug 1</text>')
  })

  it('shortens sprint labels and thins day labels over a long range', () => {
    const year = buildReportData({ items: [], firstCommitDay: '2026-01-01', start: '2026-01-01', end: '2026-12-31', today: '2026-12-31' })
    const html = reportHtml(year, 'Project')
    expect(html).toContain('class="sprint-label">S1</text>')
    expect(html).not.toContain('Sprint 1 ·')
    expect(html.match(/text-anchor="middle" class="tick"/g)).toHaveLength(10)
  })

  it('draws only the items line with a note when PR data is missing', () => {
    const withoutPrs = { ...data, hasPullRequests: false }
    const html = reportHtml(withoutPrs, 'Project', 'No GitHub repo')
    expect(html.match(/<polyline/g)).toHaveLength(1)
    expect(html).toContain('PR data unavailable: No GitHub repo')
  })
})

describe('report inputs', () => {
  it('accepts only real calendar days', () => {
    expect(isReportDay('2026-02-28')).toBe(true)
    expect(isReportDay('2026-02-30')).toBe(false)
    expect(isReportDay('2026-2-1')).toBe(false)
    expect(isReportDay(20260201)).toBe(false)
  })

  it('names the file after the project and range', () => {
    expect(reportFileName('My Project', 'pdf', '2026-06-09')).toBe('My-Project-report-2026-06-09_all.pdf')
    expect(reportFileName('tracker', 'csv')).toBe('tracker-report-all_all.csv')
  })
})
