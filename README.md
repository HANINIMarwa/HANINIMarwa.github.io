# Portfolio

My portfolio, with a small 3D scene made of voxels: my GitHub avatar on a floating desert island. It has a sunset theme and a night theme.

![The site in light and dark mode](docs/preview.png)

## How it works

1. **Character:** the front of the head follows the avatar pixel by pixel (1 voxel = 1 pixel). The hair, the back and the sides are built in code, without any 3D file.
2. **Themes:** the page follows the system setting, then remembers the visitor's choice. The scene fades from sunset to night in 0.6 s.
3. **Interactions:** drag to turn the island, click the golden cube to make it burst.
4. **Fallback:** without WebGL, the avatar image replaces the scene. The animation stops when the scene is off screen or when the visitor prefers reduced motion.

## Tools

JavaScript, Three.js, Vite, CSS, GitHub Actions, GitHub Pages

## Run it

You need Node.js 22.12 or later.

```bash
npm install
npm run dev      # development server
npm run build    # production files in dist/
```

The `Deploy to GitHub Pages` workflow publishes the site. It is started by hand from the Actions tab.

## Where things are

| File | Content |
| --- | --- |
| `index.html` | Page text, experience and contact |
| `src/data/projects.js` | Project cards |
| `src/theme.js` | Light and dark mode |
| `src/scene/character.js` | The character and the cube |
| `src/scene/island.js`, `sky.js`, `lights.js` | Island, sun, moon, stars and lights |
| `src/scene/animations.js` | Animations, mouse and touch |
