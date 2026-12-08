import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface DatasetImportDialogProps {
  onImport: (items: unknown[]) => void;
  disabled?: boolean;
}

export function DatasetImportDialog({ onImport, disabled = false }: DatasetImportDialogProps) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const resetAndClose = () => {
    setSelectedFile(null);
    if (inputRef.current) inputRef.current.value = '';
    setOpen(false);
  };

  const handleFileChange = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const isJson = file.type === 'application/json' || file.name.toLowerCase().endsWith('.json');
    if (!isJson) {
      toast.error(
        intl.formatMessage({
          id: 'component.importData.fileTypeError',
          defaultMessage: 'Only JSON files are supported',
        }),
      );
      return;
    }
    setSelectedFile(file);
  };

  const handleConfirm = async () => {
    if (!selectedFile) {
      toast.warning(
        intl.formatMessage({
          id: 'component.importData.noFile',
          defaultMessage: 'Please select a file to import',
        }),
      );
      return;
    }

    try {
      const content = await selectedFile.text();
      const parsed = JSON.parse(content);
      const normalized = Array.isArray(parsed) ? parsed : [parsed];
      onImport(normalized);
      toast.success(
        intl.formatMessage({
          id: 'component.importData.success',
          defaultMessage: 'Import successful',
        }),
      );
      resetAndClose();
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'component.importData.parseError',
          defaultMessage: 'Failed to parse JSON file, please ensure the file format is correct',
        }),
      );
    }
  };

  return (
    <>
      <Button variant='outline' size='sm' disabled={disabled} onClick={() => setOpen(true)}>
        <Upload className='size-4' />
        <FormattedMessage id='component.importData.import' defaultMessage='Import' />
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) resetAndClose();
        }}
      >
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>
              <FormattedMessage id='component.importData.title' defaultMessage='Import JSON Data' />
            </DialogTitle>
            <DialogDescription>
              <FormattedMessage
                id='component.importData.uploadHint'
                defaultMessage='Upload one JSON file at a time.'
              />
            </DialogDescription>
          </DialogHeader>

          <div className='border-border bg-muted/30 flex flex-col items-center gap-3 rounded-lg border border-dashed p-6 text-center'>
            <Upload className='text-muted-foreground size-7' />
            <p className='text-sm font-medium'>
              {selectedFile ? (
                selectedFile.name
              ) : (
                <FormattedMessage
                  id='component.importData.uploadText'
                  defaultMessage='Click or drag file to this area to upload'
                />
              )}
            </p>
            <input
              ref={inputRef}
              type='file'
              accept='.json,application/json'
              data-testid='dataset-import-file-input'
              className='hidden'
              onChange={(event) => handleFileChange(event.target.files)}
            />
            <Button variant='outline' size='sm' onClick={() => inputRef.current?.click()}>
              <FormattedMessage id='pages.button.select' defaultMessage='Select' />
            </Button>
          </div>

          <DialogFooter>
            <Button variant='outline' onClick={resetAndClose}>
              <FormattedMessage id='component.importData.cancel' defaultMessage='Cancel' />
            </Button>
            <Button onClick={() => void handleConfirm()}>
              <FormattedMessage id='component.importData.import' defaultMessage='Import' />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
