import { useEffect } from 'react';
import { Toaster as SonnerToaster, toast } from 'sonner';

import { registerAppFeedbackHandler } from '@/services/general/feedbackBus';

export function AppToaster({ theme }: { theme: 'light' | 'dark' }) {
  useEffect(() => {
    registerAppFeedbackHandler((level, content) => {
      toast[level](content);
    });
    return () => {
      registerAppFeedbackHandler(null);
    };
  }, []);

  return (
    <SonnerToaster
      position='top-center'
      theme={theme}
      richColors
      closeButton
      toastOptions={{
        className: 'font-sans',
      }}
    />
  );
}
