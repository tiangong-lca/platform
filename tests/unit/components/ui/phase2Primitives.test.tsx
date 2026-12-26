import { readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Progress } from '@/components/ui/progress';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  ActionTooltip,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

describe('Phase 2 shadcn/Radix UI primitives', () => {
  it('renders Textarea, Switch, Progress, Skeleton, ScrollArea, Table, and Tooltip', async () => {
    const user = userEvent.setup();
    const onSwitch = vi.fn();

    render(
      <TooltipProvider>
        <Textarea placeholder='Notes' />
        <Switch aria-label='Enable feature' onCheckedChange={onSwitch} />
        <Progress value={42} />
        <Progress value={null} />
        <Skeleton data-testid='visible' aria-hidden={false} />
        <Skeleton data-testid='sk' className='h-4 w-12' />
        <ScrollArea className='h-12 w-24'>
          <div>Scrollable content</div>
          <ScrollBar orientation='horizontal' />
        </ScrollArea>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Col</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Cell</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <Tooltip open>
          <TooltipTrigger asChild>
            <Button>Hover me</Button>
          </TooltipTrigger>
          <TooltipContent>Tooltip copy</TooltipContent>
        </Tooltip>
        <ActionTooltip label='Shared tooltip'>
          <Button>Shared trigger</Button>
        </ActionTooltip>
      </TooltipProvider>,
    );

    expect(screen.getByPlaceholderText('Notes')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Enable feature' }));
    expect(onSwitch).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('sk')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('sk')).toHaveClass('skeleton-surface', 'h-4', 'w-12');
    expect(screen.getByTestId('sk')).not.toHaveClass('animate-pulse');
    expect(screen.getByTestId('visible')).toHaveAttribute('aria-hidden', 'false');
    expect(screen.getByText('Cell')).toBeInTheDocument();
    expect(screen.getAllByText('Tooltip copy').length).toBeGreaterThan(0);
  });

  it('renders Dialog (with and without close button), Popover, and Select', async () => {
    const user = userEvent.setup();
    const onSelectChange = vi.fn();

    render(
      <div>
        <Popover>
          <PopoverTrigger asChild>
            <Button>Open popover</Button>
          </PopoverTrigger>
          <PopoverContent>Popover body</PopoverContent>
        </Popover>

        <Select defaultValue='a' onValueChange={onSelectChange}>
          <SelectTrigger aria-label='Pick option'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Group</SelectLabel>
              <SelectItem value='a'>Alpha</SelectItem>
              <SelectSeparator />
              <SelectItem value='b'>Beta</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <Dialog>
          <DialogTrigger asChild>
            <Button>Open dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Modal title</DialogTitle>
              <DialogDescription>Modal desc</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button>Done</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>,
    );

    await user.click(screen.getByRole('button', { name: 'Open popover' }));
    expect(screen.getByText('Popover body')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open dialog' }));
    expect(screen.getByText('Modal title')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    const noClose = render(
      <Dialog defaultOpen>
        <DialogContent showCloseButton={false}>
          <DialogTitle>Locked modal</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByText('Locked modal')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    noClose.unmount();

    const openSelect = render(
      <Select defaultOpen defaultValue='a' onValueChange={onSelectChange}>
        <SelectTrigger aria-label='Open select'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Letters</SelectLabel>
            <SelectItem value='a'>Alpha</SelectItem>
            <SelectSeparator />
            <SelectItem value='b'>Beta</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>,
    );
    expect(screen.getByText('Letters')).toBeInTheDocument();
    openSelect.unmount();
  });

  it('toggles data-scroll-right on horizontal table overflow and scroll', () => {
    const { container } = render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Row 1</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const wrapper = container.querySelector('[data-slot="table-container"]') as HTMLDivElement;
    expect(wrapper.getAttribute('data-scroll-right')).toBeNull();

    Object.defineProperty(wrapper, 'scrollWidth', { configurable: true, value: 1200 });
    Object.defineProperty(wrapper, 'clientWidth', { configurable: true, value: 900 });
    Object.defineProperty(wrapper, 'scrollLeft', { configurable: true, writable: true, value: 0 });
    fireEvent.scroll(wrapper);
    expect(wrapper.getAttribute('data-scroll-right')).toBe('true');

    wrapper.scrollLeft = 300;
    fireEvent.scroll(wrapper);
    expect(wrapper.getAttribute('data-scroll-right')).toBeNull();
  });
});

it('keeps the flat skeleton and visible content as the default without motion permission', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const style = document.createElement('style');
  style.textContent = css.slice(
    css.indexOf('.skeleton-surface {'),
    css.indexOf('@supports (grid-template-rows: subgrid)'),
  );
  document.head.append(style);
  try {
    const rules = Array.from(style.sheet!.cssRules);
    const media = (feature: string) =>
      rules.find(
        (rule) => rule instanceof CSSMediaRule && rule.conditionText === feature,
      ) as CSSMediaRule;
    const motion = media('(prefers-reduced-motion: no-preference)');
    expect(motion.cssText).toContain('skeleton-sweep');
    expect(motion.cssText).toContain('background-attachment: fixed');
    expect(motion.cssText).toContain('surface-reveal');
    expect(motion.cssText).toContain('opacity: 0');
    expect(motion.cssText).toContain('opacity: 1');
    expect(motion.cssText).not.toContain('transform:');
    const base = rules
      .filter((rule) => rule !== motion)
      .map((rule) => rule.cssText)
      .join('');
    expect(base).toContain('background-color: var(--skeleton-tone)');
    expect(base).not.toContain('surface-reveal');
    expect(base).not.toContain('skeleton-sweep');
    const forced = media('(forced-colors: active)');
    expect(forced.cssText).toContain('--skeleton-tone: GrayText');
    expect(forced.cssText).toContain('--skeleton-highlight: GrayText');
    expect(forced.cssText).toContain('forced-color-adjust: none');
  } finally {
    style.remove();
  }
});
