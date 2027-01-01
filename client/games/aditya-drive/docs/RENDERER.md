# Software renderer source

The game normally uses the WebGL 2 renderer in `dist/gpu.js`. When hardware rendering is unavailable, `dist/render.js` uses the bundled `dist/scene.wasm` software renderer. The implementation is included in `renderer.c`.

Both renderers execute in the player's browser. The C file is an optional development input. Vercel does not need to run a C compiler for the supplied export.

## Optional rebuild

If you edit the C code, use Clang with the wasm32 target and a WebAssembly linker available. From the project root, the corresponding compiler command is the following.

```bash
clang --target=wasm32 -O3 -ffast-math -fno-builtin -nostdlib renderer.c -Wl,--no-entry -Wl,--export-all -Wl,--initial-memory=67108864 -o dist/scene.wasm
```

Then run the existing checks.

```bash
npm run check
npm test
```

The export retains the published WebAssembly binary. That binary was checked for valid compilation, its exported drawing function and its lack of external imports. The compiler command was not rerun while preparing this ZIP because the export environment did not have Clang installed. An optional rebuild may produce different binary bytes with a different compiler version.

The package includes an explicit `application/wasm` header for `/scene.wasm` in `vercel.json`. The JavaScript implementation fetches the file as bytes and instantiates it. Both it and all JavaScript modules should load from the same deployed web root.
