import { toTidasMultiSelectValue } from '@/services/general/tidasRepeatedFields';
import { getILCDLocationAll } from '@/services/locations/api';
import { Form, Select } from 'antd';
import { FC, useEffect, useState } from 'react';
import RequiredMark from '../RequiredMark';

type LocationOption = { label: string; value: string };

const locationOptionsCache = new Map<string, Promise<LocationOption[]>>();

export function clearLocationOptionsCache() {
  locationOptionsCache.clear();
}

function loadLocationOptions(lang: string): Promise<LocationOption[]> {
  const cached = locationOptionsCache.get(lang);
  if (cached) return cached;
  const request = getILCDLocationAll(lang)
    .then((res) => {
      if (!res?.success) {
        locationOptionsCache.delete(lang);
        return [];
      }
      const data: any = res.data?.[0]?.location ?? [];
      return data.map((l: any) => {
        if (l?.['@value'] === 'NULL') {
          return { label: '', value: 'NULL' };
        }
        return {
          label: l?.['@value'] + ' (' + l?.['#text'] + ')',
          value: l?.['@value'],
        };
      });
    })
    .catch(() => {
      locationOptionsCache.delete(lang);
      return [];
    });
  locationOptionsCache.set(lang, request);
  return request;
}

type Props = {
  name: any;
  label: any;
  lang: string;
  onData: () => void;
  rules?: any[];
  showRequiredLable?: boolean;
  multiple?: boolean;
};

const LocationTextItemForm: FC<Props> = ({
  name,
  label,
  lang,
  onData,
  rules,
  showRequiredLable = false,
  multiple = false,
}) => {
  const [locationData, setLocationData] = useState<LocationOption[]>([]);

  const handleLChange = async () => {
    onData();
  };

  useEffect(() => {
    let active = true;

    setLocationData([]);
    void loadLocationOptions(lang).then((options) => {
      if (active) {
        setLocationData(options);
      }
    });

    return () => {
      active = false;
    };
  }, [lang]);

  return (
    <Form.Item
      required={false}
      label={showRequiredLable ? <RequiredMark label={label} showError={false} /> : label}
      name={name}
      getValueProps={(value) => ({
        value: multiple ? toTidasMultiSelectValue(value) : value,
      })}
      rules={rules}
    >
      <Select
        mode={multiple ? 'multiple' : undefined}
        classNames={{
          root: 'tg-location-reference-select',
          popup: {
            root: 'tg-location-reference-popup',
            listItem: 'tg-location-reference-option',
          },
        }}
        showSearch={{
          filterOption: (input: string, option: any) =>
            (option?.label ?? '').toLowerCase().includes(input.toLowerCase()),
        }}
        // defaultValue={null} defaultValue报错
        onChange={handleLChange}
        options={locationData}
      />
    </Form.Item>
  );
};

export default LocationTextItemForm;
