import { RefreshCw, Wrench } from 'lucide-react';
import { FormattedMessage } from 'react-intl';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { SystemStatus } from '@/services/general/systemStatus';
import { reloadBrowserPage } from '@/utils/browserNavigation';

export function SystemMaintenancePage({ status }: { status: SystemStatus }) {
  return (
    <div className='bg-muted/30 flex min-h-screen items-center justify-center px-4 py-12'>
      <Card className='w-full max-w-lg'>
        <CardHeader>
          <div className='flex items-center gap-2'>
            <Wrench className='text-warning size-5' />
            <CardTitle>
              <FormattedMessage
                id='component.systemMaintenance.title'
                defaultMessage='System upgrade in progress'
              />
            </CardTitle>
          </div>
          <CardDescription>
            <FormattedMessage
              id='component.systemMaintenance.description'
              defaultMessage='We are releasing a new version and performing required maintenance. Please refresh this page later.'
            />
          </CardDescription>
        </CardHeader>
        <CardContent className='text-muted-foreground space-y-2 text-sm'>
          {status.targetVersion && (
            <p>
              <FormattedMessage
                id='component.systemMaintenance.targetVersion'
                defaultMessage='Target version'
              />
              : <span className='text-foreground font-mono'>{status.targetVersion}</span>
            </p>
          )}
          {status.estimatedEndAt && (
            <p>
              <FormattedMessage
                id='component.systemMaintenance.estimatedEnd'
                defaultMessage='Estimated completion'
              />
              : <span className='text-foreground font-mono'>{status.estimatedEndAt}</span>
            </p>
          )}
        </CardContent>
        <CardFooter className='justify-end'>
          <Button onClick={() => reloadBrowserPage(window.location)}>
            <RefreshCw className='size-4' />
            <FormattedMessage
              id='component.systemMaintenance.refresh'
              defaultMessage='Refresh page'
            />
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
