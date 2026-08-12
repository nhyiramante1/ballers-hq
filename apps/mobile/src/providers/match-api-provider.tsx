import { createMockApi, type MatchApi } from '@campus-ball/shared/mock';
import { createContext, type PropsWithChildren, useRef } from 'react';

export const MatchApiContext = createContext<MatchApi | null>(null);

export function MatchApiProvider({ children }: PropsWithChildren) {
  const apiRef = useRef<MatchApi | null>(null);
  apiRef.current ??= createMockApi();

  return <MatchApiContext.Provider value={apiRef.current}>{children}</MatchApiContext.Provider>;
}
