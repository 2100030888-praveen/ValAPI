---
# Project Name

Multiplayer real time game #64

---

## Attendee/Team Details

*Name:* Sai Nandan, Naveen
*GitHub Username:* Guru-Sai-Nandan
*LinkedIn Profile:* https://www.linkedin.com/in/gurusainandanavvaru
*GitHub Project Repository:* https://github.com/2100030888-praveen/dr.debug.git

---

## Problem Statement Selected

Problem statement 1:
Build an infinite canvas multiplayer game using Valkey for real-time player positions, collision detection, leaderboards, and pub/sub for state synchronization.

---

## Project Description

This project is a browser-based multiplayer shooter game that uses Socket.io for real-time player movement, projectile synchronization, and collision detection.
It is designed for players who want a simple multiplayer experience with live score tracking and leaderboards.
The game solves the problem of keeping multiple clients synchronized over a network by using WebSockets for position updates and a Valkey cache for leaderboard performance.
It helps the user by providing a real-time multiplayer arena with persistent leaderboard storage and automatic score syncing.

---

## Approach

We designed the game around a Node.js backend and a canvas-based frontend.
The backend tracks player state, projectiles, collisions, and scores, while the client renders remote players and bullets in real time.
For leaderboard performance, we introduced a local Valkey-compatible cache package to cache the top leaderboard query and invalidate it whenever scores change.
The solution uses pub/sub-style Socket.io events to broadcast updated player state and leaderboard changes.
This approach is useful because it keeps gameplay smooth, ensures leaderboard responses are fast, and demonstrates a cache-aside pattern for real-time game services.

---

## Tech Stack and Tools Used

*Frontend:* HTML, CSS, JavaScript, Canvas, Socket.io client
*Backend:* Node.js, Express, Socket.io
*Database:* Local JSON persistence via `data/leaderboard.json`
*AI Tools/API:* None used
*Cloud/Deployment:* Local development (no deployed cloud target yet)
*Other Tools:* GitHub Copilot, VS Code, Axios

---

## Key Features

1. Real-time multiplayer movement and shooting with Socket.io.
2. Leaderboard persistence in JSON storage with Valkey caching and cache invalidation.
3. Session-only leaderboard names endpoint for connected players.

---

## What is Working?

- Real-time player synchronization across clients.
- Projectile movement and collision detection on the backend.
- Score persistence to `data/leaderboard.json`.
- Valkey-backed cached leaderboard API.
- Session-specific leaderboard name filtering.

---

## What is Still in Progress?

- UI polish for the game and leaderboard display.
- Full infinite canvas scrolling support.
- Deployment to a public cloud host.
- More robust session management and player join/leave visibility.

---

## Screenshots or Demo

*Deployed Link:* N/A
*Demo Video Link:* N/A
*Screenshots:* N/A

---

## Challenges Faced

The key challenge was integrating the Valkey caching pattern with real-time score updates and making sure the leaderboard invalidated correctly after score changes.
Another challenge was exposing leaderboard changes as visible HTTP API activity while the game still used socket events for real-time state.

---

## Learnings

I learned how to build a real-time multiplayer architecture using Node.js and Socket.io.
I also learned how to implement a cache-aside pattern using Valkey for leaderboard queries and how to persist scoreboard data to a local JSON store.

---

## Future Improvements

- Deploy the app to a public host like Render or Railway.
- Add authentication and player accounts.
- Improve the game UI and add more gameplay features.
- Support a true infinite canvas and better camera movement.

---

## Final Note

This project demonstrates a working real-time multiplayer engine with leaderboard caching using a local Valkey-compatible implementation.
It is built for a quick multiplayer proof of concept and shows how backend caching can improve leaderboard performance in a live game.
