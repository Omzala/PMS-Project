import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Slider from '@mui/joy/Slider';
import Box from '@mui/joy/Box';
import Button from '@mui/joy/Button';
import { createPortal } from 'react-dom';
import { Plus, Search, Target, CheckCircle, Clock, AlertCircle, Edit, Eye, X, Play, Pause, Square, ListTodo } from 'lucide-react';
import EmployeePageShell, { EmployeeSection } from '../../components/shared/EmployeePageShell';
import TaskCompleteModal from '../../components/shared/TaskCompleteModal';
import { taskAPI, assignmentAPI, kraAPI, kpiAPI } from '../../services/api';
import { AnimatedCircularProgressBar } from '../../components/ui/animated-circular-progress-bar';

const Tooltip = ({ children }) => <>{children}</>;

const PROGRESS_STEP = 10;
const pauseReasonOptions = [
  { label: 'Taking a break', value: 'taking a break' },
  { label: 'Working on another task', value: 'working on another task' },
  { label: 'In a meeting', value: 'in a meeting' },
  { label: 'Blocked / waiting', value: 'blocked' },
  { label: 'Other', value: 'other' },
];

const completionPresets = [
  {
    title: 'Task Complete!',
    subtitle: 'Well done! Take a moment to appreciate your progress.',
    accent: '#10b981',
  },
  {
    title: 'You did it!',
    subtitle: "Another one checked off. That's forward momentum! 🚀",
    accent: '#2563eb',
  },
  {
    title: 'Task Complete!',
    subtitle: "That's a win for today. You should be proud! 🎉",
    accent: '#f97316',
  },
  {
    title: 'Task Complete!',
    subtitle: 'Your hard work is paying off. Well done!',
    accent: '#8b5cf6',
  },
];

const clampPercent = (value = 0) => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return 0;
  return Math.min(100, Math.max(0, numericValue));
};

const ProgressSliderControl = ({
  value = 0,
  onChange,
  onCommit,
  disabled = false,
  step = PROGRESS_STEP,
  ariaLabel = 'Task progress',
}) => {
  const safeValue = clampPercent(value);
  const handleChange = (event) => {
    if (!onChange) return;
    const nextValue = Number(event.target.value);
    if (!Number.isFinite(nextValue)) return;
    onChange(nextValue);
  };
  const handleCommit = () => {
    if (disabled || !onCommit) return;
    onCommit();
  };
  return (
    <div className="relative py-1">
      <div className={`h-2 rounded-full ${disabled ? 'bg-gray-200' : 'bg-gray-100'}`}>
        <div
          className={`h-2 rounded-full ${disabled ? 'bg-gray-400' : 'bg-blue-600'}`}
          style={{ width: `${safeValue}%` }}
        />
      </div>
      <input
        type="range"
        min="0"
        max="100"
        step={step}
        value={safeValue}
        onChange={handleChange}
        onMouseUp={handleCommit}
        onTouchEnd={handleCommit}
        disabled={disabled}
        aria-label={ariaLabel}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
};

const normalizeProgressValue = (value = 0) => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return 0;
  const bounded = Math.min(100, Math.max(0, numericValue));
  return Math.round(bounded / PROGRESS_STEP) * PROGRESS_STEP;
};

const formatDuration = (totalSeconds = 0) => {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
};

const padTwoDigits = (value = 0) => String(value).padStart(2, '0');
const extractDateTimeParts = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    date: `${date.getFullYear()}-${padTwoDigits(date.getMonth() + 1)}-${padTwoDigits(date.getDate())}`,
    time: `${padTwoDigits(date.getHours())}:${padTwoDigits(date.getMinutes())}`,
    dateObject: date,
  };
};

const buildDateInputValue = (value) => extractDateTimeParts(value)?.date || '';

const formatDateTimeLabel = (value) => {
  if (!value) return 'Not set';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Not set';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const getEntityTitle = (entity, fallback = 'Not specified') =>
  entity?.title || entity?.name || fallback;

const getTaskTitle = (task, fallback = 'Untitled Task') =>
  task?.name || task?.title || fallback;

const extractEntityId = (entity) => (entity?._id ? entity._id : entity);

const normalizeApiArray = (payload, nestedKey) => {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.tasks)) return payload.tasks;
  if (nestedKey && Array.isArray(payload[nestedKey])) return payload[nestedKey];
  if (payload.data) {
    return normalizeApiArray(payload.data, nestedKey);
  }
  return [];
};

const cloneEntity = (entity) => {
  if (!entity) return null;
  if (typeof entity === 'object') return { ...entity };
  return { _id: entity };
};

const mergeEntitiesById = (...entityGroups) => {
  const entityMap = new Map();
  entityGroups.flat().forEach((entity) => {
    if (!entity) return;
    const entityObject = typeof entity === 'object' ? entity : { _id: entity };
    const entityId = extractEntityId(entityObject);
    if (!entityId) return;
    const current = entityMap.get(entityId) || {};
    entityMap.set(entityId, { ...current, ...entityObject, _id: entityId });
  });
  return Array.from(entityMap.values());
};

const getLastPauseEntry = (task) => {
  if (!task || !Array.isArray(task.timeEntries) || task.timeEntries.length === 0) {
    return null;
  }
  return task.timeEntries[task.timeEntries.length - 1];
};

// Flatten assignment payload so the UI can render only the employee's KRAs/KPIs.
const buildEmployeeEntitiesFromAssignments = (assignments = [], fallbackUserId) => {
  const kraMap = new Map();
  const assignedKpis = [];

  assignments.forEach((assignment) => {
    const assignmentDeptId = extractEntityId(assignment?.departmentId);
    const kraObject = cloneEntity(assignment?.kraId);
    const kraId = extractEntityId(kraObject);
    if (kraId && kraObject && !kraMap.has(kraId)) {
      kraMap.set(kraId, {
        ...kraObject,
        departmentId: kraObject.departmentId || assignmentDeptId,
      });
    }

    const assignmentKpis = Array.isArray(assignment?.kpis) ? assignment.kpis : [];
    assignmentKpis.forEach((assignmentKpi) => {
      const kpiObject = cloneEntity(assignmentKpi?.kpiId);
      if (!kpiObject?._id) return;

      const normalizedKraId = extractEntityId(kpiObject.kraId) || kraId;
      assignedKpis.push({
        ...kpiObject,
        kraId: normalizedKraId,
        assignedTo: kpiObject.assignedTo || assignment.employeeId || fallbackUserId,
        departmentId: kpiObject.departmentId || assignmentDeptId,
        assignmentId: assignment._id,
        assignmentKpiId: assignmentKpi?._id,
        weightage: assignmentKpi?.weightage,
      });
    });
  });

  return {
    assignedKras: Array.from(kraMap.values()),
    assignedKpis,
  };
};

const isTaskReassigned = () => false;

const deriveTaskStageFromStatus = (task) => {
  if (!task) return 'pending';
  if (task.reviewStatus === 'Approved' || task.approvalStatus === 'Approved') return 'approved';
  if (
    task.reviewStatus === 'Awaiting' ||
    (task.status === 'Completed' && task.approvalStatus !== 'Approved')
  )
    return 'approval_pending';
  if (task.status === 'In Progress') return 'in_progress';
  if (task.status === 'Pending') return 'pending';
  return 'pending';
};

const useScrollLock = (shouldLock = false) => {
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    if (!shouldLock) return undefined;

    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    const scrollContainers = Array.from(
      document.querySelectorAll('[data-dashboard-scroll="true"]')
    );
    const previousContainerStyles = scrollContainers.map((element) => element.style.overflow);

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    scrollContainers.forEach((element) => {
      element.style.overflow = 'hidden';
    });

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      scrollContainers.forEach((element, index) => {
        element.style.overflow = previousContainerStyles[index];
      });
    };
  }, [shouldLock]);
};

const EmployeeViewTaskModal = ({
  task,
  isOpen,
  onClose,
  progressDrafts,
  onProgressDraftChange,
  onProgressCommit,
  onStartTimer,
  onOpenPause,
  onStopTimer,
  onStatusChange,
  getCachedInitialDueDate,
  getTrackedSeconds,
  getStatusStyle,
}) => {
  const scrollContainerRef = useRef(null);
  const scrollPositionsRef = useRef(new Map());
  const lastPauseEntry = getLastPauseEntry(task);
  const displayProgress = normalizeProgressValue(
    progressDrafts?.[task?._id] ?? task?.progress ?? 0
  );
  const isReassigned = isTaskReassigned(task);
  const isApprovalPendingTask = isAwaitingReview(task);
  const approved = isApprovedTask(task);
  const isPendingBucket = !isApprovalPendingTask && !approved && !isReassigned;
  const canEditTask = isPendingBucket || isReassigned;
  const statusBadgeLabel = isReassigned
    ? 'Reassigned'
    : isApprovalPendingTask
      ? 'Approval Pending'
      : isApprovedTask
        ? 'Approved'
        : task?.status || 'Pending';
  const statusBadgeStyle = isReassigned
    ? 'border-purple-300 bg-purple-50 text-purple-700'
    : isApprovalPendingTask
      ? 'border-amber-300 bg-amber-50 text-amber-700'
      : approved
        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
        : getStatusStyle(task?.status);

  useEffect(() => {
    if (!isOpen || !scrollContainerRef.current) return;

    const container = scrollContainerRef.current;
    let isScrolling = false;
    let scrollTimeout = null;
    let lockedPosition = container.scrollTop;
    let rafId = null;

    const handleScroll = () => {
      if (!isScrolling) {
        isScrolling = true;
      }

      lockedPosition = container.scrollTop;
      if (task?._id) {
        scrollPositionsRef.current.set(task._id, lockedPosition);
      }

      if (scrollTimeout) {
        clearTimeout(scrollTimeout);
      }

      scrollTimeout = setTimeout(() => {
        isScrolling = false;
        lockedPosition = container.scrollTop;
      }, 150);
    };

    const handleTouchStart = () => {
      isScrolling = true;
    };

    const handleTouchEnd = () => {
      setTimeout(() => {
        lockedPosition = container.scrollTop;
        if (task?._id) {
          scrollPositionsRef.current.set(task._id, lockedPosition);
        }
        isScrolling = false;
      }, 100);
    };

    const handleWheel = () => {
      isScrolling = true;
      lockedPosition = container.scrollTop;
      if (task?._id) {
        scrollPositionsRef.current.set(task._id, lockedPosition);
      }
      if (scrollTimeout) {
        clearTimeout(scrollTimeout);
      }
      scrollTimeout = setTimeout(() => {
        isScrolling = false;
        lockedPosition = container.scrollTop;
      }, 150);
    };

    const preventMomentum = () => {
      const currentScroll = container.scrollTop;
      if (!isScrolling) {
        if (Math.abs(currentScroll - lockedPosition) > 1) {
          container.scrollTop = lockedPosition;
        }
      } else {
        lockedPosition = currentScroll;
      }
      rafId = requestAnimationFrame(preventMomentum);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    container.addEventListener('wheel', handleWheel, { passive: true });
    container.addEventListener('touchstart', handleTouchStart, { passive: true });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });
    container.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    rafId = requestAnimationFrame(preventMomentum);

    return () => {
      container.removeEventListener('scroll', handleScroll);
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchEnd);
      if (scrollTimeout) {
        clearTimeout(scrollTimeout);
      }
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      if (task?._id) {
        scrollPositionsRef.current.set(task._id, container.scrollTop);
      }
    };
  }, [isOpen, task?._id]);

  useEffect(() => {
    if (!isOpen || !task?._id) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const storedPosition = scrollPositionsRef.current.get(task._id) ?? 0;
    container.scrollTo({
      top: storedPosition,
      behavior: storedPosition ? 'smooth' : 'auto',
    });

    return () => {
      scrollPositionsRef.current.set(task._id, container.scrollTop);
    };
  }, [isOpen, task?._id]);

  if (!isOpen || !task) return null;

  return createPortal(
    <div className="fixed inset-0 bg-black bg-opacity-50 z-[9999] flex justify-center items-start md:items-center p-4 overflow-hidden" style={{ zIndex: 99999 }}>
      <div
        className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] flex flex-col"
        style={{
          scrollbarGutter: 'stable',
          overscrollBehavior: 'none',
          WebkitOverflowScrolling: 'auto',
        }}
      >
        <div className="flex justify-between items-center p-6 pb-4 flex-shrink-0 border-b">
          <h2 className="text-xl font-semibold text-gray-900">Task Details</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <span className="text-2xl">&times;</span>
          </button>
        </div>

        <div
          ref={scrollContainerRef}
          className="space-y-4 p-6 overflow-y-auto flex-1"
          style={{
            overscrollBehavior: 'none',
            overscrollBehaviorY: 'none',
            overscrollBehaviorX: 'none',
            scrollBehavior: 'auto',
            WebkitOverflowScrolling: 'auto',
            touchAction: 'pan-y',
            willChange: 'scroll-position',
          }}
        >
          <div>
            <h3 className="text-lg font-medium text-gray-900 mb-2 gap-2">{getTaskTitle(task)}</h3>
            <p className="text-gray-600">{task.description}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-1 gap-2">
            <div>
              <span className="text-sm text-gray-500">Status</span>
              <p>
                <span className={`px-2 py-1 text-xs font-medium rounded-full border ${statusBadgeStyle}`}>
                  {statusBadgeLabel}
                </span>
              </p>
            </div>
            <div>
              <span className="text-sm text-gray-500">Due By</span>
              <p className="font-medium">{formatDateTimeLabel(task.dueDate)}</p>
            </div>
            <div>
              <span className="text-sm text-gray-500">Created</span>
              <p className="font-medium">{formatDateTimeLabel(task.createdAt)}</p>
            </div>
            <div>
              <span className="text-sm text-gray-500">Previous Due Date</span>
              <p className="font-medium">
                {getCachedInitialDueDate(task)
                  ? formatDateTimeLabel(getCachedInitialDueDate(task))
                  : 'Not recorded'}
              </p>
            </div>
          </div>

          {(task.kraId || task.kpiId) && (
            <div className="border-t pt-4">
              <h4 className="font-medium text-gray-900 mb-2">Linked KRA & KPI</h4>
              <div className="space-y-2 text-sm">
                {task.kraId && (
                  <div>
                    <span className="text-sm text-gray-500">KRA</span>
                    <p className="font-medium">{getEntityTitle(task.kraId, 'Unnamed KRA')}</p>
                  </div>
                )}
                {task.kpiId && (
                  <div>
                    <span className="text-sm text-gray-500">KPI</span>
                    <p className="font-medium">{getEntityTitle(task.kpiId, 'Unnamed KPI')}</p>
                    {task.kpiId.targetValue && (
                      <p className="text-xs text-gray-500">Target: {task.kpiId.targetValue}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Progress Update Section */}
          <div className="border-t pt-4">
            <h4 className="font-medium text-gray-900 mb-2">
              {canEditTask ? 'Update Progress' : 'Task Progress'}
            </h4>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {canEditTask ? 'Status' : 'Current Status'}
                </label>
                {canEditTask ? (
                  <select
                    value={task.status}
                    onChange={(e) => onStatusChange(task, e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                ) : (
                  <p className="text-sm font-semibold text-gray-900">{statusBadgeLabel}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Progress: {displayProgress}%
                </label>
                <div className="mb-4">
                  <Slider
                    aria-label="Task Progress"
                    step={10}
                    marks
                    min={0}
                    max={100}
                    valueLabelDisplay="auto"
                    value={displayProgress}
                    onChange={(e, val) => onProgressDraftChange(task._id, val, displayProgress)}
                    onChangeCommitted={(e, val) => onProgressCommit(task, val)}
                    sx={{
                      "--Slider-trackSize": "8px",
                      "--Slider-thumbSize": "20px",
                      "--Slider-markSize": "5px",
                      color: "primary.500",
                    }}
                  />
                </div>
                {canEditTask && (
                  <>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Time Tracking */}
          <div className="border-t pt-4">
            <h4 className="font-medium text-gray-900 mb-2">Time Tracking</h4>
            <div className="flex justify-between text-sm text-gray-600">
              <span>Total tracked</span>
              <span className="font-semibold text-gray-900">
                {formatDuration(getTrackedSeconds(task))}
              </span>
            </div>
            {canEditTask && (
              <>
                <div className="flex flex-wrap gap-2 mt-3">
                  <Button
                    variant="plain"
                    color="primary"
                    onClick={() => onStartTimer(task._id)}
                    disabled={task.activeTimer?.isRunning}
                    size="sm"
                  >
                    Start
                  </Button>
                  <Button
                    variant="plain"
                    color="warning"
                    onClick={() => onOpenPause(task)}
                    disabled={!task.activeTimer?.isRunning}
                    size="sm"
                  >
                    Pause
                  </Button>
                  <Button
                    variant="plain"
                    color="danger"
                    onClick={() => onStopTimer(task._id)}
                    disabled={!task.activeTimer?.isRunning}
                    size="sm"
                  >
                    Stop
                  </Button>
                </div>
                {task.activeTimer?.isRunning && task.activeTimer.startedAt && (
                  <p className="text-xs text-emerald-600 mt-2">
                    Timer running since {new Date(task.activeTimer.startedAt).toLocaleTimeString()}
                  </p>
                )}
                {!task.activeTimer?.isRunning && lastPauseEntry && (
                  <p className="text-xs text-gray-500 mt-2">
                    Last paused:{' '}
                    <span className="font-medium text-gray-700">
                      {lastPauseEntry.pauseReason || 'No reason provided'}
                    </span>
                    {lastPauseEntry.endedAt && (
                      <span className="text-gray-400">
                        {' '}
                        at {new Date(lastPauseEntry.endedAt).toLocaleString()}
                      </span>
                    )}
                  </p>
                )}
                {Array.isArray(task.timeEntries) && task.timeEntries.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs text-gray-500 mb-1">Recent pauses</p>
                    <div className="space-y-1 text-xs text-gray-600">
                      {task.timeEntries
                        .slice(-3)
                        .reverse()
                        .map((entry, index) => (
                          <div key={`${entry.startedAt}-${index}`} className="flex justify-between gap-2">
                            <span>{entry.pauseReason || 'Tracked work'}</span>
                            <span>
                              {formatDuration(entry.durationSeconds || 0)}{' '}
                              {entry.endedAt && (
                                <span className="text-gray-400">
                                  ({new Date(entry.endedAt).toLocaleTimeString()})
                                </span>
                              )}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

const isApprovedTask = (task) => {
  if (!task) return false;
  const isCompleted = task.status === 'Completed';
  if (task.reviewStatus) {
    return task.reviewStatus === 'Approved' || (isCompleted && task.reviewStatus === 'Not Required');
  }
  return task.approvalStatus === 'Approved' || (isCompleted && task.approvalStatus === 'Not Required');
};

const isAwaitingReview = (task) => {
  if (!task) return false;
  if (task.reviewStatus) return task.reviewStatus === 'Awaiting';
  return task.status === 'Completed' && task.approvalStatus !== 'Approved' && task.approvalStatus !== 'Not Required';
};

const isTimerLocked = (task) => {
  if (!task) return true;
  if (isAwaitingReview(task)) return true;
  if (task.reviewStatus === 'Approved' || task.approvalStatus === 'Approved') return true;
  return task.status === 'Completed';
};

const enforceApprovalPending = (task) => {
  if (!task) return task;
  if (task.status !== 'Completed') return task;

  const assigneeId = extractEntityId(task.assignedTo);
  const approverId = extractEntityId(task.approvedBy);
  const assignerId = extractEntityId(task.assignedBy);
  const isSelfManaged = assigneeId && assignerId && assigneeId === assignerId;

  const explicitlyApproved =
    task.approvalStatus === 'Approved' &&
    approverId &&
    (isSelfManaged || approverId !== assigneeId);
  if (explicitlyApproved) return task;

  return { ...task, approvalStatus: 'Pending' };
};

export const TasksPage = ({ user, onNavigate, navigationParams }) => {
  const userId = user?._id;
  const departmentSource = user?.department;
  const [searchQuery, setSearchQuery] = useState('');
  const [taskStage, setTaskStage] = useState('pending');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createTaskContext, setCreateTaskContext] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);

  // Real data states
  const [tasks, setTasks] = useState([]);
  const [kpis, setKpis] = useState([]);
  const [kras, setKras] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pauseModalTask, setPauseModalTask] = useState(null);
  const [pauseReason, setPauseReason] = useState(pauseReasonOptions[0].value);
  const [customPauseReason, setCustomPauseReason] = useState('');
  const [timerTick, setTimerTick] = useState(Date.now());
  const [progressDrafts, setProgressDrafts] = useState({});
  const [completionConfirmContext, setCompletionConfirmContext] = useState(null);
  const [completionCue, setCompletionCue] = useState({
    open: false,
    preset: completionPresets[0],
    taskTitle: '',
  });
  const [focusedTaskFilter, setFocusedTaskFilter] = useState(null);
  const lastProgressBeforeCompletionRef = useRef({});
  const hideTimersInList = useMemo(
    () => ['approval_pending', 'approved'].includes(taskStage),
    [taskStage]
  );
  const isAnyModalOpen =
    isCreateModalOpen ||
    isEditModalOpen ||
    isViewModalOpen ||
    Boolean(pauseModalTask);
  useScrollLock(isAnyModalOpen);
  const initialDueDateCacheRef = useRef(new Map());
  const persistInitialDueDateCache = useCallback(() => {
    if (!userId) return;
    const payload = {};
    initialDueDateCacheRef.current.forEach((value, key) => {
      if (value) {
        payload[key] = value;
      }
    });
    localStorage.setItem(`pms_initial_due_cache_${userId}`, JSON.stringify(payload));
  }, [userId]);

  const loadInitialDueDateCache = useCallback(() => {
    if (!userId) {
      initialDueDateCacheRef.current = new Map();
      return;
    }
    const raw = localStorage.getItem(`pms_initial_due_cache_${userId}`);
    if (!raw) {
      initialDueDateCacheRef.current = new Map();
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      const nextMap = new Map(
        Object.entries(parsed).map(([key, value]) => [key, value])
      );
      initialDueDateCacheRef.current = nextMap;
    } catch (error) {
      console.error('Failed to parse initial due date cache:', error);
      initialDueDateCacheRef.current = new Map();
    }
  }, [userId]);

  useEffect(() => {
    loadInitialDueDateCache();
  }, [loadInitialDueDateCache]);

  const seedInitialDueDates = useCallback(
    (taskList = []) => {
      const cache = initialDueDateCacheRef.current;
      let isDirty = false;
      (Array.isArray(taskList) ? taskList : []).forEach((task) => {
        if (!task?._id || cache.has(task._id)) return;
        const fallback = task.initialDueDate || task.dueDate || null;
        if (fallback) {
          cache.set(task._id, fallback);
          isDirty = true;
        }
      });
      if (isDirty) {
        persistInitialDueDateCache();
      }
    },
    [persistInitialDueDateCache]
  );

  const getCachedInitialDueDate = useCallback(
    (task) => {
      if (!task?._id) return null;
      const cache = initialDueDateCacheRef.current;
      if (!cache.has(task._id)) {
        const fallback = task.initialDueDate || task.dueDate || null;
        if (fallback) {
          cache.set(task._id, fallback);
          persistInitialDueDateCache();
        }
      }
      return cache.get(task._id) || null;
    },
    [persistInitialDueDateCache]
  );

  const findTaskById = useCallback(
    (taskId) => {
      if (!taskId) return null;
      const taskIdString = taskId.toString();
      const scopedTasks = Array.isArray(tasks) ? tasks : [];
      const match = scopedTasks.find((task) => task?._id?.toString() === taskIdString);
      if (match) return match;
      if (selectedTask?._id?.toString() === taskIdString) return selectedTask;
      return null;
    },
    [selectedTask, tasks]
  );

  const handleCloseCreateModal = () => {
    setIsCreateModalOpen(false);
    setCreateTaskContext(null);
  };

  const openCreateModal = (context = null) => {
    setCreateTaskContext(context);
    setIsCreateModalOpen(true);
  };

  useEffect(() => {
    const interval = setInterval(() => setTimerTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const employeeKpis = useMemo(() => (Array.isArray(kpis) ? kpis : []), [kpis]);
  const employeeKras = useMemo(() => (Array.isArray(kras) ? kras : []), [kras]);
  const createTaskNavContext = navigationParams?.createTaskFromKpi;

  useEffect(() => {
    if (createTaskNavContext) {
      setCreateTaskContext(createTaskNavContext);
      setIsCreateModalOpen(true);
    }
  }, [createTaskNavContext]);

  useEffect(() => {
    if (navigationParams?.focusTaskId) {
      setFocusedTaskFilter({ taskId: String(navigationParams.focusTaskId) });
      setTaskStage('pending');
      setSearchQuery('');
    } else {
      setFocusedTaskFilter(null);
    }
  }, [navigationParams?.focusTaskId]);

  const fetchData = useCallback(async () => {

    try {
      if (!userId) {
        setTasks([]);
        setKpis([]);
        setKras([]);
        return;
      }

      setLoading(true);

      const departmentId = extractEntityId(departmentSource);
      const assignmentsPromise = departmentId
        ? assignmentAPI.listByDepartment(departmentId)
        : assignmentAPI.listMine();
      const kraPromise = departmentId ? kraAPI.byDepartment(departmentId) : kraAPI.list();
      const kpiPromise = kpiAPI.list();

      const [tasksResponse, assignmentsResponse, kraResponse, kpiResponse] = await Promise.all([
        taskAPI.list({ assignedTo: userId }),
        assignmentsPromise,
        kraPromise,
        kpiPromise,
      ]);

      console.log('TasksPage Debug: Raw API Response:', tasksResponse.data);
      const normalizedTasks = normalizeApiArray(tasksResponse.data);
      console.log('TasksPage Debug: Normalized Tasks:', normalizedTasks);


      const normalizedTasksWithApproval = normalizedTasks.map(enforceApprovalPending);
      const normalizedAssignments = normalizeApiArray(assignmentsResponse.data, 'assignments');
      const normalizedApiKras = normalizeApiArray(kraResponse.data, 'kras');
      const normalizedApiKpis = normalizeApiArray(kpiResponse.data, 'kpis');

      const myAssignments = normalizedAssignments.filter(
        (a) => String(extractEntityId(a.employeeId)) === String(userId)
      );

      const { assignedKras, assignedKpis } = buildEmployeeEntitiesFromAssignments(
        myAssignments,
        userId
      );



      // 1. Get IDs of KRAs explicitly assigned to this employee
      const assignedKraIds = new Set(assignedKras.map((k) => extractEntityId(k)));

      // 2. Merge all API KRAs (which have titles) with assigned KRAs (which might just be IDs)
      //    to ensure we have full details.
      const allMergedKras = mergeEntitiesById(normalizedApiKras, assignedKras);

      // 3. Filter the merged list to ONLY show KRAs that are in the assigned set OR are "Miscellaneous"
      const scopedKras = allMergedKras.filter((kra) => {
        const id = extractEntityId(kra);
        const title = getEntityTitle(kra, '').toLowerCase();
        const isAssigned = assignedKraIds.has(id);
        const isMisc = title.includes('miscellaneous');
        return isAssigned || isMisc;
      });

      const scopedKraIds = new Set(scopedKras.map((kra) => extractEntityId(kra)));

      const mergedKpis = mergeEntitiesById(normalizedApiKpis, assignedKpis);

      const scopedKpis = (() => {
        if (!departmentId) return mergedKpis;
        const filtered = mergedKpis.filter((kpi) =>
          scopedKraIds.has(extractEntityId(kpi.kraId))
        );
        return filtered.length ? filtered : mergedKpis;
      })();

      seedInitialDueDates(normalizedTasksWithApproval);
      setTasks(normalizedTasksWithApproval);
      setKpis(scopedKpis);
      setKras(scopedKras);
      setProgressDrafts({});
      lastProgressBeforeCompletionRef.current = normalizedTasksWithApproval.reduce((acc, task) => {
        if (task?._id) {
          acc[task._id] = normalizeProgressValue(task?.progress || 0);
        }
        return acc;
      }, {});
      setSelectedTask((prev) =>
        prev ? normalizedTasksWithApproval.find((task) => task._id === prev._id) || prev : null
      );
    } catch (error) {
      console.error('Error fetching employee tasks:', error);
      setTasks([]);
      setKpis([]);
      setKras([]);
    } finally {
      setLoading(false);
    }
  }, [departmentSource, seedInitialDueDates, userId]);

  // Fetch real data from APIs
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!focusedTaskFilter?.taskId) return;
    const scopedTasks = Array.isArray(tasks) ? tasks : [];
    const targetTask = scopedTasks.find(
      (task) => String(task?._id || task?.id) === focusedTaskFilter.taskId
    );
    if (!targetTask) return;

    setTaskStage(deriveTaskStageFromStatus(targetTask));
    setFocusedTaskFilter((prev) => {
      if (!prev) return prev;
      if (prev.title) return prev;
      return {
        ...prev,
        title: targetTask?.name || targetTask?.title || 'Task',
      };
    });
  }, [focusedTaskFilter?.taskId, tasks]);

  const clearFocusedTaskFilter = useCallback(() => {
    setFocusedTaskFilter(null);
    setTaskStage('pending');
  }, []);

  const pickCompletionPreset = useCallback((task) => {
    const title = getTaskTitle(task, 'Task');
    const normalizedTitle = title.toLowerCase();
    const preset =
      completionPresets.find(
        (item) =>
          typeof item.keyword === 'string' &&
          normalizedTitle.includes(item.keyword.toLowerCase())
      ) ||
      completionPresets[Math.floor(Math.random() * completionPresets.length)] ||
      completionPresets[0];
    return { preset, title };
  }, []);

  const triggerCompletionCelebration = useCallback(
    (task) => {
      if (!task) return;
      const { preset, title } = pickCompletionPreset(task);
      setCompletionCue({
        open: true,
        preset,
        taskTitle: title,
      });
    },
    [pickCompletionPreset]
  );

  useEffect(() => {
    const interval = setInterval(() => setTimerTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const getTrackedSeconds = (task) => {
    if (!task) return 0;
    const baseSeconds = task.totalTrackedSeconds || 0;
    if (task.activeTimer?.isRunning && task.activeTimer.startedAt) {
      const startedAt = new Date(task.activeTimer.startedAt).getTime();
      const elapsed = Math.max(0, Math.floor((timerTick - startedAt) / 1000));
      return baseSeconds + elapsed;
    }
    return baseSeconds;
  };

  const openPauseModal = (task) => {
    setPauseModalTask(task);
    setPauseReason(pauseReasonOptions[0].value);
    setCustomPauseReason('');
  };

  const closePauseModal = () => {
    setPauseModalTask(null);
    setPauseReason(pauseReasonOptions[0].value);
    setCustomPauseReason('');
  };

  const handleStartTimer = async (taskId) => {
    try {
      await taskAPI.startTimer(taskId);
      await fetchData();
    } catch (error) {
      console.error('Error starting timer:', error);
      alert('Unable to start timer for this task.');
    }
  };

  const handleStopTimer = async (taskId) => {
    try {
      await taskAPI.stopTimer(taskId, { reason: 'Stopped by employee' });
      await fetchData();
    } catch (error) {
      console.error('Error stopping timer:', error);
      alert('Unable to stop timer for this task.');
    }
  };

  const handlePauseTimerConfirm = async () => {
    if (!pauseModalTask) return;
    const trimmedCustomReason = customPauseReason.trim();
    const resolvedPauseReason = pauseReason === 'other' ? trimmedCustomReason : pauseReason;
    if (!resolvedPauseReason) {
      alert('Please describe the reason for pausing the timer.');
      return;
    }
    try {
      await taskAPI.pauseTimer(pauseModalTask._id, { reason: resolvedPauseReason });
      await fetchData();
      closePauseModal();
    } catch (error) {
      console.error('Error pausing timer:', error);
      alert('Unable to pause timer right now.');
    }
  };

  const stopTimerIfActive = useCallback(async (taskId, reason = 'Task marked as completed') => {
    const task = findTaskById(taskId);
    if (!task?.activeTimer?.isRunning) return;
    try {
      const response = await taskAPI.stopTimer(taskId, { reason });
      const updatedTask = response.data || response;
      setTasks((prevTasks) => {
        if (!Array.isArray(prevTasks)) return prevTasks;
        return prevTasks.map((t) => (t._id === updatedTask._id ? updatedTask : t));
      });
      setSelectedTask((prev) => (prev?._id === updatedTask._id ? updatedTask : prev));
    } catch (error) {
      console.error('Error stopping active timer:', error);
    }
  }, [findTaskById]);

  const getStatusIcon = (status) => {
    switch (status) {
      case 'Completed':
        return (
          <span className="inline-flex h-4 w-4 items-center justify-center shrink-0">
            <CheckCircle className="h-4 w-4 text-emerald-600" />
          </span>
        );
      case 'In Progress':
        return (
          <span className="inline-flex h-4 w-4 items-center justify-center shrink-0">
            <Clock className="h-4 w-4 text-blue-600" />
          </span>
        );
      case 'Pending':
        return (
          <span className="inline-flex h-4 w-4 items-center justify-center shrink-0">
            <AlertCircle className="h-4 w-4 text-amber-600" />
          </span>
        );
      default:
        return (
          <span className="inline-flex h-4 w-4 items-center justify-center shrink-0">
            <AlertCircle className="h-4 w-4 text-gray-600" />
          </span>
        );
    }
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'In Progress':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'Pending':
        return 'bg-amber-100 text-amber-700 border-amber-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const handleStatusUpdate = useCallback(async (taskId, newStatus) => {
    try {
      if (newStatus === 'Completed') {
        await stopTimerIfActive(taskId, 'Timer auto-stopped when task completed');
        const completedTask = (Array.isArray(tasks) ? tasks : []).find((t) => t._id === taskId) || { _id: taskId };
        triggerCompletionCelebration(completedTask);
      }

      const updatePayload = { status: newStatus };
      if (newStatus === 'Completed') {
        updatePayload.progress = 100;
        updatePayload.approvalStatus = 'Pending';
        updatePayload.reviewStatus = 'Awaiting';
        updatePayload.reviewedBy = null;
        updatePayload.reviewAction = null;
      } else {
        updatePayload.approvalStatus = 'Not Required';
        updatePayload.reviewStatus = 'Not Required';
        updatePayload.reviewedBy = null;
        updatePayload.reviewAction = null;
      }

      await taskAPI.update(taskId, updatePayload);
      await fetchData(); // Refresh the task list
    } catch (error) {
      console.error('Error updating task status:', error);
      alert('Failed to update task status');
    }
  }, [stopTimerIfActive, fetchData]);

  const updateTaskProgressLocally = useCallback((taskId, newProgress, options = {}) => {
    const preserveReassigned = options.preserveReassigned ?? false;
    const finalizeCompletion = options.finalizeCompletion ?? false;
    const deriveStatus = (task) => {
      const preserveStatus =
        preserveReassigned && isTaskReassigned(task) && newProgress < 100;
      if (preserveStatus) {
        return task.status || 'Pending';
      }
      if (newProgress >= 100) {
        if (finalizeCompletion) return 'Completed';
        return task.status === 'Completed' ? 'Completed' : 'In Progress';
      }
      return 'In Progress';
    };
    const mapTask = (task) => {
      if (!task || task._id !== taskId) return task;
      return {
        ...task,
        progress: newProgress,
        status: deriveStatus(task),
      };
    };
    setTasks((prevTasks) => {
      if (!Array.isArray(prevTasks)) return prevTasks;
      return prevTasks.map(mapTask);
    });
    setSelectedTask((prev) => mapTask(prev));
  }, []);

  const applyProgressCommitLocally = useCallback((taskId, newProgress, options = {}) => {
    const normalizedProgress = normalizeProgressValue(newProgress);
    const preserveReassigned = options.preserveReassigned ?? false;
    const defaultStatus = normalizedProgress === 100 ? 'Completed' : 'In Progress';
    const defaultApproval = normalizedProgress === 100 ? 'Pending' : 'Not Required';
    const defaultReview = normalizedProgress === 100 ? 'Awaiting' : 'Not Required';

    const mapTask = (task) => {
      if (!task || task._id !== taskId) return task;
      const keepReassign =
        preserveReassigned && isTaskReassigned(task) && normalizedProgress < 100;
      return {
        ...task,
        progress: normalizedProgress,
        status: keepReassign ? task.status || 'Pending' : defaultStatus,
        approvalStatus: keepReassign ? task.approvalStatus : defaultApproval,
        reviewStatus: keepReassign ? task.reviewStatus : defaultReview,
        reviewAction: keepReassign ? 'reassign' : null,
      };
    };

    setTasks((prevTasks) => {
      if (!Array.isArray(prevTasks)) return prevTasks;
      return prevTasks.map(mapTask);
    });

    setSelectedTask((prev) => mapTask(prev));
  }, []);

  const handleProgressDraftChange = useCallback(
    (taskId, newProgress, previousProgressOverride) => {
      const normalizedProgress = normalizeProgressValue(newProgress);
      const previousNormalized =
        previousProgressOverride !== undefined
          ? normalizeProgressValue(previousProgressOverride)
          : undefined;
      const sourceTask = findTaskById(taskId);
      const preserveReassigned = isTaskReassigned(sourceTask);

      setProgressDrafts((prev) => ({
        ...prev,
        [taskId]: normalizedProgress,
      }));
      updateTaskProgressLocally(taskId, normalizedProgress, { preserveReassigned });

      if (normalizedProgress < 100) {
        lastProgressBeforeCompletionRef.current[taskId] = normalizedProgress;
      } else if (previousNormalized !== undefined) {
        lastProgressBeforeCompletionRef.current[taskId] = previousNormalized;
      }
    },
    [findTaskById, updateTaskProgressLocally]
  );

  const commitProgressUpdate = useCallback(
    async (taskId, newProgress) => {
      const normalizedProgress = normalizeProgressValue(newProgress);
      const targetTask = findTaskById(taskId);
      const isReassignedTask = isTaskReassigned(targetTask);
      const preserveReassigned = isReassignedTask && normalizedProgress < 100;
      try {
        const payload = {
          progress: normalizedProgress,
        };
        if (normalizedProgress === 100) {
          payload.status = 'Completed';
          payload.approvalStatus = 'Pending';
          payload.reviewStatus = 'Awaiting';
          payload.reviewedBy = null;
          payload.reviewAction = null;
        } else if (isReassignedTask) {
          payload.status = targetTask?.status || 'Pending';
          payload.approvalStatus = 'Reassigned';
          payload.reviewStatus = 'Reassigned';
          payload.reviewAction = 'reassign';
        } else {
          payload.status = 'In Progress';
          payload.approvalStatus = 'Not Required';
          payload.reviewStatus = 'Not Required';
          payload.reviewedBy = null;
          payload.reviewAction = null;
        }
        if (normalizedProgress === 100) {
          await stopTimerIfActive(taskId, 'Timer auto-stopped when task completed');
          triggerCompletionCelebration(targetTask);
        }

        await taskAPI.update(taskId, payload);
        setProgressDrafts((prev) => {
          const next = { ...prev };
          delete next[taskId];
          return next;
        });
        applyProgressCommitLocally(taskId, normalizedProgress, { preserveReassigned });
      } catch (error) {
        console.error('Error updating task progress:', error);
        alert('Failed to update task progress');
        fetchData();
      }
    },
    [applyProgressCommitLocally, fetchData, findTaskById, stopTimerIfActive]
  );

  const revertProgressToPrevious = useCallback(
    (taskId, previousProgress) => {
      const safeProgress = normalizeProgressValue(
        previousProgress ?? lastProgressBeforeCompletionRef.current[taskId] ?? 0
      );
      const preserveReassigned = isTaskReassigned(findTaskById(taskId));
      setProgressDrafts((prev) => ({
        ...prev,
        [taskId]: safeProgress,
      }));
      lastProgressBeforeCompletionRef.current[taskId] = safeProgress;
      updateTaskProgressLocally(taskId, safeProgress, { preserveReassigned });
    },
    [findTaskById, updateTaskProgressLocally]
  );

  const requestCompletionConfirmation = useCallback(
    (task, previousProgress) => {
      if (!task?._id) return;
      const normalizedPrevious = normalizeProgressValue(previousProgress ?? 0);
      lastProgressBeforeCompletionRef.current[task._id] = normalizedPrevious;
      setCompletionConfirmContext({
        taskId: task._id,
        previousProgress: normalizedPrevious,
        requestedProgress: 100,
      });
    },
    []
  );

  const handleCompletionDecision = useCallback(
    async (confirmed) => {
      if (!completionConfirmContext) return;
      const { taskId, previousProgress, requestedProgress } = completionConfirmContext;
      setCompletionConfirmContext(null);
      if (confirmed) {
        await commitProgressUpdate(taskId, requestedProgress);
        await stopTimerIfActive(taskId, 'Timer auto-stopped when task completed');
      } else {
        revertProgressToPrevious(taskId, previousProgress);
      }
    },
    [commitProgressUpdate, completionConfirmContext, revertProgressToPrevious, stopTimerIfActive]
  );

  const handleProgressCommitRequest = useCallback(
    (task, requestedProgress) => {
      if (!task?._id) return;
      if (requestedProgress === 100) {
        const previousProgress =
          lastProgressBeforeCompletionRef.current[task._id] ??
          normalizeProgressValue(progressDrafts[task._id] ?? task.progress ?? 0);
        requestCompletionConfirmation(task, previousProgress);
        return;
      }
      commitProgressUpdate(task._id, requestedProgress);
    },
    [commitProgressUpdate, progressDrafts, requestCompletionConfirmation]
  );

  const handleStatusChange = useCallback(
    (task, newStatus) => {
      if (!task?._id) return;
      if (newStatus === 'Completed') {
        const previousProgress =
          lastProgressBeforeCompletionRef.current[task._id] ??
          normalizeProgressValue(progressDrafts[task._id] ?? task.progress ?? 0);
        handleProgressDraftChange(task._id, 100, previousProgress);
        requestCompletionConfirmation(task, previousProgress);
        return;
      }

      if (newStatus !== task.status) {
        setProgressDrafts((prev) => {
          const next = { ...prev };
          delete next[task._id];
          return next;
        });
      }

      handleStatusUpdate(task._id, newStatus);
    },
    [handleProgressDraftChange, handleStatusUpdate, progressDrafts, requestCompletionConfirmation]
  );

  // Safe filtering - ensure tasks is always treated as array
  const filteredTasks = (Array.isArray(tasks) ? tasks : []).filter(task => {
    if (!task) return false;

    if (focusedTaskFilter?.taskId) {
      const taskId = String(task._id || task.id);
      if (taskId !== focusedTaskFilter.taskId) return false;
    }

    if (searchQuery) {
      const normalizedQuery = searchQuery.toLowerCase();
      const taskTitle = getTaskTitle(task, '').toLowerCase();
      const taskDescription = task.description?.toLowerCase() || '';

      if (!taskTitle.includes(normalizedQuery) && !taskDescription.includes(normalizedQuery)) {
        return false;
      }
    }
    const isApprovalPendingTask = isAwaitingReview(task);
    const approved = isApprovedTask(task);
    const isReassigned = isTaskReassigned(task);
    const isPendingBucket =
      task.status === 'Pending' && !isApprovalPendingTask && !approved && !isReassigned;
    const isInProgressBucket =
      task.status === 'In Progress' && !isApprovalPendingTask && !approved && !isReassigned;

    if (taskStage === 'pending' && !isPendingBucket) return false;
    if (taskStage === 'in_progress' && !isInProgressBucket) return false;
    if (taskStage === 'approval_pending' && !isApprovalPendingTask) return false;
    if (taskStage === 'approved' && !approved) return false;

    return true;
  });

  console.log('TasksPage Debug: Stage:', taskStage);
  console.log('TasksPage Debug: Total Tasks:', tasks?.length);
  console.log('TasksPage Debug: Filtered Tasks:', filteredTasks.length);
  if (tasks?.length > 0) {
    console.log('TasksPage Debug: Sample Task:', tasks[0]);
    console.log('TasksPage Debug: isAwaitingReview(sample):', isAwaitingReview(tasks[0]));
    console.log('TasksPage Debug: deriveTaskStageFromStatus(sample):', deriveTaskStageFromStatus(tasks[0]));
  }

  // Quick Stats from all tasks so counts ignore filters
  const allTasks = Array.isArray(tasks) ? tasks : [];
  const displayStats = {
    total: allTasks.length,
    inProgress: allTasks.filter(task => task?.status === 'In Progress').length,
    pending: allTasks.filter(task => task?.status === 'Pending').length,
    approvalPending: allTasks.filter((task) => isAwaitingReview(task)).length,
    approved: allTasks.filter(isApprovedTask).length,
  };

  const ViewTaskModal = ({ task, isOpen, onClose }) => {
    const lastPauseEntry = getLastPauseEntry(task);
    const displayProgress = normalizeProgressValue(
      progressDrafts[task?._id] ?? task?.progress ?? 0
    );
    const isReassigned = isTaskReassigned(task);
    const isApprovalPendingTask = isAwaitingReview(task);
    const approved = isApprovedTask(task);
    const isPendingBucket = !isApprovalPendingTask && !approved && !isReassigned;
    const canEditTask = isPendingBucket || isReassigned;
    const statusBadgeLabel = isReassigned
      ? 'Reassigned'
      : isApprovalPendingTask
        ? 'Approval Pending'
        : isApprovedTask
          ? 'Approved'
          : task?.status || 'Pending';
    const statusBadgeStyle = isReassigned
      ? 'border-purple-300 bg-purple-50 text-purple-700'
      : isApprovalPendingTask
        ? 'border-amber-300 bg-amber-50 text-amber-700'
        : approved
          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
          : getStatusStyle(task?.status);
    const scrollContainerRef = useRef(null);
    const scrollLockTimeoutRef = useRef(null);

    useEffect(() => {
      if (!isOpen || !scrollContainerRef.current) return;

      const container = scrollContainerRef.current;
      let isScrolling = false;
      let scrollTimeout = null;
      let lockedPosition = container.scrollTop;
      let rafId = null;

      const stopMomentum = () => {
        if (container.scrollTop !== lockedPosition) {
          container.scrollTop = lockedPosition;
        }
      };

      const handleScroll = () => {
        if (!isScrolling) {
          isScrolling = true;
        }

        lockedPosition = container.scrollTop;

        if (scrollTimeout) {
          clearTimeout(scrollTimeout);
        }

        scrollTimeout = setTimeout(() => {
          isScrolling = false;
          lockedPosition = container.scrollTop;
        }, 150);
      };

      const handleTouchStart = () => {
        isScrolling = true;
      };

      const handleTouchEnd = () => {
        setTimeout(() => {
          lockedPosition = container.scrollTop;
          isScrolling = false;
        }, 100);
      };

      const handleWheel = () => {
        isScrolling = true;
        lockedPosition = container.scrollTop;
        if (scrollTimeout) {
          clearTimeout(scrollTimeout);
        }
        scrollTimeout = setTimeout(() => {
          isScrolling = false;
          lockedPosition = container.scrollTop;
        }, 150);
      };

      const preventMomentum = () => {
        const currentScroll = container.scrollTop;
        if (!isScrolling) {
          if (Math.abs(currentScroll - lockedPosition) > 1) {
            container.scrollTop = lockedPosition;
          }
        } else {
          lockedPosition = currentScroll;
        }
        rafId = requestAnimationFrame(preventMomentum);
      };

      container.addEventListener('scroll', handleScroll, { passive: true });
      container.addEventListener('wheel', handleWheel, { passive: true });
      container.addEventListener('touchstart', handleTouchStart, { passive: true });
      container.addEventListener('touchend', handleTouchEnd, { passive: true });
      container.addEventListener('touchcancel', handleTouchEnd, { passive: true });

      rafId = requestAnimationFrame(preventMomentum);

      return () => {
        container.removeEventListener('scroll', handleScroll);
        container.removeEventListener('wheel', handleWheel);
        container.removeEventListener('touchstart', handleTouchStart);
        container.removeEventListener('touchend', handleTouchEnd);
        container.removeEventListener('touchcancel', handleTouchEnd);
        if (scrollTimeout) {
          clearTimeout(scrollTimeout);
        }
        if (rafId) {
          cancelAnimationFrame(rafId);
        }
        if (scrollLockTimeoutRef.current) {
          clearTimeout(scrollLockTimeoutRef.current);
        }
      };
    }, [isOpen]);

    if (!isOpen || !task) return null;

    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-start md:items-center p-4 overflow-hidden">
        <div
          className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] flex flex-col"
          style={{
            scrollbarGutter: 'stable',
            overscrollBehavior: 'none',
            WebkitOverflowScrolling: 'auto'
          }}
        >
          <div className="flex justify-between items-center p-6 pb-4 flex-shrink-0 border-b">
            <h2 className="text-xl font-semibold text-gray-900">Task Details</h2>
            <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
              <span className="text-2xl">&times;</span>
            </button>
          </div>

          <div
            ref={scrollContainerRef}
            className="space-y-4 p-6 overflow-y-auto flex-1"
            style={{
              overscrollBehavior: 'none',
              overscrollBehaviorY: 'none',
              overscrollBehaviorX: 'none',
              scrollBehavior: 'auto',
              WebkitOverflowScrolling: 'auto',
              touchAction: 'pan-y',
              willChange: 'scroll-position'
            }}
          >
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">{getTaskTitle(task)}</h3>
              <p className="text-gray-600">{task.description}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <span className="text-sm text-gray-500">Status</span>
                <p>
                  <span className={`px-2 py-1 text-xs font-medium rounded-full border ${statusBadgeStyle}`}>
                    {statusBadgeLabel}
                  </span>
                </p>
              </div>
              <div>
                <span className="text-sm text-gray-500">Due By</span>
                <p className="font-medium">{formatDateTimeLabel(task.dueDate)}</p>
              </div>
              <div>
                <span className="text-sm text-gray-500">Previous Due Date</span>
                <p className="font-medium">
                  {getCachedInitialDueDate(task)
                    ? formatDateTimeLabel(getCachedInitialDueDate(task))
                    : 'Not recorded'}
                </p>
              </div>
              <div>
                <span className="text-sm text-gray-500">Created</span>
                <p className="font-medium">{formatDateTimeLabel(task.createdAt)}</p>
              </div>
            </div>

            {(task.kraId || task.kpiId) && (
              <div className="border-t pt-4">
                <h4 className="font-medium text-gray-900 mb-2">Linked KRA & KPI</h4>
                <div className="space-y-2 text-sm">
                  {task.kraId && (
                    <div>
                      <span className="text-sm text-gray-500">KRA</span>
                      <p className="font-medium">{getEntityTitle(task.kraId, 'Unnamed KRA')}</p>
                    </div>
                  )}
                  {task.kpiId && (
                    <div>
                      <span className="text-sm text-gray-500">KPI</span>
                      <p className="font-medium">{getEntityTitle(task.kpiId, 'Unnamed KPI')}</p>
                      {task.kpiId.targetValue && (
                        <p className="text-xs text-gray-500">Target: {task.kpiId.targetValue}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Progress Update Section */}
            <div className="border-t pt-4">
              <h4 className="font-medium text-gray-900 mb-2">
                {canEditTask ? 'Update Progress' : 'Task Progress'}
              </h4>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {canEditTask ? 'Status' : 'Current Status'}
                  </label>
                  {canEditTask ? (
                    <select
                      value={task.status}
                      onChange={(e) => handleStatusChange(task, e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                  ) : (
                    <p className="text-sm font-semibold text-gray-900">{statusBadgeLabel}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Progress: {displayProgress}%
                  </label>
                  <div className="mb-4">
                    <Slider
                      aria-label="Task Progress"
                      step={10}
                      marks
                      min={0}
                      max={100}
                      valueLabelDisplay="auto"
                      value={displayProgress}
                      onChange={(e, val) => handleProgressDraftChange(task._id, val, displayProgress)}
                      onChangeCommitted={(e, val) => handleProgressCommitRequest(task, val)}
                      sx={{
                        "--Slider-trackSize": "8px",
                        "--Slider-thumbSize": "20px",
                        "--Slider-markSize": "4px",
                        color: "primary.500",
                      }}
                    />
                  </div>

                  {canEditTask && (
                    <>
                      <div className="mt-1 space-y-2">
                        {/* Interactive slider was here, now read-only Progress above */}
                      </div>
                      <p className="text-sm text-gray-600 mt-2">{displayProgress}% complete</p>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Time Tracking */}
            <div className="border-t pt-4">
              <h4 className="font-medium text-gray-900 mb-2">Time Tracking</h4>
              <div className="flex justify-between text-sm text-gray-600">
                <span>Total tracked</span>
                <span className="font-semibold text-gray-900">
                  {formatDuration(getTrackedSeconds(task))}
                </span>
              </div>
              {canEditTask && (
                <>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <Button
                      variant="solid"
                      color="primary"
                      onClick={() => handleStartTimer(task._id)}
                      disabled={task.activeTimer?.isRunning}
                      size="sm"
                    >
                      Start
                    </Button>
                    <Button
                      variant="solid"
                      color="warning"
                      onClick={() => openPauseModal(task)}
                      disabled={!task.activeTimer?.isRunning}
                      size="sm"
                    >
                      Pause
                    </Button>
                    <Button
                      variant="solid"
                      color="danger"
                      onClick={() => handleStopTimer(task._id)}
                      disabled={!task.activeTimer?.isRunning}
                      size="sm"
                    >
                      Stop
                    </Button>
                  </div>
                  {task.activeTimer?.isRunning && task.activeTimer.startedAt && (
                    <p className="text-xs text-emerald-600 mt-2">
                      Timer running since {new Date(task.activeTimer.startedAt).toLocaleTimeString()}
                    </p>
                  )}
                  {!task.activeTimer?.isRunning && lastPauseEntry && (
                    <p className="text-xs text-gray-500 mt-2">
                      Last paused:{' '}
                      <span className="font-medium text-gray-700">
                        {lastPauseEntry.pauseReason || 'No reason provided'}
                      </span>
                      {lastPauseEntry.endedAt && (
                        <span className="text-gray-400">
                          {' '}
                          at {new Date(lastPauseEntry.endedAt).toLocaleString()}
                        </span>
                      )}
                    </p>
                  )}
                  {Array.isArray(task.timeEntries) && task.timeEntries.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs text-gray-500 mb-1">Recent pauses</p>
                      <div className="space-y-1 text-xs text-gray-600">
                        {task.timeEntries
                          .slice(-3)
                          .reverse()
                          .map((entry, index) => (
                            <div key={`${entry.startedAt}-${index}`} className="flex justify-between gap-2">
                              <span>{entry.pauseReason || 'Tracked work'}</span>
                              <span>
                                {formatDuration(entry.durationSeconds || 0)}{' '}
                                {entry.endedAt && (
                                  <span className="text-gray-400">
                                    ({new Date(entry.endedAt).toLocaleTimeString()})
                                  </span>
                                )}
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {canEditTask && (
              <div className="flex flex-col md:flex-row gap-3 pt-4 border-t">
                <button
                  onClick={() => {
                    setSelectedTask(task);
                    setIsEditModalOpen(true);
                    setIsViewModalOpen(false);
                  }}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  <Edit size={16} />
                  Edit Task
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const isCustomPauseReason = pauseReason === 'other';
  const isPauseConfirmDisabled = isCustomPauseReason && !customPauseReason.trim();

  if (loading) {
    return (
      <div className="flex-1 bg-gray-50 overflow-auto p-4 lg:p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading your tasks...</p>
        </div>
      </div>
    );
  }

  return (
    <EmployeePageShell
      title="My Tasks"
      subtitle="EMPLOYEE PORTAL"
      description="Manage and track your tasks"
      icon={ListTodo}
      actions={
        <button
          onClick={() => openCreateModal()}
          className="bg-blue-600 text-white px-4 lg:px-6 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition-colors w-full lg:w-auto justify-center"
        >
          <Plus size={20} />
          New Task
        </button>
      }
    >
      <CreateTaskModal
        isOpen={isCreateModalOpen}
        onClose={handleCloseCreateModal}
        employeeKpis={employeeKpis}
        employeeKras={employeeKras}
        userId={userId}
        onTaskCreated={fetchData}
        prefillContext={createTaskContext}
      />
      <EditTaskModal
        task={selectedTask}
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onTaskUpdated={fetchData}
        getInitialDueDate={getCachedInitialDueDate}
      />
      <EmployeeViewTaskModal
        task={selectedTask}
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        progressDrafts={progressDrafts}
        onProgressDraftChange={handleProgressDraftChange}
        onProgressCommit={handleProgressCommitRequest}
        onStartTimer={handleStartTimer}
        onOpenPause={openPauseModal}
        onStopTimer={handleStopTimer}
        onStatusChange={handleStatusChange}
        getCachedInitialDueDate={getCachedInitialDueDate}
        getTrackedSeconds={getTrackedSeconds}
        getStatusStyle={getStatusStyle}
      />
      {pauseModalTask && createPortal(
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-start md:items-center p-4 overflow-hidden" style={{ zIndex: 100001 }}>
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Pause Timer</h3>
              <button onClick={closePauseModal} className="text-gray-500 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              Choose a reason for pausing your work on "{getTaskTitle(pauseModalTask)}".
            </p>
            <div className="space-y-3">
              {pauseReasonOptions.map((option) => (
                <label key={option.value} className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="radio"
                    name="pauseReason"
                    value={option.value}
                    checked={pauseReason === option.value}
                    onChange={() => setPauseReason(option.value)}
                  />
                  {option.label}
                </label>
              ))}
              {isCustomPauseReason && (
                <div className="mt-2">
                  <label htmlFor="customPauseReason" className="block text-xs font-medium text-gray-600 mb-1">
                    Describe the reason
                  </label>
                  <textarea
                    id="customPauseReason"
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    placeholder="Enter pause reason"
                    value={customPauseReason}
                    onChange={(event) => {
                      event.stopPropagation();
                      setCustomPauseReason(event.target.value);
                    }}
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={closePauseModal}
                className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePauseTimerConfirm}
                disabled={isPauseConfirmDisabled}
                className={`px-4 py-2 text-sm text-white rounded-lg ${isPauseConfirmDisabled
                  ? 'bg-blue-300 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700'
                  }`}
              >
                Pause Timer
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      {completionConfirmContext && createPortal(
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4" style={{ zIndex: 100000 }}>
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Confirm Completion</h3>
            <p className="text-sm text-gray-700 mb-6">Do you confirm your task completion?</p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => handleCompletionDecision(false)}
                className="px-4 py-2 text-sm text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => handleCompletionDecision(true)}
                className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Yes
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <EmployeeSection className="mb-6">

        {/* Quick Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
          <Tooltip
            content="This is the aggregate count of all tasks currently assigned to you, regardless of status. Use this to understand your total workload"
            placement="bottom"
            delay={0}
            closeDelay={0}
            classNames={{
              content: "bg-blue-50 text-blue-900 max-w-[220px] whitespace-normal text-center",
            }}
          >
            <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-blue-600 font-medium">Total Tasks</p>
                  <p className="text-2xl font-bold text-blue-900">{displayStats.total}</p>
                </div>
                <Target className="text-blue-600" size={24} />
              </div>
            </div>
          </Tooltip>
          <Tooltip
            content="These tasks are completed and are waiting for final review and approval from your Manager or HOD.."
            placement="bottom"
            delay={0}
            closeDelay={0}
            classNames={{
              content: "bg-indigo-50 text-indigo-900 max-w-[220px] whitespace-normal text-center",
            }}
          >
            <div className="bg-indigo-50 rounded-lg p-4 border border-indigo-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-indigo-600 font-medium">Approval Pending</p>
                  <p className="text-2xl font-bold text-indigo-900">{displayStats.approvalPending}</p>
                </div>
                <AlertCircle className="text-indigo-600" size={24} />
              </div>
            </div>
          </Tooltip>
          <Tooltip
            content="These tasks have been officially reviewed and approved by your Manager or HOD. This confirms their successful completion and contribution."
            placement="bottom"
            delay={0}
            closeDelay={0}
            classNames={{
              content: "bg-emerald-50 text-emerald-900 max-w-[220px] whitespace-normal text-center",
            }}
          >
            <div className="bg-emerald-50 rounded-lg p-4 border border-emerald-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-emerald-600 font-medium">Approved</p>
                  <p className="text-2xl font-bold text-emerald-900">{displayStats.approved}</p>
                </div>
                <CheckCircle className="text-emerald-600" size={24} />
              </div>
            </div>
          </Tooltip>
          <Tooltip
            content="This count reflects tasks that are actively being worked on by the assigned team member. Monitor this to track live progress against deadlines.."
            placement="bottom"
            delay={0}
            closeDelay={0}
            classNames={{
              content: "bg-blue-50 text-blue-900 max-w-[220px] whitespace-normal text-center",
            }}
          >
            <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-blue-600 font-medium">In Progress</p>
                  <p className="text-2xl font-bold text-blue-900">{displayStats.inProgress}</p>
                </div>
                <Clock className="text-blue-600" size={24} />
              </div>
            </div>
          </Tooltip>
          <Tooltip
            content="These are tasks that have been assigned but work has not yet commenced. Prioritize these tasks for assignment and initiation to avoid falling behind schedule."
            placement="bottom"
            delay={0}
            closeDelay={0}
            classNames={{
              content: "bg-amber-50 text-amber-900 max-w-[220px] whitespace-normal text-center",
            }}
          >
            <div className="bg-amber-50 rounded-lg p-4 border border-amber-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-amber-600 font-medium">Pending</p>
                  <p className="text-2xl font-bold text-amber-900">{displayStats.pending}</p>
                </div>
                <AlertCircle className="text-amber-600" size={24} />
              </div>
            </div>
          </Tooltip>
        </div>

        {/* Search and Filters */}
        < div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-4" >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
              <input
                type="text"
                placeholder="Search your tasks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-1 w-full sm:w-auto">
              {[
                { key: 'pending', label: 'Pending' },
                { key: 'in_progress', label: 'In Progress' },
                { key: 'approval_pending', label: 'Approval Pending' },
                { key: 'approved', label: 'Approved' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setTaskStage(tab.key);
                    setFocusedTaskFilter(null);
                  }}
                  className={`flex-1 px-4 py-2 text-sm font-medium rounded-md transition-colors ${taskStage === tab.key
                    ? 'bg-white text-blue-600 shadow'
                    : 'text-gray-600 hover:text-gray-900'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

          </div>

          {
            focusedTaskFilter?.taskId && (
              <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                <span>
                  Showing task:
                  <span className="font-semibold"> {focusedTaskFilter.title || focusedTaskFilter.taskId}</span>
                </span>
                <button
                  type="button"
                  onClick={clearFocusedTaskFilter}
                  className="rounded-md border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-white"
                >
                  Clear filter
                </button>
              </div>
            )
          }
        </div >
      </EmployeeSection >

      {/* Tasks List */}
      < div className="bg-white rounded-lg border border-gray-200 overflow-hidden" >
        <div
          className={`grid ${hideTimersInList ? 'grid-cols-10' : 'grid-cols-11'} gap-4 px-4 py-3 text-sm font-semibold text-gray-500`}
        >
          <span className="col-span-4 pl-6 text-center">Task</span>
          <span className="col-span-2 text-center">Status</span>
          <span className="col-span-2 text-center">Progress</span>
          {!hideTimersInList && <span className="col-span-1 text-center">Timer</span>}
          <span className="col-span-2 text-center">Actions</span>
        </div>
        {/* Safe mapping - ensure filteredTasks is array */}
        {
          Array.isArray(filteredTasks) && filteredTasks.map((task) => {
            const lastPauseEntry = getLastPauseEntry(task);
            const displayProgress = normalizeProgressValue(
              progressDrafts[task?._id] ?? task?.progress ?? 0
            );
            const isApprovalPendingTask = isAwaitingReview(task);
            const approved = isApprovedTask(task);
            const isReassigned = isTaskReassigned(task);
            const isPendingBucket = !isApprovalPendingTask && !approved && !isReassigned;
            const canEditTask = isPendingBucket || isReassigned;
            const statusBadgeLabel = isReassigned
              ? 'Reassigned'
              : isApprovalPendingTask
                ? 'Approval Pending'
                : isApprovedTask
                  ? 'Approved'
                  : task.status || 'Pending';
            const statusBadgeStyle = isReassigned
              ? 'border-purple-300 bg-purple-50 text-purple-700'
              : isApprovalPendingTask
                ? 'border-amber-300 bg-amber-50 text-amber-700'
                : approved
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : getStatusStyle(task.status);

            return (
              <div
                key={task._id}
                className={`grid ${hideTimersInList ? 'grid-cols-10' : 'grid-cols-11'} items-center gap-4 px-4 py-3 border-t border-gray-100 hover:bg-gray-50 transition-colors`}
              >
                <div className="col-span-4">
                  <div className="flex flex-col gap-1">
                    <p className="font-semibold text-gray-900 leading-snug">{getTaskTitle(task)}</p>
                    {task.description && (
                      <p className="text-sm text-gray-600 mt-1 line-clamp-2">{task.description}</p>
                    )}
                    <p className="text-xs text-gray-500 mt-2">
                      Time tracked:{' '}
                      <span className="font-medium text-gray-700">
                        {formatDuration(getTrackedSeconds(task))}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="col-span-2 flex items-center justify-center">
                  <span
                    className={`px-2 py-1 text-xs font-medium rounded-full border ${statusBadgeStyle} shrink-0 self-start whitespace-nowrap`}
                  >
                    {statusBadgeLabel}
                  </span>
                </div>

                <div className="col-span-2 flex h-full items-center justify-center">
                  <AnimatedCircularProgressBar
                    value={displayProgress}
                    size={52}
                    strokeWidth={8}
                    gaugePrimaryColor="#2563eb"
                    gaugeSecondaryColor="#e5e7eb"
                    className="shrink-0"
                  />
                </div>

                {!hideTimersInList && !isTimerLocked(task) && (
                  <div className="col-span-1 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleStartTimer(task._id)}
                      disabled={task.activeTimer?.isRunning}
                      title="Start timer"
                      className="p-1 rounded-full border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <Play size={16} className="text-blue-600" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openPauseModal(task)}
                      disabled={!task.activeTimer?.isRunning}
                      title="Pause timer"
                      className="p-1 rounded-full border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <Pause size={16} className="text-amber-600" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStopTimer(task._id)}
                      disabled={!task.activeTimer?.isRunning}
                      title="Stop timer"
                      className="p-1 rounded-full border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <Square size={16} className="text-rose-600" />
                    </button>
                  </div>
                )}

                <div className="col-span-2 flex items-start justify-center">
                  <button
                    onClick={() => {
                      setSelectedTask(task);
                      setIsViewModalOpen(true);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold border border-blue-200 text-blue-600 rounded-lg hover:bg-blue-50 transition-colors"
                  >
                    View Details
                  </button>
                </div>
              </div>
            );
          })
        }
      </div >

      {/* Empty State */}
      {
        (!Array.isArray(filteredTasks) || filteredTasks.length === 0) && (
          <div className="text-center py-12 bg-white rounded-lg border border-gray-200">
            <Target size={48} className="text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No tasks found</h3>
            <p className="text-gray-600 mb-4">
              {searchQuery
                ? 'No tasks match your current search.'
                : "You don't have any tasks yet."
              }
            </p>
            <button
              onClick={() => openCreateModal()}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
            >
              Create Your First Task
            </button>
          </div>
        )
      }
      {completionCue.open && createPortal(
        <TaskCompleteModal
          isOpen={completionCue.open}
          onClose={() => setCompletionCue((prev) => ({ ...prev, open: false }))}
          preset={completionCue.preset}
          taskTitle={completionCue.taskTitle}
        />,
        document.body
      )}

      {/* Restored Modals */}


      <EditTaskModal
        task={selectedTask}
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onTaskUpdated={fetchData}
        getInitialDueDate={getCachedInitialDueDate}
      />

      <CreateTaskModal
        isOpen={isCreateModalOpen}
        onClose={handleCloseCreateModal}
        employeeKpis={employeeKpis}
        employeeKras={employeeKras}
        userId={userId}
        onTaskCreated={fetchData}
        prefillContext={createTaskContext}
      />
    </EmployeePageShell >
  );
};

const EditTaskModal = ({ task, isOpen, onClose, onTaskUpdated, getInitialDueDate }) => {
  const emptyForm = {
    title: '',
    description: '',
    priority: 'Medium',
    dueDate: '',
  };

  const buildFormState = (taskPayload) => {
    if (!taskPayload) return { ...emptyForm };
    return {
      title: getTaskTitle(taskPayload, ''),
      description: taskPayload.description || '',
      priority: taskPayload.priority || 'Medium',
      dueDate: buildDateInputValue(taskPayload.dueDate),
    };
  };

  const [formData, setFormData] = useState(() => buildFormState(task));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setFormData(buildFormState(task));
  }, [task?._id, isOpen]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!task?._id) return;

    setSubmitting(true);
    try {
      const updateData = {
        name: formData.title,
        description: formData.description,
        priority: formData.priority,
        dueDate: formData.dueDate,
        initialDueDate:
          (typeof getInitialDueDate === 'function' && getInitialDueDate(task)) ||
          task?.initialDueDate ||
          task?.dueDate ||
          null,
      };

      await taskAPI.update(task._id, updateData);
      if (typeof onTaskUpdated === 'function') {
        await onTaskUpdated();
      }
      onClose?.();
    } catch (error) {
      console.error('Error updating task:', error);
      alert('Failed to update task');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !task) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto scroll-smooth">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-semibold text-gray-900">Edit Task</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <span className="text-2xl">&times;</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Task Title *</label>
            <input
              type="text"
              required
              value={formData.title}
              onChange={(event) => setFormData({ ...formData, title: event.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Description *</label>
            <textarea
              required
              value={formData.description}
              onChange={(event) => setFormData({ ...formData, description: event.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={4}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Priority</label>
              <select
                value={formData.priority}
                onChange={(event) => setFormData({ ...formData, priority: event.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Due Date *</label>
              <input
                type="date"
                required
                value={formData.dueDate}
                onChange={(event) => setFormData({ ...formData, dueDate: event.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {(task.kraId || task.kpiId) && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <div className="text-sm text-gray-600 space-y-1">
                {task.kraId && (
                  <p>
                    <strong>KRA:</strong> {getEntityTitle(task.kraId, 'Unnamed KRA')}
                  </p>
                )}
                {task.kpiId && (
                  <div>
                    <p>
                      <strong>KPI:</strong> {getEntityTitle(task.kpiId, 'Unnamed KPI')}
                    </p>
                    {task.kpiId.targetValue && (
                      <p>
                        <strong>Target:</strong> {task.kpiId.targetValue}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-700">
              <strong>Note:</strong> You cannot change KRA/KPI assignments. Only managers can link tasks to these items.
            </p>
          </div>

          <div className="flex flex-col md:flex-row justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 w-full md:w-auto"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-blue-300 w-full md:w-auto"
            >
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const CreateTaskModal = ({
  isOpen,
  onClose,
  employeeKpis = [],
  employeeKras = [],
  userId,
  onTaskCreated,
  prefillContext,
}) => {
  const todayInputValue = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = padTwoDigits(now.getMonth() + 1);
    const day = padTwoDigits(now.getDate());
    return `${year}-${month}-${day}`;
  }, []);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    priority: 'Medium',
    dueDate: '',
    kraId: '',
    relatedKpiId: '',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setFormData({
        title: '',
        description: '',
        priority: 'Medium',
        dueDate: '',
        kraId: '',
        relatedKpiId: '',
      });
      setSubmitting(false);
      return;
    }

    if (prefillContext) {
      setFormData((prev) => ({
        ...prev,
        title: prefillContext.taskTitle || prefillContext.kpiName || prev.title,
        kraId: prefillContext.kraId || prev.kraId,
        relatedKpiId: prefillContext.kpiId || prev.relatedKpiId,
      }));
    }
  }, [isOpen, prefillContext]);

  const availableKpis = useMemo(() => {
    if (!Array.isArray(employeeKpis)) return [];
    if (!formData.kraId) return []; // Enforce selecting a KRA first
    return employeeKpis.filter(
      (kpi) => extractEntityId(kpi.kraId) === formData.kraId
    );
  }, [employeeKpis, formData.kraId]);

  const isCreateDisabled =
    submitting ||
    !formData.kraId ||
    !formData.relatedKpiId ||
    !formData.dueDate ||
    !availableKpis.length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (!formData.dueDate) {
        alert('Please select a due date.');
        setSubmitting(false);
        return;
      }

      const selectedDue = new Date(formData.dueDate);
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      if (Number.isNaN(selectedDue.getTime()) || selectedDue < startOfToday) {
        alert('Please choose a due date that is today or later.');
        setSubmitting(false);
        return;
      }

      if (!formData.kraId || !formData.relatedKpiId) {
        alert('Please select a KRA and KPI before creating the task.');
        setSubmitting(false);
        return;
      }

      const taskData = {
        ...formData,
        assignedTo: userId,
        assignedBy: userId,
        status: 'Pending',
        initialDueDate: formData.dueDate,
      };

      await taskAPI.create(taskData);
      if (typeof onTaskCreated === 'function') {
        await onTaskCreated();
      }
      setFormData({
        title: '',
        description: '',
        priority: 'Medium',
        dueDate: '',
        kraId: '',
        relatedKpiId: '',
      });
      onClose?.();
    } catch (error) {
      console.error('Error creating task:', error);
      alert('Failed to create task');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/50 flex justify-center items-start md:items-center p-4 overflow-hidden">
      <div
        className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto overscroll-contain"
        style={{ scrollbarGutter: 'stable' }}
      >
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-semibold text-gray-900">Create New Task</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <span className="text-2xl">&times;</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Task Title *
            </label>
            <input
              type="text"
              required
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter task title..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Description *
            </label>
            <textarea
              required
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Describe the task in detail..."
              rows={4}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Linked KRA *</label>
            <select
              required
              value={formData.kraId}
              onChange={(e) =>
                setFormData({ ...formData, kraId: e.target.value, relatedKpiId: '' })
              }
              disabled={!employeeKras.length}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
            >
              <option value="">Select a KRA</option>
              {employeeKras.map((kra) => (
                <option key={kra._id} value={kra._id}>
                  {getEntityTitle(kra, 'Unnamed KRA')}
                </option>
              ))}
            </select>
            {!employeeKras.length && (
              <p className="text-xs text-amber-600 mt-2">
                No KRAs are assigned to your department yet. Please contact your manager.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Linked KPI *</label>
            <select
              required
              value={formData.relatedKpiId}
              onChange={(e) => setFormData({ ...formData, relatedKpiId: e.target.value })}
              disabled={!availableKpis.length}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
            >
              <option value="">
                {formData.kraId ? 'Select a KPI' : 'Choose a KRA first'}
              </option>
              {availableKpis.map((kpi) => (
                <option key={kpi._id} value={kpi._id}>
                  {getEntityTitle(kpi, 'Unnamed KPI')}
                </option>
              ))}
            </select>
            {!availableKpis.length && formData.kraId && (
              <p className="text-xs text-amber-600 mt-2">
                There are no KPIs linked to this KRA for your department yet.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Priority *</label>
              <select
                required
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Due Date *</label>
              <input
                type="date"
                required
                min={todayInputValue}
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 w-full md:w-auto"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreateDisabled}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-blue-300 w-full md:w-auto"
              title={
                isCreateDisabled && !availableKpis.length
                  ? 'Please select a KRA and KPI before creating a task.'
                  : undefined
              }
            >
              {submitting ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
