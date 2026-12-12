import { describe, expect, it } from 'vitest'
import { META, minimalSynoptic, sources, synoptic } from './fixtures'
import { buildDiagram } from './diagram'
import { displayReading, sourceRows, trendRange, sourceSummary, inventoryMatches, lastReasonChange } from './healthDisplay'

describe('Health evidence', () => {
  it('distinguishes stale, missing, partial and fresh data without changing the verdict', () => {
    const syn = synoptic()
    expect(displayReading(syn, META).label).toBe('Normal')
    expect(displayReading(syn, { ...META, stale: true }).label).toBe('Stale data')
    expect(displayReading(syn, { ...META, observedAt: null }).label).toBe('Time unknown')
    expect(displayReading(syn, { ...META, ok: false }).label).toBe('Partial data')
    expect(displayReading(minimalSynoptic(), META).label).toBe('Unavailable')
    expect(displayReading(synoptic({verdict: undefined}), META).label).toBe('Unavailable')
  })
  it('keeps excluded sources out of fresh counts and unknown counts out of sums', () => {
    const syn = synoptic()
    const inventory = sources([{id:'off', pages: 0}, {id:'mission-control', pages: 7}])
    const rows = buildDiagram(syn, inventory).sources
    expect(sourceSummary(rows)).toBe('2/3 fresh · 1 sync off')
    expect(sourceRows(rows, '', 'pages').map(r => r.pages)).toEqual([7, 0, null])
    expect(sourceRows(rows, 'MISSION-', 'name').map(r => r.id)).toEqual(['mission-control'])
    expect(inventoryMatches(syn, inventory)).toBe(false)
    const complete = sources(rows.map(r=>({id:r.id,pages:1,chunks:2})))
    expect(inventoryMatches(syn, complete)).toBe(true)
    expect(inventoryMatches(syn, {...complete,meta:{...META, observedAt:'2026-11-11T07:00Z'}})).toBe(false)
  })
  it('does not borrow a sync time from a different inventory or count missing values as complete', () => {
    const syn = synoptic()
    const source = syn.sources[0].items[0]
    source.lastSyncAt = null
    const inventory = sources(syn.sources.flatMap(g => g.items.map(i => ({id: i.id, pages: 2, lastSyncAt: META.observedAt}))))
    expect(inventoryMatches(syn, inventory)).toBe(false)
    const older = { ...inventory, meta: { ...META, observedAt: '2026-10-11T08:00Z' } }
    expect(buildDiagram(syn, older).sources.find(row => row.id === source.id)?.lastSyncAt).toBeNull()
  })
  it('orders real time points and never fabricates a trend or a zero', () => {
    expect(trendRange([{t:1,v:1}])).toBeNull()
    const range = trendRange([{t:4,v:0},{t:1,v:5},{t:2,v:NaN}])
    expect(range).toMatchObject({low:0,high:5,last:{t:4,v:0}})
  })
  it('only attributes a change when consecutive recorded verdicts support it', () => {
    const snap = (day:number, text?:string) => ({capturedAt:'2026-11-0'+day+'T09:00Z', verdict:{state:'warning',reasons:text?[{elementId:'a',state:'warning',text}]:[]}})
    expect(lastReasonChange([snap(3,'b'),snap(2,'b'),snap(1,'a')], 'a')).toEqual({at:snap(2).capturedAt, text:'b'})
    expect(lastReasonChange([snap(3,'b'),snap(2,'b')], 'a')).toBeNull()
    expect(lastReasonChange([snap(3,'b'),snap(2)], 'else')).toBeNull()
  })
})
