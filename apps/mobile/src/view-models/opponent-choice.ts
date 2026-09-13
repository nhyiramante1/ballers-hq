/**
 * **A squad cannot challenge itself — CV-185.**
 *
 * The opponent search filters against the squad selected *at search time*, so changing your own
 * squad afterwards leaves a selection nothing rechecks. The owner reached that state in a minute:
 * the header read "Eastside United vs Eastside United", and the only thing that objected was the
 * server, at submit, with "Opponent squad not found".
 */
export type ChosenOpponent = { id: string };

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
