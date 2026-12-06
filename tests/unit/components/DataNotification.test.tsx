/**
 * Tests for DataNotification component
 * Path: src/components/Notification/DataNotification.tsx
 *
 * Coverage focuses on:
 * - Renders correctly with given props
 * - Handles data fetching and loading states
 * - Table rendering with correct columns
 * - Pagination functionality
 * - Status tag rendering
 * - Action buttons functionality
 * - Service integration
 */

import DataNotification from '@/components/Notification/DataNotification';
import { CONTENT_LANGUAGE_REGISTRY } from '@/services/general/contentLanguageRegistry';
import { LOCALE_CAPABILITY_MATRIX } from '@/services/general/localeCapabilities';
import { getNotifyReviews } from '@/services/reviews/api';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ConfigProvider } from 'antd';

// Mock dependencies
jest.mock('@/services/reviews/api', () => ({
  getNotifyReviews: jest.fn(),
}));

let mockIntlLocale = 'en';

jest.mock('umi', () => ({
  Link: ({ children, to, ...props }: any) => (
    <a data-umi-to={to} href={to} {...props}>
      {children}
    </a>
  ),
  useIntl: () => ({
    formatMessage: (
      { id, defaultMessage }: { id: string; defaultMessage?: string },
      values?: Record<string, unknown>,
    ) => {
      const message = defaultMessage || id;
      if (!values) {
        return message;
      }
      return Object.keys(values).reduce((acc, key) => {
        const value = values[key];
        return acc.replace(new RegExp(`{${key}}`, 'g'), String(value));
      }, message);
    },
    locale: mockIntlLocale,
  }),
}));

const mockGetNotifyReviews = getNotifyReviews as jest.MockedFunction<any>;

describe('DataNotification Component', () => {
  const onDataLoadedMock = jest.fn();
  const defaultProps = {
    timeFilter: 3,
    onDataLoaded: onDataLoadedMock,
  };

  const mockReviewData = {
    success: true,
    data: [
      {
        key: 'review-1',
        id: 'review-1',
        name: 'Test Process',
        teamName: 'Test Team',
        userName: 'Test User',
        modifiedAt: '2023-12-01T10:00:00Z',
        isFromLifeCycle: false,
        stateCode: 2,
        json: {
          data: { id: 'process-1', version: '1.0.0' },
          comment: { message: 'Test comment' },
        },
      },
      {
        key: 'review-2',
        id: 'review-2',
        name: 'Test Process 2',
        teamName: 'Test Team 2',
        userName: 'Test User 2',
        modifiedAt: '2023-12-01T11:00:00Z',
        isFromLifeCycle: true,
        stateCode: -1,
        json: {
          data: { id: 'process-2', version: '2.0.0' },
          comment: { message: 'Rejected comment' },
        },
      },
    ],
    total: 2,
    page: 1,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockIntlLocale = 'en';
    mockGetNotifyReviews.mockResolvedValue(mockReviewData);
    onDataLoadedMock.mockResolvedValue(undefined);
  });

  it('should render correctly with given props', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Test Process')).toBeInTheDocument();
      expect(screen.getByText('Test Team')).toBeInTheDocument();
    });
  });

  it('should show loading state initially', () => {
    mockGetNotifyReviews.mockImplementation(() => new Promise(() => {})); // Never resolves

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('should fetch data on mount', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(mockGetNotifyReviews).toHaveBeenCalledWith({ pageSize: 10, current: 1 }, 'en', 3);
    });
  });

  it('should fetch data when timeFilter changes', async () => {
    const { rerender } = render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(mockGetNotifyReviews).toHaveBeenCalledWith({ pageSize: 10, current: 1 }, 'en', 3);
    });

    rerender(
      <ConfigProvider>
        <DataNotification {...defaultProps} timeFilter={7} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(mockGetNotifyReviews).toHaveBeenCalledWith({ pageSize: 10, current: 1 }, 'en', 7);
    });
  });

  it('should render table with correct columns', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Name')).toBeInTheDocument();
      expect(screen.getByText('Team')).toBeInTheDocument();
      expect(screen.getByText('Status')).toBeInTheDocument();
      expect(screen.getByText('Modified at')).toBeInTheDocument();
      expect(screen.getByText('Actions')).toBeInTheDocument();
    });
  });

  it('should render approved status tag correctly', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Approved')).toBeInTheDocument();
    });
  });

  it('should render rejected status tag correctly', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Rejected')).toBeInTheDocument();
    });
  });

  it('should render assigned status tag correctly', async () => {
    const assignedData = {
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          stateCode: 1,
        },
      ],
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(assignedData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Assigned')).toBeInTheDocument();
    });
  });

  it('should render empty status tag for unknown state', async () => {
    const emptyData = {
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          stateCode: 999,
        },
      ],
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(emptyData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('No information')).toBeInTheDocument();
    });
  });

  it('should render modified date correctly', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    const expected = new Date('2023-12-01T10:00:00Z');
    const expectedString = `${expected.getFullYear()}-${expected.getMonth() + 1}-${expected.getDate()} ${expected
      .getHours()
      .toString()
      .padStart(2, '0')}:${expected
      .getMinutes()
      .toString()
      .padStart(2, '0')}:${expected.getSeconds().toString().padStart(2, '0')}`;

    await waitFor(() => {
      expect(screen.getByText(expectedString)).toBeInTheDocument();
    });
  });

  it('should render dash for missing modified date', async () => {
    const noDateData = {
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          modifiedAt: '',
        },
      ],
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(noDateData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('-')).toBeInTheDocument();
    });
  });

  it('should render dash for invalid modified date strings', async () => {
    const invalidDateData = {
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          modifiedAt: 'not-a-date',
        },
      ],
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(invalidDateData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('-')).toBeInTheDocument();
    });
  });

  it('should render dash when modified date is undefined', async () => {
    const undefinedDateData = {
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          modifiedAt: undefined,
        },
      ],
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(undefinedDateData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('-')).toBeInTheDocument();
    });
  });

  it('should render view button for each row', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      const viewButtons = screen.getAllByText('View');
      expect(viewButtons).toHaveLength(2);
    });
  });

  it('renders process view mode as an Umi link for non-rejected process notifications', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    const viewLinks = await screen.findAllByRole('link', { name: 'View' });
    expect(viewLinks[0]).toHaveAttribute(
      'data-umi-to',
      '/mydata/processes?id=process-1&version=1.0.0&mode=view',
    );
    expect(viewLinks[0]).toHaveAttribute('target', '_blank');
    expect(viewLinks[0]).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders model view mode as an Umi link for non-rejected lifecycle notifications', async () => {
    mockGetNotifyReviews.mockResolvedValue({
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[1],
          stateCode: 2,
        },
      ],
      page: 1,
    });

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    const viewLink = await screen.findByRole('link', { name: 'View' });
    expect(viewLink).toHaveAttribute(
      'data-umi-to',
      '/mydata/models?id=process-2&version=2.0.0&mode=view',
    );
  });

  it('routes v2 Flow notifications to the Flow edit page', async () => {
    mockGetNotifyReviews.mockResolvedValue({
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[1],
          targetTable: 'flows',
        },
      ],
      page: 1,
    });

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    fireEvent.click(await screen.findByText('View'));
    const fixLink = await screen.findByRole('link', { name: 'Fix Data' });
    expect(fixLink).toHaveAttribute(
      'data-umi-to',
      '/mydata/flows?id=process-2&version=2.0.0&mode=edit',
    );
  });

  it('uses empty route params when notification data identifiers are missing', async () => {
    mockGetNotifyReviews.mockResolvedValue({
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          json: {
            ...mockReviewData.data[0].json,
            data: {},
          },
        },
      ],
      page: 1,
    });

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    const viewLink = await screen.findByRole('link', { name: 'View' });
    expect(viewLink).toHaveAttribute('data-umi-to', '/mydata/processes?id=&version=&mode=view');
  });

  it('should handle pagination correctly', async () => {
    const paginatedData = {
      ...mockReviewData,
      total: 25,
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(paginatedData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Items 1-10 of 25')).toBeInTheDocument();
    });
  });

  it('should fetch new data when pagination changes', async () => {
    const paginatedData = {
      ...mockReviewData,
      total: 25,
    };
    mockGetNotifyReviews.mockResolvedValue(paginatedData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    const nextButton = await screen.findByRole('button', { name: 'Next Page' });
    fireEvent.click(nextButton);

    await waitFor(() => {
      expect(mockGetNotifyReviews).toHaveBeenCalledWith({ pageSize: 10, current: 2 }, 'en', 3);
    });
  });

  it('should call onDataLoaded after successful fetch', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(onDataLoadedMock).toHaveBeenCalled();
    });
  });

  it('should handle fetch error gracefully', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    mockGetNotifyReviews.mockRejectedValue(new Error('Fetch failed'));

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(consoleSpy).toHaveBeenCalledWith('获取数据通知失败:', expect.any(Error));
    });

    consoleSpy.mockRestore();
  });

  it('should handle unsuccessful response', async () => {
    mockGetNotifyReviews.mockResolvedValue({
      success: false,
      data: [],
      total: 0,
      page: 1,
    });

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(onDataLoadedMock).not.toHaveBeenCalled();
    });
  });

  it('should tolerate successful responses with no rows and zero total', async () => {
    mockGetNotifyReviews.mockResolvedValue({
      success: true,
      data: undefined,
      total: 0,
      page: 1,
    });

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(onDataLoadedMock).toHaveBeenCalledTimes(1);
      expect(screen.getAllByText('No data').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('View')).not.toBeInTheDocument();
  });

  it('opens rejection comment modal and renders the fix route as an Umi link', async () => {
    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    const rejectedViewButton = (await screen.findAllByText('View'))[1];
    fireEvent.click(rejectedViewButton);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Review Comment' })).toBeInTheDocument();
      expect(screen.getByText('Rejected comment')).toBeInTheDocument();
    });

    const fixLink = screen.getByRole('link', { name: 'Fix Data' });
    expect(fixLink).toHaveAttribute(
      'data-umi-to',
      '/mydata/processes?id=process-2&version=2.0.0&mode=edit',
    );
    expect(fixLink).toHaveAttribute('target', '_blank');
    expect(fixLink).toHaveAttribute('rel', 'noopener noreferrer');

    fireEvent.click(fixLink);

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Review Comment' })).not.toBeInTheDocument();
    });
  });

  it('shows rejection comments stored as serialized JSON strings', async () => {
    mockGetNotifyReviews.mockResolvedValue({
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[1],
          json: {
            ...mockReviewData.data[1].json,
            comment: JSON.stringify({ message: 'Serialized rejected comment' }),
          },
        },
      ],
      page: 1,
    });

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    fireEvent.click(await screen.findByText('View'));

    expect(await screen.findByText('Serialized rejected comment')).toBeInTheDocument();

    fireEvent.click(document.querySelector('.ant-modal-close') as HTMLElement);

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Review Comment' })).not.toBeInTheDocument();
    });
  });

  it('falls back for malformed serialized rejection comments and closes the modal', async () => {
    mockGetNotifyReviews.mockResolvedValue({
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[1],
          json: {
            ...mockReviewData.data[1].json,
            comment: '{not-json',
          },
        },
      ],
      page: 1,
    });

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    fireEvent.click(await screen.findByText('View'));

    expect(await screen.findByText('No review comment available.')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Close'));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Review Comment' })).not.toBeInTheDocument();
    });
  });

  it('falls back when rejection comment payloads omit the message field', async () => {
    mockGetNotifyReviews.mockResolvedValue({
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[1],
          key: 'review-string-without-message',
          id: 'review-string-without-message',
          json: {
            ...mockReviewData.data[1].json,
            comment: JSON.stringify({ detail: 'missing message' }),
          },
        },
        {
          ...mockReviewData.data[1],
          key: 'review-object-without-message',
          id: 'review-object-without-message',
          json: {
            ...mockReviewData.data[1].json,
            data: { id: 'process-4', version: '4.0.0' },
            comment: { detail: 'missing message' },
          },
        },
      ],
      page: 1,
    });

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    const viewButtons = await screen.findAllByText('View');
    fireEvent.click(viewButtons[0]);

    expect(await screen.findByText('No review comment available.')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Close'));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Review Comment' })).not.toBeInTheDocument();
    });

    fireEvent.click(viewButtons[1]);

    expect(await screen.findByText('No review comment available.')).toBeInTheDocument();
  });

  it('should render name in correct language', async () => {
    const zhData = {
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          name: [
            { '@xml:lang': 'zh', '#text': '测试流程' },
            { '@xml:lang': 'en', '#text': 'Test Process' },
          ],
        },
      ],
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(zhData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Test Process')).toBeInTheDocument();
    });
  });

  it('resolves names for every registry locale and refreshes after a locale switch', async () => {
    const localizedNames = CONTENT_LANGUAGE_REGISTRY.map(({ languageCode }) => ({
      '@xml:lang': languageCode,
      '#text': `process-${languageCode}`,
    }));
    mockGetNotifyReviews.mockResolvedValue({
      ...mockReviewData,
      data: [{ ...mockReviewData.data[0], name: localizedNames }],
      total: 1,
    });
    mockIntlLocale = LOCALE_CAPABILITY_MATRIX[0].appLocale;
    const { rerender } = render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    for (const { appLocale, contentLanguage } of LOCALE_CAPABILITY_MATRIX) {
      if (!contentLanguage) {
        throw new Error(`Missing content capability for ${appLocale}.`);
      }
      mockIntlLocale = appLocale;
      rerender(
        <ConfigProvider>
          <DataNotification {...defaultProps} />
        </ConfigProvider>,
      );
      await waitFor(() => {
        expect(screen.getByText(`process-${contentLanguage}`)).toBeInTheDocument();
      });
    }
  });

  it('ignores an older locale request that resolves after the latest locale response', async () => {
    let resolveEnglish: (value: any) => void = () => undefined;
    let resolveFrench: (value: any) => void = () => undefined;
    const englishRequest = new Promise((resolve) => {
      resolveEnglish = resolve;
    });
    const frenchRequest = new Promise((resolve) => {
      resolveFrench = resolve;
    });
    mockGetNotifyReviews
      .mockImplementationOnce(() => englishRequest)
      .mockImplementationOnce(() => frenchRequest);

    mockIntlLocale = 'en-US';
    const { rerender } = render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );
    await waitFor(() => expect(mockGetNotifyReviews).toHaveBeenCalledTimes(1));

    mockIntlLocale = 'fr-FR';
    rerender(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );
    await waitFor(() => expect(mockGetNotifyReviews).toHaveBeenCalledTimes(2));

    await act(async () => {
      resolveFrench({
        success: true,
        data: [{ ...mockReviewData.data[0], name: 'Latest French result' }],
        total: 1,
      });
    });
    expect(await screen.findByText('Latest French result')).toBeInTheDocument();

    await act(async () => {
      resolveEnglish({
        success: true,
        data: [{ ...mockReviewData.data[0], name: 'Stale English result' }],
        total: 1,
      });
    });
    await waitFor(() => {
      expect(screen.getByText('Latest French result')).toBeInTheDocument();
      expect(screen.queryByText('Stale English result')).not.toBeInTheDocument();
    });
  });

  it('should render zh names when locale is zh-CN and fall back to the first entry when zh is missing', async () => {
    mockIntlLocale = 'zh-CN';
    const zhPreferredData = {
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          name: [
            { '@xml:lang': 'zh', '#text': '测试流程' },
            { '@xml:lang': 'en', '#text': 'Test Process' },
          ],
        },
        {
          ...mockReviewData.data[1],
          name: [{ '@xml:lang': 'en', '#text': 'Fallback English First' }],
        },
      ],
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(zhPreferredData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('测试流程')).toBeInTheDocument();
      expect(screen.getByText('Fallback English First')).toBeInTheDocument();
    });
  });

  it('should fall back to the first name entry when english is missing', async () => {
    const fallbackNameData = {
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          json: {
            data: { id: 'process-3', version: '3.0.0' },
          },
          name: [{ '@xml:lang': 'zh', '#text': 'Only Chinese Name' }],
        },
      ],
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(fallbackNameData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Only Chinese Name')).toBeInTheDocument();
      expect(screen.getByText('Approved')).toBeInTheDocument();
    });
  });

  it('should render a dash when the localized name and first entry are both missing', async () => {
    mockGetNotifyReviews.mockResolvedValue({
      ...mockReviewData,
      data: [
        {
          ...mockReviewData.data[0],
          name: [],
          teamName: 'Missing-name team',
        },
      ],
      page: 1,
    });

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    const teamCell = await screen.findByText('Missing-name team');
    const row = teamCell.closest('tr');
    expect(row).not.toBeNull();
    expect(within(row as HTMLTableRowElement).getAllByRole('cell')[0]).toHaveTextContent('-');
  });

  it('does not call onDataLoaded when only pagination changes', async () => {
    const paginatedData = {
      ...mockReviewData,
      total: 25,
      page: 1,
    };
    mockGetNotifyReviews.mockResolvedValue(paginatedData);

    render(
      <ConfigProvider>
        <DataNotification {...defaultProps} />
      </ConfigProvider>,
    );

    await waitFor(() => {
      expect(onDataLoadedMock).toHaveBeenCalledTimes(1);
    });

    const nextButton = await screen.findByRole('button', { name: 'Next Page' });
    fireEvent.click(nextButton);

    await waitFor(() => {
      expect(mockGetNotifyReviews).toHaveBeenCalledWith({ pageSize: 10, current: 2 }, 'en', 3);
    });
    expect(onDataLoadedMock).toHaveBeenCalledTimes(1);
  });
});
