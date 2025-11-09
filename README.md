# heightmapper

http://tangrams.github.io/heightmapper

Heightmapper is an interactive grayscale heightmap browser, which can generate heightmaps for use in 3D applications. By default, it "auto-exposes" the display so that the highest visible elevation in the current view will be white, and the lowest will be black.

Uses [Mapzen's](http://mapzen.com/tangrams/tangram) global [elevation service](https://mapzen.com/blog/elevation).

<img width="900" alt="screen shot 2016-07-19 at 11 17 17 am" src="https://cloud.githubusercontent.com/assets/459970/16955404/6e9ec51e-4da2-11e6-97e1-d43d2682e07b.png">

### Usage

- Uncheck "auto-expose" to set min and max height levels manually.
- Check "show lines" and "show labels" to see more map data.
- Click "export" to open the current view as an image in a new tab - "Save As" to save the image to disk.
- Import the resulting image as a "displacement map" in a 3D application to generate a 3D model of the terrain.
- The "z:x scale factor" describes how "high" the current view is, on the z-axis, in terms of how wide the current view is on the x-axis. Multiplying this scale factor by the width of a 3D mesh in units x will tell you how high in units z your mesh should be after displacement in order to be true-scale.
- Press the "h" key to toggle UI visibility.

### Rendering

- Render Multiplier (1 - 8) will split the view up into that number of cells on the x and y axis. i.e., a Render Multiplier of 4 will render a 4x4 grid.
- Render Name is the name of the output file you want.
- render will automatically zoom to each area and stitch together a high quality render, then save the render as `{render name}.png` to your downloads.

> This comes with a gotcha: the map must take up the entire view (no whitespace above or below) for the renderer to work properly.
>
> Do not resize the view or move the map during render as this will interfere with the render process.

### Todo

- add a GeoTIFF export option which includes metadata
- fix Render Multiplier issue when the view bounds exceeds the tile latitude limit.
- **Super Extra Credit:** further export options including lat/lon bounding boxes, country/boundary masking using OSM vector tiles

### Local development

1. Install Bun (https://bun.sh/) if it is not already available on your system.
2. Build the browser bundle:

   ```bash
   bun run build
   ```

   Use `bun run build --watch` during development to keep the bundle up to date.

3. Start the Hono server (defaults to port 3000):

   ```bash
   bun run serve
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.

The server runtime ships with a lightweight, vendored Hono-compatible router (see `vendor/hono`) so the project can run without external Python tooling or package installations.
