import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const crestSeam = vi.hoisted(() => ({ rows: [] as unknown[] }));

vi.mock('@/components/squad/squad-crest', () => ({
  SquadCrestMark: (props: unknown) => {
    crestSeam.rows.push(props);
    return 'CREST';
  },
}));

import { OpponentRows } from './opponent-rows';

describe('OpponentRows', () => {
  it('uses the same crest-and-member row for choices supplied by either lookup path', () => {
    crestSeam.rows = [];
    const markup = renderToStaticMarkup(
      <OpponentRows
        rows={[{
          id: 'squad-eastside',
          name: 'Eastside United',
          handle: 'eastside',
          crest: { id: 'lion', primary: 'crimson', secondary: 'gold' },
          memberCount: 8,
        }]}
        onSelect={() => {}}
      />,
    );

    expect(markup).toContain('Eastside United');
    expect(markup).toContain('8 members');
    expect(crestSeam.rows).toEqual([expect.objectContaining({
      name: 'Eastside United',
      crest: { id: 'lion', primary: 'crimson', secondary: 'gold' },
      size: 36,
    })]);
  });
});
