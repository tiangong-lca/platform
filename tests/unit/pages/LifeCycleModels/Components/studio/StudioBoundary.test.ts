import { readFileSync } from 'node:fs';
import path from 'node:path';

it('keeps all Studio panels docked and leaves the legacy drawer bridges outside Studio', () => {
  const root = path.join(process.cwd(), 'src/pages/LifeCycleModels/Components/studio');
  for (const file of [
    'LifeCycleModelStudio',
    'ModelContextInspector',
    'ModelNodeLibraryDock',
    'ModelResultsPanel',
    'ModelResultDetail',
    'ModelCanvasControls',
  ]) {
    const source = readFileSync(path.join(root, `${file}.tsx`), 'utf8');
    expect(source).not.toMatch(/<Drawer\b/);
    expect(source).not.toMatch(
      /from ['"](?:\.\.\/toolbar\/(?:add|editTargetAmount|viewTargetAmount|Exchange)|\.\.\/connectableProcesses|\.\.\/modelResult)/,
    );
  }
  expect(readFileSync(path.join(root, 'LifeCycleModelStudio.tsx'), 'utf8')).toContain(
    '<RefsOfNewVersionDrawer',
  );
});
