import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  getAllRefObj,
  getRefTableName,
  validationReferenceKey,
  type refDataType,
} from '@/pages/Utils/review';
import { getAdmittedSessionIdentity } from '@/services/auth/taskCenters';
import { getRefData, publishDatasetApi } from '@/services/general/api';
import { getReviewUserRoleApi, getUserTeamId } from '@/services/roles/api';

type Target = { id: string; version: string; ownerId: string };
type Props = Target & {
  disabled: boolean;
  save: (
    afterSave: (acknowledgement: unknown, isCurrent: () => boolean) => Promise<boolean>,
  ) => Promise<void>;
};

async function isAuthorized(ownerId: string) {
  const role = await getReviewUserRoleApi();
  return (
    role?.role === 'review-admin' &&
    role.user_id === ownerId &&
    getAdmittedSessionIdentity().ownerId === ownerId
  );
}

export function ContactSyncAction({ id, version, ownerId, disabled, save }: Props) {
  const intl = useIntl();
  const [eligible, setEligible] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    void isAuthorized(ownerId).then((ok) => {
      if (active) setEligible(ok);
    });
    return () => {
      active = false;
    };
  }, [ownerId]);

  if (!eligible) return null;
  const publish = async (acknowledgement: unknown, isCurrent: () => boolean) => {
    const { data } = acknowledgement as {
      data?: Array<{
        id: string;
        version: string;
        user_id: string;
        state_code: number;
        rule_verification: boolean;
        json?: { contactDataSet?: unknown };
      }>;
    };
    const saved = data && data[0];
    if (
      !saved ||
      data.length !== 1 ||
      saved.id !== id ||
      saved.version !== version ||
      saved.user_id !== ownerId ||
      saved.state_code !== 0 ||
      !saved.json?.contactDataSet
    ) {
      throw new Error('Missing exact Contact save acknowledgement');
    }
    if (saved.rule_verification !== true) {
      toast.error(
        intl.formatMessage({
          id: 'pages.contact.syncToOpenData.ruleVerificationRequired',
          defaultMessage:
            'Current contact data is incomplete. Please fill all required fields before syncing.',
        }),
      );
      return false;
    }
    try {
      const refs = new Map<string, refDataType>();
      for (const ref of getAllRefObj(saved.json.contactDataSet))
        refs.set(validationReferenceKey(ref), ref);
      const teamId = await getUserTeamId();
      for (const ref of refs.values()) {
        if (!isCurrent()) return false;
        const target = { id: ref['@refObjectId'], version: ref['@version'] };
        if (ref['@type'] === 'contact data set') {
          if (target.id !== id || target.version !== version) {
            toast.error(
              intl.formatMessage(
                {
                  id: 'pages.contact.syncToOpenData.invalidContactReference',
                  defaultMessage:
                    'Contact reference {id}({version}) must match the current contact ID and version.',
                },
                target,
              ),
            );
            return false;
          }
          continue;
        }
        const reference = await getRefData(
          target.id,
          target.version,
          getRefTableName(ref['@type']),
          teamId,
          { fallbackToLatest: false, throwOnError: true },
        );
        if (!isCurrent()) return false;
        if (
          !reference.success ||
          reference.data?.id !== target.id ||
          reference.data.version !== target.version ||
          reference.data.stateCode !== 100
        ) {
          toast.error(
            intl.formatMessage(
              {
                id: 'pages.contact.syncToOpenData.invalidReferenceState',
                defaultMessage: 'Referenced data {id}({version}) must be open data.',
              },
              target,
            ),
          );
          return false;
        }
      }
      if (!(await isAuthorized(ownerId))) throw new Error('Review role unavailable');
      if (!isCurrent()) return false;
      const result = await publishDatasetApi('contacts', id, version);
      if (!isCurrent()) return false;
      const published = result.data?.[0];
      if (
        result.error ||
        !published ||
        published.id !== id ||
        published.version !== version ||
        published.state_code !== 100
      )
        throw new Error('Publication unconfirmed');
      toast.success(
        intl.formatMessage({
          id: 'pages.contact.syncToOpenData.success',
          defaultMessage: 'Synchronized to open data successfully!',
        }),
      );
      return true;
    } catch {
      if (isCurrent())
        toast.error(
          intl.formatMessage({
            id: 'pages.contact.syncToOpenData.unconfirmed',
            defaultMessage:
              'Draft saved. Publication could not be confirmed. Reload the contact to check its status.',
          }),
        );
      return false;
    }
  };
  return (
    <>
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <FormattedMessage id='pages.button.syncToOpenData' defaultMessage='Sync to Open Data' />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        onConfirm={() => save(publish)}
        title={intl.formatMessage({
          id: 'pages.button.syncToOpenData',
          defaultMessage: 'Sync to Open Data',
        })}
        description={intl.formatMessage(
          {
            id: 'pages.contact.syncToOpenData.confirm',
            defaultMessage:
              'Save contact {id} ({version}) and publish this version as open data? If validation fails, the saved draft stays private.',
          },
          { id, version },
        )}
      />
    </>
  );
}
