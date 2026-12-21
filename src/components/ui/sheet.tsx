import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { useContext, type ComponentProps } from 'react';
import { IntlContext } from 'react-intl';

import { cn } from '@/lib/cn';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export function SheetContent({
  className,
  side = 'right',
  children,
  closeLabel,
  showCloseButton = true,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & {
  side?: 'left' | 'right';
  closeLabel?: string;
  showCloseButton?: boolean;
}) {
  const intl = useContext(IntlContext);
  const resolvedCloseLabel =
    closeLabel ??
    (intl ? intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' }) : 'Close');

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-slot='sheet-overlay'
        className='data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] duration-200'
      />
      <DialogPrimitive.Content
        data-slot='sheet-content'
        className={cn(
          'bg-background text-foreground border-border focus-visible:ring-ring/50 data-[state=open]:animate-in data-[state=closed]:animate-out fixed inset-y-0 z-50 flex w-80 max-w-[92vw] flex-col gap-4 overscroll-contain p-5 shadow-xl duration-200 outline-none focus-visible:ring-2',
          side === 'left'
            ? 'data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left left-0 border-r'
            : 'data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right right-0 border-l',
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            aria-label={resolvedCloseLabel}
            className='text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-md outline-none focus-visible:ring-3'
          >
            <X className='size-4' />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function SheetHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot='sheet-header'
      className={cn('flex flex-col gap-1 pr-9', className)}
      {...props}
    />
  );
}

export function SheetTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot='sheet-title'
      className={cn('font-heading text-lg font-semibold', className)}
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot='sheet-description'
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  );
}
