export type OfferableSquad = { id: string };

export type SquadOffer<Row extends OfferableSquad> = {
  rows: readonly Row[];
  /** True when a row was removed because the viewer belongs to that squad. */
  withheldOwn: boolean;
};

/**
 * **Which squads an organiser may actually put in a fixture.**
 *
 * The server refuses `asOrganizer` outright when the creator belongs to either side — *"An
 * organiser cannot belong to either squad in this match"* — because §4 of the organiser design
 * makes the seat neutral, and a member of one side is not neutral.
 *
 * **This removes those rows from the search rather than letting the form fail at Send**, which is
 * the CV-185 lesson: a squad could be picked as its own opponent, the header happily read
 * "Eastside United vs Eastside United", and the only thing that objected was the server, at the
 * end, after the whole form had been filled in. A refusal that arrives after the work is a worse
 * refusal than one that never offers the choice.
 *
 * **`withheldOwn` exists so the screen can say why.** A silent filter is its own confusion: someone
 * searching for a public squad they know exists, and seeing nothing, learns only that the search is
 * broken. The rule is worth one line at the moment it bites.
 */
export function offerableSquads<Row extends OfferableSquad>(
  rows: readonly Row[],
  options: { excludeId: string | null; ownSquadIds: readonly string[] },
): SquadOffer<Row> {
  const own = new Set(options.ownSquadIds);
  const kept: Row[] = [];
  let withheldOwn = false;
  for (const row of rows) {
    if (row.id === options.excludeId) continue;
    if (own.has(row.id)) {
      withheldOwn = true;
      continue;
    }
    kept.push(row);
  }
  return { rows: kept, withheldOwn };
}
