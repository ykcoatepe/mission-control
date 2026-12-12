import { useMemo, useState } from 'react'
import { ElementDrawer } from './ElementDetail'
import { HealthOverview } from './HealthOverview'
import { HistoryTrends } from './HistoryTrends'
import { MaintenancePanel } from './MaintenancePanel'
import { NotesPanel } from './NotesPanel'
import { ReadingsTimeline } from './ReadingsTimeline'
import { SourceList } from './SourceList'
import { buildDiagram } from './diagram'
import { selectionDetail, type Selection } from './selectionDetail'
import { collapseIncidents, currentNotes, recentReadings, type BrainModel, type Verdict } from './lib'
import type {
  GBrainSynoptic, HealthReading, Meta, OperationCapability, SourcesReading, TimelineReading, TrendsReading,
} from './types'
import { useAcknowledgedIncidents } from './useAcknowledged'
import styles from './HealthView.module.css'

export interface BrainData {
  syn: GBrainSynoptic
  model: BrainModel
  verdict: Verdict
  meta: Meta
  health: HealthReading | null | undefined
  sources: SourcesReading | null
  timeline: TimelineReading | null
  timelineStale: boolean
  trends: TrendsReading | null
  capabilities: OperationCapability[] | null
}

export function HealthView({ data, running, onRun }: {
  data: BrainData
  running: string | null
  onRun: (action: OperationCapability) => void
}) {
  const { syn, verdict, sources, timeline, capabilities, trends } = data
  const [selection, setSelection] = useState<Selection | null>(null)
  const [groupId, setGroupId] = useState<string | null>(null)
  const { acknowledged, acknowledge } = useAcknowledgedIncidents()
  const diagram = useMemo(() => buildDiagram(syn, sources), [syn, sources])
  const group = diagram.groups.find(g => g.id === groupId)
  const detail = selection ? selectionDetail(selection, data, diagram) : null
  const recovered = collapseIncidents(timeline?.incidentBanners, acknowledged)
  const notes = currentNotes(verdict)
  const entries = useMemo(() => timeline?.entries?.slice().sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt)), [timeline])
  const rows = recentReadings(entries, 6, { state: syn.verdict?.state ?? 'unavailable', observedAt: data.meta.observedAt })
  const showNotes = notes.action.length || notes.info.length || recovered.length
  const inspect = (id: string) => setSelection({kind:'reason', id})
  const select = (id: string) => setSelection({kind:'element', id})
  const chooseGroup = (id: string | null) => {
    setGroupId(id)
    requestAnimationFrame(() => {
      const list = document.getElementById('source-list')
      list?.focus({preventScroll:true})
      list?.scrollIntoView?.({block:'start'})
    })
  }

  return (
    <div className={styles.root}>
      <HealthOverview data={data} diagram={diagram} groupId={group?.id ?? null}
        onSelect={select} onInspect={inspect} onGroup={chooseGroup}/>
      <HistoryTrends trends={trends}/>
      <div className={showNotes ? styles.log : undefined}>
        <ReadingsTimeline rows={rows} retained={timeline?.retainedEntryCount ?? null}
          observedAt={timeline?.meta?.observedAt ?? null} stale={data.timelineStale}
          readable={timeline !== null && timeline.entries !== null}/>
        {!!showNotes && <NotesPanel notes={notes} recovered={recovered} onInspect={inspect} stale={data.meta.stale}
          onAcknowledge={() => acknowledge(recovered.map(entry => entry.key))}/>}
      </div>
      <SourceList key={group?.id ?? 'all'} diagram={diagram} data={data} group={group}
        onReset={() => chooseGroup(null)} onSelect={select}/>
      <MaintenancePanel capabilities={capabilities} running={running} onRun={onRun}/>
      <ElementDrawer detail={detail} capabilities={capabilities} running={running}
        onClose={() => setSelection(null)} onRun={action => { setSelection(null); onRun(action) }}/>
    </div>
  )
}
