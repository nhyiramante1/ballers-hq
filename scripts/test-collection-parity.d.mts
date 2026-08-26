export interface CollectionDifference {
  duplicateExpected: string[];
  duplicateActual: string[];
  missing: string[];
  unexpected: string[];
}

export function parseInventoryPaths(output: string): string[];
export function parseVitestPaths(output: string): string[];
export function collectionDifference(
  expectedPaths: string[],
  actualPaths: string[],
): CollectionDifference;
export function assertCollectionParity(expectedPaths: string[], actualPaths: string[]): void;
