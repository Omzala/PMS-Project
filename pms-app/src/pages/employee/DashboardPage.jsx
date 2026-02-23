import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bell, Calendar, CalendarClock, Layers, LayoutDashboard, ListTodo, Loader2, MessageSquare, RefreshCcw } from 'lucide-react';
import EmployeePageShell, { EmployeeSection } from '../../components/shared/EmployeePageShell';
import { assignmentAPI, handleAPIError, notificationsAPI, taskAPI } from '../../services/api';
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
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const formatTime = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
};

const derivePriorityFromWeight = (weight = 0) => {
  if (Number(weight) >= 30) return "High";
  if (Number(weight) >= 15) return "Medium";
  return "Low";
};

const normalizeAssignments = (items = []) =>
  items.map((assignment) => {
    const totalKpis = assignment?.kpis?.length || 0;
    const completedKpis = assignment?.kpis?.filter((kpi) => {
      const status = (kpi?.kpiId?.status || kpi?.status || "").toLowerCase();
      return status === "completed";
    }).length;
    const progress = totalKpis ? Math.round((completedKpis / totalKpis) * 100) : 0;

    return {
      id: assignment?._id,
      name: assignment?.kraId?.name || assignment?.kraId?.title || "KRA",
      description: assignment?.kraId?.description || "No description provided.",
      status: assignment?.kraId?.status || "Assigned",
      priority: assignment?.kraId?.priority || derivePriorityFromWeight(assignment?.kraWeightage),
      dueDate: assignment?.dueDate,
      weightage: Number(assignment?.kraWeightage || 0),
      updatedAt: assignment?.updatedAt || assignment?.createdAt,
      totalKpis,
      completedKpis,
      progress,
    };
  });

const normalizeTasks = (items = [], userId) =>
  items.map((task) => {
    const assignedTo = task?.assignedTo?._id || task?.assignedTo;
    const assignedBy = task?.assignedBy?._id || task?.assignedBy;
    const isSelfAssigned =
      userId && assignedTo && assignedBy && String(assignedTo) === String(userId) && String(assignedBy) === String(userId);

    return {
      id: task?._id,
      name: task?.name || task?.title || "Task",
      status: task?.status || "Pending",
      priority: task?.priority || "Medium",
      dueDate: task?.dueDate,
      progress: Number(task?.progress || 0),
      updatedAt: task?.updatedAt || task?.createdAt,
      isSelfAssigned,
    };
  });

const normalizeReviewNotifications = (items = []) =>
  items
    .filter((notification) => {
      const type = notification?.type?.toLowerCase() || "";
      const category = notification?.category?.toLowerCase() || "";
      return type.includes("review") || category === "reviews";
    })
    .map((notification) => ({
      id: notification?.id,
      title: notification?.title || "Review",
      description: notification?.description,
      dueDate: notification?.data?.dueDate || notification?.timestamp,
      status: notification?.data?.status || "Pending",
      timestamp: notification?.timestamp,
    }));

const statusTone = {
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Active: "bg-blue-50 text-blue-700 border-blue-200",
  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  Overdue: "bg-rose-50 text-rose-700 border-rose-200",
};

const priorityTone = {
  High: "bg-rose-50 text-rose-700 border-rose-200",
  Medium: "bg-amber-50 text-amber-700 border-amber-200",
  Low: "bg-blue-50 text-blue-700 border-blue-200",
};

const SectionLoading = () => (
  <div className="flex items-center gap-2 rounded-lg border border-dashed border-gray-200 p-6 text-sm text-gray-500">
    <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
    Loading latest data...
  </div>
);

export const DashboardPage = ({ onNavigate, user }) => {
  const userId = user?._id;
  const [assignments, setAssignments] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState({ assignments: true, tasks: true, reviews: true });
  const [errors, setErrors] = useState({ assignments: null, tasks: null, reviews: null });
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchDashboard = useCallback(async () => {
    if (!userId) return;

    setIsRefreshing(true);
    setLoading({ assignments: true, tasks: true, reviews: true });
    setErrors({ assignments: null, tasks: null, reviews: null });

    const [assignmentRes, taskRes, notificationRes] = await Promise.allSettled([
      assignmentAPI.listMine(),
      taskAPI.byUser(userId),
      notificationsAPI.listEmployee(),
    ]);

    if (assignmentRes.status === "fulfilled") {
      setAssignments(normalizeAssignments(assignmentRes.value?.data?.assignments || []));
    } else {
      setAssignments([]);
      setErrors((prev) => ({ ...prev, assignments: handleAPIError(assignmentRes.reason) }));
    }
    setLoading((prev) => ({ ...prev, assignments: false }));

    if (taskRes.status === "fulfilled") {
      setTasks(normalizeTasks(taskRes.value?.data?.tasks || [], userId));
    } else {
      setTasks([]);
      setErrors((prev) => ({ ...prev, tasks: handleAPIError(taskRes.reason) }));
    }
    setLoading((prev) => ({ ...prev, tasks: false }));

    if (notificationRes.status === "fulfilled") {
      const allNotifications = notificationRes.value?.data?.notifications || [];
      setNotifications(allNotifications);
      setReviews(normalizeReviewNotifications(allNotifications));
    } else {
      setNotifications([]);
      setReviews([]);
      setErrors((prev) => ({ ...prev, reviews: handleAPIError(notificationRes.reason) }));
    }
    setLoading((prev) => ({ ...prev, reviews: false }));

    setIsRefreshing(false);
  }, [userId]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const featuredAssignments = useMemo(() => {
    if (!assignments.length) return [];
    return [...assignments]
      .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
      .slice(0, 3);
  }, [assignments]);

  const recentTasks = useMemo(() => {
    if (!tasks.length) return [];
    return [...tasks]
      .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
      .slice(0, 3);
  }, [tasks]);

  const topNotifications = useMemo(() => {
    if (!notifications.length) return [];
    return [...notifications]
      .sort(
        (a, b) =>
          new Date(b.timestamp || b.updatedAt || b.createdAt || 0) -
          new Date(a.timestamp || a.updatedAt || a.createdAt || 0)
      )
      .slice(0, 3);
  }, [notifications]);

  const readNotificationIds = useMemo(() => {
    const entries = (user?.readNotifications || [])
      .map((value) => (value ? value.toString() : null))
      .filter(Boolean);
    return new Set(entries);
  }, [user]);

  const unreadNotificationCount = useMemo(() => {
    if (!notifications.length) return 0;

    return notifications.reduce((count, notification) => {
      const notificationId = String(notification?.id ?? notification?._id ?? "");
      const isMarkedRead =
        Boolean(notification?.read) || (notificationId && readNotificationIds.has(notificationId));

      return isMarkedRead ? count : count + 1;
    }, 0);
  }, [notifications, readNotificationIds]);

  const todayInfo = useMemo(() => {
    const today = new Date();
    return {
      weekday: today.toLocaleDateString(undefined, { weekday: "long" }),
      month: today.toLocaleDateString(undefined, { month: "long" }),
      day: today.toLocaleDateString(undefined, { day: "numeric" }),
      full: today.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }),
    };
  }, []);

  const upcomingItems = useMemo(() => {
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
      if (assignment.dueDate && isDueToday(assignment.dueDate)) {
        entries.push({
          id: `kra-${assignment.id}`,
          title: assignment.name,
          dueDate: assignment.dueDate,
          type: "KRA",
          route: "kras",
        });
      }
    });
    tasks.forEach((task) => {
      if (task.dueDate && isDueToday(task.dueDate)) {
        entries.push({
          id: `task-${task.id}`,
          title: task.name,
          dueDate: task.dueDate,
          type: "Task",
          route: "tasks",
        });
      }
    });
    reviews.forEach((review) => {
      if (review.dueDate && isDueToday(review.dueDate)) {
        entries.push({
          id: `review-${review.id}`,
          title: review.title,
          dueDate: review.dueDate,
          type: "Review",
          route: "reviews",
        });
      }
    });

    return entries
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 3);
  }, [assignments, tasks, reviews]);

  const attentionItems = useMemo(() => {
    const alerts = [];

    assignments
      .filter((assignment) => assignment.progress < 100)
      .forEach((assignment) => {
        alerts.push({
          id: `attention-kra-${assignment.id}`,
          title: assignment.name,
          description: `${assignment.progress}% complete • ${assignment.completedKpis}/${assignment.totalKpis} KPIs closed`,
          icon: Layers,
          iconClasses: "mt-1 h-5 w-5 text-blue-500",
          actionLabel: "Update",
          actionClasses:
            "bg-transparent p-0 text-sm font-medium text-blue-600 transition-colors hover:text-blue-800 focus:outline-none focus-visible:ring-0",
          actionRoute: "kras",
        });
      });

    tasks
      .filter((task) => task.status !== "Completed")
      .forEach((task) => {
        alerts.push({
          id: `attention-task-${task.id}`,
          title: task.name,
          description: `${task.progress}% complete${task.dueDate ? ` • due ${formatDate(task.dueDate)}` : ""}`,
          icon: ListTodo,
          iconClasses: "mt-1 h-5 w-5 text-emerald-600",
          actionLabel: "Open",
          actionClasses:
            "bg-transparent p-0 text-sm font-medium text-emerald-600 transition-colors hover:text-emerald-800 focus:outline-none focus-visible:ring-0",
          actionRoute: "tasks",
          actionParams: { focusTaskId: task.id },
        });
      });

    reviews.forEach((review) => {
      alerts.push({
        id: `attention-review-${review.id}`,
        title: review.title,
        description: review.dueDate ? `Due ${formatDate(review.dueDate)}` : "Awaiting due date",
        icon: MessageSquare,
        iconClasses: "mt-1 h-5 w-5 text-purple-600",
        actionLabel: "Review",
        actionClasses:
          "bg-transparent p-0 text-sm font-medium text-purple-600 transition-colors hover:text-purple-800 focus:outline-none focus-visible:ring-0",
        actionRoute: "reviews",
      });
    });

    return alerts.slice(0, 3);
  }, [assignments, tasks, reviews]);

  const kraSummary = useMemo(() => {
    const total = assignments.length;
    const weightageUsed = assignments.reduce((sum, item) => sum + (item.weightage || 0), 0);
    return { total, weightageUsed };
  }, [assignments]);

  const taskSummary = useMemo(() => {
    const totalCount = tasks.length;
    return { totalCount };
  }, [tasks]);

  const reviewSummary = useMemo(() => {
    const pending = reviews.length;
    const nextDue = reviews
      .filter((review) => review.dueDate)
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0];
    return { pending, nextDue: nextDue?.dueDate || null };
  }, [reviews]);

  const widgetCards = [
    {
      id: "kras",
      title: "Assigned KRAs",
      value: kraSummary.total,
      meta:
        kraSummary.weightageUsed > 0
          ? `${Math.round(kraSummary.weightageUsed)}% of workload mapped`
          : "No workload assigned yet",
      icon: Layers,
      accent: "bg-gradient-to-br from-indigo-500 to-indigo-600 text-white",
      route: "kras",
      loading: loading.assignments,
    },
    {
      id: "tasks",
      title: "My Tasks",
      value: taskSummary.totalCount,
      meta:
        taskSummary.totalCount > 0
          ? "Keep your tasks on track"
          : "No tasks assigned yet",
      icon: ListTodo,
      accent: "bg-gradient-to-br from-emerald-500 to-teal-500 text-white",
      route: "tasks",
      loading: loading.tasks,
    },
    {
      id: "reviews",
      title: "Pending Reviews",
      value: reviewSummary.pending,
      meta: reviewSummary.nextDue ? `Next due ${formatDate(reviewSummary.nextDue)}` : "You're up to date",
      icon: MessageSquare,
      accent: "bg-gradient-to-br from-purple-500 to-pink-500 text-white",
      route: "reviews",
      loading: loading.reviews,
    },
  ];

  const handleRefresh = () => {
    if (!isRefreshing) {
      fetchDashboard();
    }
  };

  return (
    <EmployeePageShell
      title={`Welcome back${user?.firstName ? `, ${user.firstName}` : ''}!`}
      subtitle="TEAM MEMBER OVERVIEW"
      description={(todayInfo.full || 'Stay on top of your goals') + ' - track assignments, tasks, and reviews in one view.'}
      icon={LayoutDashboard}
      actions={
        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-100 bg-blue-600/90 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isRefreshing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Refreshing
            </>
          ) : (
            <>
              <RefreshCcw className="h-4 w-4" />
              Refresh data
            </>
          )}
        </button>
      }
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {widgetCards.map((card) => (
          <button
            key={card.id}
            onClick={() => onNavigate(card.route)}
            className={DASHBOARD_SUMMARY_CARD}
          >
            <div className="flex items-center gap-4">
              <div className={`rounded-2xl p-3 ${card.accent}`}>
                <card.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">{card.title}</p>
                <div className="flex items-center gap-2">
                  {card.loading ? (
                    <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                  ) : (
                    <p className="text-2xl font-semibold text-gray-900">{card.value ?? 0}</p>
                  )}
                </div>
                <p className="text-xs text-gray-500">{card.meta}</p>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 text-gray-400 transition group-hover:text-gray-600" />
          </button>
        ))}
      </div>

      <div className="space-y-6">
        <EmployeeSection>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-black">KRAs in focus</h2>
              <p className="text-sm text-gray-500">
                Tracking {assignments.length} KRAs • {kraSummary.weightageUsed}% of your workload
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("kras")}
              className="inline-flex items-center gap-1 bg-transparent p-0 text-sm font-medium text-blue-600 transition-colors hover:text-blue-800 focus:outline-none focus-visible:ring-0"
            >
              View KRAs
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {errors.assignments && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {errors.assignments}
              </div>
            )}
            {loading.assignments ? (
              <SectionLoading />
            ) : assignments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                No KRAs assigned yet. Once your manager assigns one, it will appear here.
              </div>
            ) : (
              featuredAssignments.map((assignment) => {
                const statusLabel = assignment.status.replace(/_/g, " ");
                const statusClass = statusTone[assignment.status] || statusTone.Active;
                const priorityClass = priorityTone[assignment.priority] || priorityTone.Medium;

                return (
                  <div key={assignment.id} className={`${DASHBOARD_CARD} p-5 shadow-sm`}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-base font-semibold text-gray-900">{assignment.name}</p>
                        <p className="text-sm text-gray-600 line-clamp-2">{assignment.description}</p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs font-semibold">
                        <span className={`inline-flex h-7 items-center justify-center rounded-full border px-3 ${statusClass}`}>
                          {statusLabel}
                        </span>
                        <span className={`inline-flex h-7 items-center justify-center rounded-full border px-3 ${priorityClass}`}>
                          {assignment.priority} priority
                        </span>
                        <span className="inline-flex h-7 items-center justify-center rounded-full border border-gray-200 bg-white px-3 text-gray-700">
                          {assignment.weightage}% load
                        </span>
                        {assignment.dueDate && (
                          <span className="inline-flex h-7 items-center justify-center rounded-full border border-gray-200 bg-white px-3 text-gray-600">
                            Due {formatDate(assignment.dueDate)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </EmployeeSection>

        <EmployeeSection>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-black">Recent Tasks</h2>
              <p className="text-sm text-gray-500">All tasks assigned to you</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("tasks")}
              className="inline-flex items-center gap-1 bg-transparent p-0 text-sm font-medium text-blue-600 transition-colors hover:text-blue-800 focus:outline-none focus-visible:ring-0"
            >
              Go to tasks
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {errors.tasks && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {errors.tasks}
              </div>
            )}
            {loading.tasks ? (
              <SectionLoading />
            ) : tasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                You have no tasks assigned yet.
              </div>
            ) : (
              recentTasks.map((task) => {
                const statusClass = statusTone[task.status] || statusTone.Pending;
                const priorityClass = priorityTone[task.priority] || priorityTone.Medium;

                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onNavigate('tasks', { focusTaskId: task.id })}
                    className={`${DASHBOARD_CARD} w-full text-left p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-gray-200`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{task.name}</p>
                        {task.dueDate ? (
                          <p className="text-xs text-gray-500">Due {formatDate(task.dueDate)}</p>
                        ) : (
                          <p className="text-xs text-gray-400">No due date</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs font-semibold">
                        <span className={`inline-flex h-7 items-center justify-center rounded-full border px-3 ${statusClass}`}>{task.status}</span>
                        <span className={`inline-flex h-7 items-center justify-center rounded-full border px-3 ${priorityClass}`}>
                          {task.priority} priority
                        </span>
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>Progress</span>
                        <span className="font-semibold text-gray-700">{task.progress}%</span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-gray-100">
                        <div
                          className="h-2 rounded-full bg-emerald-500"
                          style={{ width: `${task.progress}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </EmployeeSection>
      </div>



      <div className="grid gap-6 lg:grid-cols-2">
        <EmployeeSection className={DASHBOARD_SECTION}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-black">Notifications</h2>
              <p className="text-sm text-gray-500">Latest updates from your workspace</p>
            </div>
            <div className="flex items-center gap-3">
              {unreadNotificationCount > 0 && (
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-sm font-semibold text-blue-600">
                  {unreadNotificationCount}
                </div>
              )}
              <button
                type="button"
                onClick={() => onNavigate("notifications")}
                className="inline-flex items-center gap-1 bg-transparent p-0 text-sm font-medium text-blue-600 transition-colors hover:text-blue-800 focus:outline-none focus-visible:ring-0"
              >
                View all
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {loading.reviews ? (
              <SectionLoading />
            ) : topNotifications.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                No notifications at the moment.
              </div>
            ) : (
              topNotifications.map((notification) => {
                const notificationId = notification.id || notification._id;
                const title = notification.title || notification.data?.title || "Notification";
                const description =
                  notification.description || notification.data?.message || "No additional details.";
                const timestamp = notification.timestamp || notification.updatedAt || notification.createdAt;
                const dateLabel = formatDate(timestamp);
                const timeLabel = formatTime(timestamp);

                return (
                  <div key={notificationId} className={`${DASHBOARD_CARD} flex items-start gap-3 p-4`}>
                    <div className="rounded-2xl bg-blue-50 p-3 text-blue-600">
                      <Bell className="h-5 w-5" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-gray-900">{title}</p>
                      <p className="text-xs text-gray-500 line-clamp-2">{description}</p>
                      <p className="mt-2 text-[11px] uppercase tracking-wide text-gray-400">
                        {dateLabel ? `${dateLabel}${timeLabel ? ` • ${timeLabel}` : ""}` : "Just now"}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </EmployeeSection>

        <EmployeeSection>
          <button
            type="button"
            onClick={() => onNavigate("calendar")}
            className="w-full rounded-2xl border border-transparent bg-transparent p-0 text-left transition hover:border-blue-100 focus:border-blue-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
          >
            <div className="flex items-center justify-between p-4 pb-0">
              <div>
                <p className="text-sm uppercase tracking-wide text-gray-500">Today</p>
                <p className="text-3xl font-bold text-black">{todayInfo.day}</p>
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
            {upcomingItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                No tasks due today.
              </div>
            ) : (
              upcomingItems.map((item) => (
                <div
                  key={item.id}
                  className={`${DASHBOARD_CARD} flex items-start justify-between gap-3 p-4`}
                >
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{item.title}</p>
                    <p className="text-xs text-gray-500">
                      {item.type} • Due {formatDate(item.dueDate)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.route)}
                    className="bg-transparent p-0 text-sm font-medium text-blue-600 transition-colors hover:text-blue-800 focus:outline-none focus-visible:ring-0"
                  >
                    Open
                  </button>
                </div>
              ))
            )}
          </div>
        </EmployeeSection>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <EmployeeSection className={DASHBOARD_SECTION}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-black">Pending reviews</h2>
              <p className="text-sm text-gray-500">Stay ahead on evaluation cycles</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("reviews")}
              className="inline-flex items-center gap-1 bg-transparent p-0 text-sm font-medium text-blue-600 transition-colors hover:text-blue-800 focus:outline-none focus-visible:ring-0"
            >
              Go to reviews
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {errors.reviews && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {errors.reviews}
              </div>
            )}
            {loading.reviews ? (
              <SectionLoading />
            ) : reviews.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                No pending reviews for now. You are all caught up!
              </div>
            ) : (
              reviews.slice(0, 3).map((review) => {
                const statusClass = statusTone[review.status] || statusTone.Pending;
                return (
                  <div key={review.id} className={`${DASHBOARD_CARD} p-4`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{review.title}</p>
                        <p className="text-xs text-gray-500">{review.description}</p>
                      </div>
                      <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${statusClass}`}>
                        {review.status}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-gray-500">
                      <CalendarClock className="h-4 w-4 text-gray-400" />
                      {review.dueDate ? `Due ${formatDate(review.dueDate)}` : "Awaiting schedule"}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </EmployeeSection>

        <EmployeeSection>
          <h2 className="text-lg font-semibold text-black">What needs your attention?</h2>
          <p className="text-sm text-gray-500">Quick alerts from across your work items</p>
          <div className="mt-4 space-y-3">
            {attentionItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                No alerts at the moment. Relax and focus on your priorities.
              </div>
            ) : (
              attentionItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    className={`${DASHBOARD_CARD} flex items-start gap-3 p-4`}
                  >
                    <Icon className={item.iconClasses} />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-gray-900">{item.title}</p>
                      <p className="text-sm text-gray-600">{item.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.actionRoute, item.actionParams)}
                      className={item.actionClasses}
                    >
                      {item.actionLabel}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </EmployeeSection>
      </div>
    </EmployeePageShell>
  );
};
