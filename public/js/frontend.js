const canvas = document.querySelector('canvas')
const c = canvas.getContext('2d')

const socket = io()

const scoreEl = document.querySelector('#scoreEl')
const scoreByPlayer = {}

const devicePixelRatio = window.devicePixelRatio || 1

canvas.width = 1024 * devicePixelRatio
canvas.height = 574 * devicePixelRatio

c.scale(devicePixelRatio, devicePixelRatio)

const x = canvas.width / 2
const y = canvas.height / 2

const frontEndPlayers = {}
const frontEndProjectiles = {}

function renderExternalLeaderboard(leaderboard) {
  const leaderboardDiv = document.querySelector('#playerLabels')
  if (!leaderboardDiv) return

  leaderboardDiv.innerHTML = ''
  leaderboard.forEach((player) => {
    const entry = document.createElement('div')
    entry.textContent = `${player.username}: ${player.score}`
    leaderboardDiv.appendChild(entry)
  })
}

async function fetchLeaderboardViaApi() {
  try {
    const response = await axios.get('/api/leaderboard')
    if (response.status === 200 && response.data?.leaderboard) {
      renderExternalLeaderboard(response.data.leaderboard)
    }
  } catch (error) {
    console.warn('Leaderboard API error', error)
  }
}

function renderSessionNames(sessionNames) {
  const sessionNamesDiv = document.querySelector('#sessionNames')
  if (!sessionNamesDiv) return

  if (!sessionNames || sessionNames.length === 0) {
    sessionNamesDiv.textContent = '(none)'
    return
  }

  sessionNamesDiv.textContent = sessionNames.join(', ')
}

async function fetchSessionNamesViaApi() {
  try {
    const response = await axios.get('/api/leaderboard/session')
    console.log('Session API response:', response.data)
    const sessionNames = response.data?.sessionNames
    if (Array.isArray(sessionNames)) {
      renderSessionNames(sessionNames)
      return sessionNames
    } else {
      console.warn('sessionNames is not an array:', sessionNames)
      renderSessionNames([])
    }
  } catch (error) {
    console.error('Session leaderboard API error:', error)
    renderSessionNames([])
  }
  return []
}

async function syncScoreViaApi(player) {
  try {
    await axios.post('/api/scores/update', {
      playerId: socket.id,
      username: player.username,
      score: Number(player.score)
    })
  } catch (error) {
    console.warn('Score update API error', error)
  }
}

socket.on('leaderboard', (leaderboard) => {
  renderExternalLeaderboard(leaderboard)
  fetchSessionNamesViaApi().catch(() => {})
})

// Fetch session names on initial connect
socket.on('connect', () => {
  fetchSessionNamesViaApi().catch(() => {})
})

socket.on('updateProjectiles', (backEndProjectiles) => {
  for (const id in backEndProjectiles) {
    const backEndProjectile = backEndProjectiles[id]

    if (!frontEndProjectiles[id]) {
      frontEndProjectiles[id] = new Projectile({
        x: backEndProjectile.x,
        y: backEndProjectile.y,
        radius: 5,
        color: frontEndPlayers[backEndProjectile.playerId]?.color,
        velocity: backEndProjectile.velocity
      })
    } else {
      frontEndProjectiles[id].x += backEndProjectiles[id].velocity.x
      frontEndProjectiles[id].y += backEndProjectiles[id].velocity.y
    }
  }

  for (const frontEndProjectileId in frontEndProjectiles) {
    if (!backEndProjectiles[frontEndProjectileId]) {
      delete frontEndProjectiles[frontEndProjectileId]
    }
  }
})

socket.on('updatePlayers', (backEndPlayers) => {
  for (const id in backEndPlayers) {
    const backEndPlayer = backEndPlayers[id]

    if (!frontEndPlayers[id]) {
      frontEndPlayers[id] = new Player({
        x: backEndPlayer.x,
        y: backEndPlayer.y,
        radius: 10,
        color: backEndPlayer.color,
        username: backEndPlayer.username
      })
    }

    const previousScore = scoreByPlayer[id] ?? 0
    if (id === socket.id && backEndPlayer.score > previousScore) {
      syncScoreViaApi(backEndPlayer)
        .then(() => Promise.all([fetchLeaderboardViaApi(), fetchSessionNamesViaApi()]))
        .catch(() => {})
    }

    scoreByPlayer[id] = backEndPlayer.score

    frontEndPlayers[id].target = {
      x: backEndPlayer.x,
      y: backEndPlayer.y
    }

    if (id === socket.id) {
      document.querySelector('#playerLives').innerHTML = `Lives Remaining: ${backEndPlayer.lives} ♥`

      const lastBackendInputIndex = playerInputs.findIndex((input) => {
        return backEndPlayer.sequenceNumber === input.sequenceNumber
      })

      if (lastBackendInputIndex > -1)
        playerInputs.splice(0, lastBackendInputIndex + 1)

      playerInputs.forEach((input) => {
        frontEndPlayers[id].target.x += input.dx
        frontEndPlayers[id].target.y += input.dy
      })
    }
  }

  for (const id in frontEndPlayers) {
    if (!backEndPlayers[id]) {
      if (id === socket.id) {
        document.querySelector('#usernameForm').style.display = 'block'
      }
      document.querySelector('#playerLives').innerHTML = `Lives Remaining: 0 ♥`
      delete frontEndPlayers[id]
    }
  }
})


let animationId
function animate() {
  animationId = requestAnimationFrame(animate)
  // c.fillStyle = 'rgba(0, 0, 0, 0.1)'
  c.clearRect(0, 0, canvas.width, canvas.height)

  for (const id in frontEndPlayers) {
    const frontEndPlayer = frontEndPlayers[id]

    // linear interpolation
    if (frontEndPlayer.target) {
      frontEndPlayers[id].x += (frontEndPlayers[id].target.x - frontEndPlayers[id].x) * 0.5
      frontEndPlayers[id].y += (frontEndPlayers[id].target.y - frontEndPlayers[id].y) * 0.5
    }
    frontEndPlayer.draw()
  }

  for (const id in frontEndProjectiles) {
    const frontEndProjectile = frontEndProjectiles[id]
    frontEndProjectile.draw()
  }

  // for (let i = frontEndProjectiles.length - 1; i >= 0; i--) {
  //   const frontEndProjectile = frontEndProjectiles[i]
  //   frontEndProjectile.update()
  // }
}

animate()

const keys = {
  w: {
    pressed: false
  },
  a: {
    pressed: false
  },
  s: {
    pressed: false
  },
  d: {
    pressed: false
  }
}

const SPEED = 6
const playerInputs = []
let sequenceNumber = 0
setInterval(() => {
  if (keys.w.pressed) {
    sequenceNumber++
    playerInputs.push({ sequenceNumber, dx: 0, dy: -SPEED })
    // frontEndPlayers[socket.id].y -= SPEED
    socket.emit('keydown', { keycode: 'KeyW', sequenceNumber })
  }

  if (keys.a.pressed) {
    sequenceNumber++
    playerInputs.push({ sequenceNumber, dx: -SPEED, dy: 0 })
    // frontEndPlayers[socket.id].x -= SPEED
    socket.emit('keydown', { keycode: 'KeyA', sequenceNumber })
  }

  if (keys.s.pressed) {
    sequenceNumber++
    playerInputs.push({ sequenceNumber, dx: 0, dy: SPEED })
    // frontEndPlayers[socket.id].y += SPEED
    socket.emit('keydown', { keycode: 'KeyS', sequenceNumber })
  }

  if (keys.d.pressed) {
    sequenceNumber++
    playerInputs.push({ sequenceNumber, dx: SPEED, dy: 0 })
    // frontEndPlayers[socket.id].x += SPEED
    socket.emit('keydown', { keycode: 'KeyD', sequenceNumber })
  }
}, 15)

window.addEventListener('keydown', (event) => {
  if (!frontEndPlayers[socket.id]) return

  switch (event.code) {
    case 'KeyW':
      keys.w.pressed = true
      break

    case 'KeyA':
      keys.a.pressed = true
      break

    case 'KeyS':
      keys.s.pressed = true
      break

    case 'KeyD':
      keys.d.pressed = true
      break

    case 'ArrowUp':
      keys.w.pressed = true
      break

    case 'ArrowLeft':
      keys.a.pressed = true
      break

    case 'ArrowDown':
      keys.s.pressed = true
      break

    case 'ArrowRight':
      keys.d.pressed = true
      break
  }
})

window.addEventListener('keyup', (event) => {
  if (!frontEndPlayers[socket.id]) return

  switch (event.code) {
    case 'KeyW':
      keys.w.pressed = false
      break

    case 'KeyA':
      keys.a.pressed = false
      break

    case 'KeyS':
      keys.s.pressed = false
      break

    case 'KeyD':
      keys.d.pressed = false
      break

    case 'ArrowUp':
      keys.w.pressed = false
      break

    case 'ArrowLeft':
      keys.a.pressed = false
      break

    case 'ArrowDown':
      keys.s.pressed = false
      break

    case 'ArrowRight':
      keys.d.pressed = false
      break
  }
})


document.querySelector('#usernameForm').addEventListener('submit', (event) => {
  event.preventDefault();

  const usernameInput = document.querySelector('#usernameInput');
  const username = usernameInput.value.trim(); // Trim to remove leading and trailing spaces

  const errorMessage = document.getElementById('errorMessage');

  if (username.length >= 1 && username.length <= 10) {
    // Valid username length
    errorMessage.style.display = 'none'; // Hide the error message
    document.querySelector('#usernameForm').style.display = 'none';
    socket.emit('initGame', {
      width: canvas.width,
      height: canvas.height,
      username: username
    });
  } else {
    // Invalid username length, show the error message
    errorMessage.style.display = 'block';
  }
});
