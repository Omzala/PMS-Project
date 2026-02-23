// src/components/TaskList.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { taskAPI } from '../services/api';
import TaskCompleteModal from './shared/TaskCompleteModal';

const statusStyles = {
  Completed: 'status-pill status-completed',
  'In Progress': 'status-pill status-dispatch',
  Pending: 'status-pill status-pending',
};

const completionPresets = [
  {
    title: 'Task Complete!',
    subtitle: 'Well done! Take a moment to appreciate your progress.',
    accent: '#10b981',
  },
  {
    title: 'You did it!',
    subtitle: "Another one checked off. That’s forward momentum!",
    accent: '#2563eb',
  },
  {
    title: 'Task Complete!',
    subtitle: "That's a win for today. You should be proud!",
    accent: '#f97316',
  },
  {
    title: 'Task Complete!',
    subtitle: 'Your hard work is paying off. Well done!',
    accent: '#8b5cf6',
  },
];

const getTaskTitle = (task, fallback = 'Untitled Task') =>
  task?.name || task?.title || fallback;

const getEntityTitle = (entity, fallback = 'Not linked') =>
  entity?.title || entity?.name || fallback;

const formatDueDateLabel = (value) => {
  if (!value) return 'Not set';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Not set';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const TaskList = ({ user }) => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [completionCue, setCompletionCue] = useState({
    open: false,
    presetIndex: 0,
    taskTitle: '',
  });
  const completionTimeoutRef = useRef(null);

  const pickPresetIndex = useCallback((taskTitle) => {
    const normalized = (taskTitle || '').toLowerCase();
    const hash = normalized
      .split('')
      .reduce((acc, char, index) => acc + char.charCodeAt(0) * (index + 3), 0);
    return Math.abs(hash) % completionPresets.length;
  }, []);

  const triggerCompletionCelebration = useCallback(
    (task) => {
      const title = getTaskTitle(task, '');
      const presetIndex = pickPresetIndex(title);
      setCompletionCue({
        open: true,
        presetIndex,
        taskTitle: title,
      });
    },
    [pickPresetIndex]
  );

  useEffect(() => {
    if (!completionCue.open) return undefined;
    if (completionTimeoutRef.current) {
      clearTimeout(completionTimeoutRef.current);
    }
    completionTimeoutRef.current = setTimeout(() => {
      setCompletionCue((prev) => ({ ...prev, open: false }));
    }, 3400);
    return () => {
      if (completionTimeoutRef.current) {
        clearTimeout(completionTimeoutRef.current);
      }
    };
  }, [completionCue.open]);

  const fetchTasks = useCallback(async () => {
    try {
      let filters = {};
      if (user?.role === 'Employee') {
        filters.assignedTo = user._id;
      }

      const response = await taskAPI.list(filters);
      const payload = response?.data;
      const normalizedTasks = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.tasks)
        ? payload.tasks
        : [];
      setTasks(normalizedTasks);
    } catch (err) {
      setError('Failed to fetch tasks');
      console.error('Error fetching tasks:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const handleStatusUpdate = async (taskId, newStatus) => {
    try {
      const completedTask = tasks.find((task) => task._id === taskId);
      await taskAPI.update(taskId, { status: newStatus });
      if (newStatus === 'Completed') {
        triggerCompletionCelebration(completedTask || { _id: taskId });
      }
      fetchTasks();
    } catch (error) {
      console.error('Error updating task status:', error);
      setError('Failed to update task status.');
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-[var(--text-muted)]">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-[var(--primary-soft)] border-t-[var(--primary)] mb-3"></div>
        Loading tasks…
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-red-600 bg-red-50 border border-red-100 rounded-2xl px-4 py-3 text-sm text-center">
        {error}
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="neo-card tall text-center py-10">
        <p className="text-xl font-semibold text-[var(--text-strong)] mb-2">
          No tasks found
        </p>
        <p className="text-sm text-[var(--text-muted)]">
          {user?.role === 'Employee'
            ? 'You have no assigned tasks right now.'
            : 'Create a task to get started.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <TaskCompleteModal
        isOpen={completionCue.open}
        onClose={() => setCompletionCue((prev) => ({ ...prev, open: false }))}
        preset={completionPresets[completionCue.presetIndex]}
        taskTitle={completionCue.taskTitle}
      />
      {tasks.map((task) => (
        <div
          key={task._id}
          className="neo-card tall transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-strong)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div className="flex-1 min-w-[220px]">
              <h3 className="text-lg font-semibold text-[var(--text-strong)]">
                {getTaskTitle(task)}
              </h3>
              {task.description && (
                <p className="text-sm text-[var(--text-muted)] mt-1">
                  {task.description}
                </p>
              )}
            </div>
            {user?.role === 'Employee' && task.assignedTo?._id === user._id && (
              <select
                value={task.status}
                onChange={(e) => handleStatusUpdate(task._id, e.target.value)}
                className="text-xs font-semibold px-3 py-2 border rounded-full bg-white"
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-[var(--text-muted)]">
            <div>
              <span className="font-semibold text-[var(--text-strong)]">Assigned to:</span>{' '}
              {task.assignedTo?.name || 'Unassigned'}
            </div>
            {(task.kraId || task.kpiId) && (
              <div className="space-y-1">
                {task.kraId && (
                  <div>
                    <span className="font-semibold text-[var(--text-strong)]">Linked KRA:</span>
                    <span className="text-[var(--primary)] ml-1">
                      {getEntityTitle(task.kraId, 'Unnamed KRA')}
                    </span>
                  </div>
                )}
                {task.kpiId && (
                  <div>
                    <span className="font-semibold text-[var(--text-strong)]">Linked KPI:</span>
                    <span className="text-[var(--primary)] ml-1">
                      {getEntityTitle(task.kpiId, 'Unnamed KPI')}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-5 pt-4 border-t border-[var(--border)]">
            <span className={statusStyles[task.status] || 'status-pill'}>
              {task.status}
            </span>
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-soft)]">
              Due&nbsp;{formatDueDateLabel(task.dueDate)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default TaskList;
