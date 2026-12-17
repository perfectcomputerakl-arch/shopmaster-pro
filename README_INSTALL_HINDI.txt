MDOT PRO - Fixed Window & Partition (Grid) Patch v1.40.6
=========================================================
Files (3 replace/add + optional test):
  web/partition-builder.js   (REPLACE - v1.40.6 grid calculator)
  web/app.js                 (REPLACE)
  web/index.html             (REPLACE)
  partition-test.js          (optional: node partition-test.js)

Install: backup lein, 3 files web/ mein copy karein, commit, deploy, browser mein Ctrl+Shift+R.

PARTITION (Grid)
- Columns aur Rows alag inputs (1 se 6). Default 2 columns x 3 rows.
- Column widths aur row heights manual (mm / inch / ft, Measurement Unit ke hisaab se).
  Column widths ka total = window width, row heights ka total = window height (warna error).
- Har cell ka type: Glass / Sheet / Door.
- Door swing: Out-swing (default) ya In-swing.

CALCULATION (catalogue ke hisaab se)
- Frame: perimeter x FUx001G (Standard: Fx001)
- Vertical mullion: (columns - 1) x window height, FUx004 (Standard: Fx004)
- Transom: (rows - 1) x window width, FUx004 (Standard: Fx004)
- Glass aur Sheet cell: perimeter ka bead FUx008 (Standard: Fx008). Sheet ka bead bhi glass wala.
- Door cell: door frame Fx014 (perimeter), door sash Out FUx003 / In FUx007 (Standard: Fx003 / Fx007),
  door glass bead FUx008, 3 hinges + 1 multipoint lock (rates board ke casement hinge / lock rate se).
- Sheet rate "Mesh rate" field mein dalein. Glass rate Glass Rate list se.

FIXED WINDOW
- Configuration hidden. Ek hi glass cell, sash nahi. Frame FUx001G, bead FUx008.

PREVIEW
- Live preview aur quotation PDF dono mein cells, door label, mullion lines. Sash nahi.

KNOWN LIMITS
- Door glass area ko poora cell area maana gaya hai (door sash ka chhota hissa minus nahi kiya). Ye ek approximation hai.
- Ultra brand ke liye door frame Fx014 use ho raha hai (catalogue mein Ultra door frame code nahi hai).
- Saved quotation mein grid layout save nahi hota (reopen par default grid aayega).
- Browser mein test nahi kiya gaya. Deploy se pehle: Partition chuno, 2 cols x 2 rows banao, ek cell Door karo, preview aur total check karo.
