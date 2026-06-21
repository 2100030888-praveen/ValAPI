const fs = require('fs')
const path = require('path')

const DATA_DIR = path.join(__dirname, 'data')
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json')

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR)
  if (!fs.existsSync(LEADERBOARD_FILE)) fs.writeFileSync(LEADERBOARD_FILE, '[]')
}

function readAll() {
  ensureDir()
  try {
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf8')
    return JSON.parse(raw || '[]')
  } catch (e) {
    return []
  }
}

function writeAll(items) {
  ensureDir()
  fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(items, null, 2))
}

module.exports = {
  getTop(limit = 10) {
    const items = readAll()
    items.sort((a, b) => b.score - a.score)
    return items.slice(0, limit)
  },
  recordScore(playerId, username, score) {
    const items = readAll()
    const idx = items.findIndex(i => i.playerId === playerId)
    if (idx >= 0) {
      items[idx].score = Math.max(items[idx].score, score)
      items[idx].username = username
    } else {
      items.push({ playerId, username, score })
    }
    writeAll(items)
    return true
  }
}
