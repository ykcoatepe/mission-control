import { useIsFetching, useQuery } from '@tanstack/react-query'
import { ArrowDown, ArrowRight, ChevronRight, Database, Layers, ListTree, Users } from 'lucide-react'
import { type KeyboardEvent } from 'react'
import { Button, StateMark } from '../../components/ui'
import { apiQueryOptions } from '../../lib/hooks'
import { annunciators, SIGNALS_URL, signalsStale, type SignalsEnvelope } from '../../lib/signals'
import { stateLabel, worstState } from '../../lib/state'
import { useNow } from '../../lib/useNow'
import { agoText, coreReadings, embeddedPercent, fmtPercent, type Diagram } from './diagram'
import { clock, displayReading, sourceSummary } from './healthDisplay'
import { fmtCount, startSentence } from './lib'
import { moveFocus, type Direction } from './trackLayout'
import type { BrainData } from './HealthView'
import styles from './HealthOverview.module.css'

type OverviewProps = {
  data: BrainData
  diagram: Diagram
  onSelect: (id: string) => void
  onInspect: (id: string) => void
  onGroup: (id: string) => void
  groupId: string | null
}

function Summary({ data, diagram, onInspect }: Pick<OverviewProps, 'data' | 'diagram' | 'onInspect'>) {
  const now = useNow()
  // Observe the shell's existing cache entry without fetching or scheduling a second poll.
  const signal = useQuery({ ...apiQueryOptions<SignalsEnvelope>(SIGNALS_URL), enabled: false })
  const refreshing = useIsFetching({ queryKey: ['api', '/api/gbrain/synoptic'] }) > 0
  const signals = signal.data?.data
  const shellStale = signalsStale(signal.data, signal.isError)
  const light = annunciators(signals, { loading: signal.isPending, now, stale: shellStale }).find(item => item.id === 'gbrain')
  const { syn, meta, verdict } = data
  const reading = displayReading(syn, meta)
  const actions = verdict.conditions.filter(item => item.kind === 'action' && item.state !== 'inactive')
  const first = actions[0]
  const stamp = clock(meta.observedAt, now)
  const age = agoText(meta.observedAt, now)
  const healthTime = syn.core.observedAt
  const signalTime = signals?.systems?.gbrain?.observedAt
  const differs = light && light.state !== 'reading' && (light.state !== reading.state || light.word === 'stale')
  const stalled = syn.queue.stalled?.value
  const queueNote = first?.id === 'queue' && stalled ? ' · ' + fmtCount(stalled) + ' stalled' : ''
  const last = meta.stale && syn.verdict ? 'Last known status · ' + stateLabel(syn.verdict.state).toLowerCase() + ' · ' : ''
  const message = first ? (syn.verdict?.state === 'unavailable' ? 'GBrain readings are incomplete: ' : '') + startSentence(first.text)
    : meta.stale ? 'Current status is unknown. Refresh to check again.'
    : reading.state === 'healthy' ? (differs ? 'No action in this reading. The top bar updates separately.' : 'No action needed')
    : reading.state === 'inactive' ? 'GBrain is inactive' : 'The current status could not be confirmed'
  return (
    <section className={styles.summary} aria-label="GBrain health" data-state={reading.state}>
      <div className={styles.headline} data-state={reading.state} role={reading.state === 'critical' ? 'alert' : 'status'}>
        <h2><StateMark state={reading.state} />{reading.state === 'healthy' ? 'GBrain is normal' : reading.label}</h2>
        <div className={styles.message}>{last}{message}{queueNote}{actions.length > 1 && ' · +' + (actions.length - 1) + ' in Notes'}</div>
        {first && <Button variant="primary" size="sm" onClick={() => onInspect(first.id)}>Review issue</Button>}
      </div>
      <div className={styles.meta}>
        <span>{meta.stale ? 'Last reading as of' : 'Page reading'} <b>{stamp}</b>{age && ' · ' + age}{refreshing && ' · Refreshing…'}</span>
        <span>Health check <b>{clock(healthTime, now)}</b></span>
        <span>Quality <b>{syn.core.quality?.value == null ? 'not read' : fmtCount(syn.core.quality.value) + '/100'}</b></span>
        <span>{meta.stale ? 'Sources at last reading' : 'Sources'} <b>{sourceSummary(diagram.sources)}</b></span>
        <span title={light?.reason ?? undefined}>Top bar signal <b>{light?.word} · {clock(signalTime, now)}</b>
          {shellStale && light?.word !== 'stale' && ' · stale feed'}</span>
      </div>
    </section>
  )
}

const arrows: Record<string, Direction> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
}

function navigateFlow(event: KeyboardEvent<HTMLDivElement>) {
  const direction = arrows[event.key]
  if (!direction || !(event.target instanceof HTMLButtonElement)) return
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-syn-id]')]
  const positions = buttons.map(button => {
    const { left, top, width, height } = button.getBoundingClientRect()
    return { id: button.dataset.synId!, x: left + width / 2, y: top + height / 2 }
  })
  const next = moveFocus(positions, event.target.dataset.synId!, direction)
  if (!next) return
  event.preventDefault()
  buttons.find(button => button.dataset.synId === next)?.focus()
}

function Junction({ count, reverse = false }: { count: number; reverse?: boolean }) {
  if (!count) return <div />
  return (
    <div className={styles.junction} data-reverse={reverse} aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <g transform={reverse ? 'translate(100 0) scale(-1 1)' : undefined}>
          {Array.from({length:count}, (_, i) => {
            const y = 100 * (i + 0.5) / count
            return <path key={i} d={`M0 ${y} H12 C55 ${y} 40 50 82 50 H100`} vectorEffect="non-scaling-stroke"/>
          })}
        </g>
      </svg>
      <ArrowRight size={16} /><ArrowDown size={16} />
    </div>
  )
}

export function HealthOverview(props: OverviewProps) {
  const { data, diagram, onSelect, onGroup, groupId } = props
  const { syn, model, health } = data
  const now = useNow()
  const [pages, chunks, embedded, , link, sync] = coreReadings(syn, diagram, health, now)
  const queue = syn.queue
  const coverage = embeddedPercent(syn.core)
  return (
    <>
      <Summary {...props} />
      <section aria-label="GBrain flow" className={styles.flow} onKeyDown={navigateFlow}>
        <div className={styles.bank}>
          <h2 className="caps"><ListTree size={16}/>Sources{data.meta.stale && ' · Last known'}</h2>
          <div className={styles.nodes}>
            {!diagram.groups.length && <p>Source inventory unavailable</p>}
            {diagram.groups.map(group => {
              const state = worstState([group.state, ...group.sources.map(row => row.state)])
              return (
                <button key={group.id} data-syn-id={group.blockId} data-tone={group.tone} aria-pressed={groupId === group.id} aria-controls="source-list"
                  onClick={() => onGroup(group.id)}>
                  <span className={styles.key} />
                  <strong>{group.label}</strong>
                  <span className={styles.sub} data-state={state}><StateMark state={state}/>{sourceSummary(group.sources)}</span>
                  <ChevronRight size={14}/>
                </button>
              )
            })}
          </div>
        </div>
        <Junction count={diagram.groups.length} />
        <div className={styles.core}>
          <button className={styles.metrics} data-syn-id="core" onClick={() => onSelect('core')}>
            <span className={styles.coreTitle}><Database size={16}/>GBrain core{data.meta.stale && ' · Last known'} <ChevronRight size={14}/></span>
            <span className={styles.numbers}>
              {[pages, chunks, embedded].map(row => <span key={row.label} data-reading={row.label}>{row.label}<b>{row.value}</b></span>)}
            </span>
            <span className={styles.coverage}>Embedding coverage <b>{coverage === null ? 'not read' : fmtPercent(coverage)}</b></span>
            <span className={styles.meter}>{coverage !== null && <i style={{width:coverage+'%'}}/>}</span>
            <span className={styles.sync}>Last sync <b>{sync.value}</b></span>
            <span className={styles.sync}>Link extraction <b>{health?.meta.stale ? 'Last known · ' : ''}{link.value}</b></span>
          </button>
          <button className={styles.queue} data-syn-id="queue" onClick={() => onSelect('queue')}>
            <span className={styles.coreTitle}><Layers size={15}/>Embedding queue{data.meta.stale && ' · Last known'} <ChevronRight size={14}/></span>
            <span className={styles.jobs}>
              {(['waiting','active','stalled'] as const).map(key =>
                <span key={key} data-state={key === 'stalled' && queue[key]?.value ? queue.state : undefined}>
                  <b>{queue[key]?.value == null ? 'Not read' : fmtCount(queue[key]?.value)}</b> {key}
                </span>)}
            </span>
          </button>
        </div>
        <Junction count={model.readers.length} reverse />
        <div className={styles.bank}>
          <h2 className="caps"><Users size={16}/>Readers{data.meta.stale && ' · Last known'}</h2>
          <div className={styles.nodes}>
            {!model.readers.length && <p>Reader setup unavailable</p>}
            {model.readers.map((reader, i) => (
              <button key={reader.id} data-syn-id={reader.id} data-presence={reader.presence} onClick={() => onSelect(reader.id)}>
                <strong>{reader.label}</strong>
                <span className={styles.sub} data-state={reader.neutral ? undefined : reader.state}>
                  {reader.neutral ? (reader.presence === 'set_up' ? 'Configured' : reader.sub) + ' · Live unknown' : syn.readers[i].observation === 'observed'
                    ? <><StateMark state={reader.state}/>Live · {reader.sub}</> : 'Setup unreadable · Live unknown'}
                </span>
                <ChevronRight size={14}/>
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
