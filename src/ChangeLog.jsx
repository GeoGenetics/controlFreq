import { Clock3, Database, GitCommit, History } from 'lucide-react'

const formatDate = (value) => {
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleString(undefined, {
    dateStyle: 'medium', timeStyle: 'short',
  })
}

export default function ChangeLog({ entries = [], data }) {
  return <div className="change-log-page">
    <header className="explorer-hero">
      <div><span className="kicker">PROJECT HISTORY</span><h1>Changelog</h1><p>Dated dashboard updates and data refreshes, newest first.</p></div>
      <div className="history-count"><History size={18} /><b>{entries.length}</b><span>commits in repository history</span></div>
    </header>

    <section className="panel data-history-card">
      <Database size={19} />
      <div><span>CURRENT DATASET</span><b>{data?.source || 'Unknown source'}</b><small><Clock3 size={13} />Data refreshed {formatDate(data?.dataUpdatedAt || data?.generatedAt)}</small></div>
    </section>

    <section className="panel change-history">
      <div className="panel-head"><div><span className="kicker">CODE HISTORY</span><h2>Repository commit history</h2><p>Updated automatically on every deployment from main. Times are local to you. Open a commit to see its changes.</p></div></div>
      <ol>{entries.map((entry) => <li key={entry.hash}>
        <i><GitCommit size={14} /></i>
        <div><b>{entry.title}</b><span><time dateTime={entry.date}>{formatDate(entry.date)}</time>{entry.author && <span>{entry.author}</span>}<a href={`https://github.com/GeoGenetics/controlFreq/commit/${entry.hash}`} target="_blank" rel="noreferrer" aria-label={`View commit ${entry.hash.slice(0, 7)}: ${entry.title}`}><code>{entry.hash.slice(0, 7)}</code></a></span></div>
      </li>)}</ol>
      {!entries.length && <div className="analysis-empty">No version history was available in this build.</div>}
    </section>
  </div>
}
