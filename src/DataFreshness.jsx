import { useEffect, useState } from 'react'
import { Frown, Meh, Smile } from 'lucide-react'
import { dataFreshness } from './dataFreshness.js'

export default function DataFreshness({ data, status }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const updatedAt = data.dataUpdatedAt || data.generatedAt
  const freshness = status === 'ready' ? dataFreshness(updatedAt, now)
    : { tone: status === 'loading' ? 'yellow' : 'red', face: status === 'loading' ? 'neutral' : 'sad',
      label: status === 'loading' ? 'Loading latest data…' : 'Live data unavailable — showing example data' }
  const Face = { happy: Smile, neutral: Meh, sad: Frown }[freshness.face]
  const date = new Date(updatedAt)
  const validDate = !Number.isNaN(date.valueOf())

  return <section className={`data-freshness ${freshness.tone}`} role="status" aria-live="polite">
    <Face size={26} aria-hidden="true" />
    <div><b>{freshness.label}</b>
      {status === 'ready' && validDate && <span>Last data refresh: <time dateTime={updatedAt}>{date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>{freshness.ageDays !== undefined && ` · ${freshness.ageDays === 0 ? 'today' : `${freshness.ageDays} day${freshness.ageDays === 1 ? '' : 's'} ago`}`}</span>}
      <small>Freshness: green ≤7 days · yellow 8–30 days · red &gt;30 days. Based on data refreshes.</small>
    </div>
  </section>
}
