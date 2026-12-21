import { describe, expect, it } from 'vitest';

import {
  buildObjectNavigationPath,
  buildScopeNavigationPath,
  extractActiveDatasetObject,
  extractActiveScope,
  extractTidQuery,
  getVisibleScopes,
} from '@/app/navigation';

describe('app navigation helpers', () => {
  it('extracts active data scope and dataset object from route paths', () => {
    expect(extractActiveScope('/tgdata/processes')).toBe('tgdata');
    expect(extractActiveScope('/exampledata/models')).toBe('exampledata');
    expect(extractActiveScope('/welcome')).toBeNull();

    expect(extractActiveDatasetObject('/mydata/flowproperties')).toBe('flowproperties');
    expect(extractActiveDatasetObject('/mydata/unknown')).toBeNull();
    expect(extractActiveDatasetObject('/welcome')).toBeNull();
  });

  it('handles tid filtering and preserves object type across scope navigation', () => {
    expect(extractTidQuery('?tid=team-1')).toBe('team-1');
    expect(extractTidQuery('?tid=   ')).toBeNull();
    expect(extractTidQuery('')).toBeNull();

    expect(getVisibleScopes('').map((s) => s.key)).toEqual([
      'tgdata',
      'codata',
      'mydata',
      'tedata',
    ]);
    expect(getVisibleScopes('?tid=org-42').map((s) => s.key)).toEqual(['tgdata', 'codata']);

    expect(buildScopeNavigationPath('mydata', '/tgdata/processes', '?id=1&version=01')).toBe(
      '/mydata/processes',
    );
    expect(buildScopeNavigationPath('codata', '/tgdata/flows', '?tid=org%201&id=abc')).toBe(
      '/codata/flows?tid=org%201',
    );
    expect(buildScopeNavigationPath('mydata', '/welcome', '?tid=org-1')).toBe('/mydata/models');

    expect(buildObjectNavigationPath('tgdata', 'contacts', '?tid=team-1')).toBe(
      '/tgdata/contacts?tid=team-1',
    );
    expect(buildObjectNavigationPath('mydata', 'sources', '?tid=team-1')).toBe('/mydata/sources');
  });
});
