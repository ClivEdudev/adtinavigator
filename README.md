# ADTI Navigator

Indoor navigation for Andijan State Technical Institute: a 3D model of the building, room search, the shortest route across floors, and step-by-step directions. A 2D floor map is shown automatically on devices that can't display 3D.

> The floor plan in this version is **sample data**. Replace it with the real rooms before launch (see "Adding the real floor plan" below).

## Deploy to Cloudflare Pages

The site is plain files with no build step, so Cloudflare Pages serves it as it is.

**Option 1: from GitHub (updates itself on every push)**
1. In the Cloudflare dashboard, open **Workers & Pages → Create → Pages → Connect to Git**.
2. Pick the GitHub repository **ClivEdudev/adtinavigator** and name the project **adtinavigator**, so the address is `https://adtinavigator.pages.dev`.
3. Build settings: framework preset **None**, build command empty, build output directory `/`. Save and deploy.

**Option 2: drag and drop**
In **Workers & Pages → Create → Pages → Upload assets**, name the project and drop the whole folder.

`_headers` sets caching, security headers and lets the editor site read the room data. `404.html` is used for unknown addresses.

## Files

| Path | What it is |
|---|---|
| `index.html` | Page structure |
| `css/style.css` | All styles (light and dark) |
| `js/app.js` | Routing, directions, search, building tabs, the 2D map |
| `js/geo.js` | Building shapes, staircases and how rooms are laid out |
| `data/campus.json` | Every room on every floor (made with the editor) |
| `editor.html`, `config.js`, `js/editor.js`, `css/editor.css` | The room details editor |
| `js/scene3d.js` | The 3D view of one building at a time, route drawing and camera |
| `vendor/three.min.js` | three.js r128, bundled so the site doesn't depend on outside CDNs |
| `vendor/RoomEnvironment.js` | Soft studio lighting and reflections for the 3D view |
| `_headers` | Cloudflare Pages settings: caching, security headers, data shared with the editor site |
| `netlify.toml` | Old Netlify settings (not used on Cloudflare) |
| `manifest.webmanifest`, `favicon.svg` | Lets phones add the site to the home screen |

## QR codes

A link can set the start and destination, so a QR code at each entrance or corridor can open the page with the starting point already filled in:

```
https://adtinavigator.pages.dev/#from-entrance
https://adtinavigator.pages.dev/#from-r-e-208
https://adtinavigator.pages.dev/#from-r-e-208-to-r-e-101
```

## Campus layout

The layout follows the satellite view: the Economics building (main corridor, four long wings towards Prospekt Babura and a courtyard block towards the stadium), IBKT along Prospekt Babura next to the main gate, the two dormitory buildings behind IBKT, ARM, the cafeteria with its garden, the accounting building (Buxgalteriya) by the stadium, the stadium itself, and the new dormitory that is being built. Sizes were measured from the satellite picture (about ±3 m) and can be corrected from the official plan in `js/geo.js`.

## Outside, inside and GPS

- Each building tab opens on the **outside** view (roofs, facades, solar panels). Picking a room, tapping **Go inside**, choosing a floor or walking through the door lifts the roof and shows the **inside**.
- Inside, rooms that don't matter for the route are frosted over, so the route, the stairs and the destination stand out. Room numbers are shown only along the way.
- **Walk me there** follows the walker with the camera, shows each instruction at the top, changes floors as the walker climbs the stairs, and goes inside at the door.
- The **location button** (or "My location (GPS)" in From) shows a live blue dot. "Start from here" routes from it; inside a building, pick the floor because GPS can't tell it. If the dot is off, stand at the main gate and tap "I'm at the main gate" to correct it on that device. The campus position is set by `GEOREF` in `js/geo.js`.
- In the Economics building, rooms are only on the north side of the main corridor and on the west side of each wing; the other side is the corridor (`single: 'lo'` in `js/geo.js`).

## Filling in the real rooms

Use the room details editor: `/editor.html` on this site, or the separate editor site (its own zip, `adti-editor-site`). Both do the same thing:

1. Floors of each building, then the opening hours of each building.
2. For every building, floor and side of the corridor: the rooms in order (number, name, kind, size). Under … each room also takes search words, an exact length in metres from the official plan, a note for visitors, and its own opening hours (offices, library, canteen and service rooms).
3. Review, then **Publish now** (saves `data/campus.json` to GitHub with a fine-grained token) or download the file and upload it into `data` yourself.

Time savers: paste a list, number a whole side, copy another floor with numbers moved up, undo/redo, find any room, and a CSV spreadsheet to fill in with Excel and load back.

Visitors see the hours of offices, the library and the canteen when they pick one: "Open now · closes 17:30" or "Closed · opens Mon at 08:30", in Tashkent time.

The separate editor site sends previews with `?preview=1`. The navigator only accepts them from the addresses in the `EDITORS` list in `js/app.js` (`adtieditor.pages.dev`, its preview links, and `adtinavigator-editor.pages.dev`). `_headers` lets other sites read `data/campus.json` and `js/geo.js`.

All room data lives in `data/campus.json`; the building shapes and staircases are in `js/geo.js`. Rooms and hours in the sample data are placeholders until the real ones are entered.
