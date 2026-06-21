# Brainstorm Plan: Original Multiplayer Game with Valkey

## 1. New Game Idea

Instead of a snake-style game, we can design a new multiplayer game concept around **territory control + resource timing**.

### Working concept
Players move on a shared map and compete to capture glowing zones, gather energy, and defend their own territory.

### Core loop
1. Players move around the map.
2. They collect energy from resource nodes.
3. Energy lets them claim or expand territory.
4. Players can attack or steal energy from nearby rivals.
5. The map changes dynamically based on territory ownership.
6. The top players rise on the leaderboard.

This gives us a fresh mechanic that is different from simple chasing or growth loops.

---

## 2. Why This Idea Works

The game is interesting because it combines:
- movement skill
- timing and strategy
- short-term decisions
- long-term territory control
- real-time competition

It is also a good fit for real-time multiplayer systems because the game state changes continuously and needs fast updates.

---

## 3. Core Gameplay Mechanics

### Real-time competition
The game should always feel like players are competing live. Even small actions such as entering a zone, stealing energy, or defending territory should create visible tension and immediate consequences.

### Player actions
- move
- collect energy
- claim territory
- defend territory
- launch short-range ability
- retreat or regroup

### Map elements
- energy nodes
- safe zones
- contested zones
- obstacles or walls
- temporary power-ups

### Win condition
A player or team wins by reaching a score threshold, controlling the most territory, or surviving longest in the final zone.

---

## 4. Example Game Modes

### Mode 1: Solo Survival
- Each player tries to survive and dominate territory.
- Score comes from controlled zones and collected energy.

### Mode 2: Team Battle
- Players join teams.
- Teams compete over shared control points.

### Mode 3: Time Rush
- A timer controls the match.
- The player with the highest score at the end wins.

For the first version, a solo survival mode is the simplest MVP.

---

## 5. Suggested Architecture

### Client
- browser frontend
- canvas rendering
- input handling
- local prediction for smoother movement
- server correction for accuracy

### Server
- WebSocket/game server
- updates player movement
- computes territory changes
- handles collisions and abilities
- sends updates to nearby players

### Valkey
Used for fast shared runtime data.

### Database
Used for persistent things like:
- player profiles
- match history
- leaderboard snapshots
- settings

---

## 6. How Valkey Helps This Game

Valkey becomes valuable because the game needs real-time data that changes often.

### Useful cases
- store current player positions and states
- store energy node values and respawn timers
- store active territory ownership information
- update leaderboard in real time with sorted sets
- use pub/sub channels for broadcasting zone changes, player events, and match updates
- expire stale sessions and disconnected players using TTL

### Why not use the database directly?
A database is slower for continuous updates and would create too much overhead for every movement tick.

Valkey gives fast in-memory access for live gameplay.

---

## 7. Suggested Valkey Data Model

### Player state
- `player:{id}`
- name
- position
- speed
- energy
- territory_score
- alive status
- last_seen

### Energy nodes
- `node:{node_id}`
- position
- available energy
- respawn timer

### Territory zones
- `zone:{zone_id}`
- owner
- control progress
- cooldown status

### Leaderboard
- `leaderboard:global` (sorted set)

### Presence / session tracking
- `presence:online`
- `session:{player_id}`

### Pub/Sub channels
- `game:update`
- `game:zone:{zone_id}`
- `game:player:{player_id}`
- `game:leaderboard`

---

## 8. Recommended Design Pattern

### Server-authoritative gameplay
The server should be the source of truth.

Clients send movement and action requests, but the server decides:
- if a move is valid
- what the result of a collision is
- who owns a zone
- what score changes happen

This avoids cheating and keeps the world consistent.

---

## 9. Real-Time Update Strategy

### Nearby updates only
Players should receive updates for:
- players near them
- nearby nodes
- nearby zones
- general leaderboard changes

This reduces bandwidth and keeps the game smooth.

### Tick-based server loop
The server can run in a loop that:
- reads player inputs
- updates game objects
- writes new state to Valkey
- publishes updates to subscribers

---

## 10. Example Match Flow

1. A player joins.
2. The server creates a player session.
3. The player starts with a base position and some energy.
4. The player collects energy from nodes.
5. The player enters a contested zone.
6. The server checks zone ownership rules.
7. Score updates are written to Valkey.
8. The leaderboard updates in real time.
9. If the player disconnects, TTL cleanup removes stale state.

---

## 11. MVP Scope for First Version

For the first build, we can keep it simple:
- one map
- one game mode
- 10 to 20 players max
- basic movement and energy collection
- basic territory control
- simple leaderboard
- basic pub/sub updates

No need to build everything at once.

---

## 12. Main Challenges

- keeping movement smooth under network delay
- making territory updates fair and consistent
- avoiding too much broadcast traffic
- handling disconnects and stale sessions
- balancing energy and zone mechanics

---

## 13. Brainstorm Notes on Game Feel

The game should feel:
- fast but readable
- tactical rather than random
- rewarding for timing and positioning
- easy to understand in the first 30 seconds

A good early goal is:
- players can understand the rules quickly
- they can make meaningful decisions immediately
- the visual feedback is clear and responsive

---

## 14. Full Rules Version: Territory Rush

### Objective
Players compete to control territory, collect energy, and survive long enough to earn the highest score.

### Match setup
- A match starts with 2 to 10 players.
- Each player spawns in a different starting zone.
- The map contains:
  - neutral territories
  - energy nodes
  - contested zones
  - safe zones

### Player stats
Each player has:
- position
- energy
- score
- territory count
- shield status (optional)
- cooldowns for abilities

### Core actions
- Move
- Collect energy
- Hold territory
- Defend from attackers
- Use a short ability
- Retreat when low on energy

### Territory rules
- A zone becomes controllable when a player stays inside it long enough.
- A zone can only be owned by one player at a time.
- If multiple players enter the same zone, the zone enters a contested state.
- The zone owner gains score over time while they remain inside the zone.

### Energy rules
- Energy is collected from resource nodes.
- Energy can be used for:
  - moving faster for a short time
  - defending a zone
  - stealing energy from nearby opponents

### Combat rules
- Players may attack only when they are within range.
- Attacking consumes energy.
- If a player loses all energy or is pushed out of a zone, they may be temporarily stunned.

### Scoring
Players gain points from:
- capturing zones
- holding zones over time
- collecting energy
- surviving longer than rivals

### Match end
The match ends when:
- time runs out, or
- a score target is reached, or
- one player is clearly dominant after the final countdown.

### Win condition
The player with the highest total score wins.

---

## 15. Architecture Overview for the Game

### High-level components
- Browser client (frontend)
- WebSocket server (game logic)
- Valkey (live runtime state + pub/sub)
- Optional database (persistent profiles/history)

### Why this split works
- The client handles rendering and input.
- The server handles game rules and validation.
- Valkey handles fast shared state during the match.
- The database stores long-term information only when needed.

---

## 16. Valkey-Based Runtime Flow

### A. Player joins the match
1. Client connects to the server.
2. Server creates a player session.
3. Server stores player data in Valkey.
4. Server publishes a join event to other players.
5. Server adds the player to the leaderboard with an initial score.

### B. Player movement updates
1. Client sends movement input.
2. Server validates the move.
3. Server updates the player's position in Valkey.
4. Server publishes a position update event.
5. Nearby clients receive the update and render the new position.

### C. Zone capture logic
1. Server checks which zone each player is in.
2. If a player is inside a zone long enough, the server starts or updates capture progress.
3. Server writes zone ownership progress to Valkey.
4. Server notifies subscribers about zone changes.

### D. Score updates
1. When a player captures or holds a zone, the server adjusts score.
2. Server updates the leaderboard sorted set in Valkey.
3. Server sends the latest top-player data to clients.

### E. Event broadcasting
Valkey pub/sub is used for events such as:
- player joined
- player moved
- zone captured
- zone contested
- score changed
- player disconnected

### F. Cleanup
1. If a player disconnects, the server marks them inactive.
2. Valkey TTL expires stale player sessions.
3. Temporary event data is removed automatically.

---

## 17. Suggested Valkey Data Layout

### Player state
- `player:{player_id}`
- stores current position, score, energy, status, and last seen time

### Zone state
- `zone:{zone_id}`
- stores owner, capture progress, and contest status

### Leaderboard
- `leaderboard:global`
- sorted set for ranking players by score

### Presence / session
- `presence:online`
- active player count or session list

### Event channels
- `game:update`
- `game:zone:{zone_id}`
- `game:player:{player_id}`
- `game:leaderboard`

---

## 18. Why Valkey Is the Right Fit

Valkey is useful because the game needs:
- fast live reads
- fast live writes
- low-latency event delivery
- real-time leaderboard updates
- quick cleanup for stale sessions

A relational database would be too slow for the frequent updates needed during active gameplay.

---

## 19. Architecture Summary

The architecture is:
- frontend sends input
- backend validates and computes state
- Valkey stores the live match state
- pub/sub pushes updates to clients
- the database is only for persistence, not the hot path

This keeps the game responsive and makes caching easy to understand and demonstrate.

---

## 20. Diagram-Style Flow

### A. Match lifecycle flow
```text
Browser Client A                Browser Client B                Game Server                Valkey
        |                               |                              |                      |
        |---- join match ---------------->                               |                      |
        |                               |---- join match ---------------->             |
        |                               |                              |-- create session --->|
        |                               |                              |<-- store player ---- |
        |                               |                              |-- publish join ------>|
        |                               |<-- player joined event --------- |                      |
        |<-- match state ----------------|                              |                      |
```

### B. Movement + zone update flow
```text
Client A                      Server                          Valkey                          Client B
   |                           |                               |                               |
   |-- send move input ------->|                               |                               |
   |                           |-- validate + update pos ----->|                               |
   |                           |                               |-- set player:{id} -------->   |
   |                           |                               |-- publish move event ----->| 
   |                           |                               |                               |-- receive update -->
   |                           |                               |                               |-- render nearby player
   |                           |-- check zone ownership ------->|                               |
   |                           |                               |-- set zone:{id} --------->   |
   |                           |                               |-- publish zone event ----->| 
   |                           |                               |                               |-- update zone visuals
```

### C. Score + leaderboard flow
```text
Server                         Valkey                          Client
   |                              |                               |
   |-- score change detected ----->|                               |
   |                              |-- ZINCRBY leaderboard:global ->|
   |                              |-- publish leaderboard event ->|
   |                              |                               |-- update score UI
```

### D. Disconnect cleanup flow
```text
Client                        Server                          Valkey
   |                             |                               |
   |-- disconnect -------------->|                               |
   |                             |-- mark player inactive ------>|
   |                             |                               |-- expire session TTL
   |                             |-- publish disconnect event -->|
   |                             |                               |-- remove from nearby view
```

---

## 21. Next Step

The next step is to convert this diagram into a more exact implementation plan for:
1. WebSocket events
2. server handlers
3. Valkey keys and TTLs
4. client update logic
