import type { TeamColour } from '../contract';

export type PodiumShirtPair = Readonly<{
  colour: TeamColour;
  fabric: string;
  ink: string;
}>;

export const PODIUM_SHIRT_PAIRS: readonly PodiumShirtPair[] = [
  { colour: 'white', fabric: '#d6d4ce', ink: '#12331e' },
  { colour: 'green', fabric: '#6acd80', ink: '#102d1b' },
  { colour: 'blue', fabric: '#5797e6', ink: '#07192f' },
  { colour: 'black', fabric: '#212624', ink: '#f5d67b' },
  { colour: 'yellow', fabric: '#dbc43a', ink: '#171b18' },
  { colour: 'red', fabric: '#e56865', ink: '#100906' },
];

export function podiumShirtPairs(matchId: string): readonly [PodiumShirtPair, PodiumShirtPair, PodiumShirtPair] {
  let seed = 2166136261;
  for (let index = 0; index < matchId.length; index++) {
    seed = Math.imul(seed ^ matchId.charCodeAt(index), 16777619) >>> 0;
  }
  const remaining = [...PODIUM_SHIRT_PAIRS];
  const take = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return remaining.splice(seed % remaining.length, 1)[0]!;
  };
  return [take(), take(), take()];
}
