/**
 * **A squad cannot challenge itself — CV-185.**
 *
 * The opponent search filters against the squad selected *at search time*, so changing your own
 * squad afterwards leaves a selection nothing rechecks. The owner reached that state in a minute:
 * the header read "Eastside United vs Eastside United", and the only thing that objected was the
 * server, at submit, with "Opponent squad not found".
 */
export type ChosenOpponent = { id: string };

type OpponentLookupApi<Row extends ChosenOpponent> = {
  suggestSquadOpponents(homeSquadId: string): Promise<readonly Row[]>;
  searchSquadOpponents(homeSquadId: string, query: string): Promise<readonly Row[]>;
};

/**
 * The empty field is a real lookup state, not "no search". It shows the server-ranked opponent
 * suggestions; once two characters are present the dedicated opponent search replaces them.
 * Keeping that dispatch here makes the demo and HTTP providers share exactly the same screen rule.
 */
export async function opponentChoices<Row extends ChosenOpponent>(
  api: OpponentLookupApi<Row>,
  homeSquadId: string,
  query: string,
): Promise<readonly Row[]> {
  const term = query.trim();
  if (term === '') return api.suggestSquadOpponents(homeSquadId);
  if (term.length < 2) return [];
  return api.searchSquadOpponents(homeSquadId, term);
}

export function opponentAfterSquadChange<T extends ChosenOpponent>(
  opponent: T | null,
  nextSquadId: string,
): T | null {
  return opponent !== null && opponent.id === nextSquadId ? null : opponent;
}

/** True when the change above threw a choice away and somebody has to be told why. */
export function squadChangeClearedOpponent(opponent: ChosenOpponent | null, nextSquadId: string): boolean {
  return opponent !== null && opponent.id === nextSquadId;
}
