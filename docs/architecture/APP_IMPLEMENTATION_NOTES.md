# App implementation notes

These historical explanations were moved from `app.js` at commit `ce14272` to keep the offline shell within its existing size budget. Runtime behavior was not changed by moving the comments. Current search behavior is documented in the README and in the search functions.

## Original app.js line 40

Facing-direction auto-correction: the phone magnetometer drifts (magnetic interference, weak
calibration), so the map can face the wrong way. While actually moving, GPS course-over-ground is
ground truth; when the compass disagrees with it past HDG_TOL° for longer than HDG_HOLD, ease a
bias into the shown heading so it re-aligns smoothly. Bias 0 → identical to before (inert).

## Original app.js line 148

Parks & nature reserves — added first so they sit at the bottom: an area wash under every
line. Reserves get the same hue at a heavier opacity (more green = wilder), which keeps the
loop line colours the only thing competing on hue.

## Original app.js line 181

Rideable-network gap-fill: OSM cycling paths the router can use that the LTA layer doesn't draw.
Rendered identically to the LTA cycling paths (same colour, casing, widths) and toggled with them,
so the map shows everything you can actually ride. Source: data/rideable.lines.geojson (ODbL).

## Original app.js line 209

Cycling closures / diversions. We DON'T reroute or trace the schematic official detour (that
was wrong twice). Instead we flag the affected stretch of the existing loop: a red "diversion
risk" GLOW under the pink (so the loop stays crisp, haloed red) + a 🚳 marker; tap → the
official map. Real PCN geometry, clipped to the affected area (see build/build_closures.js).

## Original app.js line 216

A translucent red highlight over the affected pink stretch (drawn on top → the pink glows red).
Deliberately no line-blur / no extreme width: kept to normal line params like every other layer.

## Original app.js line 272

Bike parking (LTA racks) — points on top, and only from z13.5: they're an amenity you look
for once you're nearly there, not island-wide furniture.

## Original app.js line 293

Soft caution marker — an amber rounded warning triangle with a white "!", drawn to canvas
(offline-safe). Gentler than a red "no cycling" prohibition; the closure detail is in the popup.

## Original app.js line 314

Rack markers are drawn to canvas rather than using map glyphs: no font fetch, so they stay
crisp and keep working offline. Ids carry the theme because setStyle drops added images.

## Original app.js line 360

Offline place index for route search-by-name: named parks & reserves plus MRT/LRT stations,
each a {name, lng, lat, kind} record. Parks come from the polygon layer; stations from the
prebuilt data/mrt.json (build/build_mrt.py). Both resolve by name (rk:'poi') at pick time.

## Original app.js line 373

Offline SG postcode index (OSM addr:postcode, ODbL) — lazy: fetched + runtime-cached on first
route-planner open, decoded from the 7-byte packed format built by build/download_postcodes.py.

## Original app.js line 413

Heading arrowhead on the blue user dot — rotationAlignment:'map' keeps it on the true bearing.
Visibility mirrors the GeolocateControl dot itself: shown while the dot is on the map (active OR
background — so "face direction" keeps it), hidden the instant the dot is removed (location off).
Updates are coalesced to a single rAF and skip no-op writes, so a ~60 Hz compass stream can't
thrash the marker's layout.

## Original app.js line 536

NEA refreshes the 2-hr forecast ~every 30 min; if its own update is >2 h old the feed has frozen
(it keeps returning 200 with a stale window). Flag it so we don't show an old window as if current.

## Original app.js line 585

---------- live environment readings (NEA real-time · air temperature / UV / PM2.5) ----------
Same CORS-open host as the forecast (SW network-firsts it → last snapshot offline). Raw readings
with coords are stored; the nearest-to-rider is picked at render.

## Original app.js line 644

NEA's forecast feed has stalled (still 200s but hours old) — don't pass off an old window as
current. The temperature and the UV/PM2.5 stats below are separate feeds and stay live.

## Original app.js line 701

---- route crossings (v39): the PCN's OWN canal/river bridges + road underpasses on this route ----
data/crossings.json = { bridge:[[lng,lat,name],…], underpass:[[lng,lat],…] } — OSM waterways ∩ the
cycling network (bridges) + tunnel=yes cycle/foot ways on it (underpasses). We flag only the ones the
planned route actually rides and list them in order along the way.

## Original app.js line 726

Each crossing is a real structure SPAN [end1,end2] (from OSM bridge=yes / tunnel=yes geometry).
Put the icon at the end the rider reaches first (lower "along") — the entrance on the side you're
coming from. It flips with route direction and never lands at the far end. No fixed distance used.

## Original app.js line 748

crossings ride ON the map, only along the planned route: a marker at each bridge/underpass so a
rider sees "a bridge/underpass is ahead" without cluttering the panel. Tap a marker for its name.

## Original app.js line 775

During GO, announce a crossing once when it comes within CROSS_WARN metres AHEAD of the rider —
a normal navigation notice ("Underpass ahead"), matched to the direction actually being travelled.

## Original app.js line 789

bridge/underpass markers only make sense up close: hide them on a zoomed-out route overview, show
them when zoomed in or while navigating (GO), so the whole-route view stays clean.

## Original app.js line 1024

Each extra layer arrives on its own fetch, so order by rank rather than arrival:
Rail Corridor · cycling paths · parks · bike parking · diversions.

## Original app.js line 1040

just the distance — the 6.7 km closure is carried by the dashed style, the tap popup and the
About sheet, and a second fact here wraps the 188px phone panel onto two lines

## Original app.js line 1148

diff:false forces a full style reload. OpenFreeMap's light/dark styles share one layer
structure, so a diffed setStyle succeeds silently — which strips our overlays without ever
firing style.load to re-add them.

## Original app.js line 1156

One-tap exit. MapLibre's tracking cycles OFF→ACTIVE_LOCK→(pan)→BACKGROUND, and from BACKGROUND a
tap only re-locks — so once you'd panned, the dot could never be dismissed. Outside a ride, if
location is running in any state, force it fully off (trigger until _watchState reports OFF).

## Original app.js line 1164

Exiting location drops everything anchored to the rider's position: the dashed nearest-
connector line and the two proximity cards (nearest connector, nearest rack). Keep the fix
itself only while a recording is running, which relies on it.

## Original app.js line 1233

Nudge headingBias so the drift-corrected compass re-aligns with the GPS course — but only while
following and genuinely moving, and only once the disagreement has persisted (normal turns and
brief GPS-course noise never trigger it). Called once per GPS fix from onPos; smooth by design.

## Original app.js line 1321

Deliberately no auto-focus: focusing the search field pops the phone keyboard over the whole
planner. The glowing start field guides where to act; the user taps it when ready to type.

## Original app.js line 1325

While a ride is running the route button / X must NOT tear down the planner — that used to hide
the GO controls and strand the route line on the map. Warn and keep navigation intact instead.

## Original app.js line 1329

"Off" means a clean map: leaving the planner clears the plan and its markers — unless you're
actively navigating, when the route stays so you can keep riding it.

## Original app.js line 1528

Recent + Saved destinations — on-device only (localStorage), no accounts, no sync. We persist a
re-resolvable reference (name + kind + key), never coordinates, so no location data is stored.

## Original app.js line 1711

First tap right after launch: no fix yet. Arm a one-shot so the start is set as soon as the
fix lands (onPos), instead of silently needing a second tap.

## Original app.js line 1731

Google cannot import our line geometry. Include every stop and points about 750 m apart
on the selected line, split into sections with at most 3 waypoints for mobile browsers.

## Original app.js line 1829

Shareable branded card: the route/ride shape + stats on a self-contained PNG (no basemap tiles,
so no attribution concern in the shared image). GPX stays for power users; this is for social.

## Original app.js line 1900

---------- service worker + update prompt ----------
A new version precaches in the background then waits; we surface a tappable pill so the rider
updates when they choose (never mid-route), then reload once the new worker takes control.

## Original app.js line 1936

Draggable dock. A pure tap toggles via a real click on the handle (not pointerup), so the dock
growing upward can't slide a button under the finger and steal a ghost-click. Drags rAF-coalesced.

## Original app.js line 1941

the drag lives entirely within [0 (expanded) … cdy (collapsed)]; clamping there keeps the sheet
welded to the bottom edge so no gap ever opens beneath it.

# Service-worker implementation notes

Long explanations retained here to keep the offline shell within its download budget.

Preview and production are served from the SAME origin (jiaenlin.github.io) under different
sub-paths (/cycling-buddy-sg/ and /cycling-buddy-sg-preview/). CacheStorage is per-ORIGIN, so
without namespacing the two channels share cache buckets AND — worse — each channel's activate
step used to delete every cache that was not the current version's, which meant a newer preview
deploy would wipe the *production* app's offline shell on any browser that had visited both.
Namespacing every cache by channel, scoping all cache reads to this channel's named caches, and
only ever deleting this channel's own caches keeps the two installs completely independent.

Matches only THIS channel's own shell/tiles caches, whatever the version token — never the other
channel's (its name ends -<other>-shell/tiles), never legacy un-namespaced caches like
cbsg-v42-shell (those carry no channel segment and are inert because reads are scoped by name).

Precache and then WAIT (no auto-skipWaiting): the page shows an "update" pill and the user
chooses when to switch, so a new version never reloads someone mid-ride.
{cache:'reload'} forces each asset from the network, not the HTTP cache — otherwise a version
bump can precache stale files and ship a half-updated app.

Only reap THIS channel's own older caches. Leaving the other channel's caches (and any legacy
un-namespaced ones) untouched is what stops a preview deploy from breaking production.

Analytics beacon (GoatCounter) -> never cache; let the pixel/beacon hit the network directly
so counts always register and the tile cache stays clean. (gc.zgo.at kept for older clients.)

App navigations -> serve the matching cached page (offline-first). The feedback page is its own
document, so route it there; everything else is the main app shell. Reads are scoped to this
channel's SHELL cache so a stray same-origin cache from the other channel can never be served.

# Routing implementation notes

```text
/* © 2026 Lin Jiaen · All rights reserved
   Cycling Buddy SG — offline bike router over an OpenStreetMap-derived graph.
   Built at design time from OSM (ways share node ids at junctions, so it's properly
   connected), degree-2 nodes contracted, and bundled as data/graph.json. Runs A* with a
   cycling cost profile that prefers park connectors. Works in the browser (window.Router)
   and Node (module.exports) for headless verification.

   graph.json:
     { nodes: [[lng,lat], ...],                          // junction/endpoint nodes
       edges: [[a, b, cls, pcn, [ix,iy,ix,iy,...]], ...]} // a,b node ids; cls 0..9; pcn 0|1;
                                                          // trailing interior shape points (5dp), may be []
*/
```

"Fastest" trades protected paths for a shorter on-road line, so only surface it when it saves a
meaningful distance over the all-paths recommendation — > max(200 m, 8%). A near-equal road route
(e.g. a 1.4 km on-road line vs a 1.5 km all-paths one) is no real time win, so we don't tempt
riders off the cycleway onto roads to shave seconds; Best coverage then stands on its own.
