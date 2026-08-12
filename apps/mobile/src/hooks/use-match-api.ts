import { useContext } from 'react';

import { MatchApiContext } from '@/providers/match-api-provider';

export function useMatchApi() {
  const api = useContext(MatchApiContext);
  if (!api) throw new Error('useMatchApi must be used inside MatchApiProvider');
  return api;
}
