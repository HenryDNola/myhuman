# MyHuman

A 3D human body that runs in any phone or computer browser. Spin it, zoom in, fade the layers, cut organs open, and keep zooming from an organ to a single cell and DNA. Build your own body, and the bones, nerves, muscles, vessels and organs resize to match.

**Open it: https://henrydnola.github.io/myhuman/**

On a phone, use the browser's "Add to Home Screen" to keep it like an app. Parts are saved on the phone as they load, so it opens without a signal after that.

It is for learning, not for diagnosis or treatment. No clinician has reviewed it. The app says on each part how sure it is.

## What is in here

There is no build step and no server code. Open `index.html` through any web server.

| File | What it does |
|---|---|
| `index.html` `app.js` `hub.js` `journeys.js` | The screens: Explore, Learn, Play, Look up. |
| `engine.js` `look.js` `turn.js` | Loads, draws, turns and finds the parts. Knows no anatomy. |
| `person.js` `bend.js` | Turns height, weight and build into a body, and the 3D grid that resizes everything inside it. |
| `skin.js` `hair.js` `me.js` | Skin, hair, clothes and the body builder. |
| `vessels.js` `glow.js` `follow.js` | Blood and heartbeat, nerve paths, following one nerve. |
| `organs.js` `solid.js` `dissect.js` `tissue.js` `units*.js` `micro.js` | Cutting things open, and the moving close-ups. |
| `content/` | The shapes and the facts. |
| `sw.js` | Keeps files on the phone. Made by a script on every update. |

## Credits

See [CREDITS.md](CREDITS.md).
