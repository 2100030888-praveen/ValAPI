Project live at: https://multiplayer-game-socket-io.onrender.com/

## Running the game backend

1. Open a terminal in `Multiplayer-Game-Socket-Io`
2. Install dependencies:

```bash
npm install
```

3. Start the backend:

```bash
npm run start
```

4. Open the game at:

```text
http://localhost:4000
```

## New game APIs

- `GET /api/leaderboard`
  - Returns the current cached leaderboard.
- `GET /api/leaderboard/session`
  - Returns only the `username` values for players who are currently part of the active game session.
  - Uses the cached leaderboard result and filters it by connected player IDs.
- `POST /api/scores/update`
  - Body JSON: `{ "playerId": "<id>", "username": "<name>", "score": <number> }`
  - Updates the persisted score and invalidates the leaderboard cache.

## How Valkey cache is used in this project

1. `backend.js` imports the local `valkey` package and creates a cached leaderboard function:
   - `const getLeaderboard = valkey.cached(async () => db.getTop(10), { namespace: 'leaderboard', ttl: 5000 })`
   - This caches the top-10 leaderboard result for 5 seconds.
2. When `GET /api/leaderboard` or `GET /api/leaderboard/session` runs,
   - `getLeaderboard()` returns the cached leaderboard if it is still valid.
   - If the cache is expired or invalidated, it reloads from `db.getTop(10)`.
3. When a score changes via `POST /api/scores/update`, the project calls:
   - `valkey.invalidate('leaderboard')`
   - This clears the cached leaderboard namespace so the next leaderboard query fetches fresh data.
4. `GET /api/leaderboard/session` demonstrates using cached leaderboard data while
   filtering results to only the active session players.

## Notes

- Score updates are persisted in `data/leaderboard.json`.
- Leaderboard queries are cached for 5 seconds by default via the local `valkey` implementation.
- The cache key is based on function arguments; with no arguments, the leaderboard uses a single cached result.
- Socket-based game events continue to work as before.
