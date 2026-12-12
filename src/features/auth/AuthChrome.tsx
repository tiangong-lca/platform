import { Globe, Moon, Sun } from 'lucide-react';
import { FormattedMessage, useIntl } from 'react-intl';

import { brandProfile } from '@/../config/brandProfile';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/cn';
import { getLocaleDefinition, LOCALE_REGISTRY } from '@/services/general/localeRegistry';

export function AuthTopActions({ className }: { className?: string }) {
  const intl = useIntl();
  const { locale, setLocale } = useAppLocale();
  const { isDarkMode, toggleDarkMode } = useTheme();
  const localeLabel = getLocaleDefinition(locale).nativeLabel;

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Button
        variant='ghost'
        size='icon-sm'
        data-testid='login-dark-mode'
        onClick={toggleDarkMode}
        aria-label={intl.formatMessage({
          id: 'pages.theme.toggleDarkMode',
          defaultMessage: 'Toggle dark mode',
        })}
      >
        {isDarkMode ? <Sun className='size-4' /> : <Moon className='size-4' />}
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant='ghost'
            size='sm'
            data-testid='login-language-frame'
            aria-label={intl.formatMessage({ id: 'navBar.lang', defaultMessage: 'Languages' })}
            className='tg-global-language-selector tg-global-language-action gap-1.5 px-2'
          >
            <Globe className='size-4' />
            <span className='text-xs'>{localeLabel}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          {LOCALE_REGISTRY.map((entry) => (
            <DropdownMenuItem
              key={entry.canonicalLocale}
              onSelect={() => setLocale(entry.canonicalLocale)}
              className={cn(entry.canonicalLocale === locale && 'bg-accent font-medium')}
            >
              {entry.nativeLabel}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function AuthFooter() {
  return (
    <footer className='text-muted-foreground mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs'>
      <span>{brandProfile.displayName}</span>
      <a
        href={brandProfile.links.terms}
        target='_blank'
        rel='noreferrer'
        className='hover:text-foreground underline-offset-4 hover:underline'
      >
        <FormattedMessage id='layout.user.link.terms' defaultMessage='Terms' />
      </a>
      <a
        href={brandProfile.links.privacy}
        target='_blank'
        rel='noreferrer'
        className='hover:text-foreground underline-offset-4 hover:underline'
      >
        <FormattedMessage id='layout.user.link.privacy' defaultMessage='Privacy' />
      </a>
    </footer>
  );
}
