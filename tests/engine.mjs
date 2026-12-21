import { execFileSync } from 'node:child_process'

export const executablePath =
  process.env.CHROMIUM_PATH ||
  ['chromium', 'chromium-browser', 'google-chrome']
    .map(n => {
      try {
        return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
      } catch {
        return ''
      }
    })
    .find(Boolean)
