import type { Page } from './fixtures';

export function getProcessWorkspace(page: Page) {
  return page
    .locator(
      '[data-slot="sheet-content"], [data-slot="dataset-form-page"], [data-slot="dataset-view-page"]',
    )
    .filter({ has: page.getByTestId('process-deep-link-state') });
}
