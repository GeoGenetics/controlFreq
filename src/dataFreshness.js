const DAY = 24 * 60 * 60 * 1000

export function dataFreshness(updatedAt, now = Date.now()) {
  const timestamp = Date.parse(updatedAt)
  if (!Number.isFinite(timestamp) || timestamp > now) {
    return { tone: 'red', face: 'sad', label: 'Data refresh date unavailable' }
  }
  const ageDays = Math.floor((now - timestamp) / DAY)
  if (ageDays < 8) return { tone: 'green', face: 'happy', label: 'Data is up to date', ageDays }
  if (ageDays < 31) return { tone: 'yellow', face: 'neutral', label: 'Data refresh due soon', ageDays }
  return { tone: 'red', face: 'sad', label: 'Data refresh overdue', ageDays }
}
