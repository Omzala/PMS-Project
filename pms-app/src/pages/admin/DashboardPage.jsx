import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, BarChart3, ClipboardList, Loader2, RefreshCcw, Star, Users } from 'lucide-react';
import api, { reviewAPI } from '../../services/api';
import {
  DASHBOARD_BADGE,
  DASHBOARD_CARD,
  DASHBOARD_HEADER,
  DASHBOARD_SECTION,
  DASHBOARD_SHELL,
  DASHBOARD_SUMMARY_CARD,
  DASHBOARD_WRAPPER,
} from '../../utils/dashboardStyles';

const formatDate = (value) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export const DashboardPage = ({ onNavigate }) => {
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(true);
  const [departmentsError, setDepartmentsError] = useState('');

  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchDepartments = useCallback(async () => {
    setDepartmentsLoading(true);
    setDepartmentsError('');
    try {
      const response = await api.get('/departments');
      setDepartments(response?.data?.departments || []);
    } catch (error) {
      console.error('Unable to load departments', error);
      setDepartments([]);
      setDepartmentsError('Unable to load departments at the moment.');
    } finally {
      setDepartmentsLoading(false);
    }
  }, []);

  const fetchReviewSnapshots = useCallback(async () => {
    setReviewsLoading(true);
    setReviewsError('');
    try {
      const response = await reviewAPI.listCompleted({ limit: 100 });
      setReviews(response?.data?.reviews || []);
    } catch (error) {
      console.error('Unable to load reviews', error);
      setReviews([]);
      setReviewsError('Unable to load review updates at the moment.');
    } finally {
      setReviewsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  useEffect(() => {
    fetchReviewSnapshots();
  }, [fetchReviewSnapshots]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.allSettled([fetchDepartments(), fetchReviewSnapshots()]);
    setIsRefreshing(false);
  }, [fetchDepartments, fetchReviewSnapshots]);

  const reviewPreview = useMemo(() => {
    if (!reviews.length) return [];
    const grouped = reviews.reduce((acc, review) => {
      const deptKey =
        (typeof review.department === 'string' && review.department) ||
        review.department?._id ||
        review.employeeSnapshot?.departmentName ||
        'General';

      if (!acc.has(deptKey)) {
        acc.set(deptKey, {
          id: deptKey,
          name: review.employeeSnapshot?.departmentName || 'Department',
          periodLabel: review.periodLabel || 'Current cycle',
          latestCompletedAt: review.completedAt || review.updatedAt || review.createdAt,
          completedCount: 0,
          pendingCount: 0,
        });
      }

      const entry = acc.get(deptKey);
      entry.completedCount += 1;

      const pendingStage = (review.stages || []).some((stage) => stage.status !== 'completed');
      if (pendingStage) {
        entry.pendingCount += 1;
      }

      const completedAt = review.completedAt || review.updatedAt || review.createdAt;
      if (
        completedAt &&
        (!entry.latestCompletedAt || new Date(completedAt).getTime() > new Date(entry.latestCompletedAt).getTime())
      ) {
        entry.latestCompletedAt = completedAt;
        entry.periodLabel = review.periodLabel || entry.periodLabel;
      }

      return acc;
    }, new Map());

    return Array.from(grouped.values())
      .sort((a, b) => b.completedCount - a.completedCount)
      .slice(0, 3);
  }, [reviews]);

  const reviewAnalytics = useMemo(() => {
    if (!reviews.length) {
      return {
        totalCompleted: 0,
        lastSevenDays: 0,
        uniqueDepartments: 0,
        periodLabel: '—',
        lastCompletedAt: null,
        pdfReady: 0,
      };
    }

    const uniqueDepartments = new Set();
    const periodCounts = {};
    let lastCompletedAt = null;
    let lastSevenDays = 0;
    let pdfReady = 0;

    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

    reviews.forEach((review) => {
      const departmentName = review.employeeSnapshot?.departmentName || 'Department';
      uniqueDepartments.add(departmentName);

      const completedAt = review.completedAt || review.updatedAt || review.createdAt;
      const timestamp = completedAt ? new Date(completedAt).getTime() : null;
      if (timestamp) {
        if (!lastCompletedAt || timestamp > lastCompletedAt) {
          lastCompletedAt = timestamp;
        }
        if (timestamp >= weekAgo) {
          lastSevenDays += 1;
        }
      }

      const period = review.periodLabel || 'Cycle';
      periodCounts[period] = (periodCounts[period] || 0) + 1;

      if (review.pdf?.url || review.pdf?.path) {
        pdfReady += 1;
      }
    });

    const [topPeriod] = Object.entries(periodCounts).sort((a, b) => b[1] - a[1])[0] || ['Cycle'];

    return {
      totalCompleted: reviews.length,
      lastSevenDays,
      uniqueDepartments: uniqueDepartments.size,
      periodLabel: topPeriod,
      lastCompletedAt,
      pdfReady,
    };
  }, [reviews]);

  const departmentPreview = useMemo(() => departments.slice(0, 3), [departments]);

  const summaryCards = useMemo(
    () => [
      {
        id: 'completed',
        title: 'Completed reviews',
        value: reviewAnalytics.totalCompleted,
        meta: `${reviewAnalytics.lastSevenDays} in the last 7 days`,
        icon: ClipboardList,
        accent: 'bg-gradient-to-br from-indigo-500 to-indigo-600 text-white',
        action: () => onNavigate?.('reviews'),
      },
      {
        id: 'departments',
        title: 'Active departments',
        value: departments.length,
        meta: 'Currently onboarded',
        icon: Users,
        accent: 'bg-gradient-to-br from-blue-500 to-cyan-500 text-white',
        action: () => onNavigate?.('departments'),
      },
      {
        id: 'cycle',
        title: 'Key review cycle',
        value: reviewAnalytics.periodLabel,
        meta:
          reviewAnalytics.lastCompletedAt
            ? `Last completion ${formatDate(reviewAnalytics.lastCompletedAt)}`
            : 'Awaiting submissions',
        icon: Star,
        accent: 'bg-gradient-to-br from-violet-500 to-purple-500 text-white',
        action: () => onNavigate?.('analytics'),
      },
    ],
    [departments.length, onNavigate, reviewAnalytics]
  );

  const analyticsHighlights = useMemo(
    () => [
      {
        id: 'momentum',
        title: 'Completed this week',
        value: reviewAnalytics.lastSevenDays,
        meta: `${reviewAnalytics.totalCompleted} total`,
        icon: ClipboardList,
      },
      {
        id: 'pdf',
        title: 'PDF packets ready',
        value: reviewAnalytics.pdfReady,
        meta: `${Math.max(reviewAnalytics.totalCompleted - reviewAnalytics.pdfReady, 0)} pending`,
        icon: AlertCircle,
      },
      {
        id: 'coverage',
        title: 'Active departments',
        value: reviewAnalytics.uniqueDepartments,
        meta: `Cycle ${reviewAnalytics.periodLabel}`,
        icon: Users,
      },
    ],
    [reviewAnalytics]
  );

  const renderLoader = () => (
    <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-300 bg-white/60 p-5 text-sm text-gray-500">
      <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
      Fetching the latest organizational data...
    </div>
  );

  const renderError = (message) => (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4" />
        {message}
      </div>
    </div>
  );

  return (
    <div className={DASHBOARD_WRAPPER}>
      <div className={DASHBOARD_SHELL}>
        <header className={DASHBOARD_HEADER}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-3 text-white">
                <BarChart3 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-blue-500">
                  Organization overview
                </p>
                <h1 className="text-2xl font-semibold text-gray-900">Admin performance command center</h1>
                <p className="text-sm text-gray-600">
                  Monitor reviews, departments, and analytics at a glance, then dive deeper as needed.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-blue-200 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                <RefreshCcw className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-blue-600' : 'text-gray-500'}`} />
                {isRefreshing ? 'Refreshing…' : 'Refresh data'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('analytics')}
                className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-600/90 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
              >
                Open analytics
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={card.action}
                className={DASHBOARD_SUMMARY_CARD}
              >
                <div className="flex items-center gap-4">
                  <div className={`rounded-2xl p-3 ${card.accent}`}>
                    <card.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{card.title}</p>
                    <p className="text-2xl font-semibold text-gray-900">{card.value}</p>
                    <p className="text-sm text-gray-600">{card.meta}</p>
                  </div>
                </div>
                <ArrowRight className="h-5 w-5 text-gray-300 transition group-hover:text-gray-500" />
              </button>
            ))}
          </div>
        </header>

        {departmentsError && renderError(departmentsError)}
        <div className="grid gap-6 lg:grid-cols-3">
          <section className={`lg:col-span-2 ${DASHBOARD_SECTION}`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Reviews</p>
                <h2 className="text-lg font-semibold text-gray-900">Department review readiness</h2>
                <p className="text-sm text-gray-600">Managers share review outcomes so admins can spot trends quickly.</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate?.('reviews')}
                className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                View reviews
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {reviewsLoading ? (
                renderLoader()
              ) : reviewsError ? (
                renderError(reviewsError)
              ) : !reviewPreview.length ? (
                <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                  No manager review updates yet. Once managers submit reviews you&apos;ll see them here.
                </div>
              ) : (
                reviewPreview.map((department) => (
                  <button
                    key={department.id}
                    type="button"
                    onClick={() => onNavigate?.('reviews', { departmentId: department.id })}
                    className={`${DASHBOARD_CARD} w-full px-3 py-2 text-left transition hover:-translate-y-0.5`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{department.name}</p>
                        <p className="text-[10px] text-gray-500">Top performer this cycle</p>
                      </div>
                      <ArrowRight className="h-3 w-3 text-blue-500" />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                      <span className={DASHBOARD_BADGE}>
                        <span className="font-semibold text-gray-900">{department.periodLabel}</span>
                        <span className="text-gray-500">cycle</span>
                      </span>
                      <span className={DASHBOARD_BADGE}>
                        <span className="font-semibold text-gray-900">{department.completedCount}</span>
                        <span className="text-gray-500">completed</span>
                      </span>
                      <span className={DASHBOARD_BADGE}>
                        <span className="font-semibold text-gray-900">{department.pendingCount}</span>
                        <span className="text-gray-500">pending</span>
                      </span>
                      <span className="ml-auto text-[10px] uppercase tracking-wide text-gray-400">
                        {department.latestCompletedAt
                          ? new Date(department.latestCompletedAt).toLocaleDateString(undefined, {
                            month: 'short',
                            year: 'numeric',
                          })
                          : 'No data'}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          <section className={DASHBOARD_SECTION}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Departments</p>
                <h2 className="text-lg font-semibold text-gray-900">All departments</h2>
                <p className="text-sm text-gray-600">Every active department in the organization.</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate?.('departments')}
                className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                Manage
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {departmentsLoading ? (
                renderLoader()
              ) : !departmentPreview.length ? (
                <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                  No departments available. Create one to get started.
                </div>
              ) : (
                departmentPreview.map((department) => (
                  <button
                    key={department._id}
                    type="button"
                    onClick={() => onNavigate?.('departments', { departmentId: department._id })}
                    className="flex w-full items-center justify-between rounded-2xl border border-gray-100 bg-white/90 p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-200 hover:bg-blue-50/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
                  >
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{department.name}</p>
                      <p className="text-xs text-gray-500">{department.code}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs uppercase tracking-wide text-gray-500">Team Members</p>
                      <p className="text-lg font-semibold text-gray-900">{department.employeeCount || 0}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>
        </div>

        <section className={DASHBOARD_SECTION}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Analytics preview</p>
              <h2 className="text-lg font-semibold text-gray-900">Organization-wide indicators</h2>
              <p className="text-sm text-gray-600">
                Snapshot of review momentum, department engagement, and export readiness.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('analytics')}
              className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
            >
              Full analytics
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {analyticsHighlights.map((item) => (
              <div key={item.id} className={`${DASHBOARD_CARD} flex flex-col gap-2`}>
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-blue-50 p-2 text-blue-600">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs uppercase text-gray-500">{item.title}</p>
                    <p className="text-2xl font-semibold text-gray-900">{item.value}</p>
                  </div>
                </div>
                <p className="text-sm text-gray-600">{item.meta}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
