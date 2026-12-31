# hygp-mockup generator

Generates Etsy listing images for Here You Go Pup: hero, color set, and dog shot.
Each image starts from a fixed template photo, and code applies the real pattern, hardware finish and engraving.

**The model never draws product pixels.** Its only job is to return the decision JSON (names, phones, fonts,
center finish, background), and, optionally, an empty background image with no product in it.

## Set up (from a fresh clone)

```
npm install
npm run studio      # http://127.0.0.1:4173/listing
```

- Needs **Node 20.12 or newer** and internet access on the first run (storefront fonts and pattern lists are downloaded into `cache/`, which is git-ignored).
- The main photo needs `poc/templates/creatsy-stack/layers.bin` (49 MB). It is committed: it was built from the layered PSD, which stays local (`*.psd`, 670 MB). Only re-run `import-psd.js` (see below) if the PSD changes.
- Optional: AI dog-name ideas use a **local Ollama** model (`ollama pull llama3.2:1b`). Studio talks to `http://127.0.0.1:11434`. Override with `OLLAMA_MODEL=...` or `OLLAMA_HOST=...` in `.env`. If Ollama is offline, the Names panel uses built-in themed lists.

## Run

```
npm run studio      # http://127.0.0.1:4173  - live preview + template editor
                    # http://127.0.0.1:4173/listing - client page: main photo only, live settings, Download photo
npm run mockup      # CLI: renders decisions/christmas-gingerbread.json into out/listings/<pattern>/
node src/run.js --decision decisions/preview.json --mode uv   # print-direction check
```

## The three listing images (`frames.json`)

1. **Main photo**: `templates/creatsy-stack.json`, 3 collars imported from the layered Creatsy PSD, on the chosen
   background (the older hand-traced `studio-stack.json` with the leash is still available).
2. **Details & finishes**: `templates/infographic.json`. The collar gets the pattern and center finish. The three
   buckles at the bottom are already gold, rose gold and silver, so they're left alone.
3. **On a dog**: `templates/dog-park.json` for now. It will be replaced by a generated dog wearing a plain white collar (below).

Per-collar patterns: set `collarPatterns: [left, middle, right]` on a decision (or use "Different per collar" in
the UI). Empty entries fall back to `patternFile`. The leash uses the middle collar's pattern.

## Metal dog collar review

Open `/review?buckle=metal&view=a` or `/review?buckle=metal&view=c`.
Under **Buckle / Hardware**, choose Front A or Front C. The same choices are
available for the metal cat collar with `product=cat` in the URL.
Each front view has its own reflections and supports all three finishes and six shades.
The source PSD link downloads the local editable master with white webbing and gold visible.
To export the selected pattern and shade, use **Download photo**.

The two PSDs are local files in `poc/templates/dog-collar-metal-front/` and are
ignored by Git. Rebuild them from the prepared front passes and finish plates with
`node export/build_dog_metal_front.mjs` in the sibling research-ps repo.

## Cat collar listing photos

Start Studio with `npm run studio` and open `/cat-collar`. The View picker has **Plastic**,
**Breakaway**, and **Metal**. Each uses the single-collar layout, saves its own settings,
and downloads a 3000 × 3000 PNG or JPG named for the selected hardware.

The three templates are built by `run_cat_collars.ps1` in the sibling `research-ps` repo.
It uses the grounded plastic dog collar studio setup for the camera, lighting, shadows,
UV print mapping, and fabric shading. The app assets and their source PSDs are in
`poc/templates/cat-collar-*`.

## Martingale collar listing photo

Open `/martingale-collar` in Studio. It uses the single-collar listing layout
with print placement on both fabric loops and a finish picker for the sliders
and D-ring. Its settings are saved independently of the other collar pages.

Build the source PSD and runtime template with `run_martingale_collar.ps1` in
the sibling `research-ps` repo. The files are in `poc/templates/martingale-collar/`.

## Dog harness listing photo

Open `/dog-harness` in Studio. Catalog prints use the storefront's Medium
harness placement on the shell and trim. The padded backing, straps, lining, and
buckle badge use the storefront material maps. The harness uses the storefront’s
black plastic buckles and adjusters with silver links.

Build the template and the editable PSD with `run_dog_harness.ps1` in
`research-ps`. The assets live in `poc/templates/dog-harness/`.

## Batch export single-collar images

```powershell
# One catalog pattern by product ID, or pass a local image path
npm run batch:single-collar -- --pattern 8941160759511

# Build a catalog snapshot once and copy it to the devices running the batch
npm run batch:single-collar -- --make-manifest out/single-collar-catalog.json

# On device 1
npm run batch:single-collar -- --all --manifest out/single-collar-catalog.json --part 1/2 --workers 2

# On device 2
npm run batch:single-collar -- --all --manifest out/single-collar-catalog.json --part 2/2 --workers 2
```

With no `--part`, the script exports the whole catalog. With no `--manifest`, it reads the current
collections. Each product ID is exported once, even when it appears in multiple collections.
`--workers` controls parallel patterns per device and defaults to one. Use the same manifest and
part count on every device. `--out` changes the local output directory.

Each pattern goes to `out/single-collar-batch/<product-id>-<pattern>/<finish>/`, with six WebP
images per finish. Each file is square, uses the Studio's square framing, and is capped at 50 KB.
The batch targets at least 1500 × 1500 px and uses 1025 × 1025 px as its minimum when the byte
limit requires a smaller image. See [Google's product image guidance](https://support.google.com/merchants/answer/6324350).
The `max-image-preview:large` robots directive applies to the public storefront product pages.

| File | View |
| --- | --- |
| `Hero.webp` | Single Collar Side |
| `listing-1.webp` | Three-quarter |
| `listing-2.webp` | Flat, buckle closed |
| `listing-3.webp` | Diagonal repeat |
| `listing-4.webp` | Quality is in the details |
| `listing-5.webp` | How to measure |

The script uses the first suggestion from the Studio's Name ideas for each pattern, with the same
engraving on all 18 images. Ollama is used when available, with the Studio's themed names as the
fallback. The chosen engraving is saved in `design.json` alongside the finish folders. Rerun the
same command to fill in missing images or refresh older, undersized exports.

### Upload to Shopify

Pass `--upload` to use the open product-image endpoints on the same API host as collections and patterns.

```powershell
npm run batch:single-collar -- --pattern 8941160759511 --upload
npm run batch:single-collar -- --all --manifest out/single-collar-catalog.json --part 1/2 --workers 2 --upload
```

`--upload` sends all 18 WebPs in one multipart PUT per catalog product. Each file uses the
`dog_collar.metal` field and the request uses `mode=append`. Upload names include the finish
and view, such as `gold-hero.webp`, `gold-listing-01.webp`, and `rosegold-listing-05.webp`.
Local filenames stay the same. Run each catalog part only once at a time across devices and
keep the same output folder when resuming a part.

The per-pattern `shopify-upload.json` receipt lets reruns skip a confirmed upload of the same
files. After an unconfirmed request, check the product's metal collar images against the list in
`shopify-upload.pending.json`. If all 18 are attached, rename the pending file to
`shopify-upload.json` to mark the upload complete. If no images were attached, clear the pending
file and rerun. If only some were attached, resolve those partial attachments before retrying.

## Generating backgrounds and dog photos

```
set XAI_API_KEY=...
set XAI_IMAGE_MODEL=<image model id>
npm run plates:bg       # empty scenes -> poc/backgrounds/ (they show up in the UI's background picker;
                        # the earlier AI plates were moved to poc/backgrounds/_ai-generated/ and are not offered)
npm run plates:dogs     # dogs in a plain WHITE collar + leash -> poc/dogs/ (review, then trace one as a template)
node src/generate-plates.js --kind dogs --dry-run   # print the prompts without calling the API
```

Prompts are in `poc/prompts/plates.json`. Dogs wear a **white** collar on purpose: white webbing and silver
metal are what code can recolor cleanly, the same as the studio photo.

## How a frame is made

A template (`templates/*.json`) is a photo plus geometry drawn once in the editor:

| Layer       | What code does                                                                                        |
|-------------|-------------------------------------------------------------------------------------------------------|
| `strap`     | Maps the pattern PNG along the webbing using "rungs" (edge-to-edge point pairs), then multiplies it by the photo's shading. The print can't rotate. |
| `hardware`  | Re-tones the photo's metal into gold / rose gold / silver using a luminance ramp. Holes are allowed.     |
| `engraving` | Warps the engraving raster (same fit math as production) onto the buckle face and etches it in.       |
| `keep`      | Copies photo pixels untouched (used when the background is swapped).                                   |

Background swap: the new plate is multiplied by the photo's own shadows, so the contact shadows stay.

`frames.json` lists the three listing frames and which template and background each one uses.
`src/mockup/plan.js` applies the color rule: the model's pick goes on the center collar and the leash, and the
other two finishes fill the side slots in a fixed order.

## Files

- `src/mockup/core.js`: the renderer. Pure pixel math, shared by the browser and Node.
- `src/mockup/node-io.js`: Node I/O (sharp, resvg engraving), used by the CLI and the export endpoint.
- `src/ui/`: Listing Studio (listing preview + template editor, with rendering in a Web Worker).
  `listing.html/js/css` is the client page at `/listing`: the main photo only, downloaded straight from the preview canvas.
- `src/background.js`: code-drawn background presets (cached in `cache/backgrounds/`).
- `src/tools/tone-plate.js`: re-tints a baked metal plate toward the real buckle colour (used for rose gold).
- `legacy/`: the earlier GLB-render-and-paste attempt. Kept for reference only.

## Adding a template

1. Put the photo in `poc/templates/`. Use white or light webbing and plain metal, and the highest resolution you have.
2. Copy an existing `templates/*.json`, then set `base`, `width`, `height` and `slots`, and empty the `layers`.
3. In the editor, add straps (top edge first), metal outlines, and an engraving quad per buckle.
   Check the result with **Print direction** and **Masks**.
4. Reference the template from `frames.json`.

## Blender Plastic Collar view

Start Studio with `npm run studio` and open `/single-collar?view=plastic`. The view renders at 3000 × 3000 from [the plastic template](templates/plastic-blender-preview.json). The print follows the mesh UVs. The PSD's thread shading stays anchored to the collar through print and scale changes. The buckle and adjuster use the plastic finish profile. The D-ring uses a separate metal profile sampled from the Front (buckle forward) metal mockup. Under **Buckle colors**, choose Silver, Gold, or Rose gold, then compare six plastic-shade approval options from lightest to darkest. Option 4 is the current palette; these local preview choices do not change saved production colors.

Build this view in the sibling `research-ps` repo. The build reads the **HYGP buckle badge** and the **Webbing color**, **Webbing weave**, and **Webbing lighting** layers from `poc/templates/plastic-blender-preview/plastic-editable.psd` or its freshly generated equivalent. The PSD has the same 3000 px camera and an editable front-strip Smart Object. The template applies the PSD's ink-depth Levels, weave, reflection, and shadows over the selected print. Copy the generated template, its three referenced assets, and the PSD into their matching paths here. The Vercel build picks up the runtime assets from the template.

## Importing a layered PSD (preferred)

When a mockup comes as a layered PSD (Creatsy-style: `Color: collar N`, `Design: fabric ... /collar N` smart
objects, `Color: buckles /collar N`, an `Overlay layers` group and `Design: buckle (engraved)` slots), nothing has
to be traced:

```
node --max-old-space-size=12000 src/tools/import-psd.js "poc/templates/<file>.psd" <templateId> [--crop x,y,w,h] [--width 3000]
```

- Everything below the collars (background, scene shadows, drop shadow) is baked into `below.png`.
- Every mask, shading layer and warp is written to `poc/templates/<id>/layers.bin`. Each fabric smart object's
  Photoshop warp (split Bezier mesh + transform, `src/tools/psd-warp.js`) becomes a per-pixel UV map. It was checked
  against Photoshop's own render of each layer: 0.991 to 1.000 overlap inside the visible masks.
- At render time `core.js` replays the stack: collar fills, the pattern through each warp, metal fill in the chosen
  finish, stitching, then Levels / soft light / multiply / screen / Hue-Sat exactly as in the PSD, then the engraving
  through the PSD's engraving slot. With a blank white pattern it reproduces Photoshop's composite to within
  0.4 levels on average outside the fabric.
- The watermark layer is left out. **Show the parts** in the preview shows how the PSD divides each collar.
- Collar slots: PSD collar 1/2/3 = top/middle/bottom = the UI's left/middle/right. The middle one gets the best-seller finish.
- Engraving: each buckle's slot comes from the PSD's `Design: buckle (engraved)` layer, kept on that buckle's metal.
  When that layer does not sit on the plate, draw the plate in `templates/engraving-surfaces.json` (four corners in
  reading order: the text's top-left, top-right, bottom-right, bottom-left) and re-import. The importer stops on any
  slot that would put text sideways, upside down or mirrored. `node src/tools/check-engraving.js` renders every
  single-collar view with real lettering and writes `out/engraving-check/sheet.png`; it exits 1 if a slot fails.
- When the PSD has no engraving layer at all (the metal front views on `/review`), the template's `layered.engravings`
  entry carries the plate itself: `plate`, four photo corners in the same reading order, and `content`, the plate's
  size. The renderer maps the text onto it, so `layers.bin` does not change. Re-importing the template drops the
  entry; add it back. `check-engraving.js` checks these templates too.

The **Two collars, flat and open** view uses Creatsy PSD (7) in the project root. Its two object groups
are imported as separate collars. The comparison image uses plain white webbing and silver hardware,
matching the reference layout without the PSD's sample measurement artwork.

```
node --max-old-space-size=12000 src/tools/import-psd-variant.js "Dog Collar Mockup Set by Creatsy® (7).psd" single-collar-flat-pair --flat-pair --prune-slots --no-memory-limit --crop 400,0,6400,4800 --width 3000 --name "Single-collar page, Two collars, flat and open (PSD)"
node src/tools/fit-finishes.js single-collar-flat-pair
node src/tools/rosegold-shades.js single-collar-flat-pair
```

The **How to measure** view is available at `/single-collar?view=how-to-measure`. Rebuild the
3000 px sizing guide with `node src/tools/build-measure-card.js`.
