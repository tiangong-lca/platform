import type { ValidationIssue } from '@/pages/Utils/review';
import type { RuntimeIntlShapeLike } from '@/services/general/runtimeLocale';

export type ValidationIssueModalOptions = {
  intl: RuntimeIntlShapeLike;
  issues: ValidationIssue[];
  rootRef?: ValidationIssue['ref'];
  onNavigate?: (target: { tabName?: string; fieldPath?: string }) => void;
  title?: { id: string; defaultMessage: string };
};

export type ValidationIssueModalHandler = (options: ValidationIssueModalOptions) => void;

let activeValidationIssueModalHandler: ValidationIssueModalHandler | null = null;

export function registerValidationIssueModalHandler(
  handler: ValidationIssueModalHandler | null,
): void {
  activeValidationIssueModalHandler = handler;
}

export function showValidationIssueModal(options: ValidationIssueModalOptions): void {
  activeValidationIssueModalHandler?.(options);
}
