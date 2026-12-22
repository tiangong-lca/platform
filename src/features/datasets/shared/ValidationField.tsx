import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { FormattedMessage } from 'react-intl';
import { FieldFeedback, type Finding } from '@/components/shared/validationReport';
import { Button } from '@/components/ui/button';
import { TableRow } from '@/components/ui/table';
import { cn } from '@/lib/cn';
import type { EditorValidation } from './useValidationReport';

type ValidationProps = { validation?: EditorValidation };
const empty: Finding[] = [];
const Section = createContext<{ items: Finding[]; target?: Finding }>({ items: empty });

export function ValidationReportButton({
  validation,
  disabled,
}: ValidationProps & { disabled: boolean }) {
  if (!validation?.report) return null;
  return (
    <Button
      type='button'
      variant='ghost'
      size='sm'
      disabled={disabled}
      onClick={validation.reopen}
      className='text-destructive'
    >
      <FormattedMessage id='pages.validationIssues.lastCheck' defaultMessage='Last check' />
      <span className='bg-destructive/10 rounded-full px-1.5 text-xs tabular-nums'>
        {validation.report.count}
      </span>
    </Button>
  );
}

function Reason({ item }: { item: Finding }) {
  return (
    <>
      {item.language && (
        <span className='mr-1.5 font-mono text-xs'>{item.language.toUpperCase()}</span>
      )}
      {item.message}
    </>
  );
}

export function ValidationSection({
  validation,
  tab,
  children,
}: ValidationProps & { tab: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const items = validation?.report?.byTab.get(tab) ?? empty;
  const summaries = validation?.report?.summariesByTab.get(tab);
  const request = validation?.target;
  // A second click on the same error must also restore its language or exchange direction.
  const target = useMemo(() => {
    const item = items.find((entry) => entry.detail.fieldPath === request?.fieldPath);
    return item && { ...item };
  }, [items, request]);
  const [other, setOther] = useState<Finding[]>(empty);
  useLayoutEffect(() => {
    const host = root.current!;
    // Wait for the dialog focus trap to close and any nested direction tab to update.
    const frame = requestAnimationFrame(() => {
      const fields = new Map(
        Array.from(host.querySelectorAll<HTMLElement>('[data-validation-field]'), (el) => [
          el.dataset.validationField,
          el,
        ]),
      );
      const missing = items.filter((item) =>
        item.row
          ? item.detail === target?.detail && !fields.has(item.row)
          : !fields.has(item.field),
      );
      setOther(missing.length ? missing : empty);
      if (request?.tabName !== tab) return;
      const element = target && fields.get(target.row ?? target.field);
      const anchor = element ?? host.closest<HTMLElement>('[role=tabpanel]');
      if (!anchor) return;
      const control =
        element?.querySelector<HTMLElement>(
          'textarea:enabled,input:enabled:not([type=hidden]),[data-validation-edit]:enabled,[role=combobox]:enabled',
        ) ?? element?.querySelector<HTMLElement>('button:enabled');
      (control ?? anchor).focus({ preventScroll: true });
      anchor.scrollIntoView?.({ block: element ? 'center' : 'start', inline: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [items, request, tab, target]);

  return (
    <Section.Provider value={{ items, target }}>
      <div ref={root} className='contents'>
        {(other.length > 0 || summaries) && (
          <ul className='border-destructive/40 bg-destructive/5 text-destructive space-y-1 rounded-md border px-3 py-2 text-sm'>
            {summaries?.map((message, index) => (
              <li key={index}>{message}</li>
            ))}
            {other.map((item) => (
              <li key={item.detail.key}>
                <strong className='mr-2'>{item.label}</strong>
                <Reason item={item} />
              </li>
            ))}
          </ul>
        )}
        {children}
      </div>
    </Section.Provider>
  );
}

export function ValidationField({
  name,
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { name: string }) {
  const { items, target } = useContext(Section);
  const errors = items.filter((item) => !item.row && item.field === name);
  const id = useId();
  const invalid = errors.length > 0;
  return (
    <div
      {...props}
      data-validation-field={name}
      tabIndex={invalid ? -1 : undefined}
      role={invalid ? 'group' : undefined}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? id : undefined}
      className={cn(
        'min-w-0 [&>[data-slot=label]]:min-h-7 [&>[data-slot=reference-picker-field]>[data-slot=label]]:min-h-7',
        className,
        invalid &&
          '[&_[data-slot=taxonomy-trigger]]:border-destructive [&_[data-slot=reference-picker-field]>.border]:border-destructive [&_[data-slot=input]]:border-destructive [&_[data-slot=select-trigger]]:border-destructive [&_[role=combobox]]:border-destructive',
      )}
    >
      <FieldFeedback.Provider
        value={invalid ? { errors, target: target?.field === name ? target : undefined, id } : null}
      >
        {children}
      </FieldFeedback.Provider>
      {invalid && (
        <div id={id} className='text-destructive mt-1.5 space-y-1 text-sm'>
          {errors.map((item) => (
            <p key={item.detail.key}>
              <Reason item={item} />
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function useValidationTarget() {
  return useContext(Section).target;
}

export function ValidationRow({
  name,
  index,
  children,
}: {
  name: string;
  index: number;
  children: ReactNode;
}) {
  const { items } = useContext(Section);
  const errors = items.filter(
    (item) => item.row === name || item.row === name.split('[')[0] + '[' + (index + 1) + ']',
  );
  const id = useId();
  return (
    <>
      <TableRow
        data-validation-field={errors[0]?.row ?? name}
        aria-describedby={errors.length ? id : undefined}
        className={errors.length ? 'bg-destructive/5 border-b-0' : undefined}
      >
        {children}
      </TableRow>
      {errors.length > 0 && (
        <TableRow className='bg-destructive/5'>
          <td id={id} colSpan={100} className='text-destructive px-3 pb-2 text-sm'>
            {errors.map((item) => (
              <p key={item.detail.key}>
                <strong className='mr-2'>{item.label}</strong>
                <Reason item={item} />
              </p>
            ))}
          </td>
        </TableRow>
      )}
    </>
  );
}
