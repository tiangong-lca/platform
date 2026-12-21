import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { filePreviewLabel } from '@/components/FileViewer/preview';
import {
  addDefaultLanguageEntries,
  getDefaultLanguagesForLocale,
} from '@/components/LangTextItem/defaults';
import { RefCheckContext, useRefCheckContext } from '@/contexts/refCheckContext';
import { UnitsContext, useUnitsContext } from '@/contexts/unitContext';
import { formatAccountRole } from '@/pages/Account/roleMessage';
import {
  deriveResultSetWorkflowSummary,
  resultSetActionMessage,
  resultSetStatusMessage,
} from '@/pages/DataProcessing/resultSetWorkflow';
import { allocationProblemText } from '@/pages/Processes/Components/Exchange/allocationFeedback';
import { synchronizedAmountEdit } from '@/pages/Processes/Components/Exchange/amountFields';
import {
  collectReviewReportReferenceKeys,
  reviewReportReferenceKey,
} from '@/pages/Processes/Components/Review/reportReferences';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';

const fmt = ({ id }: { id: string; defaultMessage?: string }, vals?: Record<string, unknown>) =>
  vals ? `${id}:${JSON.stringify(vals)}` : id;

describe('kept pure helper modules', () => {
  it('covers FileViewer/preview filePreviewLabel', () => {
    expect(filePreviewLabel('resolved', fmt)).toBe('pages.file.preview.resolved');
    expect(filePreviewLabel('unavailable', fmt)).toBe('pages.file.preview.unavailable');
    expect(filePreviewLabel('unsupported', fmt)).toBe('pages.file.preview.unsupported');
    expect(filePreviewLabel('unchecked', fmt)).toBe('pages.file.preview.unchecked');
    expect(filePreviewLabel(undefined, fmt)).toBe('');
  });

  it('covers LangTextItem/defaults helpers', () => {
    expect(getDefaultLanguagesForLocale('zh-CN')).toEqual(['zh', 'en']);
    expect(getDefaultLanguagesForLocale('en-US')).toEqual(['en']);
    expect(getDefaultLanguagesForLocale('unknown')).toEqual(['en']);

    const unchanged = [{ '@xml:lang': 'en', '#text': 'Hi' }];
    expect(addDefaultLanguageEntries(unchanged, ['en'])).toBe(unchanged);

    expect(
      addDefaultLanguageEntries(
        [{ '@xml:lang': '', '#text': '' }, { '@xml:lang': 'en' }],
        ['zh', 'de'],
      ),
    ).toEqual([{ '@xml:lang': 'zh', '#text': '' }, { '@xml:lang': 'en' }, { '@xml:lang': 'de' }]);
  });

  it('covers RefCheckContext and UnitsContext hooks', () => {
    const defaultRef = renderHook(() => useRefCheckContext());
    expect(defaultRef.result.current).toEqual({ refCheckData: [] });

    const nullRef = renderHook(() => useRefCheckContext(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <RefCheckContext.Provider value={null}>{children}</RefCheckContext.Provider>
      ),
    });
    expect(nullRef.result.current).toEqual({ refCheckData: [] });

    const defaultUnits = renderHook(() => useUnitsContext());
    const unitsVal = defaultUnits.result.current as {
      units: unknown[];
      setUnits: () => void;
      setTargetUnit: () => void;
    };
    expect(unitsVal.units).toEqual([]);
    unitsVal.setUnits();
    unitsVal.setTargetUnit();

    const customUnitsValue = { units: [{ id: 'kg' }], setUnits: () => {}, setTargetUnit: () => {} };
    const providedUnits = renderHook(() => useUnitsContext(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <UnitsContext.Provider value={customUnitsValue}>{children}</UnitsContext.Provider>
      ),
    });
    expect(providedUnits.result.current).toBe(customUnitsValue);
  });

  it('covers Account/roleMessage formatAccountRole', () => {
    const intl = { formatMessage: fmt };
    expect(formatAccountRole(intl, ' authenticated ')).toBe(
      'pages.account.profile.role.authenticated',
    );
    expect(formatAccountRole(intl, 'custom_role')).toContain('custom_role');
    expect(formatAccountRole(intl, undefined)).toContain('-');
  });

  it('covers DataProcessing/resultSetWorkflow summary and message helpers', () => {
    const mkTask = (overrides: Record<string, unknown>) =>
      ({
        id: 't1',
        resultSetId: 'rs-1',
        projectionUpdatedAt: '2026-01-01T00:00:00Z',
        jobKind: 'lcia.scope_closure_check',
        workerStatus: 'completed',
        runState: 'idle',
        ...overrides,
      }) as any;

    expect(deriveResultSetWorkflowSummary('rs-1', [], []).nextAction).toBe('start_closure');

    // Published publication takes precedence (using isCurrent, status=published, status=current)
    const published = deriveResultSetWorkflowSummary(
      'rs-1',
      [
        mkTask({
          id: 'c1',
          projectionUpdatedAt: '2026-01-01T00:00:00Z',
          domainStatus: 'passed',
          domainValidity: 'valid',
          closureCheckId: 'chk-1',
        }),
        mkTask({
          id: 'b1',
          jobKind: 'lcia_result.package_build',
          projectionUpdatedAt: '2026-01-02T00:00:00Z',
          resultPackageId: 'pkg-1',
        }),
      ],
      [{ packageId: 'pkg-1', status: 'published' } as any],
    );
    expect(published).toMatchObject({
      closureStatus: 'ready',
      buildStatus: 'ready',
      publicationStatus: 'published',
      nextAction: 'view_publication',
      packageId: 'pkg-1',
    });

    // Current & isCurrent publication matching branches + preview when not published
    expect(
      deriveResultSetWorkflowSummary(
        'rs-1',
        [mkTask({ jobKind: 'lcia_result.package_build', resultPackageId: 'pkg-2' })],
        [{ packageId: 'pkg-2', status: 'current' } as any],
      ).nextAction,
    ).toBe('view_publication');

    expect(
      deriveResultSetWorkflowSummary(
        'rs-1',
        [mkTask({ jobKind: 'lcia_result.package_build', resultPackageId: 'pkg-3' })],
        [{ packageId: 'pkg-3', status: 'draft', isCurrent: true } as any],
      ).nextAction,
    ).toBe('view_publication');

    expect(
      deriveResultSetWorkflowSummary(
        'rs-1',
        [mkTask({ jobKind: 'lcia_result.package_build', resultPackageId: 'pkg-4' })],
        [],
      ).nextAction,
    ).toBe('preview');

    // Active / queued / running / waiting build statuses
    for (const patch of [
      { runState: 'active' },
      { workerStatus: 'queued' },
      { workerStatus: 'running' },
      { workerStatus: 'waiting' },
    ]) {
      expect(
        deriveResultSetWorkflowSummary(
          'rs-1',
          [mkTask({ jobKind: 'lcia_result.package_build', ...patch })],
          [],
        ),
      ).toMatchObject({ buildStatus: 'running', nextAction: 'view_build' });
    }

    // Build failed / cancelled / terminal without packageId
    for (const workerStatus of ['failed', 'cancelled', 'completed']) {
      expect(
        deriveResultSetWorkflowSummary(
          'rs-1',
          [mkTask({ jobKind: 'lcia_result.package_build', workerStatus })],
          [],
        ).buildStatus,
      ).toBe('failed');
    }

    // Closure ready -> start_build; closure active/failed/cancelled/needs_attention -> view_closure
    expect(
      deriveResultSetWorkflowSummary(
        'rs-1',
        [mkTask({ domainStatus: 'passed', domainValidity: 'valid', closureCheckId: 'chk-ready' })],
        [],
      ).nextAction,
    ).toBe('start_build');

    for (const [patch, expected] of [
      [{ workerStatus: 'failed' }, 'failed'],
      [{ workerStatus: 'cancelled' }, 'failed'],
      [{ runState: 'active' }, 'checking'],
      [{ workerStatus: 'queued' }, 'checking'],
      [{ workerStatus: 'running' }, 'checking'],
      [{ workerStatus: 'waiting' }, 'checking'],
      [{ domainStatus: 'failed', domainValidity: 'invalid' }, 'needs_attention'],
    ] as const) {
      expect(
        deriveResultSetWorkflowSummary('rs-1', [mkTask({ closureCheckId: 'chk-x', ...patch })], []),
      ).toMatchObject({ closureStatus: expected, nextAction: 'view_closure' });
    }

    const tr = (id: string) => id;
    expect(resultSetStatusMessage(tr, 'closure', 'unknown')).toBe(
      'pages.dataProcessing.workspace.unknown',
    );
    expect(resultSetStatusMessage(tr, 'closure', 'not_checked')).toContain('notChecked');
    expect(resultSetStatusMessage(tr, 'closure', 'checking')).toContain('checking');
    expect(resultSetStatusMessage(tr, 'closure', 'needs_attention')).toContain('needsAttention');
    expect(resultSetStatusMessage(tr, 'closure', 'ready')).toContain('ready');
    expect(resultSetStatusMessage(tr, 'closure', 'failed')).toContain('failed');
    expect(resultSetStatusMessage(tr, 'build', 'not_started')).toContain('notStarted');
    expect(resultSetStatusMessage(tr, 'build', 'running')).toContain('running');
    expect(resultSetStatusMessage(tr, 'build', 'ready')).toContain('ready');
    expect(resultSetStatusMessage(tr, 'build', 'failed')).toContain('failed');
    expect(resultSetStatusMessage(tr, 'publication', 'not_published')).toContain('notPublished');
    expect(resultSetStatusMessage(tr, 'publication', 'published')).toContain('published');
    expect(resultSetStatusMessage(tr, 'publication', 'other')).toBe('other');

    for (const action of [
      'start_closure',
      'view_closure',
      'start_build',
      'view_build',
      'preview',
      'view_publication',
    ] as const) {
      expect(resultSetActionMessage(tr, action)).toContain(
        'pages.dataProcessing.resultSets.action',
      );
    }
  });

  it('covers Process Exchange & Review pure helpers', () => {
    const intl = { formatMessage: fmt };
    const exchanges = [
      {
        '@dataSetInternalID': '1',
        referenceToFlowDataSet: {
          'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Steel' }],
        },
      },
      {
        '@dataSetInternalID': '2',
        referenceToFlowDataSet: [
          { 'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Slag' }] },
        ],
      },
    ] as any[];
    const codes = [
      'target',
      'duplicate',
      'fraction',
      'total',
      'mixed',
      'legacyInput',
      'unverified',
    ] as const;
    const text = allocationProblemText(
      codes.map((code, idx) => ({
        code,
        exchangeId: idx === 0 ? '1' : '2',
        targetIds: idx === 0 ? ['2'] : [],
      })),
      exchanges,
      'en',
      intl,
    );
    expect(text).toContain('Steel (#1)');
    expect(text).toContain('Slag (#2)');
    expect(text).toContain('→');

    expect(
      synchronizedAmountEdit({ meanAmount: '5' }, { referenceToVariable: 'var1' } as any),
    ).toEqual({});
    expect(synchronizedAmountEdit({ meanAmount: '5' }, {} as any)).toEqual({
      resultingAmount: '5',
    });
    expect(synchronizedAmountEdit({ resultingAmount: '7' }, {} as any)).toEqual({
      meanAmount: '7',
    });
    expect(synchronizedAmountEdit({}, {} as any)).toEqual({});

    expect(reviewReportReferenceKey('id-1', '01.00.000')).toBe('id-1:01.00.000');
    expect(reviewReportReferenceKey('id-1', undefined)).toBeNull();
    expect(
      collectReviewReportReferenceKeys([
        {
          'common:referenceToCompleteReviewReport': [
            { '@refObjectId': 'r1', '@version': '01.00.000' },
            { '@refObjectId': 'r2' },
          ],
        } as any,
      ]),
    ).toEqual(['r1:01.00.000']);
  });

  it('covers formatDatasetTabLabel known and unknown branches', () => {
    const intl = { formatMessage: fmt };
    expect(formatDatasetTabLabel(intl, 'process data set', 'exchanges')).toBe(
      'pages.process.view.exchanges',
    );
    expect(formatDatasetTabLabel(intl, 'process data set', 'unknownTab')).toContain('unknownTab');
    expect(formatDatasetTabLabel(intl, 'other data set', '   ')).toContain('-');
  });
});
