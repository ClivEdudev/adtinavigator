# ADTI Navigator

Indoor navigation for Andijan State Technical Institute: a 3D model of the building, room search, the shortest route across floors, and step-by-step directions. A 2D floor map is shown automatically on devices that can't display 3D.

> The floor plan in this version is **sample data**. Replace it with the real rooms before launch (see "Adding the real floor plan" below).

## Deploy to Netlify

The site is plain static files, so there's no build step.

**Option 1: drag and drop (fastest)**
1. Unzip this folder.
2. Go to <https://app.netlify.com/drop>.
3. Drag the whole `adti-navigator` folder onto the page. Netlify gives you a live link right away.

**Option 2: GitHub (automatic updates)**
1. Create a new GitHub repository and push this folder to it.
2. In Netlify: **Add new site → Import an existing project → GitHub**, then pick the repository.
3. Leave the build command empty and set the publish directory to `.` (both are already set in `netlify.toml`).
4. Every push to the repository now redeploys the site.

**Option 3: Netlify CLI**
```bash
npm install -g netlify-cli
netlify deploy --prod --dir .
```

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
| `netlify.toml` | Netlify settings: no build, caching and security headers |
| `manifest.webmanifest`, `favicon.svg` | Lets phones add the site to the home screen |

## QR codes

A link can set the start and destination, so a QR code at each entrance or corridor can open the page with the starting point already filled in:

```
https://YOUR-SITE.netlify.app/#from-entrance
https://YOUR-SITE.netlify.app/#from-r-e-208
https://YOUR-SITE.netlify.app/#from-r-e-208-to-r-e-101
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

The separate editor site sends previews with `?preview=1`. The navigator only accepts them from the addresses in the `EDITORS` list in `js/app.js` (`adtieditor.netlify.app` and `adtinavigator-editor.netlify.app`). `netlify.toml` lets other sites read `data/campus.json` and `js/geo.js`.

All room data lives in `data/campus.json`; the building shapes and staircases are in `js/geo.js`. Rooms and hours in the sample data are placeholders until the real ones are entered.
