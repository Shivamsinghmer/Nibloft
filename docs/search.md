# Search, discovery and waitlist reporting

[Search Console](https://search.google.com/search-console?resource_id=https%3A%2F%2Fnibloft.shivammer.me%2F) · [Sitemap](https://nibloft.shivammer.me/sitemap.xml) · [Student tools](https://nibloft.shivammer.me/#student-tools) · [Website setup](../landing/README.md)

## Who these pages serve

The first audience is college students in India looking for help with internal exams, placements and commuting. These tasks also work for students elsewhere. The public tools need no account. The Android app is in an invited adult preview. A parent or guardian can join the waitlist for a younger student. Keep that distinction visible when talking about the app.

## What informed the first pages

A review of public search results found these examples of what a searcher might expect. The examples establish the kind of help available. They give no reliable estimate of search volume, ranking or future signups.

| Student question                                                    | Observed result                                                                                               | What Nibloft offers                                                                                                                          |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| How do I make a study timetable before an exam?                     | [Handwritten Notes](https://www.handwrittennotes.store/study-timetable/custom) builds a longer exam schedule. | [Tonight’s planner](https://nibloft.shivammer.me/study-timetable-maker) divides a fixed window into topic blocks and breaks.                 |
| How should a fresher introduce themselves at a placement interview? | [Naukri](https://www.naukri.com/blog/self-introduction-for-interview/) gives self-introduction examples.      | [Placement practice](https://nibloft.shivammer.me/campus-placement-interview) combines an original project answer with five timed questions. |
| How can I plan a college day?                                       | [Coursicle](https://www.coursicle.com/college-schedule-maker/) focuses on arranging courses.                  | [The morning calculator](https://nibloft.shivammer.me/college-day-planner) works backwards from class to the bus and getting ready.          |
| Can I call an AI companion for students?                            | [Studylet](https://www.studylet.tech/) presents a mix of study and voice features.                            | [The app guide](https://nibloft.shivammer.me/ai-companion-for-students) explains Hindi and English calls, permissions, privacy and limits.   |

Google verified the URL prefix through existing domain ownership. At setup, URL Inspection showed the homepage indexed with no video indexed. The new property was still processing performance data. Always filter to the Nibloft prefix. Parent-domain traffic includes unrelated pages.

## What crawlers and students can read

- [Home metadata](../landing/tools/search.mjs) and the visible FAQ use the same [answers](../landing/src/content.js). The homepage links directly to all seven additional pages.
- [Page generation](../landing/tools/guides.mjs) emits ordinary HTML with a unique title, canonical URL, summary, social image and linked data. The examples and transcripts remain readable with scripts disabled. Tools use [local JavaScript](../landing/public/campus-tools.js).
- Each [film](../landing/public/campus) has a dedicated watch page. Its main content is a native video with a poster, captions and a transcript from the WebVTT file. VideoObject and the video sitemap reference the same MP4. Check duration and publication date when replacing a film.
- [robots.txt](../landing/public/robots.txt) permits public pages and excludes API paths. API access still needs independent server protection. Check crawler access after CDN or firewall changes. Do not serve bots different marketing copy.

Follow [Google’s AI search guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), [video indexing guidance](https://developers.google.com/search/docs/appearance/video) and [OpenAI’s search crawler guidance](https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt). A valid page can be discovered without ever appearing in an AI answer. Never claim an endorsement or guarantee a ranking.

## Checking a change

1. Edit [the campus copy](../landing/tools/campus.mjs), using examples you have checked against the app. Keep the slug stable. Update the matching [homepage FAQ](../landing/src/content.js) when access or allowances change.
2. From the repository root, regenerate the sitemap when page or video data changes.

```sh
node --input-type=module -e "import {sitemap} from './landing/tools/guides.mjs'; import {writeFileSync} from 'node:fs'; writeFileSync('landing/public/sitemap.xml',sitemap())"
npm --prefix landing test
npm --prefix landing run build
npm --prefix landing run build:mascots
```

3. On mobile and desktop check the examples, invalid inputs, timer reset, video playback, readable captions and waitlist link. Test signup only with the isolated memory store described in the [website instructions](../landing/README.md).
4. After deployment, check the public sitemap, page status, canonical links, video range requests and Search Console’s indexing reports. A successful sitemap submission is only a discovery signal.

## Measuring what helps

Run `npm --prefix landing run search:report` privately. The command counts unique waitlist rows from the existing server environment, grouped by source and form. It selects only the source and form columns. Test signups may be included. No address or search term belongs in a public report.

For Google data, use Performance → Search results on the verified prefix, or supply a short-lived read-only `GSC_ACCESS_TOKEN` to the local process for the [Search Analytics API](https://developers.google.com/webmaster-tools/v1/searchanalytics/query). Do not save the token in source, browser code, CI logs or screenshots. The command requests the top 2,500 page and query pairs and shows the 20 with most impressions among those returned. Some queries are withheld. The 28-day window ends three days ago to allow for reporting delays. Search dates use Pacific time and signup dates use UTC.

[Attribution](../landing/src/referral.js) records one label per new registration. A tool or film link labels the page that led to signup. A direct visit to the homepage may have a campaign label or a recognised search or answer referrer. Missing referrers stay unattributed. A source label cannot prove a particular query led to a signup. Do not divide all signups by Google clicks to claim a conversion rate.

## Review loop

- **Daily, five minutes.** Check for crawl errors, failed film requests and new queries. Keep a private shortlist with the query, page, date and the question the page missed.
- **Weekly.** Compare the last two complete 28-day periods. If a relevant query earns impressions but few clicks, compare its title and first answer with the actual search results. If visitors reach a tool but few join, test the tool and its path to signup on a phone. Change one thing and log the date.
- **Monthly.** Repeat a handful of real student questions in search and answer engines. Save the date, cited URL if any and factual errors. Review examples against the current build. Merge overlapping pages. Avoid producing near-identical pages for each course or city.
- **Earn relevant links.** Offer the free placement practice page to a college placement cell or the revision tool to a student society after checking their submission rules. Prepare a launch directory entry when students can access the app. Get permission before outreach. Use a short campaign label and review registrations separately. No external posts are automatic.
