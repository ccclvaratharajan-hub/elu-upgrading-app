V223 — BLK565 CONTENT RECOVERY / TWO SAVED SHEETS PROTECTED

1. Extract this ZIP.
2. Upload the FIVE app files to the ROOT of the same existing GitHub repository.
3. Commit and wait for GitHub Pages deployment, then refresh the app.
4. Open MSB / Electrical Test Reports. Its heading must show V223.
5. Select Blk565 and open the remaining sheets. No replacement button is needed.

WHY PREVIOUSLY BLANK
The earlier test compared the whole saved sheet layout against original blank
forms. Adding blank rows or changing formatting meant the comparison failed,
even when no reading/name had been typed. Such drafts stayed blank.

WHAT THIS FIX DOES
- Blk565 saved Earthing and MSB-1 are excluded from automatic source replacement.
- For other Blk565 sheets, the check now recognizes untouched fields independently
  of formatting and V222-added blank rows.
- Any non-default typed name, reading or note prevents replacement of that sheet.
- Source data is shown for the remaining blank sheets. Original encrypted records
  are not overwritten merely by viewing. Press Save to keep a recovered sheet.
- Source-crossed CP readings remain empty intentionally.
- Empty rows remain visible. One block Word/PDF still contains ten A4 pages.
- Existing resident records, photos, appointments and statuses are unchanged.

VERIFICATION
Reproduced the saved-blank issue with V222 rows + changed formatting; verified
recovery, preservation of both saved manual sheets, preservation of typed values
on other sheets, no automatic database writes, ten-page PDF and navigation.
The live app could not be inspected because cloud browser origin permission was
not granted. Actual device-saved data was not read or changed by the assistant.
No GitHub push or private publication was performed.
