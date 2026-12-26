import { useCallback, useEffect, useState } from 'react';
import { useIntl } from 'react-intl';

import { useLoadingSurface } from '@/components/shared/useDelayedLoading';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ReviewerProfileCard } from '@/features/review/ReviewDetailSheet';
import { ReviewQualityDiagnosticDialog } from '@/features/review/ReviewDialogs';
import { ReviewMembersTab, ReviewQueuePanel } from '@/features/review/ReviewQueuePanel';
import { AccessDeniedPage } from '@/features/system/AccessDeniedPage';
import {
  getReviewerContactStatus,
  type ReviewerContactStatus,
} from '@/services/reviewerContacts/api';
import { getReviewUserRoleApi } from '@/services/roles/api';

export function ReviewPage() {
  const intl = useIntl();
  const [authResolved, setAuthResolved] = useState(false);
  const [userData, setUserData] = useState<{ user_id: string; role: string } | null>(null);
  const [activeTab, setActiveTab] = useState('');
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);
  const [profileStatus, setProfileStatus] = useState<ReviewerContactStatus | null>(null);
  const [profileResolved, setProfileResolved] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    const loadRole = async () => {
      try {
        const res = await getReviewUserRoleApi();
        if (active) setUserData(res ?? null);
      } catch {
        if (active) setUserData(null);
      } finally {
        if (active) setAuthResolved(true);
      }
    };
    void loadRole();
    return () => {
      active = false;
    };
  }, []);

  const loadReviewerProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const result = await getReviewerContactStatus();
      setProfileStatus(result.data);
      setProfileError(result.error);
      return result.data;
    } finally {
      setProfileLoading(false);
      setProfileResolved(true);
    }
  }, []);

  useEffect(() => {
    if (userData?.role === 'review-member') {
      void loadReviewerProfile();
    }
  }, [loadReviewerProfile, userData?.role]);

  const isReviewAdmin = userData?.role === 'review-admin';
  const isReviewMember = userData?.role === 'review-member';
  const isAuthorized = isReviewAdmin || isReviewMember;
  const profileReady = profileStatus?.ready === true && !profileError;
  const pageLoading = !authResolved || (isReviewMember && !profileResolved);
  const { showSkeleton } = useLoadingSurface(pageLoading);

  useEffect(() => {
    if (!isAuthorized) {
      setActiveTab('');
      return;
    }
    if (isReviewAdmin) {
      setActiveTab('unassigned');
    } else if (profileResolved && !profileLoading) {
      setActiveTab(profileReady ? 'pending' : 'reviewerProfile');
    }
  }, [isAuthorized, isReviewAdmin, profileLoading, profileReady, profileResolved]);

  if (pageLoading) {
    return (
      <div aria-busy='true' className='mx-auto flex max-w-7xl flex-col gap-4'>
        {showSkeleton && (
          <>
            <Skeleton className='h-8 w-56' />
            <Skeleton className='h-64 w-full' />
          </>
        )}
      </div>
    );
  }

  if (!isAuthorized || !userData) {
    return <AccessDeniedPage />;
  }

  return (
    <div className='mx-auto flex max-w-7xl flex-col gap-6'>
      <h1 className='font-heading text-lg font-semibold'>
        {intl.formatMessage({ id: 'pages.review.title', defaultMessage: 'Review Management' })}
      </h1>

      {isReviewAdmin && (
        <ReviewQualityDiagnosticDialog
          open={diagnosticOpen}
          onClose={() => setDiagnosticOpen(false)}
        />
      )}

      {isReviewAdmin ? (
        <Tabs value={activeTab || 'unassigned'} onValueChange={setActiveTab}>
          <TabsList className='h-auto flex-wrap gap-1'>
            <TabsTrigger value='unassigned'>
              {intl.formatMessage({
                id: 'pages.review.tabs.unassigned',
                defaultMessage: 'Unassigned Task',
              })}
            </TabsTrigger>
            <TabsTrigger value='in-progress'>
              {intl.formatMessage({
                id: 'pages.review.tabs.inProgress',
                defaultMessage: 'Review Tasks in Progress',
              })}
            </TabsTrigger>
            <TabsTrigger value='completed'>
              {intl.formatMessage({
                id: 'pages.review.tabs.completed',
                defaultMessage: 'Completed Review Tasks',
              })}
            </TabsTrigger>
            <TabsTrigger value='members'>
              {intl.formatMessage({
                id: 'pages.review.tabs.members',
                defaultMessage: 'Member Management',
              })}
            </TabsTrigger>
          </TabsList>

          <TabsContent value='unassigned' className='mt-4'>
            <ReviewQueuePanel
              userData={userData}
              tableType='unassigned'
              onOpenQualityDiagnostic={() => setDiagnosticOpen(true)}
            />
          </TabsContent>
          <TabsContent value='in-progress' className='mt-4'>
            <ReviewQueuePanel
              userData={userData}
              tableType='in-progress'
              onOpenQualityDiagnostic={() => setDiagnosticOpen(true)}
            />
          </TabsContent>
          <TabsContent value='completed' className='mt-4'>
            <ReviewQueuePanel userData={userData} tableType='completed' />
          </TabsContent>
          <TabsContent value='members' className='mt-4'>
            <ReviewMembersTab userData={userData} />
          </TabsContent>
        </Tabs>
      ) : (
        <Tabs
          value={activeTab || (profileReady ? 'pending' : 'reviewerProfile')}
          onValueChange={setActiveTab}
        >
          <TabsList className='h-auto flex-wrap gap-1'>
            <TabsTrigger value='pending' disabled={!profileReady}>
              {intl.formatMessage({
                id: 'pages.review.tabs.pending',
                defaultMessage: 'Pending Review Tasks',
              })}
            </TabsTrigger>
            <TabsTrigger value='submitted' disabled={!profileReady}>
              {intl.formatMessage({
                id: 'pages.review.tabs.submitted',
                defaultMessage: 'Submitted Opinions',
              })}
            </TabsTrigger>
            <TabsTrigger value='completed' disabled={!profileReady}>
              {intl.formatMessage({
                id: 'pages.review.tabs.completed',
                defaultMessage: 'Completed Review Tasks',
              })}
            </TabsTrigger>
            <TabsTrigger value='reviewerProfile'>
              {intl.formatMessage({
                id: 'pages.review.tabs.reviewerProfile',
                defaultMessage: 'Reviewer profile',
              })}
            </TabsTrigger>
          </TabsList>

          <TabsContent value='pending' className='mt-4'>
            <ReviewQueuePanel userData={userData} tableType='pending' />
          </TabsContent>
          <TabsContent value='submitted' className='mt-4'>
            <ReviewQueuePanel userData={userData} tableType='submitted' />
          </TabsContent>
          <TabsContent value='completed' className='mt-4'>
            <ReviewQueuePanel userData={userData} tableType='completed' />
          </TabsContent>
          <TabsContent value='reviewerProfile' className='mt-4'>
            <ReviewerProfileCard
              status={profileStatus}
              loading={profileLoading}
              error={profileError}
              onRefresh={loadReviewerProfile}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
