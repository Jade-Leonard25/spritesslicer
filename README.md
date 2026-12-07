# FrameSlice

FrameSlice is a local-first browser studio for making 2D game assets. It combines sprite-sheet slicing, pixel drawing, frame animation, tile-map editing, and flat-background removal.

The app is built with Vue 3 and Vite. Image and map editing runs in the browser, public community pages are available at `/community`, and Vue views handle sign-in and registration through Better Auth on the Hono Worker. Projects and assets stay local to the browser.

## Workspaces

- **Image slicer** — Open a sprite sheet, set a row-and-column grid, adjust its guides, inspect previews, and export each slice as PNG or JPG. You can also remove and export a slice’s background.
- **Sprite creator** — Draw on a transparent 16 × 16, 32 × 32, or 64 × 64 canvas. Pencil, eraser, fill, eyedropper, mirrored drawing, a saved color palette, and undo/redo are available. Export as PNG.
- **Sprite animator** — Animate included slicer frames, reorder them, preview playback, set frame duration, and export a horizontal PNG spritesheet.
- **Map creator** — Build top-down maps from image tile atlases. Paint, erase, fill, and sample tiles across layers; add, select, hide, or delete layers; preview the result in a read-only isometric view; save the map or export it as PNG.
- **Background remover** — Remove a flat background connected to the image edges, adjust color tolerance and alpha cutoff, optionally trim dark fringe, and export a transparent PNG.
- **2D Game Engine** — Build 2D scene trees across multiple open scene tabs, import and place image assets, cut sprite sheets, preview sprite animation, and configure keyboard movement for `CharacterBody2D`. The viewport includes select, move, rotate, scale, grid snapping, zoom, panning, and right-click actions to add or instantiate nodes at a position. The editor catalog contains 107 Godot-style node types; most type-specific APIs are reference metadata rather than implemented runtime behavior.

### Image limits

Images can be PNG, JPG/JPEG, WEBP, or BMP. The slicer and tile-atlas importer enforce a file-size limit below 64 MB and maximum dimensions of 4096 × 4096 pixels or 16,777,216 total pixels.

The slicer supports up to 64 rows and 64 columns. The animator uses up to 120 included slices, with frame durations from 40 to 1000 ms. Maps support dimensions up to 500 × 500 cells and up to 64 layers. Tile dimensions can be set from 1 to 512 pixels.

## Getting started

### Requirements

- [Bun](https://bun.sh/) for JavaScript dependencies and scripts.

### Run the app

From the repository root:

```sh
bun install
bun run dev
```

Vite serves the app at `http://localhost:1420`.

For local sign-in and community features, copy `process-server/.dev.vars.example` to `process-server/.dev.vars`, set a random `BETTER_AUTH_SECRET` of at least 32 characters, and configure OAuth credentials if testing Google or GitHub sign-in. Copy `.env.example` to `.env` at the repository root and set `VITE_PROCESS_API_URL=http://localhost:8787`. Run the Hono Worker (`cd process-server && bun run db:migrate:local && bun run dev`) and dashboard (`bun run dev`) in separate terminals. The dashboard uses port 1420 and Hono uses port 8787. Register Google and GitHub OAuth callbacks with their providers as `http://localhost:8787/api/auth/callback/google` and `http://localhost:8787/api/auth/callback/github`.

### Build

```sh
bun run build
```

The production frontend is generated in `dist/`.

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

### Use the 2D game engine

1. Open a `.scene.json` from **File → Open Scene JSON**, or click a saved scene in FileSystem. To start fresh, create a root node before adding children. Right-click empty Scene-panel space to create a root; right-click a node to add a child, duplicate it, or delete it and its descendants.
2. Import image files from the FileSystem panel or drop them into the asset area. Drag an asset to the viewport or a scene node, or click its plus button to place it under the selected node.
3. Select a `Sprite2D` or `AnimatedSprite2D`, then choose **Cut Sprite Sheet** in the Inspector. Configure rows, columns, the selected frame, four independent margins, and horizontal/vertical spacing. Uneven pixel divisions distribute their remainder across frames.
4. Use the Sprite Sheet and Animation docks to inspect frames. `AnimatedSprite2D` can preview frames in the viewport at the configured FPS.
5. To preview keyboard movement, add a `CharacterBody2D`, add a `CharacterController2D` beneath it, then configure the movement keys and speed in the Inspector. Hold the keys while **Run Scene** is active.
6. Select a node and choose **Attach Script** in the Inspector or right-click it and choose **Add Script**. Scripts are JavaScript files in the browser FileSystem and are included in Scene JSON. Connect an `AnimatedSprite2D` from the Script editor to generate an import line.
7. **Remove image** unassigns a texture while keeping the project asset. The FileSystem trash button deletes the image asset and clears references to it from scene nodes.

The **2D node and function reference** in `/documentation` lists all catalogued node types, their declared functions, and properties. Functions labeled **Editor action** are wired to scene-tree operations. `CharacterController2D` movement and sprite animation previews run in the editor. JavaScript scripts can be edited and saved, but are not executed yet. Downloaded Scene JSON bundles its referenced images and scripts; opening the file restores them to the browser's project asset library.

## Files, accounts, and privacy

- `.slc` slicer projects and `.slcmap` maps are JSON-based files saved where you choose. A project stores its source image in the project data.
- The 2D Game Engine stores imported image assets in browser project storage. Downloaded Scene JSON bundles the images referenced by its nodes, and opening it restores them to the current browser's asset library. Saved scene bundles are also available to open from the FileSystem when they fit the asset library's size limit.
- Sprite drafts and the sprite palette are stored in this app’s local browser storage.
- Better Auth on the Hono Worker manages email/password, Google, and GitHub sign-in. Auth users and sessions are stored in D1; the Vue app keeps its bearer token in session storage. OAuth uses a short-lived, single-use handoff code so the flow works across the dashboard and Worker domains. Existing Go accounts are not migrated and must register again. The existing Neon database and its data are left untouched.
- The Hono API and Drizzle/D1 manage feedback reports, community posts, comments, nested replies, likes, and notifications. Existing community records in Neon are not automatically copied to D1.
- Community posts are publicly readable; submitting reports, liking posts, and replying require sign-in. Account email addresses are kept private and are not included in community responses.
- Display-name preferences, drafts, and editor state are stored locally. Image processing and exports happen on the device.
- The app uses browser file pickers and downloads.

## Keyboard and canvas controls

- **Ctrl/Cmd + Z** — Undo in the slicer, sprite creator, map creator, and background remover. The animator uses it to undo frame-order or duration changes.
- **Esc** — Close the map view dialog, map context menu, or editor context menu.
- **Right-click** — Open node actions in the Scene panel or use the viewport menu to add a node, instantiate a scene, or move the selected node at the cursor.
- **Scroll wheel** — Zoom the active canvas.
- **Middle mouse drag** — Pan the 2D viewport; dragging empty viewport space also pans.

## Community and deployment

The home page at `/` introduces FrameSlice; `/dashboard` opens the studio and `/documentation` explains each workspace. The community, dashboard, documentation, and legal pages use history-based routes so direct links load correctly. The privacy policy and terms are at `/privacy-policy` and `/terms-of-service`. The client is deployed as the `spritesslicer` Cloudflare Worker with SPA fallback enabled in the root `wrangler.jsonc`. `.github/workflows/deploy-client.yml` builds and deploys it on pushes to `main`; pull requests run the build without deploying. The client deployment reuses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the process-server deployment setup. Disable any separate Cloudflare Git build for this Worker to avoid duplicate deployments. Public content pages are indexable; account, auth, feedback, and studio routes are marked `noindex`.

Deploy the Hono API from `process-server/` to Cloudflare Workers and bind its D1 database. Configure `BETTER_AUTH_SECRET` and any enabled Google/GitHub credentials as Worker secrets; `BETTER_AUTH_URL` and `CORS_ALLOWED_ORIGINS` are in `process-server/wrangler.jsonc`. Register OAuth callbacks as `<Worker URL>/api/auth/callback/google` and `<Worker URL>/api/auth/callback/github`. Apply D1 migrations with Wrangler. Production builds default to the deployed Worker URL in `.env.production`; set `VITE_PROCESS_API_URL` in the Vue deployment to override it.

## License

FrameSlice is dual-licensed. You may use it under the terms of either the [MIT License](LICENSE-MIT) or the [Apache License, Version 2.0](LICENSE-APACHE), at your option.

## Project structure

```text
src/                  Vue application, views, and editing workspaces
src/views/            Studio, community, feedback, and auth route pages
process-server/       Hono/Cloudflare Workers API with Drizzle and D1
```
