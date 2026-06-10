/** A single row in the ledger / one exported spreadsheet record. */
export type TicketRow = {
  id: string;
  ticketNumber: string;
  drawDate: string;
  agentNumber: string;
  occurrence: string;
};

/** Result of scanning + parsing one ticket photo. */
export type ParsedTicket = {
  valid: boolean;
  ticketNumber: string;
  drawDate: string;
  agentNumber: string;
  /** Human-readable reason when `valid` is false. */
  reason: string;
  /** Raw OCR text, kept for debugging. */
  raw: string;
};
