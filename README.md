# MapsNIT

An interactive map of Malaviya National Institute of Technology Jaipur. React and Leaflet render the campus, Vite builds the site, and a Node.js and Express server provides driver sessions and live shuttle updates.

## Run locally

Use Node.js 22.14 or later. On Windows, use `npm.cmd` in place of `npm` if PowerShell blocks scripts.

```sh
npm ci
npm run dev
```

Open [localhost on port 3000](http://localhost:3000). Development runs the frontend and API together. Use `PORT` to change the port.

## Use the map

- Press `/` to search buildings, labs, course codes, offices or archived events. Try `22CSP102`. Use **More** for additional categories.
- Select a building or landmark and choose **Directions**. The route starts at the new MNIT Main Gate by default, or VLTC if Main Gate is the destination. Select either endpoint to change it. If you enable your location, the map can route from your current position.
- The walking estimate assumes 75 metres per minute. Dashed sections connect points to the closest paths by straight lines. They can cross obstacles. Service Gate is about 310 m from the nearest mapped path. Positions over 350 m from any mapped path cannot be routed.
- The Computer Science Department includes a labeled indoor plan. Select it to magnify. The two library previews in the original repository are placeholders.
- Bookmarks and the light or dark theme are stored in this browser. Personal wayfinding uses device location locally. Select the location indicator to stop using GPS.
- **Shuttles** lists only vehicles currently sharing a position. Select one to follow it on the map. Riders do not need accounts.

## Set up a driver

No accounts or default passwords ship with the app. An administrator with access to the server can provision each driver and assign a unique public shuttle name.

```sh
npm run driver:add -- driver1 "Shuttle 01"
```

Enter the password twice at the hidden prompts. Use 12 to 256 characters. The command writes a private, git-ignored registry at `server/.env.drivers.json` with random IDs, salts and scrypt password hashes. Restart the Node process to load changes. To revoke a driver, remove their entry and restart. To replace a password, remove the entry, provision the account again, and restart.

1. Open **Driver login** and enter the assigned credentials.
2. Choose **Start sharing location** and allow GPS on campus. Login by itself leaves GPS off. Sharing makes the shuttle name, public shuttle ID, position, update time, speed and heading available to riders. Driver usernames stay private.
3. Keep the page open in the foreground and the screen awake. Mobile browsers can suspend location updates in the background. Close the dialog to return to the map. The header opens the controls again.
4. Choose **Stop sharing** when the trip ends and **Log out** on shared devices. If connectivity is lost, the last fix expires after 45 seconds.

The API accepts positions near campus only. A new login for an assigned shuttle replaces its previous session. Sessions last eight hours. The server keeps only the latest live fix per active session in memory and discards it on stop, logout, expiry or restart.

## Build, test and deploy

```sh
npm test
npm run build
npm start
```

Use one persistent Node process serving both `dist/` and `/api` on the same origin. A static host alone cannot run the shuttle service. Set `NODE_ENV=production` and use HTTPS for phone geolocation and secure session cookies. Keep the original Host header, allow long-lived connections and disable response buffering on `/api/shuttles/stream`. If using a proxy, configure Express to trust only the actual proxy hops for per-IP login throttling. The default uses the directly connected IP.

For managed hosting, store the entire generated registry JSON array as a private `MAPSNIT_DRIVERS` environment variable or mount the registry file privately. The environment variable takes precedence. Never place credentials in `public/`, `dist/`, or a Vite client variable. Multiple processes would need a shared store for sessions, rate limits, current positions and broadcasts.

Tests use temporary accounts and simulated GPS fixes. Before putting a vehicle into service, verify a real driver phone and a separate rider device on campus over HTTPS, including stopping and losing connectivity.

## December 2026 map update

- The [Ministry of Education announcement](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2345885&lang=2&reg=48) confirms the entrance moved about 50 m south. The [new Main Gate](https://www.google.com/maps?cid=1394445587470017918) replaces the former location for search, bookmarks, and navigation. The map retires the former entry spur. The approximately 56 m connection across the plaza to the first surveyed junction is dashed until it can be surveyed.
- [Spice Square](https://www.google.com/maps?cid=8359142759011604465) is a food court north of the tennis courts. [MNIT’s 2026 map](https://mnit.ac.in/sphinx/pdf/MarketingBrochure26.pdf#page=17) also shows its location. [Ashok Vatika](https://www.google.com/maps?cid=5790798188855186322) and [Aurobindo Garden](https://www.google.com/maps?cid=16467832171934181303) are listed under Outdoors.
- Search for `26ICP101` or `Makers Lab` to find the three practical venues from [MNIT’s 2026–27 timetable](https://www.mnit.ac.in/cms/uploads/2026/08/G2.pdf#page=1). `26CYP101` finds the Chemistry Lab.
- These updates are a dated snapshot in `src/lib/updates.js` and `src/lib/campus.js`. The new pins use public place listings. No live third-party map requests are needed to render them.

## Data and attribution

- The [original MapsNIT survey](https://github.com/aryanm9026/mapsNIT/tree/sphinx-events) supplies the campus boundary, all 82 building and field polygons, 58 paths, 112 points of interest and original indoor images. The GeoJSON files are unchanged. The directory associates footprints with entrances and keeps separate search aliases and lab details. The 59 event entries in `public/data/events.json` are historical venue searches.
- Walking routes use the local paths in `public/data/paths.geojson`. The router splits segments at intersections, projects endpoints onto the graph and uses Dijkstra’s algorithm.
- The separate campus background extract in [context.json](public/data/context.json) is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). To regenerate it, run `node scripts/context-map.js path/to/map.json` with an OpenStreetMap v0.6 JSON export for the bounding box in that script. The importer filters out off-campus roads and buildings. The renderer clips all background layers to the MNIT polygon. Tree symbols and landmark illustrations are decorative.

Original MapsNIT contributors from 3DEVS at MNIT Jaipur include [Aryan Mishra](https://www.linkedin.com/in/aryanmishra9026/), [Lucky Agrawal](https://www.linkedin.com/in/lucky-agrawal-397b50179/) and [Sushobhit](https://www.linkedin.com/in/sushobhit-katiyar-b393712a7/).
