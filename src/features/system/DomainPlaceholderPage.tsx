import { Layers } from 'lucide-react';
import { useLocation } from 'react-router';

import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function DomainPlaceholderPage({ title, phase }: { title: string; phase: string }) {
  const location = useLocation();
  return (
    <div className='mx-auto max-w-4xl'>
      <Card>
        <CardHeader>
          <div className='flex items-center justify-between gap-2'>
            <div className='flex items-center gap-2'>
              <Layers className='text-primary size-5' />
              <CardTitle>{title}</CardTitle>
            </div>
            <Badge variant='outline'>{phase}</Badge>
          </div>
          <CardDescription>
            Route <code className='font-mono text-xs'>{location.pathname}</code> is wired into the
            new SPA shell and scheduled for migration in {phase}.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
