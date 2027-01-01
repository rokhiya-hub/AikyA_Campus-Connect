# Aditya Drive · Surampalem



Explore Aditya University in a yellow sports car or on foot. The drive begins beside Bill Gates Bhavan with the central bus ground across the road. Serve `dist` over HTTP. The game includes its runtime assets. Discoveries and the best campus run time are stored in the player's browser.



## Play



Use WASD or the arrow keys to steer or walk. Press F to enter or leave the car, Space for the handbrake or a jump, and Shift to sprint. Drag to look around. C switches camera views, T changes daylight, V toggles sound and R returns to the car or road. Touch controls appear on touchscreens.



Press M or tap the minimap to search a place, set a waypoint or fast travel. The destination marker identifies the feature. Travel ends at a nearby road position with room for the car. Select **Campus run** to start at the mapped southern approach and visit six checkpoints.



## Reading the map



The game projects AIKYA Explore's saved OpenStreetMap snapshot to local metres, with north at the top. Polygon holes and separate sections of multipolygon buildings are retained in the map and 3D scene. Features represented by a point in Explore, such as DOTT, appear as destinations. Building heights, façade details and fast-travel arrivals are gameplay estimates. The map data is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under ODbL.



## Development



Run `node scripts/sync-explore-map.mjs` from the game checkout to refresh the snapshot and building names. The game renders `dist/explore-campus.js` through the projection and waypoint logic in `dist/layout.js` and 3D scene assembly in `dist/world.js`. Run `npm run test:all` to verify mesh geometry, spawns, the six campus run legs and all destination pairs.



The renderer uses WebGL 2 when available and a WebAssembly software renderer otherwise. The latter is built from `renderer.c` and shipped in `dist/scene.wasm`. Rebuild it with a wasm32 Clang compiler using `-O3 -ffast-math -fno-builtin -nostdlib` and link with wasm-ld using `--no-entry --export-all --initial-memory=67108864`. Three.js, Barlow Condensed, Archivo Black and Manrope are included with license files.
