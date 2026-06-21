import asyncio
import json
import os
import random
from pathlib import Path
from typing import Any, Dict, List

import valkey
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

app = FastAPI(title="Territory Rush Backend")

CLIENT_DIR = Path(__file__).resolve().parent.parent / "client"
app.mount("/static", StaticFiles(directory=CLIENT_DIR), name="static")

CACHE_URL = os.getenv("VALKEY_URL", "redis://localhost:6379")

players: Dict[str, Dict[str, Any]] = {}
connected_clients: List[WebSocket] = []

zones = [
    {"id": "zone-1", "x": 120, "y": 90, "width": 140, "height": 140, "owner": None, "progress": 0},
    {"id": "zone-2", "x": 420, "y": 210, "width": 140, "height": 140, "owner": None, "progress": 0},
    {"id": "zone-3", "x": 720, "y": 90, "width": 140, "height": 140, "owner": None, "progress": 0},
]

cache_client = None
use_cache = False


async def init_cache() -> None:
    global cache_client, use_cache
    try:
        cache_client = valkey.Valkey.from_url(CACHE_URL, decode_responses=True)
        cache_client.ping()
        use_cache = True
        print("Valkey connection successful.")
    except Exception as exc:  # pragma: no cover - runtime fallback
        use_cache = False
        print(f"Valkey unavailable, using in-memory fallback: {exc}")


def cache_player_state(player_id: str, player: Dict[str, Any]) -> None:
    if not use_cache or cache_client is None:
        return
    cache_client.hset(
        f"player:{player_id}",
        mapping={
            "name": player["name"],
            "x": str(player["x"]),
            "y": str(player["y"]),
            "score": str(player["score"]),
            "energy": str(player["energy"]),
        },
    )
    cache_client.expire(f"player:{player_id}", 30)


def update_game_state() -> None:
    for player in players.values():
        if player["directionX"] != 0 or player["directionY"] != 0:
            player["x"] += player["directionX"] * player["speed"]
            player["y"] += player["directionY"] * player["speed"]

        player["x"] = max(20, min(player["x"], 940))
        player["y"] = max(20, min(player["y"], 580))

        for zone in zones:
            zone_left = zone["x"]
            zone_right = zone["x"] + zone["width"]
            zone_top = zone["y"]
            zone_bottom = zone["y"] + zone["height"]
            inside = (
                zone_left <= player["x"] <= zone_right
                and zone_top <= player["y"] <= zone_bottom
            )

            if inside:
                if zone["owner"] != player["id"]:
                    if zone["owner"] is None:
                        zone["owner"] = player["id"]
                        zone["progress"] = 10
                    elif zone["progress"] < 100:
                        zone["progress"] = min(100, zone["progress"] + 2)
                else:
                    if zone["progress"] < 100:
                        zone["progress"] = min(100, zone["progress"] + 1)
                        if zone["progress"] >= 100:
                            player["score"] += 25

        cache_player_state(player["id"], player)


async def broadcast_state() -> None:
    payload = {
        "type": "state",
        "players": [
            {
                "id": player["id"],
                "name": player["name"],
                "x": player["x"],
                "y": player["y"],
                "score": player["score"],
                "energy": player["energy"],
                "color": player["color"],
            }
            for player in players.values()
        ],
        "zones": zones,
    }

    for ws in list(connected_clients):
        try:
            await ws.send_json(payload)
        except Exception:
            pass


async def game_loop() -> None:
    while True:
        update_game_state()
        await broadcast_state()
        await asyncio.sleep(0.1)


@app.on_event("startup")
async def startup_event() -> None:
    await init_cache()
    asyncio.create_task(game_loop())


@app.get("/")
async def root() -> FileResponse:
    return FileResponse(CLIENT_DIR / "index.html")


@app.get("/health")
async def health() -> JSONResponse:
    return JSONResponse({
        "status": "ok",
        "cache_enabled": use_cache,
        "players": len(players),
    })


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await websocket.accept()
    connected_clients.append(websocket)

    connection_id = f"player-{random.randint(1000, 9999)}"
    player = {
        "id": connection_id,
        "name": f"Player-{random.randint(10, 99)}",
        "x": 100 + random.random() * 200,
        "y": 100 + random.random() * 200,
        "score": 0,
        "energy": 100,
        "speed": 4,
        "directionX": 0,
        "directionY": 0,
        "color": f"hsl({random.randint(0, 360)}, 70%, 60%)",
    }

    players[connection_id] = player

    await websocket.send_json({
        "type": "connected",
        "playerId": connection_id,
        "message": "WebSocket connected successfully",
    })

    try:
        while True:
            raw = await websocket.receive_text()
            message = json.loads(raw)

            if message.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            if message.get("type") == "join":
                player["name"] = message.get("name", player["name"])
                await websocket.send_json({
                    "type": "joined",
                    "playerId": connection_id,
                    "player": {
                        "id": connection_id,
                        "name": player["name"],
                        "x": player["x"],
                        "y": player["y"],
                        "color": player["color"],
                    },
                })
                continue

            if message.get("type") == "move":
                player["directionX"] = float(message.get("directionX", 0))
                player["directionY"] = float(message.get("directionY", 0))
                continue

    except WebSocketDisconnect:
        pass
    finally:
        if websocket in connected_clients:
            connected_clients.remove(websocket)
        players.pop(connection_id, None)
