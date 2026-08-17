/**
 * The contract the three kickoff pickers share — CV-50.
 *
 * Its own file so the two native implementations and the fallback agree on a signature
 * without importing each other, and so the screen imports a type that does not vary by
 * platform. Metro picks the implementation; TypeScript sees one shape.
 */
export type KickoffPickerProps = {
  /** The kickoff as the screen holds it: one `Date`, read for its wall-clock fields. */
  value: Date;
  /**
   * Reports the whole instant, not a field.
   *
   * Both native pickers emit a complete `Date` even when only the date or only the time was
   * touched, so the screen never has to reassemble two halves — which is the reassembly that
   * produced CV-49's two incompatible parsers and CV-48's doubled error.
   */
  onChange: (next: Date) => void;
};
