import { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toBigNumberOrNaN } from '@/services/general/bignumber';

export interface UnitConvertDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (value: number) => void;
  units: Array<{ name: string; meanValue: number }>;
  value?: number;
  targetUnit: string;
}

export function UnitConvertDialog({
  open,
  onClose,
  onConfirm,
  units,
  value,
  targetUnit,
}: UnitConvertDialogProps) {
  const intl = useIntl();
  const [inputValue, setInputValue] = useState('');
  const [selectedUnit, setSelectedUnit] = useState(targetUnit);

  useEffect(() => {
    if (open) {
      setInputValue(value !== undefined ? String(value) : '');
      setSelectedUnit(targetUnit);
    }
  }, [open, targetUnit, value]);

  const computeResult = (): number | undefined => {
    if (!inputValue.trim() || !selectedUnit) return undefined;
    const match = units.find((unit) => unit.name === selectedUnit);
    if (!match) return undefined;
    const valBN = toBigNumberOrNaN(inputValue);
    const factorBN = toBigNumberOrNaN(match.meanValue);
    if (valBN.isNaN() || factorBN.isNaN()) return undefined;
    return valBN.times(factorBN).toNumber();
  };

  const result = computeResult();

  const handleConfirm = () => {
    if (result !== undefined) {
      onConfirm(result);
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className='max-w-md'>
        <DialogHeader>
          <DialogTitle>
            {intl.formatMessage({
              id: 'pages.process.unitConvert.title',
              defaultMessage: 'Unit Conversion',
            })}
          </DialogTitle>
        </DialogHeader>

        <div className='flex flex-col gap-4'>
          <div className='flex flex-col gap-1.5'>
            <Label htmlFor='unit-convert-value'>
              {intl.formatMessage({
                id: 'pages.process.unitConvert.value',
                defaultMessage: 'Value',
              })}
            </Label>
            <Input
              id='unit-convert-value'
              type='number'
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
            />
          </div>

          <div className='flex flex-col gap-1.5'>
            <Label>
              {intl.formatMessage({
                id: 'pages.process.unitConvert.unit',
                defaultMessage: 'Unit',
              })}
            </Label>
            <Select value={selectedUnit} onValueChange={setSelectedUnit}>
              <SelectTrigger
                aria-label={intl.formatMessage({
                  id: 'pages.process.unitConvert.unit',
                  defaultMessage: 'Unit',
                })}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {units.map((unit) => (
                  <SelectItem key={unit.name} value={unit.name}>
                    {unit.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className='flex flex-col gap-1.5'>
            <Label htmlFor='unit-convert-result'>
              {intl.formatMessage({
                id: 'pages.process.unitConvert.result',
                defaultMessage: 'Result',
              })}
            </Label>
            <div className='flex items-center gap-2'>
              <Input
                id='unit-convert-result'
                data-testid='unit-convert-result'
                value={result === undefined ? '' : String(result)}
                readOnly
              />
              <span className='bg-muted rounded-md border px-3 py-2 text-sm font-medium'>
                {targetUnit}
              </span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant='outline' onClick={onClose}>
            {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
          </Button>
          <Button disabled={result === undefined} onClick={handleConfirm}>
            {intl.formatMessage({ id: 'pages.button.confirm', defaultMessage: 'Confirm' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
