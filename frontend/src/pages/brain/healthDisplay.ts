import { formatAsOf } from '../../components/ui/asOf'
import { stateLabel, type UiState } from '../../lib/state'
import { parseTime } from '../../lib/time'
import { trendOf } from './bars'
import type { DiagramSource } from './diagram'
import { readPayloadVerdict } from './lib'
import type { GBrainSynoptic, Meta, SourcesReading, TimelineEntry, TrendSeriesPoint } from './types'

export function displayReading(syn: GBrainSynoptic, meta: Meta): { label: string; state: UiState } {
  const state = readPayloadVerdict(syn)?.state ?? 'unavailable'
  if (meta.stale) return { label: 'Stale data', state: state === 'critical' ? state : 'warning' }
  if (state === 'unavailable') return { label: 'Unavailable', state }
  if (parseTime(meta.observedAt) === null) return { label: 'Time unknown', state: 'unavailable' }
  if (!meta.ok && state === 'healthy') return { label: 'Partial data', state: 'unavailable' }
  return { label: stateLabel(state), state }
}

export function inventoryMatches(syn: GBrainSynoptic, reading: SourcesReading | null) {
  if (!reading?.meta.ok || reading.meta.stale || reading.ok === false || !reading.sources?.length) return false
  const time = parseTime(reading.meta.observedAt)
  const items = syn.sources.flatMap(group => group.items)
  const ids = new Set(reading.sources.map(row => row.id))
  return time !== null && items.length === ids.size && ids.size === reading.sources.length
    && new Set(items.map(item => item.id)).size === items.length
    && items.every(item => ids.has(item.id) && parseTime(item.observedAt) === time)
    && reading.sources.every(row => Number.isFinite(row.pages) && Number.isFinite(row.chunks))
}

export function sourceSummary(rows: DiagramSource[]) {
  if (!rows.length) return 'No sources read'
  const fresh = rows.filter(row => row.state === 'healthy').length
  const issues = rows.filter(row => row.state === 'warning' || row.state === 'critical').length
  const off = rows.filter(row => row.syncOff).length
  const unknown = rows.length - fresh - issues - off
  return [fresh + '/' + rows.length + ' fresh', issues && issues + (issues === 1 ? ' needs review' : ' need review'),
    unknown && unknown + ' not read', off && off + ' sync off'].filter(Boolean).join(' · ')
}

export function sourceRows(rows: DiagramSource[], query: string, sort: string) {
  const term = query.trim().toLowerCase()
  const rank = { critical: 0, warning: 1, unavailable: 2, healthy: 3, inactive: 4 }
  return rows.filter(row => row.id.toLowerCase().includes(term)).sort((a, b) => {
    switch (sort) {
      case 'name': return a.id.localeCompare(b.id)
      case 'chunks': return (b.chunks ?? -1) - (a.chunks ?? -1)
      case 'sync': return (parseTime(a.lastSyncAt) ?? Infinity) - (parseTime(b.lastSyncAt) ?? Infinity)
      case 'issues': return rank[a.state] - rank[b.state] || (b.pages ?? -1) - (a.pages ?? -1)
      default: return (b.pages ?? -1) - (a.pages ?? -1)
    }
  })
}

export function trendRange(series?: TrendSeriesPoint[]) {
  const points = trendOf(series)?.sort((a, b) => a.t - b.t)
  if (!points || points[0].t === points[points.length - 1].t) return null
  const values = points.map(point => point.v)
  return { points, low: Math.min(...values), high: Math.max(...values), last: points[points.length - 1] }
}

export function lastReasonChange(entries: Pick<TimelineEntry, 'capturedAt' | 'verdict'>[], id: string) {
  const sorted = [...entries].sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt))
  for (let i = 0; i < sorted.length - 1; i++) {
    const current = sorted[i]
    const previous = sorted[i + 1]
    if (!current.verdict || !previous.verdict) continue
    const reason = current.verdict.reasons.find(r => r.elementId === id)
    const before = previous.verdict.reasons.find(r => r.elementId === id)
    if (reason && (reason.text !== before?.text || reason.state !== before?.state)) {
      return { at: current.capturedAt, text: reason.text }
    }
    if (!reason && before) return { at: current.capturedAt, text: 'No longer listed in the recorded verdict.' }
  }
  return null
}

export function clock(at: string | number | null | undefined, now: number) {
  return formatAsOf(at, now)?.replace(/^as of /, '') ?? 'not read'
}
