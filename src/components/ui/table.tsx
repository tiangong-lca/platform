import { useEffect, useRef, useState, type ComponentProps } from 'react';

import { cn } from '@/lib/cn';

export function Table({ className, ...props }: ComponentProps<'table'>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const container = containerRef.current!;
    const table = tableRef.current!;
    const update = () => {
      setCanScrollRight(container.scrollWidth - container.clientWidth - container.scrollLeft > 1);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(table);
    container.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      container.removeEventListener('scroll', update);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-slot='table-container'
      data-scroll-right={canScrollRight ? 'true' : undefined}
      className='group/table-scroll relative min-h-0 w-full overflow-auto'
    >
      <table
        ref={tableRef}
        data-slot='table'
        className={cn('w-full caption-bottom text-sm', className)}
        {...props}
      />
    </div>
  );
}

export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return (
    <thead
      data-slot='table-header'
      className={cn('bg-muted/50 [&_tr]:border-b', className)}
      {...props}
    />
  );
}

export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return (
    <tbody
      data-slot='table-body'
      className={cn('[&_tr:last-child]:border-0', className)}
      {...props}
    />
  );
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr
      data-slot='table-row'
      className={cn(
        'group border-border hover:bg-muted/40 data-[state=selected]:bg-primary-subtle border-b transition-colors',
        className,
      )}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      data-slot='table-head'
      className={cn(
        'text-foreground/75 h-10 px-2.5 text-left align-middle text-[0.8125rem] font-medium whitespace-nowrap xl:px-3',
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return (
    <td
      data-slot='table-cell'
      className={cn('px-2.5 py-2.5 align-middle xl:px-3', className)}
      {...props}
    />
  );
}
