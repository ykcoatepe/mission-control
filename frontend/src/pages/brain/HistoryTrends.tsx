import { Block } from '../../components/ui'
import { useNow } from '../../lib/useNow'
import { parseTime } from '../../lib/time'
import { clock, trendRange } from './healthDisplay'
import { fmtCount } from './lib'
import { QUALITY_NORMAL } from './bars'
import type { TrendsReading, TrendSeriesPoint } from './types'
import styles from './HistoryTrends.module.css'

function Chart({ title, series, start, end, format, now, peak = false }: {
  title: string
  series?: TrendSeriesPoint[]
  start: number | null
  end: number | null
  format: (value: number) => string
  now: number
  peak?: boolean
}) {
  const range = trendRange(series)
  if (!range) return <div className={styles.chart}><h3>{title}</h3><p>Not enough readings</p></div>
  const { low, high, points, last } = range
  const from = start ?? points[0].t
  const to = end ?? last.t
  const x = (t: number) => 2 + (t - from) / Math.max(1, to - from) * 296
  const y = (v: number) => high === low ? 21 : 3 + (high - v) / (high - low) * 36
  const extreme = points.find(p => p.v === (peak ? high : low))!
  const path = points.map(p => x(p.t).toFixed(2) + ',' + y(p.v).toFixed(2)).join(' ')
  return (
    <div className={styles.chart}>
      <h3>{title} <b title={'Recorded at ' + new Date(last.t).toLocaleString()}>{format(last.v)}</b></h3>
      <div className={styles.plot}>
        <svg viewBox="0 0 300 42" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 3H300 M0 21H300 M0 39H300" stroke="var(--line)" fill="none"/>
          <polyline points={path} fill="none" stroke="var(--text-2)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
          <circle cx={x(last.t)} cy={y(last.v)} r="2.5" fill="var(--text-1)" />
        </svg>
        <div className={styles.scale}><span>{format(high)}</span>{high !== low && <span>{format(low)}</span>}</div>
      </div>
      <p>{high === low ? 'No change' : (peak ? 'Peak ' : 'Low ') + format(extreme.v) + ' at ' + clock(extreme.t, now)}
        <span>Last {clock(last.t, now)}</span></p>
    </div>
  )
}

export function HistoryTrends({trends}: {trends: TrendsReading | null}) {
  const now = useNow()
  const common = {start: parseTime(trends?.since), end: parseTime(trends?.until), now}
  const series = trends?.meta.ok ? trends.series : null
  const meta = !series ? 'History unavailable' : [
    trends?.meta.stale && 'Stale history', trends?.partial && 'Partial history',
    common.start && common.end && clock(common.start, now) + ' – ' + clock(common.end, now),
  ].filter(Boolean).join(' · ')
  return (
    <Block title="24-hour trends · recorded readings" meta={meta} padding="none">
      {series ? <div className={styles.charts}>
        <Chart {...common} title={'Quality · normal ' + QUALITY_NORMAL.join('–')} series={series.quality} format={fmtCount}/>
        <Chart {...common} title="Embedding · rounded history" series={series.embeddedPercent} format={v => fmtCount(v) + '%'}/>
        <Chart {...common} title="Queue · total jobs" series={series.queue} format={fmtCount} peak/>
      </div> : <p className={styles.unread}>The history could not be read.</p>}
    </Block>
  )
}
