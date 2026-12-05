# Release 1.17.4 (5 Dec 2026): online occasions, and a mark beside every organizer question

- Owner orders, 5 Dec 2026: replace the occasion list (Diwali party was first and picked by default) with online occasions, and show beside every organizer/host question a dark blue "Completed" or a maroon "Please recheck" with what to fix.
- Occasions (`zc.js` OCC, `pack/zc-flow.js` OCC): Employee online meet; Employee and their family online party; Vendor online meet; Customer online party; Office online party; New Year online party; Other. "Other" is still the saved value, shown as "Others (you can name it)". A new game has nothing picked; Save of step 1 says "Please choose the occasion." Older games keep their names (a name not in the list shows under Other).
- AI link (`ai-go.ts`): OCCASION_MENU lists the new keys in the owner's order; the older keys (diwali, dealer, ...) are still accepted so earlier links work, but are not offered.
- Marks (`zc.js`): save checks throw `fieldErr(field, words)`; the catch keeps `S.bad[field]`, draws the maroon mark and one line under that question, outlines the control, scrolls and focuses it; changing the answer (`setP`) clears it; a successful Save clears the step. "Completed" shows when the step is done, unsaved changes are none, and the answer equals the saved one. The step heading shows "N to recheck" instead of its tick while any answer in it is wrong.
- New flow (`pack/zc-flow.js`, option only): step 1 shows the same marks after Save is pressed.
- Rollback: deploy 1.17.3 again (deploy a672773b).
