const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const leaderboardList = document.getElementById('leaderboardList');

let socket;
let gameState = {
  players: [],
  zones: []
};

const keys = {
  ArrowUp: false,
  ArrowDown: false,
  ArrowLeft: false,
  ArrowRight: false
};

const candidatePorts = [8000, 8001];
let currentPortIndex = 0;

function connect() {
  const port = candidatePorts[currentPortIndex];
  socket = new WebSocket(`ws://localhost:${port}/ws`);

  socket.onopen = () => {
    currentPortIndex = 0;
    socket.send(JSON.stringify({
      type: 'join',
      name: `Player-${Math.floor(Math.random() * 90 + 10)}`
    }));
  };

  socket.onclose = () => {
    if (currentPortIndex < candidatePorts.length - 1) {
      currentPortIndex += 1;
      connect();
    }
  };

  socket.onerror = () => {
    if (currentPortIndex < candidatePorts.length - 1) {
      currentPortIndex += 1;
      connect();
    }
  };

  socket.onmessage = (event) => {
    const data = JSON.parse(event.data);

    if (data.type === 'state') {
      gameState = data;
      updateLeaderboard();
    }
  };
}

function sendMove() {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;

  const directionX = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  const directionY = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);

  socket.send(JSON.stringify({
    type: 'move',
    directionX,
    directionY
  }));
}

function drawBackground() {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1e293b';
  for (let x = 0; x < canvas.width; x += 40) {
    ctx.fillRect(x, 0, 1, canvas.height);
  }
  for (let y = 0; y < canvas.height; y += 40) {
    ctx.fillRect(0, y, canvas.width, 1);
  }
}

function drawZones() {
  for (const zone of gameState.zones || []) {
    ctx.fillStyle = zone.owner ? 'rgba(34, 197, 94, 0.18)' : 'rgba(59, 130, 246, 0.12)';
    ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
    ctx.strokeStyle = zone.owner ? '#22c55e' : '#60a5fa';
    ctx.lineWidth = 2;
    ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);
    ctx.fillStyle = 'white';
    ctx.font = '12px sans-serif';
    ctx.fillText(`${zone.id} (${Math.round(zone.progress)}%)`, zone.x + 6, zone.y + 16);
  }
}

function drawPlayers() {
  for (const player of gameState.players || []) {
    ctx.fillStyle = player.color;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'white';
    ctx.font = '12px sans-serif';
    ctx.fillText(player.name, player.x - 20, player.y - 16);
    ctx.fillText(`Score: ${player.score}`, player.x - 18, player.y + 28);
  }
}

function updateLeaderboard() {
  const sortedPlayers = [...(gameState.players || [])].sort((a, b) => b.score - a.score);
  leaderboardList.innerHTML = '';

  sortedPlayers.forEach((player, index) => {
    const item = document.createElement('li');
    item.textContent = `${index + 1}. ${player.name} (${player.score})`;
    leaderboardList.appendChild(item);
  });
}

function draw() {
  drawBackground();
  drawZones();
  drawPlayers();
  updateLeaderboard();
  requestAnimationFrame(draw);
}

window.addEventListener('keydown', (event) => {
  if (keys[event.key] !== undefined) {
    keys[event.key] = true;
  }
});

window.addEventListener('keyup', (event) => {
  if (keys[event.key] !== undefined) {
    keys[event.key] = false;
  }
});

setInterval(sendMove, 50);
connect();
draw();
