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

## Adding the real floor plan

Open `js/app.js` and edit the `PLAN` object near the top. Each floor has a north side (`n`) and a south side (`s`) of a central corridor. Each side holds 10 slots, and each slot is 6 m wide:

```js
[slots, 'room number', 'Name', 'type', 'extra search words']
```

- `slots`: how many 6 m slots the room takes (a value of 2 makes a 12 m room)
- `type`: one of `class`, `lab`, `office`, `library`, `food`, `hall`, `wc`, `service`, `entrance`, `stairs`. This controls the furniture, the floor material and the colour.
- Extra search words can be in Uzbek or Russian, for example `'kutubxona biblioteka'`.

The slots on each side must add up to 10. The 3D model, the 2D map, search and routing all update from this one list.
