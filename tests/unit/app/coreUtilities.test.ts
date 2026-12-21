import { describe, expect, it, vi } from 'vitest';

import access from '@/access';
import { cn } from '@/lib/cn';
import { notifyAppFeedback, registerAppFeedbackHandler } from '@/services/general/feedbackBus';
import {
  registerValidationIssueModalHandler,
  showValidationIssueModal,
} from '@/services/general/validationIssueBus';

describe('access helper', () => {
  it('resolves pending, admin, data_product_manager, and regular user roles', () => {
    expect(access(undefined)).toEqual({ canAdmin: true, canDataProductManager: true });
    expect(access({ currentUser: { access: 'admin' } })).toEqual({
      canAdmin: true,
      canDataProductManager: false,
    });
    expect(access({ currentUser: { access: 'data_product_manager' } })).toEqual({
      canAdmin: false,
      canDataProductManager: true,
    });
    expect(access({ currentUser: {} })).toEqual({
      canAdmin: false,
      canDataProductManager: false,
    });
  });
});

describe('cn helper', () => {
  it('merges conditional and conflicting tailwind classes', () => {
    expect(cn('px-2 py-1', false && 'hidden', 'px-4')).toBe('py-1 px-4');
  });
});

describe('feedbackBus', () => {
  it('dispatches feedback to the active handler and safely no-ops when unregistered', () => {
    registerAppFeedbackHandler(null);
    expect(() => notifyAppFeedback('info', 'ignored')).not.toThrow();

    const handler = vi.fn();
    registerAppFeedbackHandler(handler);
    notifyAppFeedback('error', 'Team required');
    expect(handler).toHaveBeenCalledWith('error', 'Team required');

    registerAppFeedbackHandler(null);
    notifyAppFeedback('success', 'ignored after unregister');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('validationIssueBus', () => {
  it('dispatches validation modal requests and no-ops when unregistered', () => {
    const payload = {
      intl: { locale: 'en-US', formatMessage: ({ id }: { id: string }) => id },
      issues: [],
    };
    registerValidationIssueModalHandler(null);
    expect(() => showValidationIssueModal(payload)).not.toThrow();

    const handler = vi.fn();
    registerValidationIssueModalHandler(handler);
    showValidationIssueModal(payload);
    expect(handler).toHaveBeenCalledWith(payload);

    registerValidationIssueModalHandler(null);
    showValidationIssueModal(payload);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
