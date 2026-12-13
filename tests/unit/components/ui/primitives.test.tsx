import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

const toastMock = vi.hoisted(() => ({
  info: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));

vi.mock('sonner', () => ({
  Toaster: ({ theme }: { theme: string }) => (
    <div data-testid='sonner-toaster' data-theme={theme} />
  ),
  toast: toastMock,
}));

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { AppToaster } from '@/components/ui/sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { notifyAppFeedback } from '@/services/general/feedbackBus';

describe('shadcn/Radix UI primitives', () => {
  it('renders Button, Input, Label, Card, Badge, Alert, Separator, and Checkbox', async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();

    render(
      <Card>
        <CardHeader>
          <CardTitle>Title</CardTitle>
          <CardDescription>Description</CardDescription>
        </CardHeader>
        <CardContent>
          <Label htmlFor='email-input'>Email</Label>
          <Input id='email-input' placeholder='name@example.com' />
          <Badge variant='success'>Active</Badge>
          <Alert variant='destructive'>
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>Something failed</AlertDescription>
          </Alert>
          <Separator orientation='vertical' />
          <Checkbox aria-label='Accept' onCheckedChange={onCheckedChange} />
          <Button variant='outline' size='sm'>
            Plain button
          </Button>
          <Button asChild>
            <a href='#/welcome'>Link button</a>
          </Button>
        </CardContent>
        <CardFooter>Footer</CardFooter>
      </Card>,
    );

    expect(screen.getByRole('button', { name: 'Plain button' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('link', { name: 'Link button' })).toHaveAttribute('href', '#/welcome');
    expect(screen.getByRole('alert')).toHaveTextContent('Something failed');

    await user.click(screen.getByRole('checkbox', { name: 'Accept' }));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('renders Tabs, DropdownMenu, and Sheet (left and right sides)', async () => {
    const user = userEvent.setup();

    render(
      <div>
        <Tabs defaultValue='a'>
          <TabsList>
            <TabsTrigger value='a'>Tab A</TabsTrigger>
            <TabsTrigger value='b'>Tab B</TabsTrigger>
          </TabsList>
          <TabsContent value='a'>Content A</TabsContent>
          <TabsContent value='b'>Content B</TabsContent>
        </Tabs>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button>Open menu</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Profile</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Sheet>
          <SheetTrigger asChild>
            <Button>Open left sheet</Button>
          </SheetTrigger>
          <SheetContent side='left'>
            <SheetHeader>
              <SheetTitle>Nav</SheetTitle>
              <SheetDescription>Menu</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      </div>,
    );

    expect(screen.getByText('Content A')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Tab B' }));
    expect(screen.getByText('Content B')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open left sheet' }));
    expect(screen.getByText('Nav')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(screen.getByText('Profile')).toBeInTheDocument();

    const rightSheet = render(
      <Sheet defaultOpen>
        <SheetContent side='right'>
          <SheetHeader>
            <SheetTitle>Inspector</SheetTitle>
          </SheetHeader>
        </SheetContent>
      </Sheet>,
    );
    expect(screen.getByText('Inspector')).toBeInTheDocument();
    rightSheet.unmount();
  });

  it('wires AppToaster to feedbackBus and unregisters on unmount', () => {
    const { unmount } = render(<AppToaster theme='dark' />);
    expect(screen.getByTestId('sonner-toaster')).toHaveAttribute('data-theme', 'dark');

    notifyAppFeedback('warning', 'Heads up');
    expect(toastMock.warning).toHaveBeenCalledWith('Heads up');

    unmount();
    notifyAppFeedback('error', 'After unmount');
    expect(toastMock.error).not.toHaveBeenCalled();
  });
});
