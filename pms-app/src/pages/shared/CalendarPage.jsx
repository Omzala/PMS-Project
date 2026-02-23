import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ListChecks,
  Loader2,
  RefreshCcw,
  RotateCcw,
  Users,
} from 'lucide-react';
import HodPageShell, { HodSection } from '../../components/shared/HodPageShell';
import EmployeePageShell, { EmployeeSection } from '../../components/shared/EmployeePageShell';
import api, { kpiAPI, taskAPI, userAPI } from '../../services/api';

const EVENT_META = {
  task_due: {
    indicator: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    cardContainer: 'border-amber-100 bg-amber-50/70',
    label: 'Task due',
  },
  task_assigned: {
    indicator: 'bg-blue-500',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    cardContainer: 'border-blue-100 bg-blue-50/70',
    label: 'Task assigned',
  },
  task_reassigned: {
    indicator: 'bg-rose-500',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    cardContainer: 'border-rose-100 bg-rose-50/70',
    label: 'Task reassigned',
  },
  task_completed: {
    indicator: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cardContainer: 'border-emerald-100 bg-emerald-50/70',
    label: 'Task completed',
  },
  kpi_completed: {
    indicator: 'bg-violet-500',
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
    cardContainer: 'border-violet-100 bg-violet-50/70',
    label: 'KPI completed',
  },
};

const STATUS_FILTERS = [
  { label: 'All events', value: 'all' },
  ...Object.entries(EVENT_META).map(([key, meta]) => ({
    label: meta.label,
    value: key,
  })),
];

const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthFormatter = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const dateFormatter = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const shortDateFormatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

const normalizeApiArray = (payload, nestedKey) => {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (nestedKey && Array.isArray(payload[nestedKey])) return payload[nestedKey];
  if (Array.isArray(payload.data)) return payload.data;
  if (payload.data && nestedKey && Array.isArray(payload.data[nestedKey])) {
    return payload.data[nestedKey];
  }
  if (payload.data) {
    return normalizeApiArray(payload.data, nestedKey);
  }
  return [];
};

const extractEntityId = (entity) => {
  if (!entity) return '';
  if (typeof entity === 'string') return entity;
  if (typeof entity === 'object' && entity._id) return entity._id;
  return '';
};

const getUserDisplayName = (user, fallback = 'Unnamed team member') => {
  if (!user) return fallback;
  if (typeof user === 'string') return user;
  const parts = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  if (parts) return parts;
  if (user.fullName) return user.fullName;
  if (user.email) return user.email;
  return fallback;
};

const formatDateKey = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const toDateFromKey = (key) => {
  if (!key) return null;
  const [year, month, day] = key.split('-').map((segment) => Number(segment));
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
};

const buildCalendarMatrix = (activeDate) => {
  const startOfMonth = new Date(activeDate.getFullYear(), activeDate.getMonth(), 1);
  const startOffset = startOfMonth.getDay();
  const gridStart = new Date(startOfMonth);
  gridStart.setDate(startOfMonth.getDate() - startOffset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });
};

const pushEvent = (map, dateKey, event) => {
  if (!dateKey) return;
  if (!map[dateKey]) {
    map[dateKey] = [];
  }
  map[dateKey].push(event);
};

const EventRow = ({ event, onOpen }) => {
  const meta = EVENT_META[event.type] || {};
  const isTaskEvent = event.entityType === 'task';
  const isKpiEvent = event.type === 'kpi_completed';

  const containerClasses = [
    'rounded-2xl border p-4 shadow-sm',
    meta.cardContainer || 'border-gray-100 bg-white/90',
  ].join(' ');

  return (
    <div className={containerClasses}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${meta.badge}`}
          >
            {meta.label || 'Event'}
          </span>
          <p className="text-sm font-semibold text-gray-900">{event.title}</p>
        </div>
        {isTaskEvent && (
          <span className="inline-flex items-center rounded-full border border-gray-100 bg-gray-50 px-2 py-0.5 text-xs font-medium text-gray-600">
            {event.raw?.progress ?? 0}% · {(event.raw?.status || '').toUpperCase()}
          </span>
        )}
        {isKpiEvent && (
          <span className="inline-flex items-center rounded-full border border-violet-100 bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">
            {(event.raw?.status || 'Completed').toUpperCase()}
          </span>
        )}
      </div>

      <div className="mt-2 text-sm text-gray-600 space-y-1">
        {event.description && <p>{event.description}</p>}
        <p>
          <span className="text-gray-500">Owner:</span> {event.ownerName}
        </p>
        {event.meta && event.meta.dueDate && (
          <p>
            <span className="text-gray-500">Due:</span>{' '}
            {new Date(event.meta.dueDate).toLocaleDateString()}
          </p>
        )}
        {event.meta && event.meta.kraTitle && (
          <p>
            <span className="text-gray-500">KRA:</span> {event.meta.kraTitle}
          </p>
        )}
        {isTaskEvent && (
          <p className="flex items-center gap-1">
            <RotateCcw size={14} className="text-gray-400" />
            Updated {new Date(event.raw.updatedAt || event.raw.createdAt).toLocaleString()}
          </p>
        )}
        {isKpiEvent && (
          <p className="flex items-center gap-1">
            <CheckCircle2 size={14} className="text-violet-500" />
            Completed{' '}
            {new Date(event.meta.completedAt || event.dateKey).toLocaleDateString()}
          </p>
        )}
      </div>


    </div>
  );
};

const Legend = () => (
  <div className="flex flex-wrap gap-3 text-xs text-gray-600">
    {Object.entries(EVENT_META).map(([key, meta]) => (
      <span key={key} className="inline-flex items-center gap-1">
        <span className={`h-2 w-2 rounded-full ${meta.indicator}`} />
        {meta.label}
      </span>
    ))}
  </div>
);

const CalendarPage = ({ user, onNavigate = () => { }, layout = 'default' }) => {
  const roleLabel = (user?.role || user?.roleId?.name || user?.roleId || '').toString();
  const normalizedRole = roleLabel.trim().toLowerCase();
  const isAdmin = normalizedRole.includes('admin');
  const isHod =
    normalizedRole === 'hod' || normalizedRole.includes('hod') || normalizedRole === 'manager';
  const isEmployee = !isAdmin && !isHod;
  const userDepartmentId =
    extractEntityId(user?.departmentId) ||
    extractEntityId(user?.department) ||
    '';
  const userDepartmentName =
    user?.departmentId?.name ||
    user?.departmentName ||
    (typeof user?.department === 'string' ? user.department : user?.department?.name) ||
    '';
  const baseEmployeeId = extractEntityId(user);

  const employeeId = extractEntityId(user);
  const departmentId =
    extractEntityId(user?.departmentId) ||
    extractEntityId(user?.department) ||
    '';
  const canViewTeamCalendar = isAdmin || normalizedRole === 'manager' || normalizedRole === 'hod';
  const useHodLayout = layout === 'hod';

  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState(() => formatDateKey(new Date()));
  const [tasks, setTasks] = useState([]);
  const [kpis, setKpis] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [employeeFilter, setEmployeeFilter] = useState(() =>
    isEmployee ? baseEmployeeId || '' : 'all'
  );
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState('month');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);


  useEffect(() => {
    if (canViewTeamCalendar) {
      setEmployeeFilter((prev) => prev || 'all');
      return;
    }
    const enforcedId = employeeId || 'all';
    setEmployeeFilter((prev) => (prev === enforcedId ? prev : enforcedId));
  }, [canViewTeamCalendar, employeeId]);
  const [departments, setDepartments] = useState([]);
  const [departmentFilter, setDepartmentFilter] = useState(() =>
    isAdmin ? '' : userDepartmentId
  );


  const todayKey = formatDateKey(new Date());

  useEffect(() => {
    if (!isAdmin) return;
    let isMounted = true;
    api
      .get('/departments')
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res?.data?.departments) ? res.data.departments : [];
        setDepartments(list);
        setDepartmentFilter((prev) => prev || list[0]?._id || '');
      })
      .catch((err) => console.error('Failed to load departments', err));
    return () => {
      isMounted = false;
    };
  }, [isAdmin]);

  const fetchData = useCallback(
    async ({ silent = false } = {}) => {
      if (isEmployee && !employeeId && !canViewTeamCalendar) {
        setTasks([]);
        setKpis([]);
        setTeamMembers([user].filter(Boolean));
        if (!silent) {
          setLoading(false);
        }
        return;
      }

      if (isAdmin && !departmentFilter) {
        setTeamMembers([]);
        setTasks([]);
        setKpis([]);
        setError('');
        if (!silent) {
          setLoading(false);
        }
        return;
      }

      if (!silent) {
        setLoading(true);
        setError('');
      }

      try {
        let teamList = [];
        if (isEmployee) {
          teamList = [user].filter(Boolean);
        } else if (departmentFilter) {
          const teamResponse = await userAPI.getNamesByDepartment(departmentFilter);
          teamList = normalizeApiArray(teamResponse.data, 'users');
        }

        setTeamMembers(teamList);

        const availableIds = teamList
          .map((member) => extractEntityId(member))
          .filter(Boolean);

        let resolvedEmployeeFilter = isEmployee ? employeeId : employeeFilter || 'all';

        if (isEmployee) {
          if (resolvedEmployeeFilter !== employeeId) {
            resolvedEmployeeFilter = employeeId || '';
            setEmployeeFilter(resolvedEmployeeFilter);
          }
        } else {
          if (!resolvedEmployeeFilter) {
            const fallback = availableIds[0] || 'all';
            resolvedEmployeeFilter = fallback;
            setEmployeeFilter(fallback);
          } else if (resolvedEmployeeFilter !== 'all' && !availableIds.includes(resolvedEmployeeFilter)) {
            const fallback = availableIds[0] || 'all';
            resolvedEmployeeFilter = fallback;
            setEmployeeFilter(fallback);
          } else if (resolvedEmployeeFilter === 'all' && employeeFilter !== 'all') {
            setEmployeeFilter('all');
          }
        }

        const shouldMergeAll = !isEmployee && resolvedEmployeeFilter === 'all';
        const targetIds = shouldMergeAll
          ? availableIds
          : resolvedEmployeeFilter
            ? [resolvedEmployeeFilter]
            : [];

        let tasksData = [];
        let kpiData = [];

        if (shouldMergeAll) {
          if (departmentFilter) {
            const tasksResponse = await taskAPI.list({ departmentId: departmentFilter });
            tasksData = normalizeApiArray(tasksResponse.data, 'tasks');

            if (targetIds.length) {
              const kpiResponses = await Promise.all(
                targetIds.map((id) => kpiAPI.list({ userId: id }))
              );
              kpiData = kpiResponses.flatMap((res) => normalizeApiArray(res.data, 'kpis'));
            }
          } else {
            tasksData = [];
            kpiData = [];
          }
        } else if (targetIds.length) {
          const [tasksResponse, kpisResponse] = await Promise.all([
            taskAPI.list({ assignedTo: targetIds[0] }),
            kpiAPI.list({ userId: targetIds[0] }),
          ]);
          tasksData = normalizeApiArray(tasksResponse.data, 'tasks');
          kpiData = normalizeApiArray(kpisResponse.data, 'kpis');
        }

        setTasks(tasksData);
        setKpis(kpiData);
        setError('');
      } catch (err) {
        console.error('Calendar data fetch failed', err);
        setError('Unable to load calendar data right now.');
        setTasks([]);
        setKpis([]);
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [canViewTeamCalendar, departmentFilter, employeeFilter, employeeId, isAdmin, isEmployee, user]
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const selectedDepartmentName = useMemo(() => {
    if (departmentFilter) {
      const found = departments.find((dept) => dept._id === departmentFilter);
      if (found) return found.name || found.title || '';
    }
    return userDepartmentName;
  }, [departmentFilter, departments, userDepartmentName]);

  const employeeOptions = useMemo(() => {
    const pool = isEmployee ? [user] : teamMembers;
    const unique = [];
    pool.forEach((member) => {
      if (!member) return;
      const id = extractEntityId(member);
      if (!id) return;
      if (unique.some((entry) => entry.value === id)) return;
      const departmentLabel =
        member?.departmentId?.name || member?.departmentName || selectedDepartmentName;
      unique.push({
        value: id,
        label: `${getUserDisplayName(member)}${departmentLabel ? ` · ${departmentLabel}` : ''}`,
      });
    });
    if (isEmployee && unique.length === 0 && user) {
      unique.push({ value: employeeId, label: getUserDisplayName(user) });
    }
    return unique;
  }, [employeeId, isEmployee, selectedDepartmentName, teamMembers, user]);
  const employeeSelectDisabled = isEmployee || (isAdmin && !departmentId);

  const eventsByDate = useMemo(() => {
    const map = {};
    const safeTasks = Array.isArray(tasks) ? tasks : [];
    safeTasks.forEach((task) => {
      const taskId = task?._id || task?.id;
      const ownerId = extractEntityId(task?.assignedTo);
      const ownerName = getUserDisplayName(task?.assignedTo, getUserDisplayName(user));
      const title = task?.name || task?.title || 'Task';

      const dueKey = formatDateKey(task?.dueDate);
      pushEvent(map, dueKey, {
        id: `task_due_${taskId}`,
        type: 'task_due',
        entityType: 'task',
        entityId: taskId,
        ownerId,
        ownerName,
        title,
        dateKey: dueKey,
        meta: { dueDate: task?.dueDate },
        raw: task,
      });

      const assignedKey = formatDateKey(task?.createdAt);
      pushEvent(map, assignedKey, {
        id: `task_assigned_${taskId}`,
        type: 'task_assigned',
        entityType: 'task',
        entityId: taskId,
        ownerId,
        ownerName,
        title: `${title} assigned`,
        dateKey: assignedKey,
        meta: { dueDate: task?.dueDate },
        raw: task,
      });

      const reassignedKey = formatDateKey(task?.reassignedAt);
      if (task?.reassignedAt) {
        pushEvent(map, reassignedKey, {
          id: `task_reassigned_${taskId}`,
          type: 'task_reassigned',
          entityType: 'task',
          entityId: taskId,
          ownerId,
          ownerName,
          title: `${title} reassigned`,
          description: 'Task sent back for changes',
          dateKey: reassignedKey,
          meta: { dueDate: task?.dueDate },
          raw: task,
        });
      }

      const completedKey = (task?.status || '').toLowerCase() === 'completed'
        ? formatDateKey(task?.approvedAt || task?.updatedAt)
        : '';
      if (completedKey) {
        pushEvent(map, completedKey, {
          id: `task_completed_${taskId}`,
          type: 'task_completed',
          entityType: 'task',
          entityId: taskId,
          ownerId,
          ownerName,
          title: `${title} completed`,
          description: 'Task marked as complete',
          dateKey: completedKey,
          meta: { dueDate: task?.dueDate },
          raw: task,
        });
      }
    });

    const safeKpis = Array.isArray(kpis) ? kpis : [];
    safeKpis.forEach((kpi) => {
      const kpiId = kpi?._id || kpi?.id;
      const ownerId = extractEntityId(kpi?.assignedTo);
      const ownerName = getUserDisplayName(kpi?.assignedTo, getUserDisplayName(user));
      const status = (kpi?.status || '').toLowerCase();
      const completionSource = formatDateKey(kpi?.completedAt || kpi?.updatedAt);
      if (status === 'completed' && completionSource) {
        pushEvent(map, completionSource, {
          id: `kpi_completed_${kpiId}`,
          type: 'kpi_completed',
          entityType: 'kpi',
          entityId: kpiId,
          ownerId,
          ownerName,
          title: kpi?.name || kpi?.title || 'KPI',
          description: 'KPI marked as complete',
          dateKey: completionSource,
          meta: {
            kraTitle: kpi?.kraId?.title || kpi?.kraId?.name,
            completedAt: kpi?.completedAt || kpi?.updatedAt,
          },
          raw: kpi,
        });
      }
    });

    return map;
  }, [kpis, tasks, user]);

  const filterEventsForDate = useCallback(
    (dateKey) => {
      if (!dateKey) return [];
      const events = eventsByDate[dateKey] || [];
      const employeeFilterValue = employeeFilter;
      const statusFilterValue = statusFilter;

      return events.filter((event) => {
        const sameEmployee =
          employeeFilterValue === 'all' ||
          !employeeFilterValue ||
          (event.ownerId && event.ownerId === employeeFilterValue);

        if (!sameEmployee) return false;

        if (statusFilterValue === 'all') return true;
        const eventType = event.type;
        return eventType === statusFilterValue;
      });
    },
    [employeeFilter, eventsByDate, statusFilter]
  );

  const selectedEvents = useMemo(
    () => filterEventsForDate(selectedDateKey),
    [filterEventsForDate, selectedDateKey]
  );

  const calendarDays = useMemo(() => buildCalendarMatrix(currentMonth), [currentMonth]);
  const selectedDate = toDateFromKey(selectedDateKey);
  const selectedDateLabel = selectedDate ? dateFormatter.format(selectedDate) : 'Select a date';
  const weekStartDate = useMemo(() => {
    const base = selectedDate ? new Date(selectedDate) : new Date();
    const start = new Date(base);
    start.setDate(base.getDate() - base.getDay());
    start.setHours(0, 0, 0, 0);
    return start;
  }, [selectedDate]);
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = new Date(weekStartDate);
        date.setDate(weekStartDate.getDate() + index);
        return date;
      }),
    [weekStartDate]
  );
  const weekEndDate = useMemo(() => {
    const end = new Date(weekStartDate);
    end.setDate(weekStartDate.getDate() + 6);
    return end;
  }, [weekStartDate]);
  const daySummary = useMemo(() => {
    const tasksCount = selectedEvents.filter((event) => event.entityType === 'task').length;
    const kpiCount = selectedEvents.filter((event) => event.entityType === 'kpi').length;
    return [
      { label: 'Task events', value: tasksCount },
      { label: 'KPI events', value: kpiCount },
    ];
  }, [selectedEvents]);

  const shiftSelectedDate = useCallback(
    (days) => {
      const base = selectedDate ? new Date(selectedDate) : new Date();
      base.setDate(base.getDate() + days);
      const nextKey = formatDateKey(base);
      setSelectedDateKey(nextKey);
      setCurrentMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    },
    [selectedDate]
  );

  const handleMonthChange = (direction) => {
    setCurrentMonth((prev) => {
      const next = new Date(prev);
      next.setMonth(prev.getMonth() + direction);
      return next;
    });
  };

  const handleYearJump = (direction) => {
    setCurrentMonth((prev) => {
      const next = new Date(prev);
      next.setFullYear(prev.getFullYear() + direction);
      return next;
    });
  };

  const handleViewModeChange = useCallback((modeId) => {
    setViewMode(modeId);
    const now = new Date();
    const key = formatDateKey(now);
    setSelectedDateKey(key);
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
  }, []);

  const handleDateSelect = (date) => {
    const safeDate = new Date(date);
    setSelectedDateKey(formatDateKey(safeDate));
    setCurrentMonth(new Date(safeDate.getFullYear(), safeDate.getMonth(), 1));
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchData({ silent: true });
    setRefreshing(false);
  };

  const viewControls = (
    <div className="flex flex-wrap items-center gap-3">
      <div className="inline-flex rounded-2xl border border-gray-200 bg-white/80 p-1">
        {[
          { id: 'month', label: 'Month' },
          { id: 'week', label: 'Week' },
          { id: 'day', label: 'Day' },
        ].map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => handleViewModeChange(mode.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition ${viewMode === mode.id
              ? 'bg-blue-600 text-white shadow'
              : 'text-gray-600 hover:text-blue-600'
              }`}
          >
            {mode.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={handleRefresh}
        disabled={refreshing}
        className="inline-flex items-center gap-2 rounded-2xl border border-blue-100 bg-blue-600/90 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-70"
      >
        {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
        Refresh
      </button>
    </div>
  );

  const handleEventNavigation = useCallback(
    (event) => {
      if (!event) return;
      if (event.entityType === 'task') {
        onNavigate?.('tasks', { focusTaskId: event.entityId });
      } else if (event.entityType === 'kpi') {
        onNavigate?.('kras', { focusKpiId: event.entityId });
      }
    },
    [onNavigate]
  );

  const renderMonthPane = () => (
    <div className="rounded-3xl border border-gray-200 bg-white/90 p-4 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-gray-500">Viewing</p>
          <h2 className="text-xl font-semibold text-gray-900">{monthFormatter.format(currentMonth)}</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleYearJump(-1)}
            className="p-2 rounded-full border border-gray-200 text-gray-600 hover:text-blue-600"
            title="Previous year"
          >
            <RotateCcw className="h-4 w-4 -scale-x-100" />
          </button>
          <button
            type="button"
            onClick={() => handleMonthChange(-1)}
            className="p-2 rounded-full border border-gray-200 text-gray-600 hover:text-blue-600"
            title="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleMonthChange(1)}
            className="p-2 rounded-full border border-gray-200 text-gray-600 hover:text-blue-600"
            title="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleYearJump(1)}
            className="p-2 rounded-full border border-gray-200 text-gray-600 hover:text-blue-600"
            title="Next year"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-4">
        <Legend />
      </div>

      <div className="mt-4 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-gray-400">
        {weekdayLabels.map((day) => (
          <div key={day} className="py-2">{day}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-3">
        {calendarDays.map((date) => {
          const key = formatDateKey(date);
          const isCurrentMonth = date.getMonth() === currentMonth.getMonth();
          const isSelected = key === selectedDateKey;
          const isToday = key === todayKey;
          const dayEvents = eventsByDate[key] || [];
          const eventTypes = Array.from(new Set(dayEvents.map((event) => event.type)));
          const dateShapeClasses = [
            'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition',
            isSelected
              ? 'bg-blue-600 text-white border-blue-500 shadow'
              : isToday
                ? 'border-blue-500 text-blue-600 bg-blue-50'
                : isCurrentMonth
                  ? 'border-gray-200 text-gray-900 bg-white'
                  : 'border-gray-200 text-gray-400 bg-gray-50',
          ].join(' ');
          const containerBorder = isSelected
            ? 'border-blue-500 bg-blue-50/80 shadow'
            : isCurrentMonth
              ? 'border-gray-100 bg-white hover:border-blue-200'
              : 'border-gray-100 bg-gray-50 text-gray-400';

          return (
            <button
              key={key}
              type="button"
              onClick={() => handleDateSelect(date)}
              className={`relative flex flex-col rounded-3xl border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${containerBorder}`}
            >
              <div className="flex h-6 items-center justify-between text-sm font-semibold">
                <span className={dateShapeClasses}>{date.getDate()}</span>
                <span className="h-6 w-6" />
              </div>
              {isToday && (
                <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-[10px] font-black uppercase tracking-wide text-blue-600 shadow-inner">
                  T
                </span>
              )}
              <div className="mt-3 flex flex-wrap gap-1 min-h-[12px]">
                {eventTypes.map((type) => (
                  <span
                    key={type}
                    className={`h-2.5 w-2.5 rounded-full border border-white shadow-sm ${EVENT_META[type]?.indicator || 'bg-gray-300'}`}
                  />
                ))}
              </div>
              <p className="mt-2 text-[10px] font-medium text-gray-500 h-[14px]">
                {dayEvents.length > 0 ? `${dayEvents.length} item${dayEvents.length > 1 ? 's' : ''}` : '\u00a0'}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderWeekPane = () => (
    <div className="rounded-3xl border border-gray-200 bg-white/90 p-4 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-gray-500">Week view</p>
          <h2 className="text-xl font-semibold text-gray-900">
            {shortDateFormatter.format(weekStartDate)} – {shortDateFormatter.format(weekEndDate)}
          </h2>
          <p className="text-xs text-gray-500">Tap a day to focus on its events.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftSelectedDate(-7)}
            className="p-2 rounded-full border border-gray-200 text-gray-600 hover:text-blue-600"
            title="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => shiftSelectedDate(7)}
            className="p-2 rounded-full border border-gray-200 text-gray-600 hover:text-blue-600"
            title="Next week"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {weekDays.map((day) => {
          const key = formatDateKey(day);
          const events = filterEventsForDate(key);
          const taskCount = events.filter((event) => event.entityType === 'task').length;
          const kpiCount = events.filter((event) => event.entityType === 'kpi').length;
          const isSelected = key === selectedDateKey;
          const isToday = key === todayKey;
          const indicators = events.reduce((acc, event) => {
            const meta = EVENT_META[event.type];
            if (!meta) return acc;
            if (!acc.includes(meta.indicator)) {
              acc.push(meta.indicator);
            }
            return acc;
          }, []);

          return (
            <button
              key={key}
              type="button"
              onClick={() => handleDateSelect(day)}
              className={`relative w-full rounded-2xl border px-3 py-3 text-left transition ${isSelected
                ? 'border-blue-400 bg-blue-50 shadow-sm'
                : 'border-gray-100 bg-white hover:border-blue-200'
                }`}
            >
              <div className="flex items-center justify-between text-sm font-semibold text-gray-900">
                <span>
                  {weekdayLabels[day.getDay()]}, {shortDateFormatter.format(day)}
                </span>
                <span className="text-xs text-gray-500 flex items-center gap-2">
                  <span>{events.length} events</span>
                </span>
              </div>
              {isToday && (
                <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-[10px] font-black uppercase tracking-wide text-blue-600 shadow-inner">
                  T
                </span>
              )}
              <div className="mt-2 text-xs text-gray-600 flex flex-wrap items-center gap-3">
                <span>{taskCount} task{taskCount === 1 ? '' : 's'}</span>
                <span>{kpiCount} KPI{kpiCount === 1 ? '' : 's'}</span>
                <span className="flex items-center gap-1">
                  {indicators.map((indicator, index) => (
                    <span
                      key={`${key}-${indicator}-${index}`}
                      className={`h-2.5 w-2.5 rounded-full ${indicator}`}
                    />
                  ))}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderDayPane = () => (
    <div className="rounded-3xl border border-gray-200 bg-white/90 p-4 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-gray-500">Day view</p>
          <h2 className="text-xl font-semibold text-gray-900">{selectedDateLabel}</h2>
          <p className="text-xs text-gray-500">Use the navigation to move between days.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftSelectedDate(-1)}
            className="p-2 rounded-full border border-gray-200 text-gray-600 hover:text-blue-600"
            title="Previous day"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => shiftSelectedDate(1)}
            className="p-2 rounded-full border border-gray-200 text-gray-600 hover:text-blue-600"
            title="Next day"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {daySummary.map((item) => (
          <div key={item.label} className="rounded-2xl border border-gray-100 bg-white/80 p-4">
            <p className="text-xs uppercase text-gray-500">{item.label}</p>
            <p className="text-2xl font-semibold text-gray-900">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-600">
        {selectedEvents.length
          ? 'Review the panel on the right to jump directly into today’s items.'
          : 'No events for this day yet. Keep your tasks and KPIs updated to populate this view.'}
      </div>
    </div>
  );

  const renderPrimaryPane = () => {
    if (viewMode === 'week') return renderWeekPane();
    if (viewMode === 'day') return renderDayPane();
    return renderMonthPane();
  };

  const heroSection = useHodLayout
    ? null
    : (
      <section className="rounded-3xl border border-gray-200/60 bg-white/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-500">Team Member calendar</p>
            <h1 className="text-2xl font-semibold text-gray-900 flex items-center gap-2">
              <CalendarDays className="text-blue-500" />
              Plan your year
            </h1>
            <p className="text-sm text-gray-600">
              Stay ahead of every task deadline, KPI completion, and reassignment from one view.
            </p>
          </div>
          {viewControls}
        </div>
      </section>
    );

  const errorBanner = error ? (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
      {error}
    </div>
  ) : null;

  const gridSection = (
    <section className="grid gap-6 lg:grid-cols-[2fr,1fr]">
      {renderPrimaryPane()}

      <div className="rounded-3xl border border-gray-200 bg-white/95 p-4 sm:p-6 shadow-sm flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-widest text-gray-500">Selected date</p>
            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <Calendar className="h-5 w-5 text-blue-500" />
              {selectedDateLabel}
            </h3>
            <p className="text-xs text-gray-500">Filters apply automatically to this list.</p>
          </div>
        </div>

        {isAdmin && (
          <div className="space-y-3">
            <label className="text-xs font-semibold text-gray-500 flex items-center gap-2">
              <Users size={14} />
              Department
            </label>
            <select
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setEmployeeFilter('all');
              }}
              className="w-full rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="" disabled>
                Select department
              </option>
              {departments.map((dept) => (
                <option key={dept._id} value={dept._id}>
                  {dept.name || dept.title || 'Department'}
                </option>
              ))}
            </select>
            {!departmentFilter && (
              <p className="text-xs text-gray-500">
                Choose a department to load its team members.
              </p>
            )}
          </div>
        )}

        <div className="space-y-3">
          <label className="text-xs font-semibold text-gray-500 flex items-center gap-2">
            <Users size={14} />
            Team Member
          </label>
          {canViewTeamCalendar ? (
            <select
              value={employeeFilter}
              onChange={(e) => setEmployeeFilter(e.target.value)}
              className="w-full rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
              disabled={employeeSelectDisabled}
            >
              <option value="all">All team members</option>
              {employeeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : (
            <div className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
              {getUserDisplayName(user)}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <label className="text-xs font-semibold text-gray-500 flex items-center gap-2">
            <ListChecks size={14} />
            Task status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            {STATUS_FILTERS.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-gray-500">
          <span>{selectedEvents.length} record{selectedEvents.length !== 1 ? 's' : ''}</span>
          <div className="inline-flex items-center gap-1 text-blue-600">
            <Clock3 size={14} />
            {loading ? 'Updating view…' : 'Live filters applied'}
          </div>
        </div>

        <div className="space-y-3 overflow-y-auto max-h-[60vh] pr-1">
          {loading ? (
            <div className="rounded-2xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
              Loading calendar data…
            </div>
          ) : selectedEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
              No items match your filters for this date.
            </div>
          ) : (
            selectedEvents.map((event) => (
              <EventRow key={event.id} event={event} onOpen={handleEventNavigation} />
            ))
          )}
        </div>
      </div>
    </section>
  );

  if (useHodLayout) {
    return (
      <HodPageShell
        title="Calendar"
        subtitle="HOD PORTAL"
        description="Coordinate tasks, KPIs, and deadlines for your department from one view."
        icon={CalendarDays}
        actions={viewControls}
      >
        {error && (
          <HodSection className="border-rose-200 bg-rose-50/90 text-rose-700">
            {error}
          </HodSection>
        )}
        <HodSection className="border-0 bg-transparent p-0 space-y-6">
          {gridSection}
        </HodSection>
      </HodPageShell>
    );
  }

  if (isEmployee) {
    return (
      <EmployeePageShell
        title="Calendar"
        subtitle="TEAM MEMBER PORTAL"
        description="Plan your year - track tasks, KPIs, and deadlines."
        icon={CalendarDays}
        actions={viewControls}
      >
        {error && (
          <EmployeeSection className="mb-6 border-rose-200 bg-rose-50/90 text-rose-700">
            {error}
          </EmployeeSection>
        )}
        <div className="space-y-6">
          {gridSection}
        </div>
      </EmployeePageShell>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {heroSection}
      {errorBanner}
      {gridSection}
    </div>
  );
};

export default CalendarPage;
