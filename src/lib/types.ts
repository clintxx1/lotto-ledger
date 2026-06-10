/** A single row in the ledger / one exported spreadsheet record. */
export type TicketRow = {
  id: string;
  ticketNumber: string;
  drawDate: string;
  agentNumber: string;
  occurrence: string;
  /** Validation-only columns (blank for plain ticket rows). */
  amountOfWinnings: string;
  validationDate: string;
  reason: string;
};

/** Whether a scanned image is a play ticket or a winnings validation slip. */
export type TicketKind = "ticket" | "validation";

/** Result of scanning + parsing one image. */
export type ParsedTicket = {
  kind: TicketKind;
  valid: boolean;
  ticketNumber: string;
  /** ISO `YYYY-MM-DD`. Set for tickets; "" for validations. */
  drawDate: string;
  agentNumber: string;
  /** ISO `YYYY-MM-DD`. Set for validations; "" for tickets. */
  validationDate: string;
  /** Winnings amount (validations only), e.g. "20,000". */
  amount: string;
  /** Human-readable reason when `valid` is false. */
  reason: string;
  /** Raw OCR text, kept for debugging. */
  raw: string;
};
