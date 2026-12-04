# Homepage raster assets

The current AI prospecting emblem is `leads-spider-ai.png` / `leads-spider-ai.webp`: the user's selected raised-body image, retained exactly as selected, with a central AI brain, four paired legs and web/customer terminal squares. See [the original prompt and delivery details](leads-spider-ai.md). Earlier concepts below are retained as provenance.

Created with the built-in Image Gen tool for this project. Six original transparent PNG emblems are delivered at 384 × 384. The generated background is a 1672 × 941 JPEG (quality 88). No external hotlinks or user Temp files are required at runtime.

The current homepage places these blue glass emblems on the site's blue/white translucent surfaces. The original navy wallpaper is softened beneath a pale-blue overlay to match the other public pages.

## Shared direction

Premium enterprise app emblem, physically rendered sapphire/ice-blue transparent glass plus brushed silver, gentle cyan refraction, centered three-quarter view occupying about 70% of the square. True alpha background; no enclosing tile, frame, text, brand logos, robots, people or particles. Preserve the reference emblem's material and lighting across the set.

| File | Individual subject | Original generation output |
| --- | --- | --- |
| leads.png | Magnifying lens with three connected nodes, representing lead discovery. | exec-4a4e24e6-90a3-4b29-8fe3-ea8df3359bae.png |
| leads-agent.png | Glass AI processor connected to a customer profile with a qualification check; replaces the magnifying lens for AI prospecting. Style reference: leads.png. | exec-4c53a925-43e3-4d97-8626-0e32a1ffa62c.png |
| leads-crawler.png | Earlier neural-brain software agent with eight radial collection branches, web-page nodes and customer nodes. Style reference: tools.png. | exec-a72571be-a32d-4cef-a8da-e6e74ddd693e.png |
| leads-crawler-ai.png | Earlier AI prospecting spider with a bold central AI mark and data pads mounted above extra toe segments. | exec-e4b5cdb7-6290-4526-8f77-d0f55fd377e1.png |
| leads-spider-ai.png | User-selected raised-body AI spider with four paired legs and web/customer terminal squares. | exec-9823673a-38d3-49d4-b37a-e5d3254aa334.png |
| webmaster.png | Small thin silver desktop monitor with exactly three blue translucent bar-chart columns; clean transparent silhouette. | exec-4d818ddb-37ec-435f-9bed-d6f99a34786b.png |
| website.png | Two overlapping blue glass browser windows with a banner and three blocks, thin silver rims. | exec-2f0e5897-e70e-475c-9046-703e4c537793.png |
| social.png | Blue glass camera/play lens with a slim content card. Style reference: leads.png. | exec-fde09a90-1d9e-4fed-95db-28f31e30ba6a.png |
| tools.png | Two-by-two cluster of four blue glass utility modules, integrated silver gear. Style reference: website.png. | exec-92516423-f457-4b3a-a883-1c36ee2840d4.png |
| account.png | Slim glass credential card with a symbolic head-and-shoulders profile and blank fields; not a real portrait. Style reference: website.png. | exec-56ef1966-cd11-4c4d-8ef0-ef9cd4418a18.png |
| digital.png | Digital membership card with a silver sparkle and glass cloud; replaces the account silhouette for the AI digital services homepage entry. Style reference: account.png. | exec-493b17f3-810a-4f35-8416-7be2427e2840.png |
| technical.png | Blue glass technical toolbox with a silver handle, wrench and screwdriver, for remote and on-site support. Style reference: account.png. | exec-26cebc1f-2a06-4cad-ac35-744a9e081368.png |
| background.jpg | Wide minimal midnight-navy background; a broad sapphire gradient from lower right to upper left, faint silver-blue sweep at bottom, calm top and center. No text, symbols, icons, robots, humans, spheres, grids, particles, stars, neon or UI. | exec-c90f1e73-8746-4076-b2e4-8bc567246296.png |

Original outputs remain in the Codex generated-images directory. These files are application-owned bitmap assets, not screenshots of functional UI. Existing shared brand imagery, library-derived arrow/support icons and the real customer-service QR code are reused unchanged.

## Delivery optimization — 2026-12-03

The six entry icons also ship as 384×384 WebP copies. The homepage uses `picture` to select WebP, with the original PNG as fallback. Transparency and layout dimensions are retained. These are encoded copies of the approved artwork, with no new generated visual content. Combined transfer size: 959,251 → 124,828 bytes (87.0% smaller).

Regenerate with `node scripts/optimize-home-assets.mjs` using the existing Next optional Sharp dependency (generated with Sharp 0.34.5, WebP quality 86, alpha quality 100). Encoding runs only when preparing assets; normal development, build and production requests use the committed files.

## AI digital services replacement — 2026-12-03

Built-in `image_gen` created `digital.png`; the delivered PNG and WebP are 384×384 and preserve the generated transparency. The original account artwork remains available. The card's internal configuration key stays `account` so saved sort order and visibility are retained; an unchanged legacy account card is upgraded to the digital services title, image and storefront destination. Administrator-defined titles, destinations and images are preserved.

Generation prompt:

> Use case: stylized-concept. Asset type: a single square app emblem for the existing Yuxing homepage's AI digital services card. The supplied account.png is a STYLE REFERENCE only: match its sapphire/ice-blue transparent glass, brushed silver trim, gentle cyan refraction, realistic three-quarter angle, premium understated enterprise style and scale. Generate a new subject, a blue glass digital membership/entitlement card with one simple four-point silver sparkle inset, backed by a small blue glass cloud to suggest online digital services. No profile/person symbol, no robot, no words, letters or numbers, no brands. One integrated compact composition, centered, silhouette occupying about 75% of square, clear at 100px. True transparent alpha background; no tile, frame, floor, external shadow, scenery or background glow. Smooth refined glass material, generous clear margins. This is a replacement homepage bitmap icon, not a UI screenshot.

## Eight-entry homepage — 2026-12-04

The homepage now shows eight entries in six entries per desktop row with 24px horizontal spacing; incomplete rows are centered. With eight entries, the final two align exactly below the middle two entries in the first row. Tablets use three entries per row and phones use two. Personal center is the last entry. Existing six-entry configurations retain their order, names, images, destinations and visibility; missing `personal` and `technical` entries are appended. The historical `account` key continues to identify AI digital services for compatibility. The new `personal` entry reuses `account.png`/`account.webp` and links directly to `/account`; `technical` links directly to the technical service channel. Both entries remain editable in the homepage manager.

Built-in `image_gen` created the technical support icon. `technical.png` and `technical.webp` are 384×384 delivery copies with transparency. Prompt:

> Use case: stylized-concept. Generate one new square homepage app emblem for Remote and On-site Technical Support. The supplied account.png is a STYLE REFERENCE only: match its premium sapphire and ice-blue transparent glass, brushed silver trim, cyan refraction, realistic three-quarter angle, clean silhouette and lighting. Subject: one compact blue glass technical toolbox with a brushed silver carry handle, a simple silver wrench and blue glass screwdriver integrated on its front. This represents human technical support and on-site maintenance, distinct from a software-app-grid icon. Refined minimal enterprise design, centered at about 75% of square with generous transparent margins, readable at 120px. True transparent alpha background. No people, robots, words, letters, numbers, brand marks, enclosing tile, scene, floor, external shadow, neon glow or particles. Keep the same material language and visual weight as the existing account icon. Deliver a single bitmap icon, not a UI screenshot.

## Earlier AI processor concept — 2026-12-04

Built-in `image_gen` created the new AI processor and qualified-customer emblem. `leads-agent.png` and `leads-agent.webp` are 384×384 delivery copies with alpha transparency; the WebP is 23,346 bytes. The homepage and default tech tool-directory logo use the new artwork. Saved homepage entries referencing the previous built-in `leads.png` or `leads.webp` automatically resolve to the new icon without changing custom images, copy, links, visibility or ordering. The new filename avoids stale caches; the original assets remain available. Classic tool-directory styling and custom tech logo overrides remain independent.

Generation prompt:

> Use case: stylized-concept. Create a NEW homepage bitmap emblem for an AI agent that discovers and qualifies prospective customers. The supplied leads.png is a MATERIAL AND LIGHTING reference only; do not preserve its magnifying glass subject. Match its premium sapphire/ice-blue transparent glass, brushed silver edges, gentle cyan refraction, clear three-quarter product-render style and visual weight. Subject: one intelligent glass processor chip marked with the two clear silver letters 'AI', connected by a short refined circuit link to one blue glass customer profile card. The profile card has a simple silver head-and-shoulders customer symbol, two understated profile lines and a small cyan check badge to express a qualified lead. Make the AI chip and customer profile equally legible, forming one balanced compact connected emblem with two primary objects. The meaning should read AI agent + customer discovery + qualification, not general search or a social network. Center the composition, occupy roughly 78% of a square, generous transparent margins, readable at 120px. True transparent alpha background. No magnifying glass, robots, real portraits, people standing in scene, extra text, numbers, charts, outer tile/frame, floor, external shadow, particles, background glow or busy circuitry. Only 'AI' is allowed as text. This is a production icon matching the established blue glass homepage icon set, not a UI screenshot.

## Autonomous prospecting agent crawler — 2026-12-04

The user clarified that the icon must represent an agent application doing automated work, rather than an AI processor beside a profile card. Built-in `image_gen` created the replacement: a central neural-brain agent with eight collection branches connecting web pages and customer nodes. `leads-crawler.png` and `leads-crawler.webp` are 384×384 copies with alpha transparency; the WebP is 46,886 bytes. The homepage and default tech directory now use this artwork. Saved references to either earlier built-in concept resolve to the new filename, preserving custom uploads and all other card settings. This is an application emblem, not evidence of a functioning collection feature.

Final generation prompt (built-in mode):

> Use case: stylized-concept. Asset type: production homepage app emblem for an autonomous AI prospecting agent, not generic AI hardware. The user wants an intelligent SOFTWARE AGENT APPLICATION that automatically crawls the web and discovers customer leads. Design a refined digital spider/crawler agent: a prominent ice-blue glass neural-brain core, with eight short clean articulated silver-and-blue scanning branches radiating around it like an intelligent web crawler. A few branch tips terminate in small glass web-page nodes and two simple customer silhouette nodes, visibly gathered toward the central brain. Make the center read as an active thinking agent and the radial structure read as autonomous exploration and lead collection. One integrated, near-square silhouette, readable at 120px, substantial central body and clean rounded branches with no clutter. Treat spider as an abstract SOFTWARE crawler metaphor, not a biological insect, robot character or mascot. Premium enterprise 3D product render, sapphire/ice-blue transparent glass, brushed silver edges, restrained cyan refraction, clear gentle three-quarter view. The supplied tools.png is a MATERIAL, LIGHTING AND PALETTE REFERENCE ONLY; do not copy its app windows or gear. Match the established homepage emblem set. Centered composition occupies about 78% of square width AND height, generous clear margins. True transparent alpha background, no enclosing app tile or backdrop. No processor chip, no AI letters, no ID card, no magnifying glass, no customer-service headset, no robot face or eyes, no real people, no scary spider anatomy, legs with hairs, insect eyes, cobweb, dark scene, text, numbers, extra symbols, floor, cast shadow, particles or background glow. Deliver one cohesive blue glass AI agent crawler app icon, not a diagram or UI screenshot.
