import React, { useState, useEffect, useCallback } from 'react';
import { taskAPI, userAPI, kpiAPI } from '../services/api';

const TaskForm = ({ user, onTaskCreated }) => {
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    assignedTo: '',
    relatedKpiId: '',
    status: 'Pending',
    dueDate: '',
    priority: 'Medium',
  });
  const [users, setUsers] = useState([]);
  const [kpis, setKpis] = useState([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!feedback) return undefined;
    const timeout = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(timeout);
  }, [feedback]);

  const fetchUsers = useCallback(async () => {
    try {
      let usersData = [];
      
      // If manager/HOD, only get users from their department
      if (user?.role === 'Manager' || user?.role === 'HOD') {
        if (user.department) {
          const response = await userAPI.getByDepartment(user.department._id || user.department);
          usersData = response.data;
        }
      } else {
        // Admin can see all users
        const response = await userAPI.list();
        usersData = response.data;
      }
      
      setUsers(usersData);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  }, [user]);

  const fetchKpis = useCallback(async () => {
    try {
      let kpisData = [];
      
      // If manager/HOD, only get KPIs from their department
      if (user?.role === 'Manager' || user?.role === 'HOD') {
        if (user.department) {
          // You might need to create a department filter for KPIs
          const response = await kpiAPI.list();
          kpisData = response.data.filter(kpi => 
            kpi.department?._id === user.department._id || 
            kpi.department === user.department
          );
        }
      } else {
        // Admin can see all KPIs
        const response = await kpiAPI.list();
        kpisData = response.data;
      }
      
      setKpis(kpisData);
    } catch (error) {
      console.error('Error fetching KPIs:', error);
    }
  }, [user]);

  useEffect(() => {
    fetchUsers();
    fetchKpis();
  }, [fetchUsers, fetchKpis]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const taskData = {
        ...formData,
        assignedBy: user._id, // Set the current user as the assigner
        initialDueDate: formData.dueDate,
      };

      const response = await taskAPI.create(taskData);
      onTaskCreated(response.data);
      setFormData({
        title: '',
        description: '',
        assignedTo: '',
        relatedKpiId: '',
        department: user?.department?._id || user?.department || '',
        priority: 'Medium',
        status: 'Pending',
        dueDate: '',
      });
      setFeedback({ type: 'success', message: 'Task created successfully.' });
    } catch (error) {
      console.error('Error creating task:', error);
      setFeedback({ type: 'error', message: 'Failed to create task. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-[var(--text-strong)]">Create new task</h3>
        <p className="text-sm text-[var(--text-muted)]">Link the work to KPIs and keep expectations clear.</p>
      </div>

      {feedback && (
        <div
          className={`text-sm rounded-xl px-4 py-3 border ${
            feedback.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-soft)] mb-2">
          Title<span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          name="title"
          value={formData.title}
          onChange={handleChange}
          required
          className="w-full"
          placeholder="Enter task title"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-soft)] mb-2">
          Description
        </label>
        <textarea
          name="description"
          value={formData.description}
          onChange={handleChange}
          className="w-full"
          rows="3"
          placeholder="Enter task description"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-soft)] mb-2">
          Assign To<span className="text-red-500">*</span>
        </label>
        <select
          name="assignedTo"
          value={formData.assignedTo}
          onChange={handleChange}
          required
          className="w-full"
        >
          <option value="">Select User</option>
          {users.map(user => (
            <option key={user._id} value={user._id}>
              {user.name} ({user.employeeCode})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-soft)] mb-2">
          Link to KPI (Optional)
        </label>
        <select
          name="relatedKpiId"
          value={formData.relatedKpiId}
          onChange={handleChange}
          className="w-full"
        >
          <option value="">No KPI Link</option>
          {kpis.map(kpi => (
            <option key={kpi._id} value={kpi._id}>
              {kpi.title}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-soft)] mb-2">
            Priority
          </label>
          <select
            name="priority"
            value={formData.priority}
            onChange={handleChange}
            className="w-full"
          >
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Critical">Critical</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-soft)] mb-2">
            Due Date<span className="text-red-500">*</span>
          </label>
          <input
            type="date"
            name="dueDate"
            value={formData.dueDate}
            onChange={handleChange}
            required
            className="w-full"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="btn-primary w-full flex items-center justify-center text-sm"
      >
        {loading ? 'Creating Task…' : 'Create Task'}
      </button>
    </form>
  );
};

export default TaskForm;
