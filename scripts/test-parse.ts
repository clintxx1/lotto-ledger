import { parseTicket } from "../src/lib/parse";
import { toOrdinal } from "../src/lib/ordinal";
import { isoToDisplay, isoToLocalDate, localDateToISO, toISODate } from "../src/lib/date";
import { distinctOccurrences, EMPTY_FILTERS, filterRows } from "../src/lib/filter";
import type { TicketRow } from "../src/lib/types";

let pass = 0;
let fail = 0;
function expect(name: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: got ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
}

// 1) A play ticket (the 6/49 from the prompt).
const sixFortyNine = `CLAIM
6/49
A:03 11 16 18 25 27
35DA 413-0131-7      301317 04-Jun-26 07:42
Ticket Price :              P50.00
Draw 0000416 THU 04-Jun-26
04-Jun-26 17:14                    1AC9-EE33
0B84-535D-C05B-8A37
INCLUSIVE OF DST`;
const a = parseTicket(sixFortyNine);
expect("ticket kind", a.kind, "ticket");
expect("ticket valid", a.valid, true);
expect("ticket number", a.ticketNumber, "0B84-535D-C05B-8A37");
expect("ticket agent", a.agentNumber, "413-0131-7");
expect("ticket drawDate", a.drawDate, "2026-06-04");
expect("ticket validationDate empty", a.validationDate, "");
expect("ticket amount empty", a.amount, "");

// 2) A validation slip (the 2D validation from the samples).
const validation = `2D 07-Jan-26
777777 15:14
2BC6 414-9001-2
41C2-35F5-59F9-8620
PAY P20,000.00`;
const v = parseTicket(validation);
expect("validation kind", v.kind, "validation");
expect("validation valid", v.valid, true);
expect("validation number", v.ticketNumber, "41C2-35F5-59F9-8620");
expect("validation agent", v.agentNumber, "414-9001-2");
expect("validation validationDate", v.validationDate, "2026-01-07");
expect("validation drawDate empty", v.drawDate, "");
expect("validation amount", v.amount, "20,000");

// 3) Amount normalization across OCR'd separators.
const amt = (pay: string) =>
  parseTicket(`X 1-Jan-26\n413-0131-7\n0B84-535D-C05B-8A37\n${pay}`).amount;
expect("amount comma", amt("PAY P20,000.00"), "20,000");
expect("amount period-sep", amt("PAY P20.000.00"), "20,000");
expect("amount spaced", amt("PAY. P40,000 .00"), "40,000");
expect("amount small", amt("PAY P750.00"), "750");

// 4) Ticket number with a stray space splitting a group -> fallback compaction.
const split = parseTicket(`Draw 0000411 SUN 24-May-26
3B14 413-0136-8
03C2-E996-4E 74-525B`);
expect("split ticket number", split.ticketNumber, "03C2-E996-4E74-525B");
expect("split valid", split.valid, true);

// 5) Hex correction (impossible chars fixed; B/D left alone).
expect(
  "hex correction",
  parseTicket("Draw 0000416 THU 04-Jun-26\n413-0131-7\n0b84-535d-c0sb-8a3t").ticketNumber,
  "0B84-535D-C05B-8A37",
);

// 6) A non-ticket image is rejected.
expect("junk rejected", parseTicket("just a cat photo, no codes here 2024").valid, false);

// 7) Ordinals + date helpers.
expect("ordinal 1", toOrdinal(1), "1ST");
expect("ordinal 2", toOrdinal(2), "2ND");
expect("ordinal 21", toOrdinal(21), "21ST");
expect("toISODate ticket", toISODate("04-Jun-26"), "2026-06-04");
expect("toISODate slash", toISODate("6/4/2026"), "2026-06-04");
expect("isoToDisplay", isoToDisplay("2026-06-04"), "6/4/2026");
expect("isoToLocalDate year", isoToLocalDate("2026-06-04")?.getFullYear(), 2026);
expect("isoToLocalDate invalid", isoToLocalDate(""), undefined);
expect("localDateToISO", localDateToISO(new Date(2026, 5, 4)), "2026-06-04");

// 8) Search + filters.
const mk = (over: Partial<TicketRow>): TicketRow => ({
  id: over.ticketNumber ?? "x",
  ticketNumber: "",
  drawDate: "",
  agentNumber: "",
  occurrence: "1ST",
  amountOfWinnings: "",
  validationDate: "",
  reason: "",
  ...over,
});
const ledger: TicketRow[] = [
  mk({ ticketNumber: "0B84-535D-C05B-8A37", drawDate: "2026-06-04", agentNumber: "413-0131-7", occurrence: "1ST" }),
  mk({ ticketNumber: "0B84-535D-C05B-8A37", agentNumber: "414-9001-2", occurrence: "2ND", amountOfWinnings: "20,000", validationDate: "2026-06-05", reason: "Quality Control" }),
  mk({ ticketNumber: "9C3E-12AB-4F56-D0E7", drawDate: "2026-12-12", agentNumber: "413-9999-1", occurrence: "1ST" }),
];
const F = (over: Partial<typeof EMPTY_FILTERS> = {}) => ({ ...EMPTY_FILTERS, ...over });
const count = (s: string, f = EMPTY_FILTERS) => filterRows(ledger, s, f).length;
expect("search agent #", count("413-0131"), 1);
expect("search ticket # (2 rows)", count("0B84"), 2);
expect("search case-insensitive", count("9c3e"), 1);
expect("search no match", count("zzzz"), 0);
expect("filter occurrence 2ND", count("", F({ occurrence: "2ND" })), 1);
expect("filter amount min", count("", F({ amountMin: "10000" })), 1);
expect("filter amount max excludes", count("", F({ amountMax: "15000" })), 0);
expect("filter draw-date from", count("", F({ drawFrom: "2026-12-01" })), 1);
expect("filter validation range", count("", F({ validationFrom: "2026-06-01", validationTo: "2026-06-30" })), 1);
expect("distinct occurrences", distinctOccurrences(ledger), ["1ST", "2ND"]);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
