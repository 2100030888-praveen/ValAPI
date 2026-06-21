export function createGameEngine(valkey) {
  const players = new Map();
  const zones = [
    { id: 'zone-1', x: 120, y: 90, width: 140, height: 140, owner: null, progress: 0 },
    { id: 'zone-2', x: 420, y: 210, width: 140, height: 140, owner: null, progress: 0 },
    { id: 'zone-3', x: 720, y: 90, width: 140, height: 140, owner: null, progress: 0 }
  ];

  let tick = 0;

  function broadcastState() {
    const payload = {
      type: 'state',
      tick,
      players: Array.from(players.values()).map((entry) => ({
        id: entry.player.id,
        name: entry.player.name,
        x: entry.player.x,
        y: entry.player.y,
        score: entry.player.score,
        energy: entry.player.energy,
        color: entry.player.color
      })),
      zones: zones.map((zone) => ({
        id: zone.id,
        x: zone.x,
        y: zone.y,
        width: zone.width,
        height: zone.height,
        owner: zone.owner,
        progress: zone.progress
      }))
    };

    for (const entry of players.values()) {
      if (entry.socket.readyState === 1) {
        entry.socket.send(JSON.stringify(payload));
      }
    }

    tick += 1;
  }

  function updateGame() {
    for (const playerEntry of players.values()) {
      const player = playerEntry.player;

      if (player.directionX !== 0 || player.directionY !== 0) {
        player.x += player.directionX * player.speed;
        player.y += player.directionY * player.speed;
      }

      player.x = Math.max(20, Math.min(player.x, 940));
      player.y = Math.max(20, Math.min(player.y, 580));

      for (const zone of zones) {
        const inside =
          player.x > zone.x &&
          player.x < zone.x + zone.width &&
          player.y > zone.y &&
          player.y < zone.y + zone.height;

        if (inside) {
          if (zone.owner !== player.id) {
            if (zone.owner === null) {
              zone.owner = player.id;
              zone.progress = 10;
            } else if (zone.progress < 100) {
              zone.progress = Math.min(100, zone.progress + 2);
            }
          } else {
            zone.progress = Math.min(100, zone.progress + 1);
            player.score += 1;
          }
        }
      }
    }
  }

  setInterval(() => {
    updateGame();
    broadcastState();
  }, 100);

  return {
    handleConnection(socket) {
      const connectionId = `player-${Math.random().toString(36).slice(2, 8)}`;
      const playerState = {
        id: connectionId,
        name: `Player-${Math.random().toString(36).slice(2, 5)}`,
        x: 100 + Math.random() * 200,
        y: 100 + Math.random() * 200,
        score: 0,
        energy: 100,
        speed: 4,
        color: `hsl(${Math.floor(Math.random() * 360)}, 70%, 60%)`,
        directionX: 0,
        directionY: 0,
        socket
      };

      players.set(connectionId, {
        player: playerState,
        socket
      });

      socket.on('message', async (raw) => {
        const message = JSON.parse(raw.toString());

        if (message.type === 'ping') {
          socket.send(JSON.stringify({ type: 'pong' }));
          return;
        }

        if (message.type === 'join') {
          playerState.name = message.name || playerState.name;
          socket.send(JSON.stringify({
            type: 'joined',
            playerId: connectionId,
            player: {
              id: connectionId,
              name: playerState.name,
              x: playerState.x,
              y: playerState.y,
              color: playerState.color
            }
          }));
          return;
        }

        if (message.type === 'move') {
          playerState.directionX = message.directionX || 0;
          playerState.directionY = message.directionY || 0;
          return;
        }
      });

      socket.on('close', () => {
        players.delete(connectionId);
      });

      socket.send(JSON.stringify({
        type: 'connected',
        playerId: connectionId,
        message: 'WebSocket connected successfully'
      }));
    }
  };
}
