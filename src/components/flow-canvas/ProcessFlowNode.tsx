import { Handle, Position, type NodeProps } from '@xyflow/react';
import { AlertCircle, Star } from 'lucide-react';

import type { FlowProcessNode } from '@/components/flow-canvas/xflowCodec';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { getLangText } from '@/services/general/util';
import type { LifeCycleModelPortItem } from '@/services/lifeCycleModels/data';
import { genLifeCycleModelNodeName } from '@/services/lifeCycleModels/util';

function resolvePortDisplayText(port: LifeCycleModelPortItem, lang: string): string {
  const langText = port.data?.textLang ? getLangText(port.data.textLang, lang) : '';
  if (langText && langText !== '-') return langText;
  return port.attrs?.text?.title ?? port.attrs?.text?.text ?? port.id;
}

export function ProcessFlowNode({ data, selected }: NodeProps<FlowProcessNode>) {
  const lang = data.lang ?? CANONICAL_CONTENT_LANGUAGE;
  const title = genLifeCycleModelNodeName(data.modelData, lang);
  const isReference = data.modelData.quantitativeReference === '1';
  const inputPorts = data.ports.filter((port) => port.group === 'groupInput');
  const outputPorts = data.ports.filter((port) => port.group === 'groupOutput');

  const hasPorts = inputPorts.length > 0 || outputPorts.length > 0;

  return (
    <div
      data-slot='process-flow-node'
      data-reference={isReference ? 'true' : undefined}
      className={cn(
        'bg-card text-card-foreground border-border w-full min-w-64 rounded-lg border shadow-sm transition-shadow',
        selected && 'border-primary ring-ring/40 ring-2',
        isReference && !selected && 'border-primary/70',
        data.hasProblem && 'border-destructive',
      )}
    >
      <div
        className={cn(
          'border-border flex items-start justify-between gap-2 px-3 py-2',
          hasPorts
            ? 'rounded-t-[calc(var(--radius-lg)-1px)] border-b'
            : 'rounded-[calc(var(--radius-lg)-1px)]',
          isReference ? 'bg-primary-subtle' : 'bg-muted/40',
        )}
      >
        <div className='min-w-0 flex-1'>
          <div className='flex items-start gap-1.5'>
            {isReference && <Star className='text-primary fill-primary mt-0.5 size-3.5 shrink-0' />}
            {data.hasProblem && (
              <AlertCircle className='text-destructive mt-0.5 size-3.5 shrink-0' />
            )}
            <span
              data-responsive-label-kind='node-title'
              aria-label={title}
              className='line-clamp-2 text-xs leading-snug font-semibold'
              title={title}
            >
              {title}
            </span>
          </div>
          <div className='text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[0.6875rem]'>
            {data.modelData.version && <span>v{data.modelData.version}</span>}
            {data.modelData.targetAmount !== undefined && (
              <Badge variant='outline' className='px-1 py-0 text-[0.6875rem]'>
                {String(data.modelData.targetAmount)}
              </Badge>
            )}
          </div>
        </div>
      </div>

      {hasPorts && (
        <div className='flex flex-col divide-y py-1'>
          {inputPorts.map((port) => {
            const label = resolvePortDisplayText(port, lang);
            return (
              <div
                key={port.id}
                className='relative flex items-center justify-start px-3 py-1 text-xs'
              >
                <Handle
                  id={port.id}
                  type='target'
                  position={Position.Left}
                  className='!bg-primary !border-background !size-2.5 !border-2'
                />
                <span
                  className={cn(
                    'truncate pl-1',
                    port.data?.quantitativeReference && 'text-primary font-semibold',
                  )}
                  data-responsive-label-kind='port-label'
                  aria-label={label}
                  title={label}
                >
                  {label}
                </span>
              </div>
            );
          })}

          {outputPorts.map((port) => {
            const label = resolvePortDisplayText(port, lang);
            return (
              <div
                key={port.id}
                className='relative flex items-center justify-end px-3 py-1 text-xs'
              >
                <span
                  className={cn(
                    'truncate pr-1 text-right',
                    port.data?.quantitativeReference && 'text-primary font-semibold',
                  )}
                  data-responsive-label-kind='port-label'
                  aria-label={label}
                  title={label}
                >
                  {label}
                </span>
                <Handle
                  id={port.id}
                  type='source'
                  position={Position.Right}
                  className='!bg-primary !border-background !size-2.5 !border-2'
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
