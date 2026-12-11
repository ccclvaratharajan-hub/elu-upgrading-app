V222 — VISIBLE EMPTY SOURCE ROWS / SAVED DATA PRESERVED

Upload these FIVE files to the ROOT of your same existing GitHub repository:
 electrical-test-report.js
 electrical-test-templates.js
 electrical-test-report.css
 unit-test-report.js
 sw.js
Commit changes, wait for GitHub Pages deployment, then refresh the app.
This includes the previous V221 old-blank-draft fix.

- Existing saved names, readings, corrections and formatting are kept.
- Saved Earthing and Main Switchboard content is preserved.
- Missing unused rows are visible even when their names/readings are empty.
- Missing preprinted MSB rows such as After KWH Meter are restored with blank readings.
- Existing grouped spare annotations are retained with their additional unused rows.
- Added rows show in the editor, Word and PDF, with the same table grid.
- Each block still downloads as ONE Word / ONE PDF containing TEN continuous A4 pages.
- Block564's final approved corrected layout/data is retained.
- No automatic database write occurs when viewing these restored rows. Save when
  you want to retain the updated report layout. Existing saved values are untouched.
- You do not need to press Use prepared sheet on the two sheets you already filled;
  that optional button explicitly replaces a report only after its confirmation.

TESTED
50 saved-sheet variants: every original cell retained byte-for-byte in the model.
Manual text, formatting and extra rows preserved; no repeated blank-row insertion.
Boss's two-sheet case reproduced: saved Earthing / MSB content retained through
load, save and reopen. Ten-page PDF preserved.
Six blocks' combined Word and PDF exports checked: ten A4 pages per file.
Navigation and original resident/appointment/photo/status code remain unchanged.

No backup import, dataset replacement, GitHub push or private publication was made.
