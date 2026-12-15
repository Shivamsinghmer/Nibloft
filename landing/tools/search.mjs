import { crew, questions } from '../src/content.js'

const url = 'https://nibloft.shivammer.me/'
const title = 'Nibloft – AI Companions for Students | Join the Waitlist'
const description =
  'Talk about your day with Inky, co-write a story with Folio or play a game with Zippy. Meet Nibloft’s three AI companions for students and join the waitlist.'
const alt = 'Zippy, Folio and Inky outside the Nibloft cottage at sunset. A little space to be you.'
const graph = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': url + '#site', url, name: 'Nibloft', inLanguage: 'en' },
    {
      '@type': 'MobileApplication',
      '@id': url + '#app',
      name: 'Nibloft',
      url,
      description,
      operatingSystem: 'Android',
      applicationCategory: 'LifestyleApplication',
      image: url + 'nibloft.jpg',
      audience: { '@type': 'Audience', audienceType: 'Students' },
      featureList: ['Voice and text chat', 'Collaborative storytelling', 'Short games'],
    },
    {
      '@type': 'FAQPage',
      '@id': url + '#faq',
      isPartOf: { '@id': url + '#site' },
      about: { '@id': url + '#app' },
      inLanguage: 'en',
      mainEntity: questions.map(([name, text]) => ({
        '@type': 'Question',
        name,
        acceptedAnswer: { '@type': 'Answer', text },
      })),
    },
  ],
}

const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const og = (key, content) => ({ tag: 'meta', attrs: { property: 'og:' + key, content } })
const meta = (name, content) => ({ tag: 'meta', attrs: { name, content } })
const image = (file, height) => [
  og('image', url + file),
  og('image:type', 'image/jpeg'),
  og('image:width', '1200'),
  og('image:height', String(height)),
  og('image:alt', alt),
]

// Use the same copy in the initial document, interactive sections and linked data.
export function searchMarkup(html) {
  const companions = crew
    .map(
      ([name, role, copy]) =>
        `<article><h2>${escape(name)} · ${escape(role)}</h2><p>${escape(copy)}</p></article>`,
    )
    .join('')
  const answers = questions
    .map(([q, a]) => `<details><summary>${escape(q)}</summary><p>${escape(a)}</p></details>`)
    .join('')
  return {
    html: html.replace('<!-- companions -->', companions).replace('<!-- answers -->', answers),
    tags: [
      { tag: 'title', children: title },
      meta('description', description),
      meta('robots', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'),
      { tag: 'link', attrs: { rel: 'canonical', href: url } },
      og('site_name', 'Nibloft'),
      og('type', 'website'),
      og('url', url),
      og('title', title),
      og('description', description),
      ...image('nibloft.jpg', 630),
      ...image('nibloft-square.jpg', 1200),
      meta('twitter:card', 'summary_large_image'),
      meta('twitter:title', title),
      meta('twitter:description', description),
      meta('twitter:image', url + 'nibloft.jpg'),
      meta('twitter:image:alt', alt),
      {
        tag: 'script',
        attrs: { type: 'application/ld+json' },
        children: JSON.stringify(graph).replaceAll('<', '\\u003c'),
      },
    ].map((tag) => ({ ...tag, injectTo: 'head' })),
  }
}
