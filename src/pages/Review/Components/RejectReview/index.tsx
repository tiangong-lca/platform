import {
  LinkedReferenceSelectionSection,
  loadEligiblePendingLinkedReferences,
  type LinkedReferenceItem,
} from '@/pages/Review/Components/LinkedReferenceDecision';
import { rejectReviewApi, type ReviewSubmitDatasetTable } from '@/services/reviews/api';
import { FileExcelOutlined } from '@ant-design/icons';
import { FormattedMessage, useIntl } from '@umijs/max';
import { App, Button, Form, FormInstance, Input, Modal, Tooltip } from 'antd';
import { useEffect, useRef, useState } from 'react';

interface RejectReviewProps {
  reviewId: string;
  dataId: string;
  dataVersion: string;
  isModel: boolean;
  targetTable?: ReviewSubmitDatasetTable;
  actionRef?: any;
  buttonType?: 'icon' | 'text';
  disabled?: boolean;
  includeLinkedReferences?: boolean;
  lang?: string;
  onOk?: (
    reason: string,
    selectedReferenceReviewIds?: string[],
  ) => void | boolean | Promise<void | boolean>;
}

const RejectReview: React.FC<RejectReviewProps> = ({
  reviewId,
  isModel,
  targetTable,
  actionRef,
  buttonType = 'icon',
  disabled = false,
  includeLinkedReferences = false,
  lang = 'en',
  onOk,
}) => {
  const { message } = App.useApp();
  const formRef = useRef<FormInstance>(null);
  const wasOpenRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [linkedItems, setLinkedItems] = useState<LinkedReferenceItem[]>([]);
  const [selectedLinkedIds, setSelectedLinkedIds] = useState<string[]>([]);
  const [linkedLoading, setLinkedLoading] = useState(false);
  const [linkedLoadError, setLinkedLoadError] = useState(false);
  const pendingRef = useRef(false);
  const linkedRequestEpochRef = useRef(0);
  const intl = useIntl();

  const loadLinkedReferences = () => {
    const requestEpoch = ++linkedRequestEpochRef.current;
    setLinkedLoading(true);
    setLinkedLoadError(false);
    void loadEligiblePendingLinkedReferences(reviewId, 'reject', lang).then((result) => {
      if (requestEpoch !== linkedRequestEpochRef.current) return;
      setLinkedItems(result.items);
      setSelectedLinkedIds(result.items.map((item) => item.reviewId));
      setLinkedLoadError(result.error);
      setLinkedLoading(false);
    });
  };

  useEffect(() => {
    if (open && includeLinkedReferences) {
      loadLinkedReferences();
    }
    if (wasOpenRef.current && !open) {
      formRef?.current?.resetFields();
      linkedRequestEpochRef.current += 1;
      setLinkedItems([]);
      setSelectedLinkedIds([]);
      setLinkedLoadError(false);
      setLinkedLoading(false);
    }
    wasOpenRef.current = open;
  }, [open, includeLinkedReferences, reviewId, lang]);

  const handleOpen = () => {
    setOpen(true);
  };

  const handleCancel = () => {
    setOpen(false);
  };

  const handleOk = async () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    try {
      setLoading(true);
      const values = await formRef?.current?.validateFields();
      const reason = values.reason.trim();
      if (onOk) {
        const okResult = includeLinkedReferences
          ? await onOk(reason, selectedLinkedIds)
          : await onOk(reason);
        if (okResult === false) return;
        setOpen(false);
        return;
      }
      const result = await rejectReviewApi(
        reviewId,
        targetTable ?? (isModel ? 'lifecyclemodels' : 'processes'),
        reason,
      );

      if (result.error) {
        throw result.error;
      }
      message.success(
        intl.formatMessage({
          id: 'component.rejectReview.success',
          defaultMessage: 'Rejected successfully!',
        }),
      );
      formRef?.current?.resetFields();
      setOpen(false);
      actionRef?.current?.reload();
    } catch (error) {
      message.error(
        intl.formatMessage({
          id: 'component.rejectReview.error',
          defaultMessage: 'Failed to reject, please try again!',
        }),
      );
    } finally {
      pendingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <>
      {buttonType === 'icon' ? (
        <Tooltip
          title={intl.formatMessage({
            id: 'component.rejectReview.button.tooltip',
            defaultMessage: 'Reject',
          })}
        >
          <Button
            size='small'
            shape='circle'
            icon={<FileExcelOutlined />}
            onClick={handleOpen}
            disabled={disabled || loading}
          />
        </Tooltip>
      ) : (
        <Button onClick={handleOpen} disabled={disabled || loading}>
          <FormattedMessage
            id='pages.review.ReviewProcessDetail.assigned.reject'
            defaultMessage='Reject Review'
          />
        </Button>
      )}
      <Modal
        title={
          <FormattedMessage
            id='component.rejectReview.modal.title'
            defaultMessage='Reject Review'
          />
        }
        open={open}
        onCancel={handleCancel}
        onOk={handleOk}
        confirmLoading={loading}
        okButtonProps={{ disabled: linkedLoading }}
        cancelButtonProps={{ disabled: loading }}
        closable={!loading}
        keyboard={!loading}
        mask={{ closable: !loading }}
        okText={
          <FormattedMessage
            id='component.rejectReview.modal.confirm'
            defaultMessage='Confirm Reject'
          />
        }
        cancelText={
          <FormattedMessage id='component.rejectReview.modal.cancel' defaultMessage='Cancel' />
        }
        width={600}
      >
        <Form ref={formRef} layout='vertical'>
          <Form.Item
            name='reason'
            label={
              <FormattedMessage
                id='component.rejectReview.reason.label'
                defaultMessage='Reject Reason'
              />
            }
            rules={[
              {
                required: true,
                whitespace: true,
                message: (
                  <FormattedMessage
                    id='component.rejectReview.reason.required'
                    defaultMessage='Please enter the reject reason!'
                  />
                ),
              },
              {
                max: 1000,
                message: (
                  <FormattedMessage
                    id='component.rejectReview.reason.maxLength'
                    defaultMessage='Reject reason cannot exceed 1000 characters!'
                  />
                ),
              },
            ]}
          >
            <Input.TextArea
              rows={4}
              placeholder={intl.formatMessage({
                id: 'component.rejectReview.reason.placeholder',
                defaultMessage:
                  'Please provide detailed reasons for rejection so that the submitter can understand what needs to be modified...',
              })}
              showCount
              maxLength={1000}
            />
          </Form.Item>
        </Form>
        {includeLinkedReferences && (
          <LinkedReferenceSelectionSection
            decision='reject'
            items={linkedItems}
            selectedIds={selectedLinkedIds}
            loading={linkedLoading}
            loadError={linkedLoadError}
            disabled={loading}
            onSelectionChange={setSelectedLinkedIds}
            onRetry={loadLinkedReferences}
          />
        )}
      </Modal>
    </>
  );
};

export default RejectReview;
