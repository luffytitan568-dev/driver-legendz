# Driver Legendz

An original high-speed arcade racer for the browser, built with Three.js. Neon city tracks, nitro, near-misses, takedowns, barrel rolls and five procedurally modelled cars.

## Play online

**https://luffytitan568-dev.github.io/driver-legendz/**

Hosted free on GitHub Pages from this repository's `main` branch. Every push to `main` updates the live game within a minute or two.

## How to run

**Double-click `Play.bat`.** It starts a small local web server and opens the game at http://localhost:8080. Keep the black server window open while you play.

`Play.bat` uses Node.js if you have it, otherwise plain Windows PowerShell, so it works with no installs. An internet connection is needed the first time, because Three.js and the font load from a CDN.

Why not just open `index.html` directly? Browsers block JavaScript modules on `file://` pages, so the game has to be served over `http://`. If you have Node, you can also run:

```
node serve.js
```

## Single-file build (for publishing)

`node tools/build-single.js` bundles the whole game into `dist/driver-legendz.html`, one self-contained page with all CSS and game code inlined. Only Three.js and the font still load from CDNs. Rebuild it after changing the game, then republish that file.

## Players and saving

When you start, you log in or create a player (name + password). Every player has their own cars, credits, upgrades, paint, career progress, settings and stats, saved automatically after each race and purchase.

- **Keep me logged in** skips the login next time on this computer.
- Switch players with the player button in the top bar, or **Log out** in Settings.
- **Reset my progress** and **Delete player** in Settings only affect the logged-in player.
- Progress is stored in this browser on this computer (not online). Clearing the browser's site data deletes it.
- Passwords are stored hashed. This is a local login to keep players apart, not real account security, so don't reuse an important password.
- Names can be up to 40 characters (any characters); passwords can be any length.

### Google sign-in

The login screen has a **Sign in with Google** button. Each Google account gets its own player and progress. It needs a free Google Client ID, which only you can create:

1. Go to https://console.cloud.google.com/ and create a project (any name).
2. Open **APIs & Services → OAuth consent screen**, choose **External**, fill in the app name and your email, and save. While it is in "Testing", add the Google accounts that should be able to sign in under **Test users** (or publish the app).
3. Open **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**.
4. Under **Authorized JavaScript origins**, add every address the game runs from, for example `http://localhost:8080` (for Play.bat) and your website, such as `https://your-ae-site.com`.
5. Copy the Client ID (it ends in `.apps.googleusercontent.com`) into `js/config.js`.

Notes:
- Google sign-in only works where the game is served from an address you listed in step 4 (Play.bat, or your own website). It **cannot** work on the claude.ai published link, because that page blocks Google's sign-in script. There the button explains this, and name + password login still works.
- Progress is still saved in the browser, keyed to the Google account. To make it follow the player to every device, it has to be saved on a server, like in your AE website.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Accelerate | W / ↑ (automatic by default) | RT |
| Steer | A / D or ← / → | Left stick / D-pad |
| Brake | S / ↓ | LT |
| Drift | Tap or hold S while steering, then keep steering (throttle stays on) | Tap or hold LT while steering |
| Nitro | Hold Space (boosts while held, stops when you let go) | Hold A or RB |
| Perfect Nitro | While boosting, let go and tap Space again while the cursor is inside the purple window | same |
| Shockwave | Double-tap Space (uses the whole bar for a huge burst) | same |
| Change camera | C (chase, close chase, cockpit) | Y |
| Pause | Esc / P | Start |

Auto-accelerate can be turned off in Settings. If steering feels too twitchy or too slow, change **Steering sensitivity** in Settings (60–140%).

## Gameplay

- **Nitro** fills from drifting, near misses, airtime, barrel rolls, takedowns, nitro canisters on the track, and slowly on its own.
- **Near miss**: pass traffic within about a metre.
- **Takedown**: ram an opponent from behind, slam them sideways, or hit them during Perfect Nitro or Shockwave. Triggers a slow-motion crash cam.
- **Traffic**: clipping traffic slows you down. Hitting it dead-centre at high speed wrecks you, unless you are in Perfect Nitro or Shockwave, which smash straight through.
- **Ramps**: yellow chevron ramps launch you. Half-width ramps do a barrel roll.
- **Shortcuts**: each track has two. Watch for the orange SHORTCUT signs and keep to that side of the road to take the narrow back routes.
- **Hazards**: tight chicanes and S-bends where the road narrows to two lanes, a hairpin, striped barrier blocks (hitting one head-on at speed wrecks you unless you are in Shockwave), and hill crests that launch you into the air.

### Tracks

- **Neon Metro** (3.3 km): a technical night circuit with a tunnel, a narrow chicane, a climb to a crest jump, a downhill hairpin and narrow S-bends.
- **Sunset Harbor** (4.5 km): a longer, faster dusk circuit with a narrow chicane, a long bay bridge with a crest drop, a hairpin, a wiggle section and a big southern loop.
- **Perfect start**: hit nitro right as the light turns GO.

### Modes

- **Career**: 10 events across both tracks. Finish in the top 3 (or beat the target time) to earn blueprints, which unlock new cars.
- **Quick Race**: pick a track, 1 to 3 laps, and a difficulty.
- **Time Trial**: race the clock in traffic.

### Garage

Upgrade Top Speed, Acceleration, Handling and Nitro (5 levels each), pick paint colours or a custom colour, and choose liveries. Locked cars show as silhouettes. Unlock them with blueprints or buy them with credits. Progress saves automatically in the browser.

## The cars

All five are original designs inspired by real cars. They have made-up names and no real badges.

| Car | Inspired by | Class |
| --- | --- | --- |
| KAZE EVR (starter) | Mitsubishi Lancer Evolution X | D |
| TORO VULCANO | Lamborghini Aventador / Revuelto | B |
| ROSSA FULMINE | Ferrari SF90 / 488 | B+ |
| APEX SPECTRE | McLaren Senna | A |
| LUMIÈRE NOIRE | Bugatti Chiron | S |

## Settings

The Graphics setting (Low / Medium / High) controls resolution, bloom and city density. Use Low if the frame rate drops. Volume sliders and the default camera are in Settings too.

## Project layout

```
index.html          screens + HUD markup
css/style.css       UI styling
js/main.js          app flow, menus, garage, career, results
js/data.js          cars, stats, career events
js/save.js          localStorage progress
js/showroom.js      menu/garage 3D turntable scene
js/cars/models.js   procedural car + traffic models
js/game/track.js    track splines + neon city generator
js/game/race.js     physics, nitro, AI, traffic, takedowns, cameras
js/game/effects.js  particles, skid marks, light trails, flames
js/game/postfx.js   bloom + speed blur / chromatic aberration
js/game/input.js    keyboard + gamepad
js/audio/audio.js   synthesized engines, effects and music (Web Audio)
tools/trackcheck.html  dev tool: top-down track plot + length/curvature/overlap check
                       (open http://localhost:8080/tools/trackcheck.html?t=metro)
tools/carview.html     dev tool: look at one car (?car=toro&view=34|side|front|rear|rear34|top)
```
