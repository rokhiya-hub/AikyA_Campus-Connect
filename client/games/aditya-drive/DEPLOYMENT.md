# Deploy Aditya Drive to Vercel

This package contains the campus game rebuilt around the road and building geometry from AIKYA Explore. It is ready for static hosting. The browser runs the game, renders the campus and saves discoveries and the best run time locally.

There is no application backend, database, API key or required environment variable to configure. The deployable website is already in `dist`. JavaScript source, fonts, the Explore map snapshot, Three.js and the compiled WebAssembly renderer are included. The C renderer source and verification scripts are supplied for development.

These instructions prepare your own Vercel deployment. This export has not been deployed to your Vercel account.

## 1. Extract the project

Download the ZIP and extract it using **Extract All** in Windows File Explorer. Choose a convenient folder, such as `C:\Projects`.

Open the extracted project folder. It should contain `package.json`, `vercel.json`, `README.md`, `dist`, and `scripts`. This folder is the project root. A ZIP may have an additional outer folder, so check that you can see those files before running commands or selecting Vercel's root directory.

## 2. Run the game on your computer

Install Node.js with npm if they are not already available. Open PowerShell in the project root and check the installation.

```powershell
node --version
npm --version
```

Start the included development server.

```powershell
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Keep the terminal open while playing. Press **Ctrl+C** in that terminal to stop the server.

The server uses Node's built-in modules, so this command works without installing packages. It serves `dist` and binds to your computer's loopback address. If port 3000 is busy, use another port.

```powershell
npm run dev -- --port 3001
```

Then open [http://127.0.0.1:3001](http://127.0.0.1:3001). Use this server instead of opening the HTML file directly in File Explorer. The game loads JavaScript modules and its WebAssembly file over HTTP.

If PowerShell blocks the `npm.ps1` or `npx.ps1` wrapper, use `npm.cmd` or `npx.cmd` in the same commands. You can also use Windows Command Prompt.

## 3. Deploy through GitHub and the Vercel dashboard

This route connects the code repository to Vercel so you can publish future updates by pushing changes.

1. Create a GitHub repository for the game. A private repository is suitable for keeping the repository source private.
2. Upload or push the extracted project contents. Include `dist`, `scripts`, the configuration files, the package files and the documentation. Uploading the ZIP itself does not create the expected project structure.
3. Open the [Vercel dashboard](https://vercel.com/dashboard), create a new project and import that repository. Complete the requested GitHub connection if necessary.
4. Select the directory containing `vercel.json` as the project root. If you uploaded that folder's contents directly to the repository root, leave the root directory at its default.
5. Check the settings below, choose the intended access settings and deploy.

| Setting | Value for this project |
| --- | --- |
| Framework Preset | Other |
| Root Directory | Folder containing `vercel.json` |
| Build Command | Enable Override and leave empty |
| Output Directory | `dist` |
| Install Command | Enable Override and leave empty |
| Environment Variables | No entries required |

The included configuration declares these build and output choices. Vercel supports serving static HTML, CSS and JavaScript without a build step. Only the output directory's contents become the deployed website. See [Configuring a Build](https://vercel.com/docs/builds/configure-a-build).

After Vercel reports a successful deployment, open its production URL. Check that the campus loads, driving works and **M → Satellite** displays the uploaded map. The documentation and C source remain in the repository outside the web output directory.

## 4. Alternative deployment using the command line

You can deploy the extracted folder directly without connecting a Git repository. Run these commands from the project root. `npx` may ask to download the official Vercel CLI the first time.

```powershell
npx vercel login
npx vercel deploy --prod
```

Complete the browser login, choose your Vercel account or team, and create a project or select the intended existing project. Use the current folder when asked for the code location. Check the configuration shown by the CLI against the table above.

The command above explicitly requests a production deployment. Open the returned URL and verify the game. After your project exists, this command normally creates a preview for testing updates.

```powershell
npx vercel deploy
```

Vercel makes the first deployment of a new project a production deployment even when `--prod` is omitted. Check your intended audience before sharing the URL. The CLI stores project linkage in a local `.vercel` directory, which the supplied ignore rules exclude from source control. See the official [deployment guide](https://vercel.com/docs/deployments) and [CLI deploy reference](https://vercel.com/docs/cli/deploy).

Use the normal deployment command for this package. The CLI's `--prebuilt` option expects Vercel's `.vercel/output` format. This package supplies a conventional `dist` directory.

## 5. Understand the configuration

The included `vercel.json` selects static hosting, skips installation and building, publishes `dist`, and declares the WebAssembly response type.

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": null,
  "buildCommand": "",
  "installCommand": "",
  "outputDirectory": "dist",
  "headers": [
    {
      "source": "/scene.wasm",
      "headers": [
        {
          "key": "Content-Type",
          "value": "application/wasm"
        }
      ]
    }
  ]
}
```

The website uses relative paths for assets. Keep the contents of `dist` together. No catch-all rewrite is needed. See [Vercel's static configuration reference](https://vercel.com/docs/project-configuration/vercel-json).

## 6. Database and environment variables

The game uses browser `localStorage` for discoveries and the best campus run time. There are no database tables, connection strings, migrations or server processes. Each browser profile maintains its own progress. Clearing site data can remove it, and progress from the old ChatGPT Site does not automatically transfer to the new Vercel address.

Leave Vercel's Environment Variables section empty. The included `.env.example` contains explanatory comments. You do not need to copy it or create a `.env` file. The browser code does not load environment variables.

If you later implement accounts, shared leaderboards or cloud saves, those features will need additional application code and a persistence service. Any server credentials should be read by server code. Entering values in Vercel alone does not add that integration to this static game. Vercel applies environment changes to new deployments. See [Environment Variables](https://vercel.com/docs/environment-variables).

## 7. Choose who can access the deployment

The game source has no ChatGPT authentication flow. The sign-in gate on the previous hosting service is not included in the export.

Check **Project Settings → Deployment Protection** and select the audience you intend. Repository privacy and website access are separate settings. Verify the production link with the intended access before sharing it. See [Deployment Protection](https://vercel.com/docs/deployment-protection).

## 8. Checks, updates and troubleshooting

| Command | Purpose |
| --- | --- |
| `npm run build` or `npm run check` | Verify the existing package and deployable files |
| `npm test` | Check game geometry, spawns and selected routes |
| `npm run test:all` | Also check every pair of destinations |
| `npm run dev` or `npm start` | Serve the game locally |

The build command validates the supplied files. Routine deployment does not compile the C renderer. Its compiled WASM file is already included. The package files retain the declared dependencies and lockfile for development. Use `npm ci` if you need to install those dependencies.

For a 404 at the home page, check the selected root directory and confirm that `dist/index.html` exists. For a blank scene or loading error, inspect the browser console and network requests. Confirm that the JavaScript files and `/scene.wasm` were uploaded and return their actual contents. A catch-all HTML rewrite can break module and WASM requests. Remove an added rewrite if it is intercepting these files.

For future updates, edit the source, check it locally and redeploy through your connected Git repository or the CLI. The map's estimated building heights and landmark positions remain the same as in the exported game.
