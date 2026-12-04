# For Marissa

A complete static website built around the original [Kenzamn/lily](https://github.com/Kenzamn/lily) flower geometry. Pink lilies, green stems, a closed bud, a fading bloom, and luminous filaments on pure black. No backend, API keys, CDN, external fonts, or runtime dependencies.

## Preview on your computer

Install Node.js 20 or later, then open a terminal in this project folder:

```sh
npm start
```

Open **http://localhost:4173** in a current browser. You do not need `npm install`. Keep the terminal running while viewing; Ctrl+C stops it. Opening `index.html` directly with a `file://` URL does not support module workers reliably; use the local server.

## Interact

- Move the pointer, or drag on a touch screen: gently turn the bouquet.
- Click/tap the canvas, or choose **Scatter**: particles disperse and return over 4.4 seconds.
- **Pause / Play**, or Space when focused on the page/canvas: stop or resume continuous sway and pointer rotation. Scatter and Immerse also work while paused. After a paused scatter, the bouquet returns to its still pose.
- Enter while the canvas is focused: scatter.
- **Immerse**, or I while focused on the page/canvas: hide the interface. Escape or **Exit immersion** returns it. This is an uncluttered page view; browser chrome is controlled by your browser's own fullscreen mode.
- **A letter for you** opens the note for Marissa. Expand **About this bouquet** beneath it to change particle detail.

The operating system's reduced-motion preference starts the bouquet paused. Choose Play for continuous motion or Scatter for a single effect. Keyboard shortcuts do not intercept buttons, form fields, or the open dialog. The dialog supports Escape and restores focus to its opener.

## Deploy to your own Cloudflare Pages

Nothing has been uploaded or published. Choose either Direct Upload or Git integration when you are ready.

### Easiest: upload the ready-made site

1. Open **Workers & Pages** in your Cloudflare dashboard.
2. Create a **Pages** application and choose **Direct Upload / Drag and drop your files**. Cloudflare's dashboard may present this under **Create application → Get started**.
3. Name your project.
4. Upload the provided **`lily-cloudflare-pages.zip`**, or drag this project's **`public`** folder into the upload area. The archive contains `index.html` at its root.
5. Review the files and choose **Deploy site** when you want to publish. Cloudflare supplies your `pages.dev` address.

Use the deployment archive, not the complete-project archive, for direct upload. The deployment archive is already built. For later changes, `npm run build` copies `public/` into `dist/`; upload the contents of `dist/`.

Direct Upload projects cannot later be switched to Git integration; create a separate Git-connected project if you want automatic updates.

### Automatic deployments from Git

1. Put the contents of this project in your own GitHub or GitLab repository, keeping the attribution notice.
2. Create a Pages project with Git integration and select that repository.
3. Use these build settings:

| Setting | Value |
| --- | --- |
| Framework preset | None |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | Leave blank if the project is at the repository root |
| Node version, if requested | 22 or later |

No environment variables, secrets, bindings, Functions, or database are required. Do not upload `reference/`, local test files, or the complete project as the public output.

### Optional command-line deployment

Run these yourself when you approve publishing:

```sh
npm run build
npx wrangler login
npx wrangler pages deploy dist --project-name=lily-bouquet
```

Wrangler prompts to create/select your Pages project. This command publishes to your Cloudflare account. No deployment command is part of `npm start`, `npm run check`, or `npm run build`.

Official instructions: [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/), [Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/). Cloudflare also promotes Workers Static Assets for new projects; this package remains a plain static Pages-compatible site as requested.

## Rendering and performance

The original bouquet uses **373,060 points**, **16,210 hair segments**, and **6,000 connecting filaments**. All geometry is generated once in a module worker and transferred to GPU buffers. Animation and scattering happen in vertex shaders, with four draw calls per frame and no per-frame particle allocation.

Automatic mode uses one third of the original points on screens up to 600 pixels wide, retaining all flower components, and switches to the same lighter mode after sustained slow frames. Device pixel ratio is capped at 1.75 (1.35 in light mode), with a 3.2-million-pixel framebuffer ceiling. The page stops requesting animation frames while hidden, while showing the letter, or while paused between scatter effects. Geometry buffers are reused after WebGL context restoration.

Current desktop and mobile browsers with WebGL and module worker support are the target. A screenshot of the actual bouquet appears when JavaScript or WebGL is unavailable. Performance depends on the device and browser; see `VERIFICATION.md` for what was tested.

## Files and customization

- `public/`: complete deployable static site.
- `public/geometry.js`: upstream flower geometry and seeded arrangement.
- `public/app.js`: WebGL shaders, animation, interaction, and responsive fitting.
- `public/style.css`: interface appearance and responsive controls.
- `public/poster.jpg`: actual rendered still for loading/fallback.
- `public/_headers`: Cloudflare response headers and same-origin content policy.
- `scripts/`: dependency-free local server, check, and build helpers.
- `reference/lily.original.html`: unmodified upstream source for comparison, outside the deployment output.
- `ATTRIBUTION.md`: original source, commit, modifications, and license status.

The prior chat's generated reference image was not present in its retrievable attachments. This implementation therefore preserves the original repository geometry directly; it does not claim pixel-for-pixel agreement with an unavailable generated image.

Run `npm run check` to verify syntax, geometry validity, and static-package completeness. See `ATTRIBUTION.md` before redistributing upstream-derived code: the inspected original repository did not provide a license.
