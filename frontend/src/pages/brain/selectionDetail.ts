import { alarmAction } from './alarm'
import type { Diagram } from './diagram'
import { lastReasonChange } from './healthDisplay'
import type { BrainData } from './HealthView'
import { describeElement, fmtCount, readerBlockId, sameVocabulary, syncWord, type ElementDetail } from './lib'

export type Selection = { kind: 'reason' | 'element'; id: string }

export function selectionDetail(selection: Selection, data: BrainData, diagram: Diagram): ElementDetail | null {
  const { syn, model, sources, health, timeline, verdict, meta } = data
  const reasonId = selection.kind === 'reason' ? selection.id : null
  const sourceId = reasonId ?? (selection.id.startsWith('source:') ? selection.id.slice(7) : null)
  const group = syn.sources.find(group => group.items.some(item => item.id === sourceId))
  const item = group?.items.find(item => item.id === sourceId)
  const source = diagram.sources.find(row => row.id === sourceId)
  const reader = syn.readers.find(r => r.id === reasonId)
  const id = !reasonId ? selection.id : reader ? readerBlockId(reader.id) : reasonId === 'queue' ? 'queue' : 'core'
  let detail: ElementDetail | null
  if (item && group && source) {
    detail = {
      id: item.id, title: item.id, state: source.state, stateWord: syncWord(item), observedAt: item.observedAt,
      rows: [
        {label:'Group',value:source.groupLabel},
        {label:'Pages',value:fmtCount(source.pages), mono:true,observedAt:sources?.meta.observedAt},
        {label:'Chunks',value:fmtCount(source.chunks),mono:true,observedAt:sources?.meta.observedAt},
        {label:'Last sync',value:'',valueAt:source.lastSyncAt},
        {label:'Behind',value:fmtCount(source.behind),mono:true},
      ],
      items: [], notes: item.reason ? [sameVocabulary(item.reason)] : [],
      actionIds: source.syncOff ? [] : ['preview-sync', 'sync-sources'],
    }
    if (item.id === 'openclaw-memories') detail.notes.push('Stored history is independent of the OpenClaw installation.')
    if (sources?.meta.stale) detail.notes.push('Counts are from the last known inventory.')
  } else {
    detail = describeElement(id, syn, model, { sources, health })
  }
  if (!detail) return null
  if (id.startsWith('group:')) detail.items = []
  if (id === 'queue' && health?.meta.stale) detail.notes.push('Embedding counts are from the last known health check.')
  const related = reasonId ?? sourceId ?? (id === 'queue' ? id : null)
  const reason = verdict.conditions.find(r => r.id === related)
  if (reasonId && !reason) {
    detail.notes.unshift('This issue is no longer listed in the latest reading.')
    detail.actionIds = []
  }
  if (reasonId && reason) {
    detail.state = reason.state
    detail.notes = [reason.text, ...detail.notes.filter(note => !reason.text.toLowerCase().includes(note.replace(/\.$/, '').toLowerCase()))]
    if (reader) {
      detail.notes.push('Check the reader configuration. No live connection was confirmed.')
    } else if (!source) {
      const next = alarmAction(reasonId, data.capabilities)
      detail.actionIds = next ? [next.capability.id] : ['doctor-fast']
      if (id === 'core') {
        detail.rows = detail.rows.filter(row => ['Pages','Chunks','Embedded','Quality'].includes(row.label))
      }
    }
  }
  if (related) {
    const change = lastReasonChange(timeline?.entries ?? [], related)
    detail.rows.unshift({label:'Last recorded change',value:timeline?.entries ? 'None in recent history' : 'History unavailable',
      ...(change ? {valueAt:change.at} : {})})
    if (change && sameVocabulary(change.text).replace(/\.$/, '') !== reason?.text) {
      detail.notes.push('Recorded change · ' + sameVocabulary(change.text))
    }
    if (data.timelineStale) detail.notes.push('History is stale.')
  }
  if (meta.stale) detail.notes.unshift('Last known reading. Refresh before acting.')
  return detail
}
