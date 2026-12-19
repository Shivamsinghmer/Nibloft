// Public copy and stable slugs are shared by the HTML, link lists and sitemap.
export const campus = [
  {
    id: 'internals',
    slug: 'study-timetable-maker',
    mascot: 'Inky',
    story: 'Internals with Inky',
    film: 'The internal exam is tomorrow. Watch Inky help a student find the syllabus in Gmail, choose a revision task and talk through a stressful evening.',
    title: 'Free Study Timetable Maker for Exam Revision',
    label: 'Study timetable maker',
    summary: 'Turn tonight’s topics into a revision plan with breaks.',
    description:
      'Make a free study timetable for tonight. Enter your topics, starting time and available minutes to get a revision schedule with short breaks. No sign-in.',
    intro:
      'Start with the topic you least want to see on tomorrow’s paper. Give it the first study block, then plan the rest of the evening around the time you actually have.',
    tool: `<form id="revision">
      <label>Topics, in priority order<input name="topics" maxlength="180" required value="Circuits, Signals, Networks"></label>
      <small>Separate up to six topics with commas.</small>
      <div class="pair"><label>Start time<input type="time" name="start" value="19:00" required></label>
      <label>Total minutes<input type="number" name="minutes" min="10" max="360" value="90" required></label></div>
      <button>Make my timetable</button></form>`,
    answer: 'How do I revise three subjects in 90 minutes?',
    body: [
      'Set aside two five-minute breaks. That leaves 80 minutes. Starting at 7 pm, give Circuits 27 minutes, Signals 27 minutes and Networks 26 minutes. You finish at 8:30 pm.',
      'Try a past question with your notes closed. When you get stuck, look up just that step, then solve it again on a blank page. Save the last two minutes of each block to write one question for tomorrow morning.',
    ],
    follow: 'What if I only have half an hour?',
    advice:
      'Pick two topics. Spend 13 minutes on the first, take five minutes away from the desk and use the remaining 12 minutes for the second. Leave the third for another session.',
    prompt: 'Inky, find the email about tomorrow’s syllabus. Help me pick one topic to revise before dinner.',
  },
  {
    id: 'placements',
    slug: 'campus-placement-interview',
    mascot: 'Folio',
    story: 'Placements with Folio',
    film: 'A student has made the interview shortlist. Watch Folio practise a project answer, find a résumé in Drive and prepare an email draft for review.',
    title: 'Campus Placement Interview Practice for Freshers',
    label: 'Placement interview practice',
    summary: 'Practise a one-minute introduction and four follow-up questions.',
    description:
      'Prepare for a campus placement interview with a sample self-introduction, five practice questions for freshers and a free 60-second timer. No recording.',
    intro:
      'Say what you’re studying, give one example of something you built and connect it to the role. Then try your answer out loud. The timer never turns on your microphone.',
    tool: `<div id="interview"><small id="count">Question 1 of 5</small><h2 id="question" aria-live="polite">Tell me about yourself.</h2>
    <strong id="clock" role="timer">1:00</strong><div class="pair"><button id="start">Start timer</button><button class="secondary" id="next">Next question</button></div></div>`,
    answer: 'How do I introduce myself in a campus interview?',
    body: [
      'Here’s a sample answer for a fresher applying for a software role.',
      '“I’m Asha, a final-year computer science student. Our lab used a paper register for equipment loans, so my team built a booking page. I worked on returns. Two people could reserve the same kit, and I added a check when the booking was saved. I’m interested in this role because I’d like to learn how your team tests changes before students use them.”',
    ],
    follow: 'What if I don’t have an internship?',
    advice:
      'Use a lab, class project or college event you actually worked on. Name the constraint and one decision you made. If a teammate built the feature, explain your own part and how the two pieces fit together.',
    prompt:
      'Folio, pretend you’re interviewing me for my first job. Ask one question at a time and wait for my answer.',
  },
  {
    id: 'college-day',
    slug: 'college-day-planner',
    mascot: 'Zippy',
    story: 'College day with Zippy',
    film: 'The last bus is here and a lab record is due. Watch Zippy help a student check the deadline, organise a college fest and share a report with the group.',
    title: 'Free College Day Planner for Classes and Commutes',
    label: 'College day planner',
    summary: 'Work backwards from your first class to find when to leave.',
    description:
      'Calculate when to wake up and leave for college. Allow time for your commute, getting ready and finding your classroom. Try a free example for a 9 am lab.',
    intro:
      'Start with the time you need to be in the room. Work backwards through the walk from the gate, your commute and getting ready. Add a little extra time for a delayed bus.',
    tool: `<form id="morning"><div class="pair"><label>First class<input type="time" name="start" value="09:00" required></label>
    <label>Commute (min)<input type="number" name="travel" min="0" max="360" value="45" required></label>
    <label>Get ready (min)<input type="number" name="ready" min="0" max="180" value="30" required></label>
    <label>Extra time (min)<input type="number" name="buffer" min="0" max="120" value="15" required></label></div>
    <button>Plan my morning</button></form>`,
    answer: 'When should I leave for a 9 am lab?',
    body: [
      'For a 45-minute commute and 15 minutes to walk in and set up, leave by 8 am. If you need 30 minutes to get ready, start at 7:30 am.',
      'If buses leave at 7:45 and 8:15, the 7:45 is the last one that fits. Move your start time to 7:15. Pack the signed lab record the night before.',
    ],
    follow: 'Should I put a deadline in Tasks or Calendar?',
    advice:
      'Use a task for something you can tick off, such as submitting a record. Use a calendar event for a fixed slot, such as the lab. If the record still needs work, block time for it before the deadline.',
    prompt:
      'Zippy, find the lab deadline in Gmail and make it a Google Task. Show me the date before saving.',
  },
]
export const guide = {
  slug: 'ai-companion-for-students',
  label: 'How Nibloft works',
  mascot: 'Folio',
  title: 'AI Companion for Students | Voice Calls and Connected Apps',
  description:
    'Learn how Nibloft handles Hindi and English voice calls, Google apps, Slack, memory and approvals in its invite-only Android preview for adult students.',
  intro:
    'Nibloft is an AI companion for students. You can talk through a rough day, practise an interview or turn a class email into a task. The Android preview is open to invited adults.',
  summary: 'Compare chat, voice calls and connected apps before joining.',
}
export const pages = [...campus, guide]
