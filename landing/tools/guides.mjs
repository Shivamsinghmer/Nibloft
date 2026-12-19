import { readFileSync } from 'node:fs'
import { campus, pages, guide } from './campus.mjs'

const home = 'https://nibloft.shivammer.me/'
const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const path = (page, watch) => (watch ? 'watch/' + page.id : page.slug)

export function resources() {
  return `<section id="student-tools" aria-labelledby="tools-title"><div class="kicker">Free student tools</div><h2 id="tools-title">Try it <span>yourself.</span></h2>
 <div class="tool-links">${campus.map((p) => `<article><img src="/${p.mascot}.webp" loading="lazy" alt=""><h3>${p.label}</h3><p>${p.summary}</p><a class="open-tool" href="/${p.slug}" aria-label="Open ${p.label}">Open tool</a><a href="/watch/${p.id}">Watch ${p.story}</a></article>`).join('')}</div>
 <a class="guide-link" href="/${guide.slug}">How Nibloft handles voice calls, memory and connected apps</a></section>`
}

function product() {
  return `<section class="copy"><h2>Can I call a mascot like a friend?</h2>
 <p>Open Chat and tap Call in the Android app. A live call uses the internet and the microphone. You can interrupt, mute your side or end the call. The voice is AI-generated. Nibloft never dials a phone number.</p>
 <p>Calls support English and Hindi and last up to three minutes, or less if you run out of voice time. The interface and text chat offer 26 language choices. On this website you can <a href="/#crew">hear the five companions</a> without turning on your microphone.</p>
 <h2>When should I use a chat, a call or a planner?</h2>
 <dl><dt>Chat</dt><dd>Use text when you want to check the wording of an email or review a list of search results.</dd>
 <dt>Call</dt><dd>Practise a difficult conversation out loud. Try “Ask me one question about my final-year project.” You can interrupt to ask for a simpler question.</dd>
 <dt>Planner</dt><dd>If all you need is a timetable for tonight, use the <a href="/study-timetable-maker">free revision planner</a>. You can do that without connecting any apps.</dd></dl>
 <h2>What happens when I ask for a task from Gmail?</h2>
 <ol><li>Connect your Google account in Nibloft. Ask “Find the lab submission email and make it a task.”</li>
 <li>Review the requested read access. An approval can cover more reads in the same chat or call. If several emails match, choose the right one.</li>
 <li>Check the proposed title, destination and date. Approve to save the Google Task or cancel to leave Tasks unchanged.</li></ol>
 <p>The preview also supports Calendar, Drive, Docs, Sheets, Slides and a selected public Slack channel. File edits are limited to eligible files. Slack access excludes direct messages. External changes such as sending an email or sharing a file need your approval.</p>
 <h2>What does Nibloft remember?</h2>
 <p>In Settings you can choose device or cloud storage for chat history and saved memories separately. Live replies and calls still need online processing. Studio voices are optional and send eligible reply text to Fish Audio for speech.</p>
 <h2>Can I try it for free?</h2>
 <p>The invited Free preview includes 20 AI credits per month and a one-time two-minute voice trial. Pro is in testing. <a href="/#plans">Compare preview allowances</a>. Students aged 18 or older can join the waitlist. A parent or guardian can sign up for a younger student. Joining the list does not activate an account.</p></section>`
}
function transcript(id) {
  const raw = readFileSync(new URL('../public/campus/' + id + '.vtt', import.meta.url), 'utf8')
  return raw
    .trim()
    .split(/\r?\n\r?\n/)
    .slice(1)
    .map((block) => {
      const [, range, ...lines] = block.split(/\r?\n/)
      return `<p><strong>${range.slice(3, 8)}</strong> ${escape(lines.join(' '))}</p>`
    })
    .join('')
}

export function render(p, watch = false) {
  const slug = path(p, watch),
    url = home + slug,
    isGuide = p === guide
  const headline = watch ? p.story : isGuide ? 'An AI companion for students' : p.label
  const title = watch ? p.story + ' | Nibloft Campus Stories' : p.title + ' | Nibloft'
  const description = watch ? p.film : p.description
  const img = watch ? 'campus/' + p.id + '.jpg' : 'nibloft.jpg'
  const graph = [
    {
      '@type': 'WebPage',
      '@id': url + '#page',
      url,
      name: title,
      description,
      inLanguage: 'en',
      isPartOf: { '@id': home + '#site' },
      ...(watch
        ? { mainEntity: { '@id': url + '#video' } }
        : isGuide
          ? { about: { '@id': home + '#app' } }
          : {}),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [home, url].map((item, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: i ? headline : 'Nibloft',
        item,
      })),
    },
  ]
  if (watch)
    graph.push({
      '@type': 'VideoObject',
      '@id': url + '#video',
      name: p.story,
      description,
      thumbnailUrl: home + img,
      contentUrl: home + 'campus/' + p.id + '.mp4',
      uploadDate: '2026-12-19',
      duration: 'PT1M48S',
      inLanguage: 'en',
    })
  const hero = watch
    ? `<section class="watch"><video src="/campus/${p.id}.mp4" poster="/${img}" width="1080" height="1350" controls playsinline preload="none" aria-label="${headline}"><track default kind="captions" src="/campus/${p.id}.vtt" srclang="en" label="English"></video><div><small>Campus stories · 1:48</small><h1>${headline}</h1><p>${description}</p><a class="cta" href="/${p.slug}">${p.label}</a></div></section><section class="copy transcript"><h2>English transcript</h2>${transcript(p.id)}</section>`
    : `<section class="hero"><div><small>${isGuide ? 'Android preview' : 'Free student tool'}</small><h1>${headline}</h1><p>${p.intro}</p></div><img src="/${p.mascot}.webp" alt="${p.mascot}"></section>` +
      (isGuide
        ? product()
        : `<section class="widget" aria-label="${p.label}" hidden>${p.tool}<div role="status" id="result"></div><small>Works on this device. No sign-in. Your answers stay here.</small></section>
 <noscript>Enable JavaScript to use the tool or follow the worked example below.</noscript>
 <section class="copy"><h2>${p.answer}</h2>${p.body.map((s) => '<p>' + escape(s) + '</p>').join('')}<h2>${p.follow}</h2><p>${p.advice}</p>
 <h2>Try this in the Android preview</h2><blockquote>“${p.prompt}”</blockquote><a href="/watch/${p.id}">Watch ${p.story} (1:48)</a></section>
 <script type="module" src="/campus-tools.js"></script>`)
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/measurement.css"><script type="module" src="/measurement.js"></script><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>${escape(title)}</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${url}">
 <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
 <meta property="og:type" content="${watch ? 'video.other' : 'website'}"><meta property="og:site_name" content="Nibloft"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${home + img}"><meta name="twitter:card" content="summary_large_image">
 <link rel="icon" href="/mark.png"><link rel="stylesheet" href="/campus.css">
 <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c')}</script></head>
 <body><header><a href="/" class="brand"><img width="38" height="38" src="/mark.png" alt="">Nibloft</a><a href="/#student-tools">All tools</a></header>

 <main>${hero}
 <aside><h2>Meet the crew</h2><p>Nibloft is testing an Android app for invited adults. Join the waitlist for launch news.</p><a class="cta" href="/?utm_source=${watch ? 'film-' + p.id : p.slug}#signup">Join the waitlist</a></aside>
 <nav aria-label="More from Nibloft">${pages
   .filter((q) => watch || q !== p)
   .map((q) => `<a href="/${q.slug}">${q.label}</a>`)
   .join('')}</nav>
 <button type="button" data-measure>Analytics preferences</button>
 </main></body></html>`
}

export function sitemap() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${['', ...pages.map((p) => p.slug)].map((slug) => '  <url><loc>' + home + slug + '</loc></url>').join('\n')}
${campus
  .map(
    (p) => `  <url><loc>${home}watch/${p.id}</loc><video:video>
    <video:thumbnail_loc>${home}campus/${p.id}.jpg</video:thumbnail_loc>
    <video:title>${escape(p.story)}</video:title>
    <video:description>${escape(p.film)}</video:description>
    <video:content_loc>${home}campus/${p.id}.mp4</video:content_loc>
    <video:duration>108</video:duration>
  </video:video></url>`,
  )
  .join('\n')}
</urlset>
`
}

export function guidePlugin() {
  const files = new Map()
  for (const p of pages) files.set(path(p, false), render(p))
  for (const p of campus) files.set(path(p, true), render(p, true))
  const fonts = ['fredoka', 'dm-sans'].map((name) => [
    name + '.woff2',
    readFileSync(
      new URL(
        '../node_modules/@fontsource-variable/' + name + '/files/' + name + '-latin-wght-normal.woff2',
        import.meta.url,
      ),
    ),
  ])
  return {
    name: 'nibloft-student-pages',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const key = req.url.split('?')[0].slice(1)
        if (files.has(key)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          return res.end(files.get(key))
        }
        const font = fonts.find(([name]) => name === key)
        if (font) {
          res.setHeader('Content-Type', 'font/woff2')
          return res.end(font[1])
        }
        next()
      })
    },
    generateBundle() {
      for (const [slug, source] of files) this.emitFile({ type: 'asset', fileName: slug + '.html', source })
      for (const [fileName, source] of fonts) this.emitFile({ type: 'asset', fileName, source })
    },
  }
}
