import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import TaskList from './TaskList';
import TaskForm from './TaskForm';
import PageShell from './shared/PageShell';

const TaskManager = ({ user, onLogout }) => {
  const [refreshTasks, setRefreshTasks] = useState(false);
  const navigate = useNavigate();

  const handleTaskCreated = () => {
    setRefreshTasks((prev) => !prev);
  };

  const actionButtons = (
    <>
      <button
        onClick={() => navigate('/dashboard')}
        className="btn-secondary text-sm"
      >
        Back to Dashboard
      </button>
      <button onClick={onLogout} className="btn-danger text-sm">
        Logout
      </button>
    </>
  );

  const canManageTasks = ['Admin', 'Manager', 'HOD'].includes(user?.role);

  return (
    <PageShell
      title="Task Management"
      subtitle="Unified workspace"
      description="Create, assign, and track tasks with the same polished look as the dashboards."
      actions={actionButtons}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {canManageTasks && (
          <section className="lg:col-span-1 space-y-4">
            <div className="neo-panel p-6 h-full flex flex-col gap-5">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-soft)]">
                  Planner
                </p>
                <h2 className="text-xl font-semibold text-[var(--text-strong)]">
                  Create a new task
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  Assign responsibilities and set expectations in a couple of clicks.
                </p>
              </div>
              <TaskForm user={user} onTaskCreated={handleTaskCreated} />
            </div>
          </section>
        )}

        <section className={canManageTasks ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <div className="neo-panel p-0 h-full flex flex-col">
            <div className="border-b border-[var(--border)] px-6 py-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-soft)]">
                  Task overview
                </p>
                <h2 className="text-xl font-semibold text-[var(--text-strong)]">
                  Assigned work
                </h2>
              </div>
              <div className="neo-chip text-xs">
                Role: {user?.role || user?.roleId?.name || 'Member'}
              </div>
            </div>
            <div className="p-6 flex-1 overflow-auto">
              <TaskList key={refreshTasks} user={user} />
            </div>
          </div>
        </section>
      </div>
    </PageShell>
  );
};

export default TaskManager;
