# FrameSlice

FrameSlice is a local-first browser studio for making 2D game assets. It combines sprite-sheet slicing, pixel drawing, frame animation, tile-map editing, and flat-background removal.

The dashboard is built with Vue 3 and Vite. Image and map editing runs in the browser; Better Auth accounts are managed by the Astro SSR site on Netlify, while projects and assets stay local to the browser.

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

### Run the app

From the repository root:

```sh
bun install
bun run dev
```

Vite serves the app at `http://localhost:1420`.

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
- Better Auth manages sign-up and sign-in on the Astro SSR Netlify site. The separate Netlify dashboard exchanges a short-lived, single-use ticket for an eight-hour signed token, keeps it in `sessionStorage`, and verifies it against the Astro site before opening studio routes. The two sites use different `netlify.app` domains, so this is a bearer token, not a shared HttpOnly cookie; keep `DASHBOARD_SESSION_SECRET` private and the token lifetime short.
- Display-name preferences, drafts, and editor state are stored locally. Image processing and exports happen on the device.
- The app uses browser file pickers and downloads.

## Keyboard and canvas controls

- **Ctrl/Cmd + Z** — Undo in the slicer, sprite creator, map creator, and background remover. The animator uses it to undo frame-order or duration changes.
- **Esc** — Close the map view dialog or map context menu.
- **Scroll wheel** — Zoom the active canvas.
- **Middle mouse drag** — Pan a canvas.

## Astro client

`client/` is a separate Astro SSR site containing the FrameSlice landing page, Better Auth sign-in, and product documentation.

- **Landing page, authentication, and API:** [sprite-slicer-tools.netlify.app](https://sprite-slicer-tools.netlify.app/)
- **Dashboard:** [dashboard-spriteslicer.netlify.app](https://dashboard-spriteslicer.netlify.app/)

```sh
cd client
bun install
bun run dev
bun run build
bun run preview
```

The documentation page is available at `/documentation/`. Astro build output goes to `client/dist`; the app frontend uses the root `dist` directory.

Deploy the root Vue dashboard and `client/` Astro site as two separate Netlify sites. Use the repository root as the dashboard's base directory and `client/` as the Astro site's base directory so each site uses its own `netlify.toml`.

The root `netlify.toml` points the dashboard at `https://sprite-slicer-tools.netlify.app`. Set `DATABASE_URL`, `BETTER_AUTH_SECRET`, `PUBLIC_SITE_URL`, `PUBLIC_DASHBOARD_URL`, and `DASHBOARD_SESSION_SECRET` on the Astro Netlify site. `PUBLIC_SITE_URL` must be `https://sprite-slicer-tools.netlify.app`; `PUBLIC_DASHBOARD_URL` must match the dashboard URL; and `DASHBOARD_SESSION_SECRET` must be at least 32 characters. Also set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` if Google sign-in is enabled, and add `${PUBLIC_SITE_URL}/api/auth/callback/google` as the Google OAuth authorized redirect URI. Apply `client/drizzle/0001_dashboard_ticket_exchange.sql` to the Postgres database before using dashboard sign-in.

## Project structure

```text
src/                  Vue application and editing workspaces
src/engine.js         Image slicing, map, validation, and background-removal logic
client/               Astro landing page and documentation site
```
