import { execFileSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function readChangeLog() {
  try {
    return execFileSync('git', [
      'log', '--date=iso-strict',
      '--pretty=format:%H%x1f%cI%x1f%s%x1f%an%x1e',
    ], { encoding: 'utf8' })
      .split('\x1e')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const [hash, date, title, author] = entry.split('\x1f')
        return { hash, date, title, author }
      })
  } catch {
    return []
  }
}

export default defineConfig({
  plugins: [react()],
  base: '/controlFreq/',
  define: {
    __APP_CHANGE_LOG__: JSON.stringify(readChangeLog()),
  },
})
