# FrameSlice

FrameSlice is a local-first desktop studio for making 2D game assets. It combines sprite-sheet slicing, pixel drawing, frame animation, tile-map editing, and flat-background removal in one Tauri app.

The desktop app is built with Tauri 2, Vue 3, and Vite. Its image and map editing runs in the frontend; there is no cloud account or remote processing service.

## Workspaces

- **Image slicer** — Open a sprite sheet, set a row-and-column grid, adjust its guides, inspect previews, and export each slice as PNG or JPG. You can also remove and export a slice’s background.
- **Sprite creator** — Draw on a transparent 16 × 16, 32 × 32, or 64 × 64 canvas. Pencil, eraser, fill, eyedropper, mirrored drawing, a saved color palette, and undo/redo are available. Export as PNG.
- **Sprite animator** — Animate included slicer frames, reorder them, preview playback, set frame duration, and export a horizontal PNG spritesheet.
- **Map creator** — Build top-down maps from image tile atlases. Paint, erase, fill, and sample tiles across layers; add, select, hide, or delete layers; preview the result in a read-only isometric view; save the map or export it as PNG.
- **Background remover** — Remove a flat background connected to the image edges, adjust color tolerance and alpha cutoff, optionally trim dark fringe, and export a transparent PNG.

### Image limits

Images can be PNG, JPG/JPEG, WEBP, or BMP. The slicer and tile-atlas importer enforce a file-size limit below 64 MB and maximum dimensions of 4096 × 4096 pixels or 16,777,216 total pixels.

The slicer supports up to 64 rows and 64 columns. The animator uses up to 120 included slices, with frame durations from 40 to 1000 ms. Maps support dimensions up to 500 × 500 cells and up to 64 layers. Tile dimensions can be set from 1 to 512 pixels.

## Getting started

### Requirements

- [Bun](https://bun.sh/) for JavaScript dependencies and scripts.
- [Rust](https://www.rust-lang.org/tools/install) and the platform prerequisites required by [Tauri](https://tauri.app/start/prerequisites/) to run or package the desktop app.

### Run the desktop app

From the repository root:

```sh
bun install
bun run desktop
```

`bun run desktop` starts Tauri and the Vite development server. To run only the frontend in a browser, use `bun run dev` (Vite serves on port 1420).

### Build

```sh
bun run build                  # Build the Vue frontend into ./dist
bun run desktop:build          # Build Tauri bundles for the current platform
bun run desktop:build:windows  # Build a Windows NSIS installer
```

The Windows GitHub Actions workflow runs for `v*` tags or manually and uploads its `.exe` installer as a workflow artifact. It does not publish a GitHub Release.

## Using the workspaces

### Slice a sprite sheet

1. Choose **Image slicer** and open an image.
2. Set rows and columns, or add/remove guide lines; drag the guides on the canvas to adjust slice boundaries.
3. Review the slice previews. Toggle slices in or out of the animation, or remove a slice’s background with the current background settings.
4. Choose **Export PNG** or **Export JPG** to write each slice as a separate image.

Projects can be saved as `.slc` files. They are JSON documents that include the source image data and slicing settings.

### Create a sprite

Choose **Sprite creator**, select a canvas size and tool, then draw or edit pixels. Use the palette controls to add or remove saved colors, and the mirror options for symmetrical drawing. **Save draft** keeps the current sprite on this device; **Export PNG** writes a transparent image.

### Animate frames

Open **Sprite animator** after loading a sheet in the slicer. Included slices become frames; reorder them by dragging, adjust the duration, then play the loop or export the frames as a horizontal PNG spritesheet. Up to 120 slices are used.

### Build a tile map

Choose **Map creator**, import a tile atlas, set its source tile dimensions, and select one tile or drag a rectangular selection in the atlas. Paint onto the map, add or hide layers, and resize the map as needed. The isometric preview is read-only; return to the top-down editor to make changes. Save maps as `.slcmap` files or export the top-down canvas as PNG.

### Remove a flat background

Choose **Background remover**, open an image, adjust tolerance and alpha cutoff, and optionally enable dark-fringe trimming. Removal starts at the image edges, so matching color enclosed by the artwork is preserved. Export the result as a transparent PNG.

## Files, accounts, and privacy

- `.slc` slicer projects and `.slcmap` maps are JSON-based files saved where you choose. A project stores its source image in the project data.
- Sprite drafts and the sprite palette are stored in this app’s local browser/WebView storage.
- Sign-up and sign-in are local convenience features, not a cloud identity service. Account records and the active session are stored in local storage; passwords are stored as salted PBKDF2-SHA-256 hashes. Do not treat this local profile as protection from someone who can access the same device profile.
- Image editing and exports happen on the device. Tauri uses native file dialogs; browser mode uses file pickers and downloads.

## Keyboard and canvas controls

- **Ctrl/Cmd + Z** — Undo in the slicer, sprite creator, map creator, and background remover. The animator uses it to undo frame-order or duration changes.
- **Esc** — Close the map view dialog or map context menu.
- **Scroll wheel** — Zoom the active canvas.
- **Middle mouse drag** — Pan a canvas.

## Astro client

`client/` is a separate Astro site containing the FrameSlice landing page and product documentation. It is not the frontend bundled into the Tauri desktop app.

- **App:** [spritesslicer.vercel.app](https://spritesslicer.vercel.app/)
- **Landing page and documentation:** [sprite-slicer-tools.netlify.app](https://sprite-slicer-tools.netlify.app/)

```sh
cd client
bun install
bun run dev
bun run build
bun run preview
```

The documentation page is available at `/documentation/`. Astro build output goes to `client/dist`; the desktop app uses the root `dist` directory.

## Project structure

```text
src/                  Vue application and editing workspaces
src/engine.js         Image slicing, map, validation, and background-removal logic
src-tauri/            Tauri 2 app configuration and Rust shell
client/               Astro landing page and documentation site
.github/workflows/    Windows installer build
```
