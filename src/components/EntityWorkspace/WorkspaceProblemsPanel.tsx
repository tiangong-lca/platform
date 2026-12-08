import { useWorkspaceStore, workspaceActions } from '@/services/workspace/workspaceStore';
import { CloseOutlined, ExclamationCircleFilled, WarningFilled } from '@ant-design/icons';
import { Button, Empty, Space, theme } from 'antd';
import { useIntl } from 'umi';

export function WorkspaceProblemsPanel() {
  const intl = useIntl();
  const { token } = theme.useToken();
  const { tabs, problemsOpen } = useWorkspaceStore();
  const issues = tabs.flatMap((tab) => tab.issues);
  if (!issues.length && !problemsOpen) return null;
  return (
    <section
      aria-label={intl.formatMessage({
        id: 'component.entityWorkspace.problemsPanel',
        defaultMessage: 'Problems panel',
      })}
      style={{
        borderTop: `1px solid ${token.colorBorderSecondary}`,
        background: token.colorBgContainer,
      }}
    >
      <Button
        type='text'
        onClick={() => workspaceActions.setProblemsOpen(!problemsOpen)}
        aria-expanded={problemsOpen}
      >
        {intl.formatMessage({
          id: 'component.entityWorkspace.problems',
          defaultMessage: 'Problems',
        })}{' '}
        ({issues.length})
        <span style={{ color: token.colorError, marginInline: 8 }}>
          <ExclamationCircleFilled aria-hidden />{' '}
          {intl.formatMessage(
            { id: 'component.entityWorkspace.errorCount', defaultMessage: 'Errors: {count}' },
            { count: issues.filter((issue) => issue.severity === 'error').length },
          )}
        </span>
        <span style={{ color: token.colorWarning }}>
          <WarningFilled aria-hidden />{' '}
          {intl.formatMessage(
            { id: 'component.entityWorkspace.warningCount', defaultMessage: 'Warnings: {count}' },
            { count: issues.filter((issue) => issue.severity === 'warning').length },
          )}
        </span>
      </Button>
      {problemsOpen && (
        <div style={{ maxHeight: '25vh', overflow: 'auto', padding: 8 }}>
          <Button
            type='text'
            size='small'
            icon={<CloseOutlined aria-hidden />}
            style={{ float: 'inline-end' }}
            aria-label={intl.formatMessage({
              id: 'app.settings.close',
              defaultMessage: 'Close',
            })}
            onClick={() => workspaceActions.setProblemsOpen(false)}
          />
          {issues.length ? (
            issues.map((issue) => (
              <div key={`${issue.entityKey}:${issue.id}`}>
                <Button
                  type='text'
                  style={{
                    width: '100%',
                    justifyContent: 'flex-start',
                    borderRadius: 6,
                    height: 'auto',
                    textAlign: 'start',
                    whiteSpace: 'normal',
                  }}
                  onClick={() => workspaceActions.focusIssue(issue)}
                >
                  <Space>
                    {issue.severity === 'error' ? (
                      <ExclamationCircleFilled aria-hidden style={{ color: token.colorError }} />
                    ) : (
                      <WarningFilled aria-hidden style={{ color: token.colorWarning }} />
                    )}
                    <span>
                      {tabs.find((tab) => tab.key === issue.entityKey)?.title} · {issue.message}
                    </span>
                  </Space>
                </Button>
              </div>
            ))
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={intl.formatMessage({
                id: 'component.entityWorkspace.noProblems',
                defaultMessage: 'No problems',
              })}
            />
          )}
        </div>
      )}
    </section>
  );
}
