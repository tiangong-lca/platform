import { useRef, useState, type ReactNode } from 'react';

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  useHasTooltipProvider,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';

export function isTextElementTruncated(element: HTMLElement | null): boolean {
  if (!element) return false;
  return (
    element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1
  );
}

export function formatMetadataValue(value?: string | number | null): string {
  if (value === undefined || value === null) return '—';
  const normalized = String(value).trim();
  if (!normalized || normalized === '-' || normalized === '—' || normalized === 'undefined') {
    return '—';
  }
  return normalized;
}

export interface TruncatedCellProps {
  text?: string | null;
  description?: string | null;
  fallback?: string;
  lines?: 1 | 2;
  className?: string;
  as?: 'div' | 'span';
  children?: ReactNode;
}

export function TruncatedCell({
  text,
  description,
  fallback = '-',
  lines = 1,
  className,
  as = 'div',
  children,
}: TruncatedCellProps) {
  const rawText = typeof text === 'string' && text.trim() ? text : '';
  const rendered = children !== undefined ? children : rawText || fallback;
  const trimmedDescription = description?.trim() || '';
  const textRef = useRef<HTMLDivElement & HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [measuredText, setMeasuredText] = useState('');
  const hasProvider = useHasTooltipProvider();

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setOpen(false);
      return;
    }
    const element = textRef.current;
    if (!rawText) {
      setMeasuredText(element?.textContent?.trim() || fallback);
    }
    setOpen(Boolean(trimmedDescription) || isTextElementTruncated(element));
  };

  const tooltipHeading = rawText || measuredText || fallback;
  const Tag = as;
  const content = (
    <Tooltip open={open} onOpenChange={handleOpenChange}>
      <TooltipTrigger asChild>
        <Tag
          ref={textRef}
          data-slot='truncated-cell'
          data-full-text={rawText || (children === undefined ? fallback : undefined)}
          className={cn(
            'w-full min-w-0',
            lines === 1 ? 'block truncate' : 'line-clamp-2 break-words',
            className,
          )}
        >
          {rendered}
        </Tag>
      </TooltipTrigger>
      <TooltipContent
        side='top'
        align='start'
        className='max-w-md leading-relaxed break-words whitespace-normal'
      >
        <div>{tooltipHeading}</div>
        {trimmedDescription && (
          <div className='border-background/20 mt-1 border-t pt-1 opacity-85'>
            {trimmedDescription}
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  );

  return hasProvider ? content : <TooltipProvider>{content}</TooltipProvider>;
}
