import { useCallback, useMemo, useState } from 'react';
import { validationReport } from '@/components/shared/validationReport';
import {
  showValidationIssueModal,
  type ValidationIssueModalOptions,
} from '@/services/general/validationIssueBus';

type Navigation = Parameters<NonNullable<ValidationIssueModalOptions['onNavigate']>>[0];

export function useValidationReport() {
  const [options, setOptions] = useState<ValidationIssueModalOptions | null>(null);
  const [target, setTarget] = useState<Navigation>();
  const report = useMemo(() => options && validationReport(options), [options]);
  const present = useCallback((next: ValidationIssueModalOptions | null) => {
    setTarget(undefined);
    if (!next) {
      setOptions(null);
      return;
    }
    const payload = {
      ...next,
      onNavigate: (location: Navigation) => {
        setTarget(location);
        next.onNavigate?.(location);
      },
    };
    setOptions(payload);
    showValidationIssueModal(payload);
  }, []);
  return {
    report,
    target,
    present,
    reset: () => present(null),
    reopen: () => {
      if (options) showValidationIssueModal(options);
    },
  };
}
export type EditorValidation = ReturnType<typeof useValidationReport>;
