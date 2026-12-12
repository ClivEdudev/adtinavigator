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
| `editor.html`, `js/editor.js`, `css/editor.css` | The room details editor |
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

## Filling in the real rooms

Open **/editor.html** on the site (there is a "Room details editor" link at the bottom of the side panel). It asks one question at a time:

1. How many floors each building has.
2. For every building, floor and side of the corridor: the rooms in order, with number, name, kind of room, rough size and other search words (Uzbek or Russian names). Staircases and the places where the wings join are fixed and shown between the lists. A live floor plan shows where you are.
3. A review page that flags repeated numbers, buildings with no entrance, and rooms without numbers.

Everything saves on the device you type on. **Preview in navigator** opens the site with your draft (a bar at the top says it is a preview). When you're done, **Download campus.json** and upload it into the `data` folder of the GitHub repository, replacing the old file. Netlify redeploys on its own.

All room data lives in `data/campus.json`; the building shapes and staircases are in `js/geo.js`. The 3D views, 2D plan, search, routing and directions all read from these two files. Rooms in the sample data are placeholders until the real ones are entered.
