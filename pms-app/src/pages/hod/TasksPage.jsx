import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Search, Target, CheckCircle, Clock, AlertCircle, Edit, Eye, X, ChevronDown, Play, Square, Pause, ListTodo } from 'lucide-react';

import { taskAPI, assignmentAPI, kraAPI, kpiAPI, userAPI } from '../../services/api';
import HodPageShell from '../../components/shared/HodPageShell';
import TaskCompleteModal from '../../components/shared/TaskCompleteModal';
import { AnimatedCircularProgressBar } from '../../components/ui/animated-circular-progress-bar';
import { Slider, Button, Box } from '@mui/joy';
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

const extractEntityId = (entity) => (entity?._id ? entity._id : entity);

const normalizeNameFragment = (value) => {
  if (value === undefined || value === null) return '';
  const cleaned = value.toString().trim();
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  const invalidPattern = /^(?:undefined|null|n\/a|na)(?:\s+(?:undefined|null|n\/a|na))*$/i;
  if (invalidPattern.test(lower)) {
    return '';
  }

  return cleaned;
};

const getUserDisplayName = (user, fallback = 'Unnamed Team Member') => {
  if (!user || typeof user === 'string') {
    const normalized = normalizeNameFragment(user);
    return normalized || fallback;
  }

  const candidates = [
    normalizeNameFragment(user.name),
    normalizeNameFragment(user.fullName),
    normalizeNameFragment(
      [normalizeNameFragment(user.firstName), normalizeNameFragment(user.lastName)]
        .filter(Boolean)
        .join(' ')
        .trim()
    ),
    normalizeNameFragment(user.employeeName),
  ];

  const selected = candidates.find(Boolean);
  if (selected) return selected;

  const emailCandidate = normalizeNameFragment(user.email);
  if (emailCandidate) return emailCandidate;

  return fallback;
};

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

const getTaskTitle = (task, fallback = 'Untitled Task') =>
  task?.name || task?.title || fallback;

const isApprovedTask = (task) => {
  if (!task) return false;
  if (task.reviewStatus) return task.reviewStatus === 'Approved';
  return task.approvalStatus === 'Approved';
};

const isAwaitingReview = (task) => {
  if (!task) return false;
  const status = task.status || '';
  if (task.reviewStatus) {
    return task.reviewStatus === 'Awaiting' && status === 'Completed';
  }
  return status === 'Completed' && task.approvalStatus !== 'Approved';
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

const ReassignTaskModal = ({ task, employees, onClose, onSubmit }) => {
  const [assignee, setAssignee] = useState('');
  const [comments, setComments] = useState('');
  const lastTaskIdRef = useRef(null);

  useEffect(() => {
    if (!task) {
      lastTaskIdRef.current = null;
      setAssignee('');
      setComments('');
      return;
    }

    if (lastTaskIdRef.current === task._id) {
      return;
    }

    lastTaskIdRef.current = task._id;
    setAssignee(extractEntityId(task.assignedTo) || '');
    setComments('');
  }, [task]);

  if (!task) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    await onSubmit(task._id, {
      assignedTo: assignee || extractEntityId(task.assignedTo),
      progress: 0,
      comments: comments.trim() || undefined,
      kpiId: extractEntityId(task.kpiId),
      kpiName: getEntityTitle(task.kpiId, 'KPI'),
    });
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-sm flex justify-center items-center p-4" style={{ zIndex: 100002 }}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg transform transition-all scale-100 opacity-100 flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between p-6 border-b border-gray-100 shrink-0">
          <h2 className="text-xl font-semibold text-gray-900">Reopen Task</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X size={20} className="text-gray-500" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-6 overflow-y-auto">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Assign To *
            </label>
            <select
              required
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select a team member</option>
              {(Array.isArray(employees) ? employees : []).map((member) => (
                <option key={extractEntityId(member)} value={extractEntityId(member)}>
                  {getUserDisplayName(member)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Comments (optional)
            </label>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={3}
              placeholder="Add a note about why you are reassigning this task"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Reopen Task
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};



const EditTaskModal = ({ task, isOpen, onClose, kras, kpis, onTaskUpdated }) => {
  const emptyForm = {
    title: '',
    description: '',
    priority: 'Medium',
    dueDate: '',
    kraId: '',
    relatedKpiId: '',
  };
  const buildFormState = (taskPayload) => {
    if (!taskPayload) return { ...emptyForm };
    return {
      title: getTaskTitle(taskPayload, ''), // Map task.name/title to formData.title
      description: taskPayload.description,
      priority: taskPayload.priority || 'Medium',
      dueDate: buildDateInputValue(taskPayload.dueDate),
      kraId: extractEntityId(taskPayload.kraId) || '',
      relatedKpiId: extractEntityId(taskPayload.kpiId) || '',
    };
  };
  const [formData, setFormData] = useState(buildFormState(task));
  const availableKras = useMemo(() => (Array.isArray(kras) ? kras : []), [kras]);
  const availableEditKpis = useMemo(() => {
    if (!Array.isArray(kpis)) return [];
    if (!formData.kraId) return kpis;
    return kpis.filter((kpi) => extractEntityId(kpi.kraId) === formData.kraId);
  }, [kpis, formData.kraId]);
  useEffect(() => {
    setFormData(buildFormState(task));
  }, [task?._id, isOpen]);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const updateData = {
        name: formData.title, // Map formData.title back to name
        description: formData.description,
        priority: formData.priority,
        dueDate: formData.dueDate,
      };
      if (formData.kraId) {
        updateData.kraId = formData.kraId;
      }
      if (formData.relatedKpiId) {
        updateData.relatedKpiId = formData.relatedKpiId;
      }

      await taskAPI.update(task._id, updateData);
      if (onTaskUpdated) {
        await onTaskUpdated();
      }
      onClose();
    } catch (error) {
      console.error('Error updating task:', error);
      alert('Failed to update task');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !task) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/50 flex justify-center items-start md:items-center p-4 overflow-hidden">
      <div className="flex min-h-full items-center justify-center p-4 w-full">
        <div
          className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto scroll-smooth"
          style={{ scrollbarGutter: 'stable' }}
        >
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-semibold text-gray-900">Edit Task</h2>
            <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
              <span className="text-2xl">&times;</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Task Title */}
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
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description *
              </label>
              <textarea
                required
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={4}
              />
            </div>

            {/* Priority and Due Date */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Priority</label>
                <select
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
                  value={formData.dueDate}
                  onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* KRA/KPI selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Linked KRA & KPI
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <select
                    value={formData.kraId}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        kraId: e.target.value,
                        relatedKpiId: '',
                      }))
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  >
                    <option value="">Select a KRA</option>
                    {availableKras.map((kra) => (
                      <option key={extractEntityId(kra)} value={extractEntityId(kra)}>
                        {getEntityTitle(kra, 'Unnamed KRA')}
                      </option>
                    ))}
                  </select>
                  {!availableKras.length && (
                    <p className="mt-1 text-xs text-gray-500">No KRAs available for this department.</p>
                  )}
                </div>
                <div>
                  <select
                    value={formData.relatedKpiId}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        relatedKpiId: e.target.value,
                      }))
                    }
                    disabled={!availableEditKpis.length}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm disabled:bg-gray-100"
                  >
                    <option value="">
                      {formData.kraId
                        ? availableEditKpis.length
                          ? 'Select a KPI'
                          : 'No KPIs for selected KRA'
                        : 'Select a KPI'}
                    </option>
                    {availableEditKpis.map((kpi) => (
                      <option key={kpi._id} value={kpi._id}>
                        {getEntityTitle(kpi, 'Unnamed KPI')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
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
    </div>,
    document.body
  );
};

const ViewTaskModal = ({
  task,
  isOpen,
  onClose,
  isEmployeeView,
  onApprove,
  onReassign,
  onStatusChange,
  resolveAssigneeName,
  getCachedInitialDueDate,
  getTrackedSeconds,
  getStatusStyle,
  progressDrafts,
  onProgressDraftChange,
  onProgressCommit,
  onStartTimer,
  onOpenPause,
  onStopTimer,
  viewMode,
  isManagerCompletedView
}) => {
  const scrollContainerRef = useRef(null);
  const scrollPositionsRef = useRef(new Map());
  const lastPauseEntry = getLastPauseEntry(task);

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
    // maintain scroll position only
    if (!isOpen || !task?._id) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const storedPosition = scrollPositionsRef.current.get(task._id) ?? 0;
    container.scrollTo({
      top: storedPosition,
      behavior: storedPosition ? 'smooth' : 'auto',
    });
  }, [isOpen, task?._id]);

  if (!isOpen || !task) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black bg-opacity-50 flex justify-center items-start md:items-center p-4 overflow-hidden" style={{ zIndex: 99999 }}>
      <div className="flex min-h-full items-center justify-center p-4 w-full">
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
              <h3 className="text-lg font-medium text-gray-900 mb-2">{getTaskTitle(task)}</h3>
              <p className="text-gray-600">{task.description}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <span className="text-sm text-gray-500">Assigned To</span>
                <p className="font-medium">{resolveAssigneeName(task.assignedTo)}</p>
              </div>
              <div>
                <span className="text-sm text-gray-500">Status</span>
                <p>
                  <span className={`px-2 py-1 text-xs font-medium rounded-full border ${getStatusStyle(task.status)}`}>
                    {task.status}
                  </span>
                </p>
              </div>
              <div>
                <span className="text-sm text-gray-500">Approval Status</span>
                <p className="font-medium">
                  {task.reviewStatus
                    ? task.reviewStatus === 'Awaiting'
                      ? 'Approval Pending'
                      : task.reviewStatus
                    : task.approvalStatus || 'Not Required'}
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

            <div className="border-t pt-4">
              <h4 className="font-medium text-gray-900 mb-2">Progress</h4>
              {viewMode === 'my' && !isManagerCompletedView ? (
                <div>
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Current Status
                    </label>
                    <select
                      value={task.status}
                      onChange={(e) => onStatusChange(task, e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>

                  <p className="text-lg font-semibold text-gray-900">
                    {progressDrafts[task._id] ?? task.progress ?? 0}%
                  </p>
                  <div className="mt-2 space-y-2">
                    <div className="px-2">
                      <Slider
                        aria-label="Task Progress"
                        step={10}
                        marks
                        min={0}
                        max={100}
                        valueLabelDisplay="auto"
                        value={progressDrafts[task._id] ?? task.progress ?? 0}
                        onChange={(e, val) =>
                          onProgressDraftChange(
                            task._id,
                            val,
                            progressDrafts[task._id] ?? task.progress ?? 0
                          )
                        }
                        onChangeCommitted={(e, val) => {
                          const latestProgress =
                            progressDrafts[task._id] ?? task.progress ?? 0;
                          onProgressCommit(task, val); // Using val directly from commit event
                        }}
                        sx={{
                          "--Slider-trackSize": "8px",
                          "--Slider-thumbSize": "20px",
                          "--Slider-markSize": "5px",
                          color: "primary.500",
                        }}
                      />
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 mt-2">
                    {progressDrafts[task._id] ?? task.progress ?? 0}% complete
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-lg font-semibold text-gray-900">
                    {progressDrafts[task._id] ?? task.progress ?? 0}%
                  </p>
                  {isManagerCompletedView && (
                    <p className="text-xs text-gray-500 mt-1">Progress locked for completed tasks.</p>
                  )}
                </div>
              )}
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
              {!isEmployeeView && task.status !== 'Completed' && (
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
              )}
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
            </div>

            {isEmployeeView && isAwaitingReview(task) && (
              <div className="flex flex-col md:flex-row gap-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => onApprove && onApprove(task._id)}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
                >
                  Approve Task
                </button>
                <button
                  type="button"
                  onClick={() => onReassign && onReassign(task)}
                  className="px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600"
                >
                  Reopen Task
                </button>
              </div>
            )}

            {/* Edit actions intentionally hidden in employee detail modal */}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const TasksPage = ({ user, onNavigate, navigationParams = {} }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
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
  const [viewMode, setViewMode] = useState('my');
  const [teamMembers, setTeamMembers] = useState([]);
  const [myTasksCollection, setMyTasksCollection] = useState([]);
  const [teamTasksCollection, setTeamTasksCollection] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState('all');
  const [externalAssignees, setExternalAssignees] = useState({});
  const [reassignModalTask, setReassignModalTask] = useState(null);
  const [employeeTaskStage, setEmployeeTaskStage] = useState('pending');
  const [myTaskStage, setMyTaskStage] = useState('pending');
  const [progressDrafts, setProgressDrafts] = useState({});
  const [completionConfirmContext, setCompletionConfirmContext] = useState(null);
  const [focusedTaskFilter, setFocusedTaskFilter] = useState(null);
  const [focusedKpiFilter, setFocusedKpiFilter] = useState(null);
  const userId = user?._id;
  const lastProgressBeforeCompletionRef = useRef({});
  const [completionCue, setCompletionCue] = useState({
    open: false,
    preset: completionPresets[0],
    taskTitle: '',
  });
  const [taskActionNotice, setTaskActionNotice] = useState(null);
  const isManagerCompletedView = viewMode === 'my' && myTaskStage === 'completed';
  const completionTimeoutRef = useRef(null);
  const isAnyModalOpen =
    isCreateModalOpen ||
    isEditModalOpen ||
    isViewModalOpen ||
    Boolean(pauseModalTask) ||
    Boolean(reassignModalTask);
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
    try {
      localStorage.setItem(
        `pms_hod_initial_due_cache_${userId}`,
        JSON.stringify(payload)
      );
    } catch (error) {
      console.error('Failed to persist initial due date cache:', error);
    }
  }, [userId]);
  const loadInitialDueDateCache = useCallback(() => {
    if (!userId) {
      initialDueDateCacheRef.current = new Map();
      return;
    }
    const raw = localStorage.getItem(`pms_hod_initial_due_cache_${userId}`);
    if (!raw) {
      initialDueDateCacheRef.current = new Map();
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      initialDueDateCacheRef.current = new Map(
        Object.entries(parsed).map(([key, value]) => [key, value])
      );
    } catch (error) {
      console.error('Failed to load initial due date cache:', error);
      initialDueDateCacheRef.current = new Map();
    }
  }, [userId]);
  useEffect(() => {
    loadInitialDueDateCache();
  }, [loadInitialDueDateCache]);
  const cacheInitialDueDates = useCallback((taskList = []) => {
    const map = initialDueDateCacheRef.current;
    let isDirty = false;
    (Array.isArray(taskList) ? taskList : []).forEach((task) => {
      if (!task?._id) return;
      const cachedValue = map.get(task._id);
      const candidateInitial = task.initialDueDate || task.dueDate || null;
      if (cachedValue && task.initialDueDate && cachedValue !== task.initialDueDate) {
        map.set(task._id, task.initialDueDate);
        isDirty = true;
        return;
      }
      if (cachedValue || !candidateInitial) return;
      map.set(task._id, candidateInitial);
      isDirty = true;
    });
    if (isDirty) {
      persistInitialDueDateCache();
    }
  }, [persistInitialDueDateCache]);
  const getCachedInitialDueDate = useCallback(
    (task) => {
      if (!task?._id) return null;
      const cached = initialDueDateCacheRef.current.get(task._id);
      if (cached) {
        if (task.initialDueDate && cached !== task.initialDueDate) {
          initialDueDateCacheRef.current.set(task._id, task.initialDueDate);
          persistInitialDueDateCache();
          return task.initialDueDate;
        }
        return cached || null;
      }
      const fallback = task.initialDueDate || task.dueDate || null;
      if (fallback) {
        initialDueDateCacheRef.current.set(task._id, fallback);
        persistInitialDueDateCache();
        return fallback;
      }
      return null;
    },
    [persistInitialDueDateCache]
  );
  const findTaskById = useCallback(
    (taskId) => {
      if (!taskId) return null;
      const collections = [tasks, myTasksCollection, teamTasksCollection];
      for (const collection of collections) {
        if (!Array.isArray(collection)) continue;
        const match = collection.find((task) => task?._id === taskId);
        if (match) return match;
      }
      if (selectedTask?._id === taskId) return selectedTask;
      return null;
    },
    [myTasksCollection, selectedTask, tasks, teamTasksCollection]
  );

  useEffect(() => {
    if (navigationParams?.taskId) {
      setFocusedTaskFilter({ taskId: String(navigationParams.taskId) });
      setViewMode('employees');
      setSelectedEmployee('all');
      setEmployeeTaskStage('pending');
      setSearchQuery('');
    } else {
      setFocusedTaskFilter(null);
    }
  }, [navigationParams?.taskId]);

  useEffect(() => {
    if (navigationParams?.kpiId) {
      setFocusedKpiFilter({
        kpiId: String(navigationParams.kpiId),
        kpiName: navigationParams?.kpiName,
      });
      setViewMode('employees');
      setSelectedEmployee('all');
    } else {
      setFocusedKpiFilter(null);
    }
  }, [navigationParams?.kpiId, navigationParams?.kpiName]);

  useEffect(() => {
    if (!focusedTaskFilter?.taskId) return;
    const targetTask = (Array.isArray(teamTasksCollection) ? teamTasksCollection : []).find(
      (task) => String(task?._id || task?.id) === focusedTaskFilter.taskId
    );
    if (!targetTask) return;

    const assigneeId = extractEntityId(targetTask.assignedTo);
    if (assigneeId) {
      setSelectedEmployee(String(assigneeId));
    }
    setEmployeeTaskStage(deriveTaskStageFromStatus(targetTask));

    setFocusedTaskFilter((prev) => {
      if (!prev) return prev;
      if (prev.title && prev.employeeName) return prev;
      return {
        ...prev,
        title: getTaskTitle(targetTask, 'Task'),
        employeeName: getUserDisplayName(targetTask.assignedTo),
      };
    });
  }, [focusedTaskFilter?.taskId, teamTasksCollection]);

  const clearFocusedTaskFilter = useCallback(() => {
    setFocusedTaskFilter(null);
    setSelectedEmployee('all');
    setEmployeeTaskStage('pending');
    setFocusedKpiFilter(null);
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
  const fetchUsersByEmails = useCallback(async (emails = []) => {
    const uniqueEmails = Array.from(
      new Set(
        emails
          .filter((email) => typeof email === 'string' && email.includes('@'))
          .map((email) => email.toLowerCase())
      )
    );

    if (!uniqueEmails.length) return;

    try {
      const responses = await Promise.allSettled(
        uniqueEmails.map((email) => userAPI.getNameByEmail(email))
      );

      const resolvedUsers = {};

      responses.forEach((result, index) => {
        if (result.status !== 'fulfilled') {
          return;
        }
        const userPayload = result.value?.data?.user;
        if (userPayload) {
          resolvedUsers[uniqueEmails[index]] = userPayload;
        }
      });

      if (Object.keys(resolvedUsers).length > 0) {
        setExternalAssignees((prev) => ({
          ...prev,
          ...resolvedUsers,
        }));
      }
    } catch (error) {
      console.error('Error fetching user details for assignees:', error);
    }
  }, []);
  const rosterMembers = useMemo(() => {
    const rosterMap = new Map();
    (Array.isArray(teamMembers) ? teamMembers : []).forEach((member) => {
      const memberId = extractEntityId(member);
      if (!memberId) return;
      rosterMap.set(memberId, member);
    });

    Object.entries(externalAssignees || {}).forEach(([email, member]) => {
      if (!member) return;
      const memberId = extractEntityId(member) || email;
      if (!memberId) return;
      rosterMap.set(memberId, member);
    });

    (Array.isArray(teamTasksCollection) ? teamTasksCollection : []).forEach((task) => {
      const assignee = task?.assignedTo;
      if (!assignee) return;
      if (typeof assignee === 'object') {
        const memberId = extractEntityId(assignee);
        if (!memberId) return;
        if (!rosterMap.has(memberId)) {
          rosterMap.set(memberId, assignee);
        }
      } else if (typeof assignee === 'string') {
        const emailKey = assignee.toLowerCase();
        if (externalAssignees[emailKey]) {
          rosterMap.set(emailKey, externalAssignees[emailKey]);
        } else if (!rosterMap.has(assignee)) {
          rosterMap.set(assignee, { _id: assignee, email: assignee });
        }
      }
    });
    return Array.from(rosterMap.values());
  }, [teamMembers, teamTasksCollection, externalAssignees]);

  const resolveRosterMemberById = useCallback(
    (memberId) => {
      if (!memberId) return null;
      const normalizedId = memberId.toString();
      return (
        rosterMembers.find((member) => {
          const candidateId = extractEntityId(member);
          return candidateId && candidateId.toString() === normalizedId;
        }) || null
      );
    },
    [rosterMembers]
  );

  const applyReassignmentLocally = useCallback(
    (taskId, assignedToId, progressValue = 0) => {
      if (!taskId) return;
      const resolvedAssignee = resolveRosterMemberById(assignedToId);
      const normalizeTask = (task) => {
        if (!task || task._id !== taskId) return task;
        const nextProgress =
          typeof progressValue === 'number' && Number.isFinite(progressValue)
            ? progressValue
            : 0;
        return {
          ...task,
          status: 'Pending',
          progress: nextProgress,
          approvalStatus: 'Reassigned',
          reviewStatus: 'Reassigned',
          reviewAction: 'reassign',
          reassignedAt: new Date().toISOString(),
          assignedTo: resolvedAssignee || assignedToId || task.assignedTo,
        };
      };
      const mapCollection = (collection) => {
        if (!Array.isArray(collection)) return collection;
        return collection.map((task) => normalizeTask(task));
      };
      setTasks((prev) => mapCollection(prev));
      setMyTasksCollection((prev) => mapCollection(prev));
      setTeamTasksCollection((prev) => mapCollection(prev));
      setSelectedTask((prev) => normalizeTask(prev));
    },
    [resolveRosterMemberById]
  );

  const resolveAssigneeName = (assignee) => {
    if (!assignee) return 'Unassigned';

    const lookupRosterMember = (identifier) => {
      if (!identifier) return null;
      return rosterMembers.find((member) => {
        const memberId = extractEntityId(member);
        if (memberId && memberId.toString() === identifier.toString()) return true;
        if (member?.email && typeof identifier === 'string') {
          return member.email.toLowerCase() === identifier.toLowerCase();
        }
        return false;
      });
    };

    if (typeof assignee === 'object') {
      const directName = getUserDisplayName(assignee, '');
      if (directName) return directName;

      const rosterMatch = lookupRosterMember(extractEntityId(assignee));
      if (rosterMatch) {
        const rosterName = getUserDisplayName(rosterMatch, '');
        if (rosterName) return rosterName;
      }

      return 'Unassigned';
    }

    const normalizedAssignee = typeof assignee === 'string' ? assignee.toLowerCase() : assignee;

    if (typeof normalizedAssignee === 'string' && externalAssignees[normalizedAssignee]) {
      return getUserDisplayName(externalAssignees[normalizedAssignee]);
    }

    const matchedMember = lookupRosterMember(assignee);
    if (matchedMember) return getUserDisplayName(matchedMember);

    if (typeof normalizedAssignee === 'string') {
      if (normalizedAssignee.includes('@')) {
        const localPart = normalizedAssignee.split('@')[0];
        const chunks = localPart.split(/[._-]/).filter(Boolean);
        if (chunks.length) {
          return chunks
            .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
            .join(' ');
        }
      }
      return normalizedAssignee;
    }

    return 'Unassigned';
  };

  const statusOptions = ['All', 'Pending', 'In Progress', 'Completed'];
  const isSelfManagedTask = useCallback(
    (task) => {
      if (!task) return false;
      const assigneeId = extractEntityId(task.assignedTo);
      const assignerId = extractEntityId(task.assignedBy);
      return assigneeId && assignerId && assigneeId === assignerId && assigneeId === userId;
    },
    [userId]
  );

  const isSelfTaskLocked = useCallback(
    (task) => {
      if (!task) return false;
      const assigneeId = extractEntityId(task.assignedTo);
      const isMyTask = assigneeId && userId && assigneeId === userId;
      const completedByMe = isMyTask && task.status === 'Completed';
      const backendLocked = Boolean(task.hodCompletionLocked);
      const autoApprovedSelfManaged =
        isSelfManagedTask(task) && task.approvalStatus === 'Approved';
      return backendLocked || completedByMe || autoApprovedSelfManaged;
    },
    [isSelfManagedTask, userId]
  );

  const departmentId = extractEntityId(user?.department);
  const getTaskTitle = (task, fallback = 'Untitled Task') =>
    task?.name || task?.title || fallback;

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
    const status = task.status || '';
    if (task.reviewStatus) {
      return task.reviewStatus === 'Awaiting' && status === 'Completed';
    }
    return status === 'Completed' && task.approvalStatus !== 'Approved' && task.approvalStatus !== 'Not Required';
  };

  const deriveTaskStageFromStatus = (task) => {
    if (!task) return 'pending';
    if (isApprovedTask(task)) return 'approved';
    if (isAwaitingReview(task)) return 'approval_pending';
    if (task.status === 'In Progress') return 'in_progress';
    return 'pending';
  };

  useEffect(() => {
    const interval = setInterval(() => setTimerTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setSelectedEmployee('all');
  }, [viewMode]);

  useEffect(() => {
    if (!taskActionNotice) return undefined;
    const timer = setTimeout(() => setTaskActionNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [taskActionNotice]);

  const employeeKpis = useMemo(() => (Array.isArray(kpis) ? kpis : []), [kpis]);
  const employeeKras = useMemo(() => (Array.isArray(kras) ? kras : []), [kras]);

  const fetchData = useCallback(async ({ silent = false } = {}) => {

    try {

      if (!userId) {

        setTasks([]);

        setKpis([]);

        setKras([]);
        setTeamMembers([]);
        setMyTasksCollection([]);
        setTeamTasksCollection([]);
        setProgressDrafts({});
        lastProgressBeforeCompletionRef.current = {};
        return;
      }



      if (!silent) {
        setLoading(true);
      }



      const assignmentsPromise = departmentId
        ? assignmentAPI.listByDepartment(departmentId)
        : assignmentAPI.listMine();
      const kraPromise = departmentId ? kraAPI.byDepartment(departmentId) : kraAPI.list();
      const kpiPromise = kpiAPI.list();
      const teamPromise = departmentId
        ? userAPI.getNamesByDepartment(departmentId)
        : userAPI.list();

      const [tasksResponse, assignmentsResponse, kraResponse, kpiResponse, teamResponse] = await Promise.all([
        taskAPI.list(
          focusedKpiFilter?.kpiId
            ? { kpiId: focusedKpiFilter.kpiId }
            : {}
        ),
        assignmentsPromise,
        kraPromise,
        kpiPromise,
        teamPromise,
      ]);

      const normalizedTasks = normalizeApiArray(tasksResponse.data);
      const normalizedAssignments = normalizeApiArray(assignmentsResponse.data, 'assignments');
      const normalizedApiKras = normalizeApiArray(kraResponse.data, 'kras');
      const normalizedApiKpis = normalizeApiArray(kpiResponse.data, 'kpis');
      const normalizedTeamMembers = (() => {
        const primary = normalizeApiArray(teamResponse?.data, 'users');
        if (primary.length) return primary;
        if (Array.isArray(teamResponse?.data)) return teamResponse.data;
        if (Array.isArray(teamResponse)) return teamResponse;
        return [];
      })();

      const { assignedKras, assignedKpis } = buildEmployeeEntitiesFromAssignments(
        normalizedAssignments,
        userId
      );

      const filteredApiKras = departmentId
        ? normalizedApiKras.filter(
          (kra) => extractEntityId(kra.departmentId) === departmentId
        )
        : normalizedApiKras;

      const mergedKras = mergeEntitiesById(filteredApiKras, assignedKras);
      const scopedKras = mergedKras;

      const scopedKraIds = new Set(scopedKras.map((kra) => extractEntityId(kra)));

      const mergedKpis = mergeEntitiesById(normalizedApiKpis, assignedKpis);

      const scopedKpis = (() => {
        if (!departmentId) return mergedKpis;
        const filtered = mergedKpis.filter((kpi) =>
          scopedKraIds.has(extractEntityId(kpi.kraId))
        );
        return filtered.length ? filtered : mergedKpis;
      })();

      const sanitizedTeamMembers = normalizedTeamMembers
        .map((member) => {
          const memberId = extractEntityId(member);
          if (!memberId || memberId === userId) return null;
          const displayName = getUserDisplayName(member, member.email || 'Unnamed Team Member');
          return {
            ...member,
            _id: memberId,
            name: displayName,
          };
        })
        .filter(Boolean);
      const nameLookup = new Map();
      sanitizedTeamMembers.forEach((member) => {
        const id = extractEntityId(member);
        if (!id) return;
        nameLookup.set(id.toString(), getUserDisplayName(member));
      });

      const normalizeTaskAssignee = (task) => {
        if (!task) return task;
        const assigneeId = extractEntityId(task.assignedTo);
        if (!assigneeId) return task;
        const displayName = nameLookup.get(assigneeId.toString());
        if (!displayName) return task;

        const clonedTask = { ...task };
        if (typeof task.assignedTo === 'object') {
          clonedTask.assignedTo = {
            ...task.assignedTo,
            _id: assigneeId,
            name: displayName,
            fullName: displayName,
            employeeName: displayName,
          };
        } else {
          clonedTask.assignedTo = {
            _id: assigneeId,
            name: displayName,
            fullName: displayName,
            employeeName: displayName,
          };
        }
        return clonedTask;
      };
      const enforceApprovalPending = (task) => {
        if (!task) return task;
        // If backend review flags exist, prefer them to derive approvalStatus for UI continuity.
        if (task.reviewStatus) {
          if (task.reviewStatus === 'Approved') {
            return { ...task, approvalStatus: 'Approved' };
          }
          if (task.reviewStatus === 'Awaiting') {
            return { ...task, approvalStatus: 'Pending' };
          }
        }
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
      const normalizedTasksWithNames = normalizedTasks
        .map(normalizeTaskAssignee)
        .map(enforceApprovalPending);
      const teamMemberIds = new Set(sanitizedTeamMembers.map((member) => extractEntityId(member)));

      const myTasksData = normalizedTasksWithNames.filter(
        (task) => extractEntityId(task.assignedTo) === userId
      );

      const departmentTasksData = normalizedTasksWithNames.filter((task) => {
        const assigneeId = extractEntityId(task.assignedTo);
        if (!assigneeId || assigneeId === userId) return false;
        if (teamMemberIds.size > 0) {
          return teamMemberIds.has(assigneeId);
        }
        return !!departmentId ? false : assigneeId !== userId;
      });

      cacheInitialDueDates(normalizedTasksWithNames);
      cacheInitialDueDates(myTasksData);
      cacheInitialDueDates(departmentTasksData);

      setTasks(normalizedTasksWithNames);
      setMyTasksCollection(myTasksData);
      setTeamTasksCollection(departmentTasksData);
      setProgressDrafts({});
      lastProgressBeforeCompletionRef.current = normalizedTasksWithNames.reduce((acc, task) => {
        if (task?._id) {
          acc[task._id] = normalizeProgressValue(task.progress ?? 0);
        }
        return acc;
      }, {});
      setTeamMembers(sanitizedTeamMembers);
      setKpis(scopedKpis);
      setKras(scopedKras);

      const emailAssignees = normalizedTasks
        .map((task) => task?.assignedTo)
        .filter((value) => typeof value === 'string' && value.includes('@'));
      if (emailAssignees.length) {
        await fetchUsersByEmails(emailAssignees);
      }

      setSelectedTask((prev) =>
        prev ? normalizedTasksWithNames.find((task) => task._id === prev._id) || prev : null
      );

    } catch (error) {

      console.error('�?O Error in fetchData:', error);

      setTasks([]);

      setKpis([]);

      setKras([]);
      setTeamMembers([]);
      setMyTasksCollection([]);
      setTeamTasksCollection([]);
      setProgressDrafts({});
      lastProgressBeforeCompletionRef.current = {};
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [cacheInitialDueDates, departmentId, fetchUsersByEmails, focusedKpiFilter?.kpiId, userId]);

  // Fetch real data from APIs
  useEffect(() => {
    fetchData();
  }, [fetchData]);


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
      await fetchData({ silent: true });
    } catch (error) {
      const serverMessage = error?.response?.data?.message || error.message;
      console.error('Error starting timer:', serverMessage);
      if (serverMessage?.toLowerCase().includes('timer already running')) {
        try {
          await taskAPI.stopTimer(taskId, {
            reason: 'Auto-stopped previous running timer before restart',
          });
          await taskAPI.startTimer(taskId);
          await fetchData({ silent: true });
          return;
        } catch (retryError) {
          console.error('Retry start timer failed:', retryError?.response?.data || retryError);
        }
      }
      alert(serverMessage || 'Unable to start timer for this task.');
    }
  };

  const handleStopTimer = async (taskId) => {
    try {
      await taskAPI.stopTimer(taskId, { reason: 'Stopped by employee' });
      await fetchData({ silent: true });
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
      await fetchData({ silent: true });
      closePauseModal();
    } catch (error) {
      console.error('Error pausing timer:', error);
      alert('Unable to pause timer right now.');
    }
  };

  const stopTimerIfActive = async (taskId, reason = 'Task marked as completed') => {
    const task = (Array.isArray(tasks) ? tasks : []).find((t) => t?._id === taskId);
    if (!task?.activeTimer?.isRunning) return;
    try {
      await taskAPI.stopTimer(taskId, { reason });
    } catch (error) {
      console.error('Error stopping active timer:', error);
    }
  };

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

  const handleStatusUpdate = async (taskOrId, newStatus) => {
    try {
      const resolvedTask =
        taskOrId && typeof taskOrId === 'object' ? taskOrId : findTaskById(taskOrId);
      const taskId =
        typeof taskOrId === 'string'
          ? taskOrId
          : taskOrId?._id || resolvedTask?._id;
      if (!taskId) return;

      if (resolvedTask && isSelfTaskLocked(resolvedTask)) {
        alert('This auto-approved task can no longer be modified.');
        return;
      }

      if (newStatus === 'Completed') {
        await stopTimerIfActive(taskId, 'Timer auto-stopped when task completed');
      }

      const updatePayload = { status: newStatus };
      if (newStatus === 'Completed') {
        updatePayload.progress = 100;
        updatePayload.approvalStatus = 'Pending';
      } else {
        updatePayload.approvalStatus = 'Not Required';
      }

      await taskAPI.update(taskId, updatePayload);
      if (newStatus === 'Completed') {
        const completedTask =
          (Array.isArray(tasks) ? tasks : []).find((task) => task?._id === taskId) || {
            _id: taskId,
          };
        triggerCompletionCelebration(completedTask);
      }
      await fetchData({ silent: true }); // Refresh the task list
    } catch (error) {
      console.error('Error updating task status:', error);
      alert('Failed to update task status');
    }
  };

  const updateTaskProgressLocally = useCallback((taskId, newProgress, { finalizeCompletion = false } = {}) => {
    const normalizedProgress = normalizeProgressValue(newProgress);
    const deriveStatus = (currentStatus) => {
      if (normalizedProgress >= 100) {
        if (finalizeCompletion) return 'Completed';
        return currentStatus;
      }
      return 'In Progress';
    };
    const deriveReviewState = (task) => {
      if (!finalizeCompletion) return {};
      return {
        approvalStatus: 'Pending',
        reviewStatus: 'Awaiting',
        approvedBy: null,
        approvedAt: null,
        reviewedBy: null,
        reviewedAt: null,
        reviewAction: null,
        reviewComment: null,
        reassignedBy: null,
        reassignedAt: null,
      };
    };
    const mapCollection = (collection) => {
      if (!Array.isArray(collection)) return collection;
      return collection.map((task) => {
        if (!task || task._id !== taskId) return task;
        return {
          ...task,
          progress: normalizedProgress,
          status: deriveStatus(task.status),
          ...deriveReviewState(task),
        };
      });
    };
    setTasks((prev) => mapCollection(prev));
    setMyTasksCollection((prev) => mapCollection(prev));
    setTeamTasksCollection((prev) => mapCollection(prev));
    setSelectedTask((prev) => {
      if (!prev || prev._id !== taskId) return prev;
      return {
        ...prev,
        progress: normalizedProgress,
        status: deriveStatus(prev.status),
        ...deriveReviewState(prev),
      };
    });
  }, []);

  const handleProgressDraftChange = useCallback(
    (taskId, newProgress, previousProgressOverride) => {
      const normalizedProgress = normalizeProgressValue(newProgress);
      const previousNormalized =
        previousProgressOverride !== undefined
          ? normalizeProgressValue(previousProgressOverride)
          : undefined;
      setProgressDrafts((prev) => ({
        ...prev,
        [taskId]: normalizedProgress,
      }));
      updateTaskProgressLocally(taskId, normalizedProgress);

      if (normalizedProgress < 100) {
        lastProgressBeforeCompletionRef.current[taskId] = normalizedProgress;
      } else if (previousNormalized !== undefined) {
        lastProgressBeforeCompletionRef.current[taskId] = previousNormalized;
      }
    },
    [updateTaskProgressLocally]
  );

  const commitProgressUpdate = useCallback(
    async (taskOrId, newProgress, { finalizeLocally = false } = {}) => {
      const normalizedProgress = normalizeProgressValue(newProgress);
      const resolvedTask =
        taskOrId && typeof taskOrId === 'object' ? taskOrId : findTaskById(taskOrId);
      const taskId =
        typeof taskOrId === 'string'
          ? taskOrId
          : taskOrId?._id || resolvedTask?._id;
      if (!taskId) return;

      if (resolvedTask && isSelfTaskLocked(resolvedTask)) {
        alert('This auto-approved task can no longer be modified.');
        return;
      }

      try {
        await taskAPI.update(taskId, {
          status: normalizedProgress === 100 ? 'Completed' : 'In Progress',
          progress: normalizedProgress,
          approvalStatus:
            normalizedProgress === 100
              ? 'Pending'
              : 'Not Required',
        });
        if (normalizedProgress === 100) {
          await stopTimerIfActive(taskId, 'Timer auto-stopped when task completed');
        }
        if (finalizeLocally) {
          updateTaskProgressLocally(taskId, normalizedProgress, {
            finalizeCompletion: normalizedProgress === 100,
          });
        }
        if (normalizedProgress === 100) {
          const completedTask = resolvedTask || findTaskById(taskId) || { _id: taskId };
          triggerCompletionCelebration(completedTask);
        }
        setProgressDrafts((prev) => {
          const next = { ...prev };
          delete next[taskId];
          return next;
        });
      } catch (error) {
        console.error('Error updating task progress:', error);
        alert('Failed to update task progress');
        fetchData({ silent: true });
      }
    },
    [fetchData, findTaskById, isSelfTaskLocked, triggerCompletionCelebration, updateTaskProgressLocally]
  );

  const revertProgressToPrevious = useCallback(
    (taskId, previousProgress) => {
      const safeProgress = normalizeProgressValue(
        previousProgress ?? lastProgressBeforeCompletionRef.current[taskId] ?? 0
      );
      setProgressDrafts((prev) => ({
        ...prev,
        [taskId]: safeProgress,
      }));
      lastProgressBeforeCompletionRef.current[taskId] = safeProgress;
      updateTaskProgressLocally(taskId, safeProgress);
    },
    [updateTaskProgressLocally]
  );

  const requestCompletionConfirmation = useCallback((task, previousProgress, source = 'progress') => {
    if (!task?._id) return;
    const normalizedPrevious = normalizeProgressValue(previousProgress ?? 0);
    lastProgressBeforeCompletionRef.current[task._id] = normalizedPrevious;
    setCompletionConfirmContext({
      taskId: task._id,
      source,
      previousProgress: normalizedPrevious,
      requestedProgress: 100,
    });
  }, []);

  const handleCompletionDecision = useCallback(
    async (confirmed) => {
      if (!completionConfirmContext) return;
      const { taskId, previousProgress, requestedProgress, source } = completionConfirmContext;
      setCompletionConfirmContext(null);
      if (confirmed) {
        if (source === 'status') {
          const taskRef = findTaskById(taskId) || { _id: taskId };
          await stopTimerIfActive(taskId, 'Timer auto-stopped when task completed');
          await handleStatusUpdate(taskRef, 'Completed');
        } else {
          const taskRef = findTaskById(taskId) || { _id: taskId };
          await commitProgressUpdate(taskRef, requestedProgress, { finalizeLocally: true });
        }
      } else {
        revertProgressToPrevious(taskId, previousProgress);
      }
    },
    [commitProgressUpdate, completionConfirmContext, findTaskById, handleStatusUpdate, revertProgressToPrevious]
  );

  const handleProgressCommitRequest = useCallback(
    (task, requestedProgress) => {
      if (!task?._id) return;
      if (isSelfTaskLocked(task)) {
        alert('This auto-approved task can no longer be modified.');
        return;
      }
      const normalizedProgress = normalizeProgressValue(requestedProgress);
      if (normalizedProgress === 100) {
        const previousProgress =
          lastProgressBeforeCompletionRef.current[task._id] ??
          normalizeProgressValue(progressDrafts[task._id] ?? task.progress ?? 0);
        requestCompletionConfirmation(task, previousProgress, 'progress');
        return;
      }
      commitProgressUpdate(task, normalizedProgress);
    },
    [commitProgressUpdate, isSelfTaskLocked, progressDrafts, requestCompletionConfirmation]
  );

  const handleStatusChange = useCallback(
    (task, newStatus) => {
      if (!task?._id) return;
      if (isSelfTaskLocked(task)) {
        alert('This auto-approved task can no longer be modified.');
        return;
      }
      if (newStatus === 'Completed') {
        const previousProgress =
          lastProgressBeforeCompletionRef.current[task._id] ??
          normalizeProgressValue(progressDrafts[task._id] ?? task.progress ?? 0);
        handleProgressDraftChange(task._id, 100, previousProgress);
        requestCompletionConfirmation(task, previousProgress, 'status');
        return;
      }

      if (newStatus !== task.status) {
        setProgressDrafts((prev) => {
          const next = { ...prev };
          delete next[task._id];
          return next;
        });
      }

      handleStatusUpdate(task, newStatus);
    },
    [handleProgressDraftChange, handleStatusUpdate, isSelfTaskLocked, progressDrafts, requestCompletionConfirmation]
  );

  const handleApproveTask = async (taskId) => {
    try {
      await taskAPI.review(taskId, { action: 'approve' });
      await fetchData({ silent: true });
      setIsViewModalOpen(false);
    } catch (error) {
      console.error('Error approving task:', error);
      alert('Failed to approve task');
    }
  };

  const handleReassignTask = async (taskId, payload) => {
    try {
      const sourceTask = findTaskById(taskId);
      await taskAPI.reassign(taskId, {
        assignedTo: payload.assignedTo,
        comments: payload.comments?.trim() || undefined,
        progress: payload.progress ?? 0,
        kpiId: payload.kpiId || extractEntityId(sourceTask?.kpiId),
        kpiName: payload.kpiName || getEntityTitle(sourceTask?.kpiId, 'KPI'),
      });
      applyReassignmentLocally(taskId, payload.assignedTo, payload.progress ?? 0);
      setTaskActionNotice({ type: 'success', message: 'Task reassigned' });
      await fetchData({ silent: true });
      setReassignModalTask(null);
      setIsViewModalOpen(false);
    } catch (error) {
      const serverMessage = error?.response?.data?.message || error.message;
      console.error('Error reassigning task:', error);
      setTaskActionNotice({
        type: 'error',
        message: serverMessage || 'Failed to reassign task',
      });
      alert('Failed to reassign task');
    }
  };

  const scopeTasks =
    viewMode === 'employees' ? teamTasksCollection : myTasksCollection;

  const tasksInScope = useMemo(
    () => (Array.isArray(scopeTasks) ? scopeTasks : []),
    [scopeTasks]
  );

  // Safe filtering - ensure tasks is always treated as array
  const filteredTasks = tasksInScope.filter(task => {
    if (!task) return false;

    if (viewMode === 'employees' && focusedTaskFilter?.taskId) {
      if (String(task._id || task.id) !== focusedTaskFilter.taskId) return false;
    }

    if (focusedKpiFilter?.kpiId) {
      const taskKpiId = extractEntityId(task.kpiId)?.toString();
      if (taskKpiId !== focusedKpiFilter.kpiId) return false;
    }

    if (searchQuery) {
      const normalizedQuery = searchQuery.toLowerCase();
      const taskTitle = getTaskTitle(task, '').toLowerCase();
      const taskDescription = task.description?.toLowerCase() || '';
      const employeeName = getUserDisplayName(task.assignedTo).toLowerCase();

      if (
        !taskTitle.includes(normalizedQuery) &&
        !taskDescription.includes(normalizedQuery) &&
        !employeeName.includes(normalizedQuery)
      ) {
        return false;
      }
    }
    if (statusFilter !== 'All' && task.status !== statusFilter) return false;
    if (viewMode === 'employees') {
      if (selectedEmployee !== 'all') {
        if (extractEntityId(task.assignedTo)?.toString() !== selectedEmployee) return false;
      }
      const normalizedStage = employeeTaskStage;
      if (normalizedStage === 'pending') {
        if (task.status !== 'Pending') return false;
      } else if (normalizedStage === 'in_progress') {
        if (task.status !== 'In Progress') return false;
      } else if (normalizedStage === 'approval_pending') {
        if (!isAwaitingReview(task)) return false;
      } else if (normalizedStage === 'approved') {
        if (!isApprovedTask(task)) return false;
      }
    }
    if (viewMode === 'my') {
      if (myTaskStage === 'pending' && task.status !== 'Pending') return false;
      if (myTaskStage === 'in_progress' && task.status !== 'In Progress') return false;
      if (myTaskStage === 'completed' && task.status !== 'Completed') return false;
    }
    return true;
  });

  // Quick Stats from real data - use filtered tasks for display
  const displayStats = useMemo(() => {
    return {
      total: tasksInScope.length,
      completed: tasksInScope.filter(task => task.status === 'Completed').length,
      inProgress: tasksInScope.filter(task => task.status === 'In Progress').length,
      pending: tasksInScope.filter(task => task.status === 'Pending').length
    };
  }, [tasksInScope]);

  const employeeApprovalStats = useMemo(() => {
    const teamTasks = Array.isArray(teamTasksCollection) ? teamTasksCollection : [];
    const approvalPending = teamTasks.filter((task) => isAwaitingReview(task)).length;
    const approved = teamTasks.filter((task) => isApprovedTask(task)).length;

    return { approvalPending, approved };
  }, [teamTasksCollection]);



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

  const headerActions = (
    <button
      onClick={() => setIsCreateModalOpen(true)}
      className="bg-blue-600 text-white px-4 lg:px-6 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition-colors w-full lg:w-auto justify-center"
    >
      <Plus size={20} />
      New Task
    </button>
  );

  return (
    <HodPageShell
      title={viewMode === 'employees' ? 'Team Member Tasks' : 'My Tasks'}
      subtitle="Task Management"
      description={
        viewMode === 'employees'
          ? 'Review and manage tasks across your department'
          : 'Manage and track your personal tasks'
      }
      icon={ListTodo}
      actions={headerActions}
    >
      <CreateTaskModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        employeeKpis={employeeKpis}
        employeeKras={employeeKras}
        userId={userId}
        onTaskCreated={fetchData}
        teamMembers={rosterMembers}
        allowAssigneeSelection={viewMode === 'employees'}
      />
      <EditTaskModal
        task={selectedTask}
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        kras={kras}
        kpis={kpis}
        onTaskUpdated={fetchData}
      />
      <ViewTaskModal
        task={selectedTask}
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        isEmployeeView={viewMode === 'employees'}
        viewMode={viewMode}
        isManagerCompletedView={isManagerCompletedView}
        progressDrafts={progressDrafts}
        onProgressDraftChange={handleProgressDraftChange}
        onProgressCommit={handleProgressCommitRequest}
        onStartTimer={handleStartTimer}
        onOpenPause={openPauseModal}
        onStopTimer={handleStopTimer}
        resolveAssigneeName={resolveAssigneeName}
        getCachedInitialDueDate={getCachedInitialDueDate}
        getTrackedSeconds={getTrackedSeconds}
        getStatusStyle={getStatusStyle}
        onApprove={handleApproveTask}
        onReassign={setReassignModalTask}
        onStatusChange={handleStatusUpdate}
      />
      {completionCue.open && createPortal(
        <TaskCompleteModal
          isOpen={completionCue.open}
          onClose={() => setCompletionCue((prev) => ({ ...prev, open: false }))}
          preset={completionCue.preset}
          taskTitle={completionCue.taskTitle}
        />,
        document.body
      )}
      {taskActionNotice && (
        <div
          className={`mb-4 rounded-xl border px-4 py-3 text-sm font-medium ${taskActionNotice.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-700'
            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
        >
          {taskActionNotice.message}
        </div>
      )}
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
                  <label htmlFor="hodCustomPauseReason" className="block text-xs font-medium text-gray-600 mb-1">
                    Describe the reason
                  </label>
                  <textarea
                    id="hodCustomPauseReason"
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
      <ReassignTaskModal
        task={reassignModalTask}
        employees={rosterMembers}
        onClose={() => setReassignModalTask(null)}
        onSubmit={handleReassignTask}
      />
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

      {/* Header content moved to HodPageShell */}
      <div className="bg-white rounded-xl p-4 lg:p-6 border border-gray-200 mb-6">
        {/* Title removed, kept Stats */}

        {/* Quick Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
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
          {viewMode === 'my' && (
            <Tooltip
              content="Tasks that you have completed. They may be awaiting approval."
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
                    <p className="text-sm text-emerald-600 font-medium">Completed</p>
                    <p className="text-2xl font-bold text-emerald-900">{displayStats.completed}</p>
                  </div>
                  <CheckCircle className="text-emerald-600" size={24} />
                </div>
              </div>
            </Tooltip>
          )}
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
        {viewMode === 'employees' && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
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
                    <p className="text-2xl font-bold text-indigo-900">{employeeApprovalStats.approvalPending}</p>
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
                    <p className="text-sm text-emerald-600 font-medium">Approved Tasks</p>
                    <p className="text-2xl font-bold text-emerald-900">{employeeApprovalStats.approved}</p>
                  </div>
                  <CheckCircle className="text-emerald-600" size={24} />
                </div>
              </div>
            </Tooltip>
          </div>
        )}

        {/* Search and Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode('my')}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${viewMode === 'my'
                  ? 'bg-white text-blue-600 shadow'
                  : 'text-gray-600 hover:text-gray-900'
                  }`}
              >
                My Tasks
              </button>
              <button
                type="button"
                onClick={() => setViewMode('employees')}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${viewMode === 'employees'
                  ? 'bg-white text-blue-600 shadow'
                  : 'text-gray-600 hover:text-gray-900'
                  }`}
              >
                Team Tasks
              </button>
            </div>
            {viewMode === 'my' && (
              <div className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-1">
                {[
                  { key: 'pending', label: 'Pending' },
                  { key: 'in_progress', label: 'In Progress' },
                  { key: 'completed', label: 'Completed' },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setMyTaskStage(tab.key)}
                    className={`px-3 py-2 text-xs font-medium rounded-md transition-colors ${myTaskStage === tab.key
                      ? 'bg-white text-blue-600 shadow'
                      : 'text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
            {viewMode === 'employees' && (
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={selectedEmployee}
                  onChange={(e) => setSelectedEmployee(e.target.value)}
                  className="px-3 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Team Members</option>
                  {rosterMembers.map((member) => (
                    <option key={extractEntityId(member)} value={extractEntityId(member)}>
                      {getUserDisplayName(member)}
                    </option>
                  ))}
                </select>
                <div className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-1">
                  {[
                    { key: 'pending', label: 'Pending Tasks' },
                    { key: 'in_progress', label: 'In Progress' },
                    { key: 'approval_pending', label: 'Approval Pending' },
                    { key: 'approved', label: 'Approved' },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setEmployeeTaskStage(tab.key)}
                      className={`px-3 py-2 text-xs font-medium rounded-md transition-colors ${employeeTaskStage === tab.key
                        ? 'bg-white text-blue-600 shadow'
                        : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
              <input
                type="text"
                placeholder="Search tasks or team members..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              />
            </div>


          </div>
        </div>
      </div>

      {viewMode === 'employees' && focusedTaskFilter?.taskId && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-900">
          <div>
            Showing task:&nbsp;
            <span className="font-semibold">
              {focusedTaskFilter.title || focusedTaskFilter.taskId}
            </span>
            {focusedTaskFilter.employeeName && (
              <span className="text-blue-700"> | {focusedTaskFilter.employeeName}</span>
            )}
          </div>
          <button
            type="button"
            onClick={clearFocusedTaskFilter}
            className="rounded-md border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-white"
          >
            Clear filter
          </button>
        </div>
      )}

      {/* Tasks Section */}
      {viewMode === 'employees' ? (
        <div className="bg-white rounded-xl border border-gray-200 p-4 lg:p-6">
          <div className="grid grid-cols-12 text-xs lg:text-sm font-medium text-gray-500 mb-2 px-2">
            <span className="col-span-4 pl-1 justify-left">Task</span>
            <span className="col-span-2 text-center">Assigned To</span>
            <span className="col-span-2 text-center">Status</span>
            <span className="col-span-2 text-center">Progress</span>
            <span className="col-span-2 text-center">Actions</span>
          </div>
          <div className="divide-y divide-gray-100">
            {Array.isArray(filteredTasks) && filteredTasks.length > 0 ? (
              filteredTasks.map((task) => (
                <div
                  key={task._id}
                  className="grid grid-cols-12 items-center py-3 px-2 text-sm text-gray-700"
                >
                  <div className="col-span-4">
                    <div className="flex flex-col gap-1">
                      <p className="font-semibold text-gray-900 leading-snug">{getTaskTitle(task)}</p>
                      {task.description && (
                        <p className="text-xs text-gray-600 mt-1 line-clamp-1">{task.description}</p>
                      )}
                      <p className="text-xs text-gray-500 mt-1">
                        Time tracked:{' '}
                        <span className="font-medium text-gray-700">
                          {formatDuration(getTrackedSeconds(task))}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center justify-center">
                    <span className="text-sm text-gray-800">
                      {resolveAssigneeName(task.assignedTo)}
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center justify-center">
                    <span
                      className={`px-2 py-1 text-xs font-medium rounded-full border ${task.status === 'Completed' && task.approvalStatus !== 'Approved'
                        ? 'border-amber-300 bg-amber-50 text-amber-700'
                        : getStatusStyle(task.status)
                        } shrink-0 whitespace-nowrap`}
                    >
                      {task.status === 'Completed' && task.approvalStatus !== 'Approved'
                        ? 'Approval Pending'
                        : task.status}
                    </span>
                  </div>
                  <div className="col-span-2 flex h-full items-center justify-center">
                    <AnimatedCircularProgressBar
                      value={task.progress || 0}
                      size={52}
                      strokeWidth={8}
                      gaugePrimaryColor="#2563eb"
                      gaugeSecondaryColor="#e5e7eb"
                      className="shrink-0"
                    />
                  </div>
                  <div className="col-span-2 flex items-start justify-center">
                    <button
                      onClick={() => {
                        setSelectedTask(task);
                        setIsViewModalOpen(true);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50"
                    >
                      View Details
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-sm text-gray-500">
                No team member tasks match your current filters.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-4 lg:p-6">
          <div className="grid grid-cols-11 gap-4 px-4 py-3 text-sm font-semibold text-gray-500">
            <span className="col-span-4 pl-6 text-center">Task</span>
            <span className="col-span-2 text-center">Status</span>
            <span className="col-span-1 text-center">Progress</span>
            <span className="col-span-2 text-center">
              {viewMode === 'my' && myTaskStage === 'completed' ? '' : 'Timer'}
            </span>
            <span className="col-span-2 text-center">Actions</span>
          </div>
          <div className="divide-y divide-gray-100">
            {Array.isArray(filteredTasks) && filteredTasks.length > 0 ? (
              filteredTasks.map((task) => {
                const lastPauseEntry = getLastPauseEntry(task);
                const taskAssigneeId = extractEntityId(task.assignedTo);
                const canControlTask = taskAssigneeId === userId;
                const displayProgress = progressDrafts[task._id] ?? task.progress ?? 0;

                return (
                  <div key={task._id} className="grid grid-cols-11 items-center gap-4 px-4 py-3">
                    <div className="col-span-4 pl-6">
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
                        className={`px-2 py-1 text-xs font-medium rounded-full border ${getStatusStyle(task.status)} shrink-0 whitespace-nowrap`}
                      >
                        {task.status}
                      </span>
                    </div>

                    <div className="col-span-1 flex h-full items-center justify-center">
                      <AnimatedCircularProgressBar
                        value={displayProgress}
                        size={52}
                        strokeWidth={8}
                        gaugePrimaryColor="#2563eb"
                        gaugeSecondaryColor="#e5e7eb"
                        className="shrink-0"
                      />
                    </div>


                    {task.status !== 'Completed' ? (
                      <div className="col-span-2 flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => canControlTask && handleStartTimer(task._id)}
                          disabled={!canControlTask || task.activeTimer?.isRunning}
                          title={!canControlTask ? 'Only the assignee can start this timer' : 'Start timer'}
                          className="p-1 rounded-full border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                        >
                          <Play size={16} className="text-blue-600" />
                        </button>

                        <button
                          type="button"
                          onClick={() => canControlTask && openPauseModal(task)}
                          disabled={!canControlTask || !task.activeTimer?.isRunning}
                          title={!canControlTask ? 'Only the assignee can pause this timer' : 'Pause timer'}
                          className="p-1 rounded-full border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                        >
                          <Pause size={16} className="text-amber-600" />
                        </button>

                        <button
                          type="button"
                          onClick={() => canControlTask && handleStopTimer(task._id)}
                          disabled={!canControlTask || !task.activeTimer?.isRunning}
                          title={!canControlTask ? 'Only the assignee can stop this timer' : 'Stop timer'}
                          className="p-1 rounded-full border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                        >
                          <Square size={16} className="text-rose-600" />
                        </button>
                      </div>
                    ) : (
                      <div className="col-span-2" />
                    )}

                    <div className="col-span-2 flex items-start justify-center">
                      <button
                        onClick={() => {
                          setSelectedTask(task);
                          setIsViewModalOpen(true);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-sm text-gray-500">
                No tasks match your current filters.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Empty State */}
      {(!Array.isArray(filteredTasks) || filteredTasks.length === 0) && (
        <div className="text-center py-12 bg-white rounded-lg border border-gray-200">
          <Target size={48} className="text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No tasks found</h3>
          <p className="text-gray-600 mb-4">
            {searchQuery || statusFilter !== 'All'
              ? "No tasks match your current filters."
              : "You don't have any tasks yet."
            }
          </p>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Create Your First Task
          </button>
        </div>
      )}
    </HodPageShell>
  );
};

const CreateTaskModal = ({
  isOpen,
  onClose,
  employeeKpis = [],
  employeeKras = [],
  userId,
  onTaskCreated,
  teamMembers = [],
  allowAssigneeSelection = false,
}) => {
  const buildDefaultFormData = useCallback(() => ({
    title: '',
    description: '',
    priority: 'Medium',
    dueDate: '',
    kraId: '',
    relatedKpiId: '',
    assignedTo: allowAssigneeSelection ? [] : userId,
  }), [allowAssigneeSelection, userId]);

  const [formData, setFormData] = useState(buildDefaultFormData);
  const [assigneeDropdownOpen, setAssigneeDropdownOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setFormData(buildDefaultFormData());
      setAssigneeDropdownOpen(false);
      setSubmitting(false);
    }
  }, [buildDefaultFormData, isOpen]);

  const availableKpis = useMemo(() => {
    if (!Array.isArray(employeeKpis)) return [];
    if (!formData.kraId) return employeeKpis;
    return employeeKpis.filter(
      (kpi) => extractEntityId(kpi.kraId) === formData.kraId
    );
  }, [employeeKpis, formData.kraId]);

  const isCreateDisabled =
    submitting ||
    !formData.kraId ||
    !formData.relatedKpiId ||
    !availableKpis.length ||
    (allowAssigneeSelection &&
      (!Array.isArray(formData.assignedTo) || formData.assignedTo.length === 0));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (!formData.kraId || !formData.relatedKpiId) {
        alert('Please select a KRA and KPI before creating the task.');
        setSubmitting(false);
        return;
      }

      const { assignedTo, ...restFormData } = formData;
      const assigneeIds = allowAssigneeSelection
        ? Array.isArray(assignedTo)
          ? assignedTo
          : []
        : [assignedTo || userId];

      if (allowAssigneeSelection && assigneeIds.length === 0) {
        alert('Please select at least one team member to assign this task.');
        setSubmitting(false);
        return;
      }

      const baseTaskData = {
        ...restFormData,
        assignedBy: userId,
        status: 'Pending',
      };

      await Promise.all(
        assigneeIds.map((assigneeId) =>
          taskAPI.create({
            ...baseTaskData,
            assignedTo: assigneeId,
          })
        )
      );
      if (typeof onTaskCreated === 'function') {
        await onTaskCreated();
      }
      setFormData(buildDefaultFormData());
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
      <div className="flex min-h-full items-center justify-center p-4 w-full">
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

            {allowAssigneeSelection && (
              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Assign To *
                </label>
                <button
                  type="button"
                  onClick={() => setAssigneeDropdownOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between rounded-lg border border-gray-300 bg-white px-3 py-2 text-left text-sm text-gray-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <span>
                    {Array.isArray(formData.assignedTo) && formData.assignedTo.length > 0
                      ? `${formData.assignedTo.length} member${formData.assignedTo.length > 1 ? 's' : ''
                      } selected`
                      : 'Select team members'}
                  </span>
                  <ChevronDown
                    size={18}
                    className={`text-gray-500 transition-transform ${assigneeDropdownOpen ? 'rotate-180' : ''
                      }`}
                  />
                </button>

                {assigneeDropdownOpen && (
                  <div className="absolute z-20 mt-2 w-full rounded-xl border border-gray-200 bg-white shadow-xl max-h-60 overflow-auto divide-y divide-gray-100">
                    {teamMembers.map((member) => {
                      const memberId = extractEntityId(member);
                      const isSelected =
                        Array.isArray(formData.assignedTo) &&
                        formData.assignedTo.includes(memberId);
                      return (
                        <label
                          key={memberId}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-blue-50"
                        >
                          <div>
                            <p className="font-medium text-gray-900">{getUserDisplayName(member)}</p>
                            {member?.email && (
                              <p className="text-xs text-gray-500">{member.email}</p>
                            )}
                          </div>
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            checked={isSelected}
                            onChange={() =>
                              setFormData((prev) => {
                                const current = Array.isArray(prev.assignedTo)
                                  ? prev.assignedTo
                                  : [];
                                const nextAssigned = isSelected
                                  ? current.filter((value) => value !== memberId)
                                  : [...current, memberId];
                                return { ...prev, assignedTo: nextAssigned };
                              })
                            }
                          />
                        </label>
                      );
                    })}
                  </div>
                )}

                <p className="text-xs text-gray-500 mt-2">
                  Click to open the list, then check the team members you want to assign this task to.
                </p>
              </div>
            )}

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
                  min={new Date().toISOString().split('T')[0]}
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
      </div>
    </div>,
    document.body
  );
};
