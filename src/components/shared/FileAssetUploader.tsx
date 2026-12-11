import { ExternalLink, FileText, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { v4 } from 'uuid';

import { filePreviewLabel } from '@/components/FileViewer/preview';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import {
  getOriginalFileUrl,
  getThumbFileUrls,
  isImage,
  removeFile,
  uploadFile,
  type StorageFileThumbnail,
} from '@/services/supabase/storage';

export interface DigitalFileRef {
  '@uri': string;
}

export interface FileAssetUploaderProps {
  value?: DigitalFileRef[];
  onChange?: (next: DigitalFileRef[]) => void;
  readOnly?: boolean;
  accept?: string;
  className?: string;
}

export function FileAssetUploader({
  value = [],
  onChange,
  readOnly = false,
  accept,
  className,
}: FileAssetUploaderProps) {
  const intl = useIntl();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<StorageFileThumbnail[]>([]);
  const [uploading, setUploading] = useState(false);

  const valueKey = value.map((entry) => entry['@uri']).join('|');

  useEffect(() => {
    let active = true;
    if (value.length === 0) {
      setItems([]);
      return () => {
        active = false;
      };
    }
    void getThumbFileUrls(value).then((resolved) => {
      if (active) setItems(resolved);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueKey]);

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList?.length || !onChange) return;
    setUploading(true);
    try {
      const added: DigitalFileRef[] = [];
      for (const file of Array.from(fileList)) {
        const dotIndex = file.name.lastIndexOf('.');
        const ext = dotIndex > 0 ? file.name.slice(dotIndex) : '';
        const storageName = `${v4()}${ext}`;
        const result = await uploadFile(storageName, file);
        if (!result.error) {
          added.push({ '@uri': `../external_docs/${storageName}` });
        }
      }
      if (added.length > 0) {
        onChange([...value, ...added]);
      }
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleOpenFile = async (item: StorageFileThumbnail) => {
    const resolved = await getOriginalFileUrl(item.uid, item.name);
    if (resolved.url) {
      window.open(resolved.url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleRemove = async (uri: string) => {
    await removeFile([uri]);
    onChange?.(value.filter((entry) => entry['@uri'] !== uri));
  };

  return (
    <div data-slot='file-asset-uploader' className={cn('flex flex-col gap-3', className)}>
      {!readOnly && (
        <div>
          <input
            ref={inputRef}
            type='file'
            multiple
            accept={accept}
            className='hidden'
            data-testid='file-asset-input'
            onChange={(event) => void handleUploadFiles(event.target.files)}
          />
          <Button
            variant='outline'
            size='sm'
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className='size-4' />
            <FormattedMessage id='pages.button.upload' defaultMessage='Upload' />
          </Button>
        </div>
      )}

      {items.length > 0 ? (
        <ul className='grid gap-2 sm:grid-cols-2'>
          {items.map((item) => {
            const stateLabel = filePreviewLabel(item.previewState, intl.formatMessage);
            return (
              <li
                key={item.uid}
                className='border-border bg-card flex items-center justify-between gap-3 rounded-lg border p-2.5'
              >
                <div className='flex min-w-0 items-center gap-2.5'>
                  {isImage(item) && item.thumbUrl ? (
                    <img
                      src={item.thumbUrl}
                      alt={item.name}
                      className='border-border size-10 shrink-0 rounded-md border object-cover'
                    />
                  ) : (
                    <div className='bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-md'>
                      <FileText className='size-4' />
                    </div>
                  )}
                  <div className='min-w-0'>
                    <p className='truncate text-sm font-medium'>{item.name}</p>
                    {stateLabel && (
                      <Badge variant='outline' className='mt-0.5 text-[0.6875rem]'>
                        {stateLabel}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className='flex shrink-0 items-center gap-1'>
                  <Button
                    variant='ghost'
                    size='icon-sm'
                    onClick={() => void handleOpenFile(item)}
                    aria-label={intl.formatMessage({
                      id: 'pages.file.preview.open',
                      defaultMessage: 'Open file',
                    })}
                  >
                    <ExternalLink className='size-4' />
                  </Button>
                  {!readOnly && (
                    <Button
                      variant='ghost'
                      size='icon-sm'
                      onClick={() => void handleRemove(item.uid)}
                      aria-label={intl.formatMessage({
                        id: 'pages.button.delete',
                        defaultMessage: 'Delete',
                      })}
                    >
                      <Trash2 className='text-muted-foreground size-4' />
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className='text-muted-foreground text-xs'>
          <FormattedMessage id='pages.table.empty' defaultMessage='No records found' />
        </p>
      )}
    </div>
  );
}
