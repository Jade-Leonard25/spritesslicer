# FrameSlice

FrameSlice is a local-first browser studio for making 2D game assets. It combines sprite-sheet slicing, pixel drawing, frame animation, tile-map editing, and flat-background removal.

The app is built with Vue 3 and Vite. Image and map editing runs in the browser, public community pages are available at `/community`, and Vue views handle sign-in and registration. The Go API manages accounts and sessions. Projects and assets stay local to the browser.

## Workspaces

- **Image slicer** — Open a sprite sheet, set a row-and-column grid, adjust its guides, inspect previews, and export each slice as PNG or JPG. You can also remove and export a slice’s background.
- **Sprite creator** — Draw on a transparent 16 × 16, 32 × 32, or 64 × 64 canvas. Pencil, eraser, fill, eyedropper, mirrored drawing, a saved color palette, and undo/redo are available. Export as PNG.
- **Sprite animator** — Animate included slicer frames, reorder them, preview playback, set frame duration, and export a horizontal PNG spritesheet.
- **Map creator** — Build top-down maps from image tile atlases. Paint, erase, fill, and sample tiles across layers; add, select, hide, or delete layers; preview the result in a read-only isometric view; save the map or export it as PNG.
- **Background remover** — Remove a flat background connected to the image edges, adjust color tolerance and alpha cutoff, optionally trim dark fringe, and export a transparent PNG.
- **2D Game Engine** — Build and preview scenes in a familiar editor workflow. No account is required to use any workspace.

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

For local sign-in and feedback, copy `.env.example` to `.env` at the repository root and set `VITE_API_URL=http://localhost:8080`. Configure `DATABASE_URL`, `SESSION_SIGNING_KEY`, local CORS origins, and any OAuth credentials in `server/.env`. Run the Go API (`cd server && go run .`) alongside the dashboard (`bun run dev`). The dashboard uses port 1420 and the API uses port 8080. Google and GitHub OAuth callback URLs must be registered with their providers as `http://localhost:8080/api/auth/google/callback` and `http://localhost:8080/api/auth/github/callback`.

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

## Files, accounts, and privacy

- `.slc` slicer projects and `.slcmap` maps are JSON-based files saved where you choose. A project stores its source image in the project data.
- Sprite drafts and the sprite palette are stored in this app’s local browser storage.
- The Go API manages email/password, Google, and GitHub sign-in. The Vue app exchanges a short-lived, single-use ticket for an eight-hour signed session token stored in a browser cookie. The Go API verifies the signature without querying Neon for routine session checks. The browser-readable token cannot be revoked early; signing out clears it locally. Existing scrypt password hashes remain compatible, so current email/password accounts continue to work.
- Community posts are publicly readable; submitting reports, liking posts, and replying require sign-in. Account email addresses are kept private and are not included in community responses.
- Display-name preferences, drafts, and editor state are stored locally. Image processing and exports happen on the device.
- The app uses browser file pickers and downloads.

## Keyboard and canvas controls

- **Ctrl/Cmd + Z** — Undo in the slicer, sprite creator, map creator, and background remover. The animator uses it to undo frame-order or duration changes.
- **Esc** — Close the map view dialog or map context menu.
- **Scroll wheel** — Zoom the active canvas.
- **Middle mouse drag** — Pan a canvas.

## Community and deployment

The community is the public entry page and uses history-based routes so `/community`, `/login`, and `/register` load directly. The root Netlify configuration rewrites those paths to the Vue app. The community route is indexable; account, auth, feedback, and studio routes are marked `noindex`.

Deploy the Vue app from the repository root and `server/` to Render. Set `DATABASE_URL`, `SESSION_SIGNING_KEY` (at least 32 random bytes), `PUBLIC_API_URL`, `PUBLIC_DASHBOARD_URL`, `CORS_ALLOWED_ORIGINS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, and `GITHUB_CLIENT_SECRET` on the Go service. Register the Google and GitHub callback URIs using `<PUBLIC_API_URL>/api/auth/google/callback` and `<PUBLIC_API_URL>/api/auth/github/callback`. Set `VITE_API_URL=<PUBLIC_API_URL>` for the Vue deployment. Go automatically migrates the auth tables at startup.

## Project structure

```text
src/                  Vue application, views, and editing workspaces
src/views/            Studio, community, feedback, and auth route pages
server/               Go API for auth, community, and feedback
```
