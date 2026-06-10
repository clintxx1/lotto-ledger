import { parseTicket } from "../src/lib/parse";
import { toOrdinal } from "../src/lib/ordinal";
import { isoToDisplay, toISODate } from "../src/lib/date";

let pass = 0;
let fail = 0;
function expect(name: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: got ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
}

// 1) The 6/49 ticket from the prompt (typical noisy OCR output).
const sixFortyNine = `CLAIM
6/49
A:03 11 16 18 25 27
B:04 10 12 19 45 48
35DA 413-0131-7      301317 04-Jun-26 07:42
Ticket Price :              P50.00
Draw 0000416 THU 04-Jun-26
04-Jun-26 17:14                    1AC9-EE33
0B84-535D-C05B-8A37
INCLUSIVE OF DST`;
const a = parseTicket(sixFortyNine);
expect("6/49 valid", a.valid, true);
expect("6/49 ticketNumber", a.ticketNumber, "0B84-535D-C05B-8A37");
expect("6/49 agentNumber", a.agentNumber, "413-0131-7");
expect("6/49 drawDate (ISO)", a.drawDate, "2026-06-04");

// 2) A 2-digit EZ2 ticket — same four fields, different game/numbers.
const ez2 = `CLAIM
EZ2
A:09 21
35DA 413-0131-7   220115 12-Dec-26 09:10
Ticket Price : P24.00
Draw 0001234 MON 12-Dec-26
12-Dec-26 18:00   77FF-AB12
9C3E-12AB-4F56-D0E7`;
const b = parseTicket(ez2);
expect("ez2 valid", b.valid, true);
expect("ez2 ticketNumber", b.ticketNumber, "9C3E-12AB-4F56-D0E7");
expect("ez2 drawDate (ISO)", b.drawDate, "2026-12-12");

// 3) Dashes lost to spaces by OCR — should still parse.
const spaced = `Draw 0000416 THU 04 Jun 26
413 0131 7
0B84 535D C05B 8A37`;
const c = parseTicket(spaced);
expect("spaced valid", c.valid, true);
expect("spaced ticketNumber", c.ticketNumber, "0B84-535D-C05B-8A37");
expect("spaced drawDate (ISO)", c.drawDate, "2026-06-04");

// 4) Hex correction: impossible chars (S, T, lowercase) fixed; B/D left alone.
const hexNoise = `Draw 0000416 THU 04-Jun-26
35DA 413-0131-7
0b84-535d-c0sb-8a3t`;
const h = parseTicket(hexNoise);
expect("hex valid", h.valid, true);
expect("hex ticketNumber corrected", h.ticketNumber, "0B84-535D-C05B-8A37");

// 5) A non-ticket image must be rejected.
expect("junk rejected", parseTicket("just a cat photo, no codes here 2024").valid, false);

// 6) Ordinals.
expect("ordinal 1", toOrdinal(1), "1ST");
expect("ordinal 2", toOrdinal(2), "2ND");
expect("ordinal 3", toOrdinal(3), "3RD");
expect("ordinal 4", toOrdinal(4), "4TH");
expect("ordinal 11", toOrdinal(11), "11TH");
expect("ordinal 21", toOrdinal(21), "21ST");

// 7) Date helpers.
expect("toISODate ticket", toISODate("04-Jun-26"), "2026-06-04");
expect("toISODate slash", toISODate("6/4/2026"), "2026-06-04");
expect("toISODate iso", toISODate("2026-06-04"), "2026-06-04");
expect("toISODate bad", toISODate("not a date"), "");
expect("isoToDisplay", isoToDisplay("2026-06-04"), "6/4/2026");
expect("isoToDisplay empty", isoToDisplay(""), "");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
