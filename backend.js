const express = require('express')
const app = express()
const valkey = require('valkey')
const db = require('./db')

// socket.io setup
const http = require('http')
const server = http.createServer(app)
const { Server } = require('socket.io')
const io = new Server(server, { pingInterval: 2000, pingTimeout: 5000 })

const port = 4000

// Use Valkey caching for leaderboard lookups.
// `getLeaderboard()` caches the result from `db.getTop(10)` for 5 seconds.
// When the score data changes, we invalidate this namespace so the next request fetches fresh data.
const getLeaderboard = valkey.cached(async () => {
  return db.getTop(10)
}, { namespace: 'leaderboard', ttl: 5000 })

async function broadcastLeaderboard() {
  try {
    const leaderboard = await getLeaderboard()
    io.emit('leaderboard', leaderboard)
  } catch (err) {
    io.emit('leaderboard', [])
  }
}

app.use(express.static('public'))

app.get('/', (req, res) => {
  res.sendFile(__dirname + '/index.html')
})

app.get('/api/leaderboard', async (req, res) => {
  try {
    const leaderboard = await getLeaderboard()
    return res.json({ leaderboard })
  } catch (err) {
    return res.status(500).json({ error: 'Unable to fetch leaderboard' })
  }
})

app.get('/api/leaderboard/session', async (req, res) => {
  try {
    const leaderboard = await getLeaderboard()
    const sessionIds = new Set(Object.keys(backEndPlayers))
    const sessionNames = leaderboard
      .filter((entry) => sessionIds.has(entry.playerId))
      .map((entry) => entry.username)
    return res.json({ sessionNames })
  } catch (err) {
    return res.status(500).json({ error: 'Unable to fetch session leaderboard names' })
  }
})

app.post('/api/scores/update', express.json(), (req, res) => {
  const { playerId, username, score } = req.body
  if (!playerId || typeof score !== 'number' || !username) {
    return res.status(400).json({ error: 'playerId, username, and score are required' })
  }

  db.recordScore(playerId, username, score)
  valkey.invalidate('leaderboard')
  return res.json({ message: 'score updated' })
})

const backEndPlayers = {}
const backEndProjectiles = {}

const SPEED = 6
const RADIUS = 10
const PROJECTILE_RADIUS = 5
let projectileId = 0
const LIVES = 3

io.on('connection', async (socket) => {
  console.log('a user connected')
  io.emit('updatePlayers', backEndPlayers)

  try {
    const leaderboard = await getLeaderboard()
    socket.emit('leaderboard', leaderboard)
  } catch (err) {
    socket.emit('leaderboard', [])
  }

  socket.on('shoot', ({ x, y, angle }) => {
    projectileId++

    const velocity = {
      x: Math.cos(angle) * 5,
      y: Math.sin(angle) * 5
    }

    backEndProjectiles[projectileId] = {
      x,
      y,
      velocity,
      playerId: socket.id
    }
  })

  socket.on('initGame', ({ username, width, height }) => {
    backEndPlayers[socket.id] = {
      x: 1024 * Math.random(),
      y: 576 * Math.random(),
      color: `hsl(${360 * Math.random()}, 100%, 50%)`,
      sequenceNumber: 0,
      score: 0,
      username,
      lives: LIVES,
    }

    backEndPlayers[socket.id].canvas = {
      width,
      height
    }

    backEndPlayers[socket.id].radius = RADIUS
  })

  socket.on('disconnect', (reason) => {
    console.log(reason)
    delete backEndPlayers[socket.id]
    io.emit('updatePlayers', backEndPlayers)
  })

  socket.on('getLeaderboard', async () => {
    try {
      const leaderboard = await getLeaderboard()
      socket.emit('leaderboard', leaderboard)
    } catch (err) {
      socket.emit('leaderboard', [])
    }
  })

  socket.on('keydown', ({ keycode, sequenceNumber }) => {
    const backEndPlayer = backEndPlayers[socket.id]

    if (!backEndPlayers[socket.id]) return
    backEndPlayers[socket.id].sequenceNumber = sequenceNumber
    switch (keycode) {
      case 'KeyW':
        backEndPlayers[socket.id].y -= SPEED
        break

      case 'KeyA':
        backEndPlayers[socket.id].x -= SPEED
        break

      case 'KeyS':
        backEndPlayers[socket.id].y += SPEED
        break

      case 'KeyD':
        backEndPlayers[socket.id].x += SPEED
        break
    }
    const playerSides = {
      left: backEndPlayer.x - backEndPlayer.radius,
      right: backEndPlayer.x + backEndPlayer.radius,
      top: backEndPlayer.y - backEndPlayer.radius,
      bottom: backEndPlayer.y + backEndPlayer.radius
    }
    if (playerSides.left < 0) {
      backEndPlayers[socket.id].x = backEndPlayer.radius
    }
    if (playerSides.right > 1024) {
      backEndPlayers[socket.id].x = 1024 - backEndPlayer.radius
    }
    if (playerSides.top < 0) {
      backEndPlayers[socket.id].y = backEndPlayer.radius
    }
    if (playerSides.bottom > 576) {
      backEndPlayers[socket.id].y = 576 - backEndPlayer.radius
    }

  })
})

// backend ticker
setInterval(() => {
  // update projectile positions
  for (const id in backEndProjectiles) {
    backEndProjectiles[id].x += backEndProjectiles[id].velocity.x
    backEndProjectiles[id].y += backEndProjectiles[id].velocity.y

    const PROJECTILE_RADIUS = 5
    if (
      backEndProjectiles[id].x - PROJECTILE_RADIUS >=
      backEndPlayers[backEndProjectiles[id].playerId]?.canvas?.width ||
      backEndProjectiles[id].x + PROJECTILE_RADIUS <= 0 ||
      backEndProjectiles[id].y - PROJECTILE_RADIUS >=
      backEndPlayers[backEndProjectiles[id].playerId]?.canvas?.height ||
      backEndProjectiles[id].y + PROJECTILE_RADIUS <= 0
    ) {
      delete backEndProjectiles[id]
      continue
    }

    for (const playerId in backEndPlayers) {
      const backEndPlayer = backEndPlayers[playerId]

      const DISTANCE = Math.hypot(
        backEndProjectiles[id].x - backEndPlayer.x,
        backEndProjectiles[id].y - backEndPlayer.y
      )

      if (
        DISTANCE < PROJECTILE_RADIUS + backEndPlayer.radius &&
        backEndProjectiles[id].playerId !== playerId
      ) {
        const shooterId = backEndProjectiles[id].playerId
        if (backEndPlayers[shooterId]) {
          backEndPlayers[shooterId].score++
          db.recordScore(shooterId, backEndPlayers[shooterId].username, backEndPlayers[shooterId].score)
          valkey.invalidate('leaderboard')
          broadcastLeaderboard()

          backEndPlayers[playerId].lives--;
          if (backEndPlayers[playerId].lives === 0) {
            delete backEndPlayers[playerId];
          }
        }
        delete backEndProjectiles[id]
        break
      }
    }
  }
  io.emit('updateProjectiles', backEndProjectiles)
  io.emit('updatePlayers', backEndPlayers)
}, 15)



server.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})

console.log('server did load')