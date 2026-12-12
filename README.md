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
| `js/app.js` | Floor plan data, routing, directions, search, the 2D map |
| `js/scene3d.js` | The realistic 3D building, route drawing and camera |
| `vendor/three.min.js` | three.js r128, bundled so the site doesn't depend on outside CDNs |
| `vendor/RoomEnvironment.js` | Soft studio lighting and reflections for the 3D view |
| `netlify.toml` | Netlify settings: no build, caching and security headers |
| `manifest.webmanifest`, `favicon.svg` | Lets phones add the site to the home screen |

## QR codes

A link can set the start and destination, so a QR code at each entrance or corridor can open the page with the starting point already filled in:

```
https://YOUR-SITE.netlify.app/#from-entrance
https://YOUR-SITE.netlify.app/#from-208
https://YOUR-SITE.netlify.app/#from-208-to-101
```

## Campus layout and adding the real rooms

The campus is defined at the top of `js/app.js`. Coordinates are in metres: **x** runs along the long main building, from its north-west end (x=0) to the south-east end near the main gate (x=150), and **z** runs across it (north-east is negative, the wings are positive).

- `BLD`: the buildings (name, Uzbek name, room-number prefix, floors, search words).
- `BLOCKS`: the building parts. The Economics building is the long main block `eS` (3 floors) plus four wings `w1`–`w4` (2 floors). Then IBKT (`ib`), ARM (`ir`), the cafeteria (`cf`) and the dormitory (`dm`, outside only).
- Each block has a corridor down the middle and two bands of rooms: `lo` and `hi`, listed from the block's start to its end. Each band is a function of the floor, returning a list of:
  - `rm(length, type, 'Name', 'search words')`: a room. Type is one of `class`, `lab`, `office`, `library`, `food`, `hall`, `wc`, `service`.
  - `st()`: a staircase, 9 m long.
  - `op(length)`: an open area, where a wing joins the corridor.
  - `lob(length, 'entrance name')`: an entrance hall with an outside door.
- The lengths in a band must add up to the block's length. Rooms are numbered automatically (E-101…, wings E1-101…, IBKT K-101…).
- The outdoor paths from the main gate are the `OUT` list and the links below it.

The 3D campus, the 2D plan, search, routing and directions all update from this data. Floors of IBKT (3), the dormitory (5), ARM (2) and the cafeteria (1), and every room, are sample values until the real plans are added.
