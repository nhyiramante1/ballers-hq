/** Real HomeScreen and hooks; only the MatchApi boundary uses fictional review data. */
import { createMockApi, createReviewFixtureState, type MatchApi } from '@campus-ball/shared/mock';
import { useEffect, useState, type PropsWithChildren } from 'react';
import { ThemedText } from '@/components/themed-text';
import { Screen } from '@/components/ui/screen';
import { MatchApiContext } from '@/providers/match-api-provider';
import { homeDesignFixtures, type HomeDesignScene } from './home-redesign-fixtures';

export function HomeImplementationPreview({ scene, children }: PropsWithChildren<{ scene: HomeDesignScene }>) {
  const [api, setApi] = useState<MatchApi | null>(null);
  useEffect(() => {
    let active = true;
    void homeDesignFixtures(scene).then(data => {
      const matches = [data.current, data.latest, ...data.history];
      const mock = createMockApi(createReviewFixtureState(new Date()));
      if (active) setApi({ ...mock, listMatches: async () => matches,
        me: async () => data.viewer,
        getMatch: async id => { const match = matches.find(item => item.id === id); if (!match) throw new Error('No fictional match'); return match; },
      });
    });
    return () => { active = false; };
  }, [scene]);
  return api ? <MatchApiContext.Provider value={api}>{children}</MatchApiContext.Provider>
    : <Screen><ThemedText>Preparing fictional Home data…</ThemedText></Screen>;
}
