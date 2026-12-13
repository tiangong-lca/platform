import { ShieldAlert } from 'lucide-react';
import { FormattedMessage } from 'react-intl';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

export function AccessDeniedPage() {
  return (
    <div
      data-testid='access-denied'
      className='flex min-h-[60vh] items-center justify-center px-4 py-12'
    >
      <Card className='w-full max-w-md'>
        <CardHeader>
          <div className='flex items-center gap-2'>
            <ShieldAlert className='text-destructive size-5' />
            <CardTitle>
              <FormattedMessage id='pages.accessDenied.title' defaultMessage='403' />
            </CardTitle>
          </div>
          <CardDescription>
            <FormattedMessage
              id='pages.accessDenied.message'
              defaultMessage='You do not have permission to access this page.'
            />
          </CardDescription>
        </CardHeader>
        <CardFooter className='justify-end'>
          <Button asChild>
            <Link to='/welcome'>
              <FormattedMessage id='pages.404.buttonText' defaultMessage='Back Home' />
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
