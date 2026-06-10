# 🎫 LottoLedger

Snap a lotto ticket → tidy spreadsheet. Upload a photo of a lotto ticket and
LottoLedger reads it with on-device OCR, extracts the four fields you care
about, and lets you review, edit, and export them to Excel.

Everything runs **entirely in your browser** — no server, no API keys, and your
images never leave your device.

## What it extracts

| Field | Example | Where it comes from |
| --- | --- | --- |
| **Ticket Number** | `0B84-535D-C05B-8A37` | the 4×4 code near the bottom of the stub (hex-corrected) |
| **Draw Date** | `6/4/2026` | the draw / agent-number row — stored as a real date, shown as M/D/YYYY |
| **Agent Number** | `413-0131-7` | the agent row (the leading `35DA` is dropped) |
| **Ticket Occurrence** | `1ST` | computed — counts how many times that ticket number was already imported |

A photo is only accepted when all three scannable fields parse cleanly, so a
non-ticket image is rejected with an error toast. The lotto **type** (2-digit
EZ2, 3-digit, or any 6-digit game) doesn't matter — the four fields share the
same format across all of them.

## Workflow

1. Drop or browse to a ticket photo.
2. It's run through three enhanced variants (adaptive local-threshold, global
   binarize, grayscale), OCR'd locally, and the fields are chosen by majority
   vote across passes — with hex correction applied to the ticket number.
3. On success the row is added to the ledger and a toast confirms it; on failure
   you get an error toast. Either way the upload box clears, ready for the next.
4. Upload more, or hit **Download .xlsx** — a formatted Excel table (coloured
   header, filter dropdowns, banded rows) with the draw date as a real m/d/yyyy date.

The ledger persists in `localStorage`, so a refresh won't lose your work.

### Reviewing the data

- **Edit** any row inline (pencil → edit cells → save). The draw date uses a
  date picker; an amber ⚠ marks values that don't match the expected format.
- **Delete** a single row, or tick multiple rows and **Delete selected**.
- **Add row** to enter a ticket by hand, **Import** an existing `.xlsx`/`.csv`
  to continue from prior data, **Clear** to start over.

## Getting started

```bash
npm install      # already done if you scaffolded with this repo
npm run dev      # http://localhost:3000
```

The first scan downloads the Tesseract English model (~a few MB), cached
afterward. For best accuracy use a sharp, straight-on, well-lit photo of the
whole stub.

## Tech

- **Next.js (App Router) + React + TypeScript**
- **Tailwind CSS v4** for styling, **sonner** for toasts, **lucide-react** icons
- **tesseract.js** for in-browser OCR
- **ExcelJS** to export a native, styled Excel table; **SheetJS (xlsx)** to import existing `.xlsx`/`.xls`/`.csv`

## Project layout

```
src/
  app/
    page.tsx          # main screen: upload → table → export
    layout.tsx        # metadata + toaster
    icon.svg          # favicon
  components/
    UploadZone.tsx    # drag/drop + progress
    TicketTable.tsx   # editable, selectable ledger
  lib/
    ocr.ts            # two-pass Tesseract scan
    preprocess.ts     # canvas image enhancement
    parse.ts          # field extraction + strict validation
    ordinal.ts        # 1 -> "1ST"
    xlsx.ts           # import/export spreadsheet
    storage.ts        # localStorage persistence
    types.ts
```
