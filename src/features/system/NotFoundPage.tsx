import { FileQuestion } from 'lucide-react';
import { FormattedMessage } from 'react-intl';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

export function NotFoundPage() {
  return (
    <div className='flex min-h-[60vh] items-center justify-center px-4 py-12'>
      <Card className='w-full max-w-md'>
        <CardHeader>
          <div className='flex items-center gap-2'>
            <FileQuestion className='text-muted-foreground size-5' />
            <CardTitle>404</CardTitle>
          </div>
          <CardDescription>
            <FormattedMessage
              id='pages.404.subTitle'
              defaultMessage='Sorry, the page you visited does not exist.'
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
