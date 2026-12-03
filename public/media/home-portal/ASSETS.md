# Homepage raster assets

Created with the built-in Image Gen tool for this project. Six original transparent PNG emblems are delivered at 384 × 384. The generated background is a 1672 × 941 JPEG (quality 88). No external hotlinks or user Temp files are required at runtime.

The current homepage places these blue glass emblems on the site's blue/white translucent surfaces. The original navy wallpaper is softened beneath a pale-blue overlay to match the other public pages.

## Shared direction

Premium enterprise app emblem, physically rendered sapphire/ice-blue transparent glass plus brushed silver, gentle cyan refraction, centered three-quarter view occupying about 70% of the square. True alpha background; no enclosing tile, frame, text, brand logos, robots, people or particles. Preserve the reference emblem's material and lighting across the set.

| File | Individual subject | Original generation output |
| --- | --- | --- |
| leads.png | Magnifying lens with three connected nodes, representing lead discovery. | exec-4a4e24e6-90a3-4b29-8fe3-ea8df3359bae.png |
| webmaster.png | Small thin silver desktop monitor with exactly three blue translucent bar-chart columns; clean transparent silhouette. | exec-4d818ddb-37ec-435f-9bed-d6f99a34786b.png |
| website.png | Two overlapping blue glass browser windows with a banner and three blocks, thin silver rims. | exec-2f0e5897-e70e-475c-9046-703e4c537793.png |
| social.png | Blue glass camera/play lens with a slim content card. Style reference: leads.png. | exec-fde09a90-1d9e-4fed-95db-28f31e30ba6a.png |
| tools.png | Two-by-two cluster of four blue glass utility modules, integrated silver gear. Style reference: website.png. | exec-92516423-f457-4b3a-a883-1c36ee2840d4.png |
| account.png | Slim glass credential card with a symbolic head-and-shoulders profile and blank fields; not a real portrait. Style reference: website.png. | exec-56ef1966-cd11-4c4d-8ef0-ef9cd4418a18.png |
| background.jpg | Wide minimal midnight-navy background; a broad sapphire gradient from lower right to upper left, faint silver-blue sweep at bottom, calm top and center. No text, symbols, icons, robots, humans, spheres, grids, particles, stars, neon or UI. | exec-c90f1e73-8746-4076-b2e4-8bc567246296.png |

Original outputs remain in the Codex generated-images directory. These files are application-owned bitmap assets, not screenshots of functional UI. Existing shared brand imagery, library-derived arrow/support icons and the real customer-service QR code are reused unchanged.

## Delivery optimization — 2026-12-03

The six entry icons also ship as 384×384 WebP copies. The homepage uses `picture` to select WebP, with the original PNG as fallback. Transparency and layout dimensions are retained. These are encoded copies of the approved artwork, with no new generated visual content. Combined transfer size: 959,251 → 124,828 bytes (87.0% smaller).

Regenerate with `node scripts/optimize-home-assets.mjs` using the existing Next optional Sharp dependency (generated with Sharp 0.34.5, WebP quality 86, alpha quality 100). Encoding runs only when preparing assets; normal development, build and production requests use the committed files.
