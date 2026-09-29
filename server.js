const path = require("path");
const http = require("http");
const express = require("express");
const fs = require("fs");
const turf = require("@turf/turf");
const GeoJSONPathFinder = require("geojson-path-finder").default;
const { WebSocketServer, WebSocket } = require("ws");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.use(express.static(path.join(__dirname, "public")));

const paths = JSON.parse(
  fs.readFileSync(path.join(__dirname, "./public/data/paths.geojson"))
);
const pathFinder = new GeoJSONPathFinder(paths);

app.post("/route", (req, res) => {
  console.log("BODY RECEIVED:", req.body);

  const { start, end } = req.body;

  if (!start || !end) {
    return res.status(400).json({ error: "Missing start or end" });
  }

  try {
    let lund = [75.8105302, 26.8589208];
    const route = pathFinder.findPath(
      turf.point(start), // [lng, lat]
      turf.point(lund)   // [lng, lat]
    );

    if (!route) {
      return res.status(404).json({ error: "No route found" });
    }

    res.json({ path: route.path });
  } catch (err) {
    console.error("💥 Server error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ==========================================
// LIVE SHUTTLE TRACKING MODULE (Feature Branch)
// ==========================================

const DRIVER_AUTH_SECRET = process.env.SHUTTLE_SECRET || "mnit_shuttle_2026";
const shuttleState = {};
// const STALE_TIMEOUT_MS = 25000;

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

function broadcast(payload) {
  const message = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

wss.on("connection", (ws) => {
  ws.send(
    JSON.stringify({
      type: "snapshot",
      shuttles: Object.values(shuttleState),
    })
  );
});

// setInterval(() => {
//   const now = Date.now();
//   for (const [shuttleId, data] of Object.entries(shuttleState)) {
//     if (now - data.timestamp > STALE_TIMEOUT_MS) {
//       delete shuttleState[shuttleId];
//       broadcast({ type: "remove", shuttleId });
//       console.log(`[Sweeper] Shuttle ${shuttleId} timed out and removed.`);
//     }
//   }
// }, 5000);

app.post("/api/location", (req, res) => {
  const authHeader = req.headers["x-shuttle-auth"];
  if (authHeader !== DRIVER_AUTH_SECRET) {
    return res.status(401).json({ error: "Unauthorized: Invalid secret header" });
  }
  // Driver explicitly clicked stop -> remove marker from all student maps
app.post("/api/location/stop", (req, res) => {
  const authHeader = req.headers["x-shuttle-auth"];
  if (authHeader !== DRIVER_AUTH_SECRET) {
    return res.status(401).json({ error: "Unauthorized: Invalid secret header" });
  }

  const { shuttleId } = req.body;
  if (shuttleId && shuttleState[shuttleId]) {
    delete shuttleState[shuttleId];
    broadcast({ type: "remove", shuttleId });
    console.log(`[Driver Stopped] Shuttle ${shuttleId} taken offline.`);
  }

  res.status(200).json({ success: true });
});
  const { shuttleId, lat, lng, heading, speed, timestamp } = req.body;

  if (!shuttleId || lat === undefined || lng === undefined) {
    return res.status(400).json({ error: "Missing shuttleId, lat, or lng" });
  }

  const shuttleData = {
    shuttleId,
    lat: Number(lat),
    lng: Number(lng),
    heading: Number(heading) || 0,
    speed: Number(speed) || 0,
    timestamp: timestamp || Date.now(),
  };

  shuttleState[shuttleId] = shuttleData;

  broadcast({
    type: "position",
    data: shuttleData,
  });

  res.status(200).json({ success: true });
});

// Start unified server
server.listen(PORT, () => {
  console.log(`MNIT Map server running → http://localhost:${PORT}`);
});