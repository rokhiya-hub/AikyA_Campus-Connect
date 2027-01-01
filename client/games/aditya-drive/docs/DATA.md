# Database, progress and environment variables

## Configuration for this version

Deploy Aditya Drive V2 without creating a database and without adding environment variables. All campus geometry, labels and images are included in the frontend. The application has no backend requests or database integration.

The only fetch made by the application's own runtime code loads the bundled `scene.wasm` file if the software renderer is used. The institutional links in the About section are references that the player may choose to open.

The `.env.example` file contains explanatory comments only. There is no need to copy it to `.env`. The game has no code that loads `.env`, reads `process.env`, or substitutes `import.meta.env` into the browser files.

## Browser storage

`dist/game.js` reads and writes two localStorage keys using JSON.

| Key | Value | When it changes |
| --- | --- | --- |
| `au.drive.map2.visits` | Array of discovered destination names | A new place is discovered |
| `au.drive.map2.time` | Number containing the best finished campus run duration in seconds | A campus run finishes |

The game catches storage errors so play can continue if persistence is unavailable. A best time is created after a run completes. Position, current destination, lighting, camera and sound settings are not saved between reloads.

Progress belongs to the browser profile and origin that stored it. The original ChatGPT Site, localhost and your new Vercel domain each have their own storage. Previous progress does not automatically move between them. Clearing that site's browser data also clears its saved game progress. There is no synchronization between devices or shared leaderboard.

## If you later add shared saves

Shared saves or a leaderboard would require additional application work. That would include a data model, an account or player identifier, API endpoints, validation and changes to the game that call those endpoints. This export contains the current standalone game.

For a future server integration, configure its actual required variables in the Vercel project's Settings under Environment Variables, select the relevant deployment environments and deploy again. The server code would need to read those values. Adding a variable to the dashboard by itself will not connect this version to a database. Vercel's documentation explains [environment variable behavior](https://vercel.com/docs/environment-variables).

Keep any future database credentials in server environment variables. Only configuration intended to be public belongs in browser JavaScript.

## Access to the new deployment

The application source has no authentication implementation. The previous ChatGPT sign-in page was provided by the hosting service. Configure access for the new copy using the Vercel project's [Deployment Protection](https://vercel.com/docs/deployment-protection) settings according to the audience you want.
