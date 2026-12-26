import type * as React from 'react';

import { cn } from '@/lib/cn';

export function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot='skeleton'
      className={cn('skeleton-surface rounded-md', className)}
      {...props}
      aria-hidden={props['aria-hidden'] ?? true}
    />
  );
}
