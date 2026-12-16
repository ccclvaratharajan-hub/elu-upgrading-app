ELU V229 - NR C/A live filter correction

Upload nr-evidence.js, app.js and sw.js to the root of the existing GitHub repository and commit. Wait for Pages deployment, then refresh the app (Ctrl+F5 on the laptop). Photos do not need re-importing.

Units with C or A on the Block Board are excluded from NR Evidence list / PDF / Excel, including Blk531 #03-324, even if old NR evidence or a stale derived result exists. Status saves now refresh the NR screen when it is open. The service worker reloads the updated code during installation.

No unit status, appointment, resident detail or photo is changed/deleted. V226 ZIP import and V227 clean PDF/unit centering are retained. No unit-specific hardcoded exclusion is used.
