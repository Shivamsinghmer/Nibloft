# Nibloft waitlist rehearsal

## Interactive preview

The app room and the plan share one window. The Stageshow message row and window styles live in `src/kit/messages.css`. The tabs and FAQ use the transitions.dev sliding tab and accordion patterns. Motion ties the entrance and room zoom to scroll progress.

The visitor chooses Inky, Folio or Zippy. Switching companions changes the room, request and reply. Picking a different time triggers a second reaction. Approval shows the selected time with a sample reminder and lets the visitor try again. Changing companions clears the approval and keeps the selected time. This preview never creates events or sends notifications.

## Checks

- The isolated interactive window passed Stageshow still checks at 390 and 1440 pixels. These checks cover the window's framing and layout. The surrounding headline, film link and responsive section spacing were reviewed on the complete page.
- Chrome played all three animated conversations. The checks compared frames, changed the selected time, checked the receipt and replayed the interaction. Fixed frame rate was not measured.
- Checked keyboard navigation, reduced motion, 3D rotation, voice, film playback, FAQ expansion, the privacy dialog and both signup forms. Automated browser checks used an isolated in-memory signup store. Supabase integration was tested separately using Resend simulator addresses.
- The four new scenes are Inky sending hearts, Folio launching a paper plane and Zippy showing a quiz card and racing the clock. Run `node tools/export-scenes.mjs` to regenerate all twelve.
