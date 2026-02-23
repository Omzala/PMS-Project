import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BarChart3, Bell, Calendar, Layers, LayoutDashboard, Loader2, MessageSquare, RefreshCcw, TrendingUp, Users } from 'lucide-react';
import api, { assignmentAPI, kraAPI, notificationsAPI, reviewAPI, taskAPI } from '../../services/api';
import HodPageShell from '../../components/shared/HodPageShell';
import {
  DASHBOARD_BADGE,
  DASHBOARD_CARD,
  DASHBOARD_SECTION,
  DASHBOARD_SHELL,
  DASHBOARD_SUMMARY_CARD,
  DASHBOARD_WRAPPER,
} from '../../utils/dashboardStyles';

const formatDate = (value) => {
  if (!value) return 'No due date';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'No due date';
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const deriveAssignmentStatus = (kpis = []) => {
  if (!kpis.length) return 'Draft';
  const statuses = kpis.map((kpi) => kpi?.kpiId?.status || kpi?.status || 'Not Started');
  if (statuses.every((status) => status === 'Completed')) return 'Completed';
  if (statuses.some((status) => status === 'In Progress')) return 'In Progress';
  if (statuses.some((status) => status === 'Not Started')) return 'Not Started';
  return statuses[0];
};

const getEmployeeLabel = (employee) => {
  if (!employee) return 'Unassigned';
  if (typeof employee === 'string') return employee;
  if (employee.fullName) return employee.fullName;
  return `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || employee.email || 'Team member';
};

const isLikelyObjectId = (value) => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);

const normalizeTaskList = (payload) => {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.tasks)) return payload.tasks;
  if (payload?.data) return normalizeTaskList(payload.data);
  return [];
};

const normalizePendingReviewSummaries = (reviews = [], fallbackDepartmentLabel = 'Department') =>
  reviews
    .map((review) => {
      const stage =
        review?.stages?.find((stageItem) => stageItem?.key === 'department_hod') ||
        review?.stages?.find((stageItem) => stageItem?.key === review?.currentStageKey) ||
        review?.stages?.[0];

      const totalQuestions = stage?.questions?.length || 0;
      const answeredQuestions = stage?.answers?.length || 0;
      const pendingQuestions = Math.max(totalQuestions - answeredQuestions, 0);

      return {
        id: review?._id || review?.id,
        employeeName:
          review?.employeeSnapshot?.fullName ||
          getEmployeeLabel(review?.employeeId || review?.employee) ||
          review?.title ||
          'Employee review',
        departmentName: review?.employeeSnapshot?.departmentName || fallbackDepartmentLabel,
        periodLabel: review?.periodLabel || '',
        stageLabel: stage?.label || 'Department review',
        stageStatus: stage?.status || review?.status || 'in_progress',
        totalQuestions,
        answeredQuestions,
        pendingQuestions,
        dueDate: review?.dueDate || review?.deadline || stage?.submittedAt || null,
        updatedAt: review?.updatedAt || review?.createdAt || null,
      };
    })
    .filter((item) => item.id)
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));

const deriveDepartmentSeed = (user) => {
  if (!user) return { id: '', name: 'Department' };
  const source = user.departmentId ?? user.department;
  if (!source) {
    return {
      id: '',
      name: user.departmentName || 'Department',
    };
  }

  if (typeof source === 'string') {
    if (isLikelyObjectId(source)) {
      return {
        id: source,
        name: user.department?.name || user.departmentName || 'Department',
      };
    }

    return {
      id: '',
      name: source || user.departmentName || 'Department',
    };
  }

  return {
    id: source?._id || source?.id || '',
    name: source?.name || user.department?.name || user.departmentName || 'Department',
  };
};

const SectionLoading = () => (
  <div className="flex items-center gap-2 rounded-lg border border-dashed border-gray-200 p-5 text-sm text-gray-500">
    <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
    Loading latest data...
  </div>
);

export const DashboardPage = ({ onNavigate, user }) => {
  const departmentSeed = useMemo(() => deriveDepartmentSeed(user), [user]);

  const [departmentContext, setDepartmentContext] = useState(departmentSeed);
  const [departmentOptions, setDepartmentOptions] = useState(() =>
    departmentSeed?.id ? [departmentSeed] : []
  );
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [pendingReviewItems, setPendingReviewItems] = useState([]);
  const [hodNotifications, setHodNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [isResolvingDepartment, setIsResolvingDepartment] = useState(!departmentSeed?.id);
  const [departmentResolveError, setDepartmentResolveError] = useState('');

  const [assignments, setAssignments] = useState([]);
  const [departmentKras, setDepartmentKras] = useState([]);
  const [pendingTasks, setPendingTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');

  const departmentId = departmentContext?.id || '';
  const departmentName = departmentContext?.name || 'Department';

  useEffect(() => {
    if (!departmentSeed?.id) return;
    setDepartmentContext(departmentSeed);
    setDepartmentOptions((prev) => {
      if (prev.some((option) => option.id === departmentSeed.id)) {
        return prev.map((option) => (option.id === departmentSeed.id ? departmentSeed : option));
      }
      return [departmentSeed, ...prev];
    });
    setIsResolvingDepartment(false);
    setDepartmentResolveError('');
  }, [departmentSeed]);

  useEffect(() => {
    if (departmentSeed?.id) return;
    let isMounted = true;
    setIsResolvingDepartment(true);
    setDepartmentResolveError('');
    api
      .get('/departments')
      .then((res) => {
        if (!isMounted) return;
        const mapped = (res?.data?.departments || []).map((dept) => ({
          id: dept._id,
          name: dept.name || dept.code || 'Department',
        }));
        setDepartmentOptions((prev) => {
          const merged = [...mapped];
          prev.forEach((option) => {
            if (option.id && !merged.some((item) => item.id === option.id)) {
              merged.push(option);
            }
          });
          return merged;
        });
        if (mapped.length) {
          setDepartmentContext((current) => {
            if (current?.id) {
              const matched = mapped.find((dept) => dept.id === current.id);
              return matched || current;
            }
            return mapped[0];
          });
        } else {
          setDepartmentResolveError(
            "We couldn't find any departments linked to your profile. Please contact the administrator."
          );
        }
      })
      .catch((error) => {
        if (!isMounted) return;
        console.error('Unable to resolve manager department', error);
        setDepartmentResolveError('Unable to load your departments right now.');
      })
      .finally(() => {
        if (isMounted) {
          setIsResolvingDepartment(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [departmentSeed?.id, user?._id]);

  const handleDepartmentChange = (event) => {
    const nextId = event.target.value;
    if (!nextId) return;
    const nextContext = departmentOptions.find((option) => option.id === nextId);
    if (nextContext) {
      setDepartmentContext(nextContext);
    }
  };

  const fetchAssignments = useCallback(async () => {
    if (!departmentId) return;
    setIsLoading(true);
    setError('');
    try {
      const res = await assignmentAPI.listByDepartment(departmentId);
      setAssignments(res?.data?.assignments || []);
    } catch (err) {
      console.error('Unable to load departmental KRAs', err);
      setError('Unable to load departmental KRAs at the moment.');
      setAssignments([]);
    } finally {
      setIsLoading(false);
    }
  }, [departmentId]);

  const fetchDepartmentKras = useCallback(async () => {
    if (!departmentId) {
      setDepartmentKras([]);
      return;
    }
    try {
      const res = await kraAPI.byDepartment(departmentId);
      setDepartmentKras(res?.data?.kras || []);
    } catch (err) {
      console.error('Unable to load KRAs for department', err);
      setDepartmentKras([]);
    }
  }, [departmentId]);

  useEffect(() => {
    fetchAssignments();
  }, [fetchAssignments]);

  useEffect(() => {
    fetchDepartmentKras();
  }, [fetchDepartmentKras]);

  const fetchPendingTasks = useCallback(async () => {
    if (!departmentId || !user?._id) {
      setPendingTasks([]);
      setTasksError('');
      return;
    }
    setTasksLoading(true);
    setTasksError('');
    try {
      const res = await taskAPI.list({ departmentId });
      const tasks = normalizeTaskList(res?.data);
      const managerId = user?._id ? String(user._id) : '';
      const normalized = tasks
        .map((task) => {
          const status = task?.status || 'Pending';
          const approvalStatus = task?.approvalStatus || 'Not Required';
          const needsReview = status === 'Completed' && approvalStatus !== 'Approved';
          const assigneeId =
            (typeof task?.assignedTo === 'object' && (task.assignedTo?._id || task.assignedTo?.id)) ||
            (typeof task?.assignedTo === 'string' ? task.assignedTo : '');

          return {
            id: task?._id || task?.id,
            title: task?.name || task?.title || 'Task',
            kpiName: task?.kpiId?.title || task?.kpiId?.name || 'KPI',
            employee: getEmployeeLabel(task?.assignedTo),
            dueDate: task?.dueDate,
            status,
            approvalStatus,
            needsReview,
            sortDate: task?.updatedAt || task?.dueDate || task?.createdAt || null,
            assigneeId: assigneeId ? String(assigneeId) : '',
          };
        })
        .filter((task) => task.employee !== 'Unassigned' && task.assigneeId && task.assigneeId !== managerId)
        .sort((a, b) => {
          if (a.needsReview !== b.needsReview) {
            return a.needsReview ? -1 : 1;
          }
          const aTime = a.sortDate ? new Date(a.sortDate).getTime() : 0;
          const bTime = b.sortDate ? new Date(b.sortDate).getTime() : 0;
          return bTime - aTime;
        });
      setPendingTasks(normalized);
    } catch (err) {
      console.error('Unable to load pending tasks', err);
      setTasksError('Unable to load pending tasks right now.');
      setPendingTasks([]);
    } finally {
      setTasksLoading(false);
    }
  }, [departmentId, user?._id]);

  useEffect(() => {
    fetchPendingTasks();
  }, [fetchPendingTasks]);

  const fetchPendingReviews = useCallback(async () => {
    if (!departmentId) {
      setPendingReviewCount(0);
      setPendingReviewItems([]);
      return;
    }
    try {
      const response = await reviewAPI.listByStage('department_hod', { departmentId });
      const list = response.data?.reviews || [];
      const normalized = normalizePendingReviewSummaries(list, departmentName);
      setPendingReviewCount(list.length);
      setPendingReviewItems(normalized.slice(0, 3));
    } catch (err) {
      console.error('Unable to load pending reviews', err);
      setPendingReviewCount(0);
      setPendingReviewItems([]);
    }
  }, [departmentId, departmentName]);

  useEffect(() => {
    fetchPendingReviews();
  }, [fetchPendingReviews]);

  const fetchHodNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const response = await notificationsAPI.listHod();
      const list = response.data?.notifications || [];
      setHodNotifications(list.slice(0, 3));
    } catch (err) {
      console.error('Unable to load notifications', err);
      setHodNotifications([]);
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHodNotifications();
  }, [fetchHodNotifications]);

  const handleRefresh = () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    Promise.all([
      fetchAssignments(),
      fetchDepartmentKras(),
      fetchPendingTasks(),
      fetchPendingReviews(),
      fetchHodNotifications(),
    ]).finally(() => setIsRefreshing(false));
  };

  const kraLookup = useMemo(() => {
    const map = new Map();
    departmentKras.forEach((kra) => {
      map.set(String(kra?._id), kra?.title || kra?.name || 'Key Result Area');
    });
    return map;
  }, [departmentKras]);

  const resolveKraName = useCallback(
    (kraRef) => {
      if (!kraRef) return 'Key Result Area';
      if (typeof kraRef === 'object') {
        const label = kraRef?.title || kraRef?.name;
        if (label) return label;
        const kraId = kraRef?._id;
        if (kraId && kraLookup.has(String(kraId))) {
          return kraLookup.get(String(kraId));
        }
      } else if (kraLookup.has(String(kraRef))) {
        return kraLookup.get(String(kraRef));
      }
      return 'Key Result Area';
    },
    [kraLookup]
  );

  const summaryStats = useMemo(() => {
    if (!assignments.length) {
      return {
        totalAssignments: 0,
        totalEmployees: 0,
        totalKpis: 0,
        activeKpis: 0,
        completedKpis: 0,
        totalWeight: 0,
      };
    }

    const employeeIds = new Set();
    let totalKpis = 0;
    let activeKpis = 0;
    let completedKpis = 0;
    let totalWeight = 0;

    assignments.forEach((assignment) => {
      const employeeId = assignment?.employeeId?._id || assignment?.employeeId;
      if (employeeId) employeeIds.add(String(employeeId));

      totalWeight += Number(assignment?.kraWeightage || 0);

      const kpis = assignment?.kpis || [];
      totalKpis += kpis.length;
      kpis.forEach((kpi) => {
        const status = kpi?.kpiId?.status || kpi?.status || 'Not Started';
        if (status === 'Completed') {
          completedKpis += 1;
        } else {
          activeKpis += 1;
        }
      });
    });

    return {
      totalAssignments: assignments.length,
      totalEmployees: employeeIds.size,
      totalKpis,
      activeKpis,
      completedKpis,
      totalWeight,
    };
  }, [assignments]);

  const upcomingHighlights = useMemo(() => {
    const today = new Date();
    const todayYear = today.getFullYear();
    const todayMonth = today.getMonth();
    const todayDate = today.getDate();
    const isDueToday = (value) => {
      if (!value) return false;
      const target = new Date(value);
      if (Number.isNaN(target.getTime())) return false;
      return (
        target.getFullYear() === todayYear &&
        target.getMonth() === todayMonth &&
        target.getDate() === todayDate
      );
    };

    const entries = [];

    assignments.forEach((assignment) => {
      if (assignment?.dueDate && isDueToday(assignment.dueDate)) {
        entries.push({
          id: `kra-${assignment._id || assignment.id}`,
          title: resolveKraName(assignment?.kraId),
          description: `Owner: ${getEmployeeLabel(assignment?.employeeId)}`,
          dueDate: assignment.dueDate,
          type: 'KRA',
          route: 'kras',
          params: { highlightAssignmentId: assignment._id || assignment.id },
        });
      }
    });

    pendingTasks.forEach((task) => {
      if (task?.dueDate && isDueToday(task.dueDate)) {
        entries.push({
          id: `task-${task.id}`,
          title: task.title,
          description: task.employee ? `Assignee: ${task.employee}` : 'Task approval',
          dueDate: task.dueDate,
          type: 'Task',
          route: 'tasks',
          params: { taskId: task.id },
        });
      }
    });

    pendingReviewItems.forEach((review) => {
      const dueDate = review?.dueDate;
      if (!dueDate || !isDueToday(dueDate)) return;
      const pendingLabel =
        review?.pendingQuestions > 0
          ? `${review.pendingQuestions} responses pending`
          : 'Ready for next stage';
      entries.push({
        id: `review-${review.id}`,
        title: review.employeeName,
        description: `${review.stageLabel} • ${pendingLabel}`,
        dueDate,
        type: 'Review',
        route: 'reviews',
        params: { highlightAssignmentId: review.id },
      });
    });

    return entries
      .sort((a, b) => new Date(a.dueDate || 0) - new Date(b.dueDate || 0))
      .slice(0, 3);
  }, [assignments, pendingReviewItems, pendingTasks, resolveKraName]);

  const analyticsInsights = useMemo(
    () => [
      {
        id: 'coverage',
        label: 'Team coverage',
        metric: `${summaryStats.totalEmployees || 0} team members`,
        detail: `${summaryStats.totalAssignments || 0} KRAs mapped`,
      },
      {
        id: 'kpi-progress',
        label: 'KPI progress',
        metric: `${summaryStats.completedKpis || 0} completed`,
        detail: `${summaryStats.activeKpis || 0} active this cycle`,
      },
      {
        id: 'approvals',
        label: 'Approvals pending',
        metric: pendingTasks.filter((task) => task.needsReview).length,
        detail: 'Tasks awaiting manager decision',
      },
    ],
    [pendingTasks, summaryStats.activeKpis, summaryStats.completedKpis, summaryStats.totalAssignments, summaryStats.totalEmployees]
  );

  const attentionItems = useMemo(() => {
    return assignments
      .map((assignment) => {
        const kpis = assignment?.kpis || [];
        const total = kpis.length;
        if (!total) return null;
        const completed = kpis.filter(
          (kpi) => (kpi?.kpiId?.status || kpi?.status || 'Not Started') === 'Completed'
        ).length;
        if (completed === total) return null;
        return {
          id: assignment._id,
          kraName: resolveKraName(assignment?.kraId),
          employee: getEmployeeLabel(assignment?.employeeId),
          progress: Math.round((completed / total) * 100),
          detail: `${completed}/${total} KPIs closed`,
        };
      })
      .filter(Boolean)
      .slice(0, 4);
  }, [assignments, resolveKraName]);

  const todayInfo = useMemo(() => {
    const today = new Date();
    return {
      weekday: today.toLocaleDateString(undefined, { weekday: 'long' }),
      month: today.toLocaleDateString(undefined, { month: 'long' }),
      day: today.toLocaleDateString(undefined, { day: 'numeric' }),
      full: today.toLocaleDateString(undefined, {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    };
  }, []);

  const kraPreviewStats = useMemo(() => {
    if (!assignments.length) {
      return [
        { id: 'active', label: 'Active KRAs', value: 0, helper: 'Currently assigned' },
        { id: 'dueSoon', label: 'Due soon', value: 0, helper: 'Next 7 days' },
        { id: 'overdue', label: 'Overdue', value: 0, helper: 'Need action' },
      ];
    }

    const now = new Date();
    const soonThreshold = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    let dueSoon = 0;
    let overdue = 0;

    assignments.forEach((assignment) => {
      const status = deriveAssignmentStatus(assignment?.kpis);
      if (status === 'Completed') return;
      const dueDateValue = assignment?.dueDate ? new Date(assignment.dueDate) : null;
      if (!dueDateValue || Number.isNaN(dueDateValue.getTime())) return;
      if (dueDateValue < now) {
        overdue += 1;
      } else if (dueDateValue <= soonThreshold) {
        dueSoon += 1;
      }
    });

    return [
      { id: 'active', label: 'Active KRAs', value: assignments.length, helper: 'Currently assigned' },
      { id: 'dueSoon', label: 'Due soon', value: dueSoon, helper: 'Next 7 days' },
      { id: 'overdue', label: 'Overdue', value: overdue, helper: 'Need action' },
    ];
  }, [assignments]);

  const previewAssignments = useMemo(() => {
    if (!assignments.length) return [];

    const normalizeDate = (value) => {
      if (!value) return Number.MAX_SAFE_INTEGER;
      const timestamp = new Date(value).getTime();
      return Number.isNaN(timestamp) ? Number.MAX_SAFE_INTEGER : timestamp;
    };

    return [...assignments]
      .sort((a, b) => normalizeDate(a?.dueDate) - normalizeDate(b?.dueDate))
      .slice(0, 4)
      .map((assignment) => {
        const assignmentId =
          assignment._id ||
          assignment.id ||
          `${resolveKraName(assignment?.kraId)}-${getEmployeeLabel(assignment.employeeId)}`;

        return {
          id: assignmentId,
          kraName: resolveKraName(assignment?.kraId),
          employee: getEmployeeLabel(assignment.employeeId),
        };
      });
  }, [assignments, resolveKraName]);

  const summaryCards = [
    {
      id: 'kras',
      title: 'Assigned KRAs',
      value: summaryStats.totalAssignments,
      meta: `${summaryStats.totalEmployees || 0} team members`,
      icon: Layers,
      accent: 'bg-gradient-to-br from-indigo-500 to-indigo-600 text-white',
      action: () => onNavigate?.('kras'),
    },
    {
      id: 'analytics',
      title: 'Department Analytics',
      value: summaryStats.totalEmployees || 0,
      meta: `${Math.round(summaryStats.totalWeight)}% total load`,
      icon: TrendingUp,
      accent: 'bg-gradient-to-br from-blue-500 to-cyan-500 text-white',
      action: () => onNavigate?.('analytics'),
    },
    {
      id: 'reviews',
      title: 'Pending Reviews',
      value: pendingReviewCount,
      meta: pendingReviewCount ? 'Need your attention' : "You're up to date",
      icon: MessageSquare,
      accent: 'bg-gradient-to-br from-purple-500 to-pink-500 text-white',
      action: () => onNavigate?.('reviews'),
    },
  ];

  if (!departmentId) {
    return (
      <div className="flex-1 bg-gray-50 p-4 sm:p-6">
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
          {isResolvingDepartment ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Determining your managed departments...
            </div>
          ) : (
            departmentResolveError ||
            "We couldn&apos;t detect your department. Please update your profile or contact the system administrator."
          )}
        </div>
      </div>
    );
  }

  const headerActions = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      {departmentOptions.length > 0 && (
        <div className={`${DASHBOARD_CARD} flex flex-col sm:flex-row sm:items-center sm:gap-3`}>
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 sm:text-sm">
            Department
          </label>
          <select
            value={departmentId}
            onChange={handleDepartmentChange}
            disabled={departmentOptions.length === 1 || isResolvingDepartment}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 transition focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed"
          >
            {departmentOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <button
        type="button"
        onClick={handleRefresh}
        disabled={isRefreshing}
        className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-600/90 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {isRefreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
        {isRefreshing ? 'Refreshing' : 'Refresh data'}
      </button>
    </div>
  );

  return (
    <HodPageShell
      title={`${departmentName} performance`}
      subtitle="Department overview"
      description="Keep KRAs, assignments, and approvals aligned with your admin counterparts."
      icon={LayoutDashboard}
      actions={headerActions}
    >

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {summaryCards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={card.action}
            className={DASHBOARD_SUMMARY_CARD}
          >
            <div className="flex items-center gap-4">
              <div className={`rounded-2xl p-3 text-white ${card.accent}`}>
                <card.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{card.title}</p>
                <div className="mt-1 flex items-center gap-2">
                  {isLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                  ) : (
                    <p className="text-2xl font-semibold text-gray-900">{card.value}</p>
                  )}
                </div>
                <p className="text-sm text-gray-600">{card.meta}</p>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 text-gray-300 transition group-hover:text-gray-500" />
          </button>
        ))}
      </div>

      <div className="grid gap-6">
        <section className={DASHBOARD_SECTION}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">KRAs Assigned</h2>
              <p className="text-sm text-gray-500">Quick preview of who owns the latest KRAs.</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('kras')}
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              View KRAs
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {kraPreviewStats.map((stat) => (
              <div key={stat.id} className={DASHBOARD_CARD}>
                <p className="text-xs uppercase text-gray-500">{stat.label}</p>
                <p className="mt-1 text-2xl font-semibold text-gray-900">{stat.value}</p>
                <p className="text-xs text-gray-500">{stat.helper}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 space-y-2">
            {isLoading ? (
              <SectionLoading />
            ) : previewAssignments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                No KRAs have been assigned yet. Use the Assign KRA workflow to get started.
              </div>
            ) : (
              previewAssignments.slice(0, 3).map((preview) => (
                <div key={preview.id} className={`${DASHBOARD_CARD} flex items-center justify-between px-4 py-3`}>
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{preview.kraName}</p>
                    <p className="text-xs text-gray-500">Assigned to {preview.employee}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className={DASHBOARD_SECTION}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-gray-900">Task approval</p>
              <p className="text-xs text-gray-500">Review self-assigned tasks waiting for sign-off</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('tasks')}
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              Go to tasks
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-3">
            {tasksLoading ? (
              <SectionLoading />
            ) : pendingTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-4 text-center text-sm text-gray-500">
                {tasksError || 'No tasks need approval right now.'}
              </div>
            ) : (
              pendingTasks.slice(0, 3).map((task) => {
                const taskId = task?.id || `${task?.title}-${task?.employee}`;
                const employeeLabel = task?.employee;
                return (
                  <button
                    key={taskId}
                    type="button"
                    onClick={() => onNavigate?.('tasks', { taskId })}
                    className={`${DASHBOARD_CARD} w-full p-3 text-left transition hover:border-blue-200 hover:bg-white`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-gray-900">{task?.title}</p>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${task?.needsReview
                          ? 'bg-rose-100 text-rose-700'
                          : task?.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-gray-100 text-gray-600'
                          }`}
                      >
                        {task?.needsReview ? 'Needs review' : task?.status}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500">
                      {task?.kpiName}
                      {task?.approvalStatus && task?.approvalStatus !== 'Not Required' && (
                        <span className="ml-1 text-[11px] text-gray-400">
                          ({task?.approvalStatus})
                        </span>
                      )}
                    </p>
                    <div className="mt-1 text-xs text-gray-500">
                      {employeeLabel && <span className="font-medium text-gray-600">{employeeLabel}</span>}
                      {employeeLabel && task?.dueDate && <span> | </span>}
                      {task?.dueDate && <span>Due {formatDate(task?.dueDate)}</span>}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className={DASHBOARD_SECTION}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Pending reviews</h2>
              <p className="text-sm text-gray-500">Stay ahead on evaluation cycles</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('reviews')}
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              Go to reviews
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {isLoading ? (
              <SectionLoading />
            ) : pendingReviewItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                No pending reviews for now. You are all caught up!
              </div>
            ) : (
              pendingReviewItems.map((review) => (
                <div key={review.id} className={DASHBOARD_CARD}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{review.employeeName}</p>
                      <p className="text-xs text-gray-500">
                        {review.departmentName}
                        {review.periodLabel ? ` · ${review.periodLabel}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-gray-900">{review.stageLabel}</p>
                      <p className="text-xs text-gray-500">
                        {review.totalQuestions
                          ? `${review.answeredQuestions}/${review.totalQuestions} responses`
                          : review.stageStatus}
                      </p>
                      <p className="text-[11px] font-medium text-gray-400">
                        {review.pendingQuestions > 0 ? `${review.pendingQuestions} pending` : 'Ready for next stage'}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        {review.updatedAt ? `Updated ${formatDate(review.updatedAt)}` : 'Awaiting update'}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className={DASHBOARD_SECTION}>
          <h2 className="text-lg font-semibold text-gray-900">What needs your attention?</h2>
          <p className="text-sm text-gray-500">Quick alerts from across your team&apos;s KRAs</p>

          <div className="mt-4 space-y-3">
            {isLoading ? (
              <SectionLoading />
            ) : attentionItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                No alerts at the moment. Your team is on track.
              </div>
            ) : (
              attentionItems.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  className={`${DASHBOARD_CARD} flex items-start justify-between gap-3`}
                >
                  <div>
                    <p className="text-sm font-semibold text-blue-900">{item.kraName}</p>
                    <p className="text-xs text-blue-700">{item.employee}</p>
                    <p className="text-xs text-blue-600">{item.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('kras', { highlightAssignmentId: item.id })}
                    className="text-sm font-medium text-blue-700 hover:text-blue-900"
                  >
                    Update
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={DASHBOARD_SECTION}>
          <button
            type="button"
            onClick={() => onNavigate?.('calendar')}
            className="w-full rounded-2xl border border-transparent bg-transparent p-0 text-left transition hover:border-blue-100 focus:border-blue-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
          >
            <div className="flex items-center justify-between p-4 pb-0">
              <div>
                <p className="text-sm uppercase tracking-wide text-gray-500">Today</p>
                <p className="text-3xl font-bold text-gray-900">{todayInfo.day}</p>
                <p className="text-sm text-gray-500">
                  {todayInfo.weekday}, {todayInfo.month}
                </p>
              </div>
              <div className="rounded-2xl bg-blue-50 px-4 py-3 text-center text-blue-700">
                <Calendar className="mx-auto h-6 w-6" />
                <p className="text-xs font-semibold">{todayInfo.month}</p>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-600">
              {todayInfo.full}
            </div>
          </button>
          <div className="mt-6 space-y-3">
            {upcomingHighlights.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                No tasks due today. Your department is aligned.
              </div>
            ) : (
              upcomingHighlights.map((item) => (
                <div
                  key={item.id}
                  className={`${DASHBOARD_CARD} flex items-start justify-between gap-3`}
                >
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{item.title}</p>
                    <p className="text-xs text-gray-500">
                      {item.type} • Due {formatDate(item.dueDate)}
                    </p>
                    {item.description && (
                      <p className="text-xs text-gray-400">{item.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate?.(item.route, item.params)}
                    className="text-sm font-medium text-blue-600 hover:text-blue-800"
                  >
                    Open
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <section className={DASHBOARD_SECTION}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm uppercase tracking-wide text-gray-500">Notifications</p>
              <h2 className="text-lg font-semibold text-gray-900">Latest alerts</h2>
            </div>
            <Bell className="h-5 w-5 text-blue-500" />
          </div>
          <div className="mt-4 space-y-3">
            {notificationsLoading ? (
              <SectionLoading />
            ) : hodNotifications.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                No notifications at the moment.
              </div>
            ) : (
              hodNotifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`${DASHBOARD_CARD} text-sm`}
                >
                  <p className="font-semibold text-gray-900">
                    {notification.title || 'Notification'}
                  </p>
                  <p className="text-xs text-gray-500 line-clamp-2">
                    {notification.description || notification.data?.message || 'No details provided.'}
                  </p>
                  <p className="mt-2 text-[11px] uppercase tracking-wide text-gray-400">
                    {notification.timestamp
                      ? new Date(notification.timestamp).toLocaleString()
                      : 'Just now'}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className={DASHBOARD_SECTION}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-wide text-gray-500">Analytics</p>
            <h2 className="text-lg font-semibold text-gray-900">Department insights</h2>
          </div>
          <BarChart3 className="h-5 w-5 text-purple-500" />
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {analyticsInsights.map((insight) => (
            <div
              key={insight.id}
              className={`${DASHBOARD_CARD} text-left shadow-sm`}
            >
              <p className="text-xs uppercase text-gray-500">{insight.label}</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{insight.metric}</p>
              <p className="text-xs text-gray-500">{insight.detail}</p>
            </div>
          ))}
        </div>
      </section>

    </HodPageShell>
  );
};
