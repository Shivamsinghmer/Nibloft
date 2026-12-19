# Nibloft web mascots

Copy mascots.js and its assets folder together onto your site. Serve the folder over HTTP or HTTPS. Opening via file URLs can block the model requests. No React, app account, API keys or third-party script tags are required.

```html
<script type="module" src="/mascots/mascots.js"></script>
<nibloft-mascot character="Lumi" style="width:min(100%,360px)"></nibloft-mascot>
<nibloft-mascot character="Dash" style="width:min(100%,360px)"></nibloft-mascot>
```

Change the character attribute to Zippy, Folio, Inky, Lumi or Dash. Each instance has a transparent background. Use a square container. The component loads its model on approach and suspends rendering when offscreen. A WebP portrait covers loading and browsers without WebGL.

Tap, click or press Enter or Space to play a signature move. Drag or use the left and right arrow keys to turn. Home resets the pose. Vertical swipes stay available for scrolling. Add the paused attribute to freeze motion. The device reduced-motion preference is respected.

```js
await customElements.whenDefined('nibloft-mascot')
const buddy = document.querySelector('nibloft-mascot')
buddy.addEventListener('mascotaction', (event) => console.log(event.detail))
buddy.play('hello')
```

Use play with idle, hello, listen, think, talk, celebrate or special. The talk animation is silent. Wire it to your own playback events if desired. Use reset() to stop and return to front. There are no network calls apart from loading the model and artwork. These are original Nibloft brand assets.

To rebuild from the Nibloft repository, run npm run build:mascots in landing. The portable files are written to landing/dist/mascots. The example page is in landing/tools/mascots.html.
