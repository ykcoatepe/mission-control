import { useState, type KeyboardEvent } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button, DataTable, SearchInput, Select, StateMark, TimeAgo, type DataTableColumn } from '../../components/ui'
import { useNow } from '../../lib/useNow'
import { type Diagram, type DiagramGroup, type DiagramSource } from './diagram'
import { fmtCount, sameVocabulary, syncWord } from './lib'
import { clock, inventoryMatches, sourceRows } from './healthDisplay'
import type { BrainData } from './HealthView'
import styles from './SourceList.module.css'

export function SourceList({diagram, data, group, onSelect, onReset}: {
  diagram: Diagram
  data: BrainData
  group?: DiagramGroup
  onSelect: (id: string) => void
  onReset: () => void
}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('issues')
  const now = useNow()
  const { syn, sources } = data
  const items = group?.sources ?? diagram.sources
  const visible = sourceRows(items, query, sort)
  const max = Math.max(0, ...diagram.sources.map(row => row.pages ?? 0))
  const complete = inventoryMatches(syn, sources)
  const reasons = new Map(syn.sources.flatMap(group => group.items.map(item => [item.id, item.reason] as const)))
  const stamp = clock(sources?.meta.observedAt, now)
  const scale = max ? 'Page scale 0–' + fmtCount(max) + ' · Same scale for all groups' : 'No positive page counts'
  const onKey = (event: KeyboardEvent) => {
    if (!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Home','End'].includes(event.key) || !(event.target instanceof HTMLButtonElement)) return
    const names = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('tbody button')]
    const index = names.indexOf(event.target)
    if (index < 0) return
    event.preventDefault()
    const step = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? names.length - 1 : index + step
    names[Math.max(0, Math.min(names.length - 1, next))].focus()
  }
  const columns: DataTableColumn<DiagramSource>[] = [
    {key:'source', header:'Source', width:'30%', cell: row =>
      <button className={styles.name} onClick={() => onSelect('source:' + row.id)} aria-label={'Details for ' + row.id}>
        {row.id}<ChevronRight size={14}/>
      </button>},
    {key:'pages', header:'Pages', align:'end', width:'26%', cell: row =>
      <span className={styles.size} data-tone={row.tone}>
        <span className={styles.track} aria-hidden="true">
          {row.pages !== null && row.pages > 0 && <i style={{width: (100 * row.pages / max) + '%'}}/>}
        </span>
        <span className="mono">{fmtCount(row.pages)}</span>
      </span>},
    {key:'chunks', header:'Chunks', align:'end', mono:true, cell: row => fmtCount(row.chunks)},
    {key:'sync', header:'Last sync', cell: row => <TimeAgo value={row.lastSyncAt} fallback="Not read"/>},
    {key:'issue', header:data.meta.stale ? 'Last known status' : 'Status / issue', width:'21%', cell: row =>
      <span className={styles.issue} data-state={row.state}>
        <StateMark state={row.state}/>{row.syncOff ? 'sync off' : sameVocabulary(reasons.get(row.id) || syncWord(row))}
        {row.behind ? ' · ' + fmtCount(row.behind) + ' behind' : ''}
      </span>},
  ]
  return (
    <section className={styles.list} id="source-list" aria-label="Source inventory" tabIndex={-1} onKeyDown={onKey}>
      <div className={styles.toolbar}>
        <h2 className="caps" aria-live="polite">{group?.label ?? 'All sources'} · {visible.length}/{items.length}</h2>
        {group && <><Button size="sm" onClick={onReset}>All sources</Button>
          <Button size="sm" onClick={() => onSelect(group.blockId)}>Group details</Button></>}
        <SearchInput label="Search sources" value={query} onChange={setQuery} className={styles.search}/>
        <Select aria-label="Sort sources" value={sort} onChange={e => setSort(e.target.value)} options={[
          {value:'issues',label:'Issues first'}, {value:'pages',label:'Most pages'}, {value:'chunks',label:'Most chunks'},
          {value:'name',label:'Name A–Z'}, {value:'sync',label:'Oldest sync'},
        ]}/>
      </div>
      <p className={styles.caption}>
        {diagram.pagesUnread ? 'Page and chunk counts unavailable' :
          <>{scale} · Counts at {stamp}{sources?.meta.stale && ' (stale)'}
          {!complete && ' · Separate or partial inventory. Totals may differ.'}</>}
        {items.some(row => row.id === 'openclaw-memories') && ' · openclaw-memories is stored history.'}
      </p>
      <DataTable caption="Sources by size and sync status" columns={columns} rows={visible} rowKey={r => r.id}
        maxHeight="none" empty={items.length ? 'No sources match this search.' : 'No sources to display.'}/>
    </section>
  )
}
