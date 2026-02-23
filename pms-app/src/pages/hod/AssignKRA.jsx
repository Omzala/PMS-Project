import React, { useEffect, useState } from 'react';
import { kraAPI, userAPI, assignmentAPI, kpiAPI } from '../../services/api';
import HodPageShell from '../../components/shared/HodPageShell';
import { Target } from 'lucide-react';

export const AssignKRA = ({ user, onNavigate }) => {
  const [deptKras, setDeptKras] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [assignment, setAssignment] = useState({
    kraId: '',
    kraWeightage: '',
    employeeIds: [],
    dueDate: '',
  });
  const [kraKpis, setKraKpis] = useState([]);
  const [loadingKpis, setLoadingKpis] = useState(false);
  const [targetsByEmployee, setTargetsByEmployee] = useState({});

  const roleName = user?.role || user?.roleId?.name || user?.roleId;
  const isManager = roleName === 'HOD' || roleName === 'Manager';
  const departmentId = user?.departmentId?._id || user?.departmentId;

  useEffect(() => {
    if (!departmentId) return;
    setLoading(true);
    Promise.all([kraAPI.byDepartment(departmentId), userAPI.getByDepartment(departmentId)])
      .then(([kraRes, userRes]) => {
        setDeptKras(kraRes?.data?.kras || []);
        setEmployees(userRes?.data?.users || []);
      })
      .finally(() => setLoading(false));
  }, [departmentId]);

  useEffect(() => {
    if (!assignment.kraId) {
      setKraKpis([]);
      setTargetsByEmployee({});
      return;
    }
    setLoadingKpis(true);
    kpiAPI
      .byKra(assignment.kraId, { includeTaskStats: true })
      .then((res) => setKraKpis(res?.data?.kpis || []))
      .catch((error) => {
        console.error('Failed to load KPIs for assignment form', error);
        setKraKpis([]);
      })
      .finally(() => setLoadingKpis(false));
  }, [assignment.kraId]);

  const kraWeightNumber = Number(assignment.kraWeightage || 0);
  const hasDueDateInput = (() => {
    if (!assignment.dueDate) return false;
    if (typeof assignment.dueDate === 'string') {
      return assignment.dueDate.trim() !== '';
    }
    return true;
  })();
  const isMissingDueDate = !hasDueDateInput;
  useEffect(() => {
    setTargetsByEmployee((prev) => {
      const next = {};
      assignment.employeeIds.forEach((empId) => {
        next[empId] = prev[empId] || {};
      });
      return next;
    });
  }, [assignment.employeeIds]);
  const isTargetConfigValid =
    assignment.employeeIds.length > 0 &&
    kraKpis.length > 0 &&
    assignment.employeeIds.every((empId) =>
      kraKpis.every((kpi) => {
        const targetEntry = targetsByEmployee[empId]?.[kpi._id];
        return targetEntry && targetEntry.value && targetEntry.value.toString().trim();
      })
    );

  const isAssignDisabled =
    saving ||
    !assignment.kraId ||
    !assignment.employeeIds?.length ||
    !assignment.kraWeightage ||
    isMissingDueDate ||
    !isTargetConfigValid;

  const handleTargetChange = (employeeId, kpiId, field, value) => {
    setTargetsByEmployee((prev) => {
      const next = { ...prev };
      const employeeTargets = { ...(next[employeeId] || {}) };
      employeeTargets[kpiId] = {
        ...(employeeTargets[kpiId] || {}),
        [field]: value,
      };
      next[employeeId] = employeeTargets;
      return next;
    });
  };

  const handleAssign = async () => {
    if (
      !assignment.kraId ||
      !assignment.employeeIds?.length ||
      !assignment.kraWeightage ||
      isMissingDueDate ||
      !isTargetConfigValid
    ) {
      return;
    }
    setSaving(true);
    try {
      const buildKpiPayloadForEmployee = (empId) =>
        kraKpis.map((kpi) => {
          const entry = targetsByEmployee[empId]?.[kpi._id];
          if (!entry || !entry.value || !entry.value.toString().trim()) {
            throw new Error('Targets missing for one or more KPIs.');
          }
          return {
            kpiId: kpi._id,
            weightage: Number(kpi.weightage || 0),
            targetValue: entry.value.toString().trim(),
            targetUnit: entry.unit?.toString().trim() || '',
          };
        });

      await Promise.all(
        assignment.employeeIds.map((empId) =>
          assignmentAPI.create({
            departmentId,
            kraId: assignment.kraId,
            kraWeightage: kraWeightNumber,
            employeeId: empId,
            dueDate: hasDueDateInput ? assignment.dueDate : undefined,
            kpis: buildKpiPayloadForEmployee(empId),
          })
        )
      );
      setAssignment({ kraId: '', kraWeightage: '', employeeIds: [], dueDate: '' });
      alert('KRA assigned successfully');
      onNavigate?.('kras');
    } catch (e) {
      console.error('Assign KRA error:', e);
      alert('Failed to assign KRA');
    } finally {
      setSaving(false);
    }
  };

  if (!isManager) {
    return (
      <div className="p-4">
        <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-lg p-3">
          You do not have access to assign KRAs.
        </div>
      </div>
    );
  }

  return (
    <HodPageShell
      title="Assign KRAs and KPIs"
      subtitle="Plan & Assign"
      description="Build clear expectations for your team by selecting a KRA, choosing the right employees, and defining KPIs they will own."
      icon={Target}
      onBack={() => onNavigate?.('kras')}
    >
      <div className="max-w-6xl mx-auto space-y-8">

        <ol className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm font-medium text-gray-600">
          {[
            { label: '1. Pick KRA', active: !!assignment.kraId },
            { label: '2. Select Team Members', active: !!assignment.employeeIds.length },
          ].map((step, idx) => (
            <li
              key={idx}
              className={`flex items-center gap-3 p-3 rounded-xl border ${step.active ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-gray-200 bg-white'
                }`}
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border ${step.active ? 'border-indigo-400 bg-white text-indigo-600' : 'border-gray-200 text-gray-400'
                  }`}
              >
                {idx + 1}
              </span>
              {step.label}
            </li>
          ))}
        </ol>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-gray-100 shadow p-5 sm:p-6 space-y-6">
            <div className="flex flex-col gap-2">
              <h2 className="text-xl font-semibold text-gray-900">1. KRA Details</h2>
              <p className="text-sm text-gray-500">Choose the KRA and define its overall weightage and due date.</p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Select KRA</label>
                <select
                  value={assignment.kraId}
                  onChange={async (e) => {
                    const v = e.target.value;
                    const matchedKra = deptKras.find((k) => String(k._id) === String(v));
                    setAssignment((prev) => ({
                      ...prev,
                      kraId: v,
                      kraWeightage:
                        matchedKra && (matchedKra.weightage || matchedKra.weightage === 0)
                          ? String(matchedKra.weightage)
                          : prev.kraWeightage,
                    }));
                  }}
                  disabled={loading}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">{loading ? 'Loading...' : 'Select KRA'}</option>
                  {deptKras.map((k) => (
                    <option key={k._id} value={k._id}>{k.title || k.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">KRA Weightage (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={assignment.kraWeightage}
                    onChange={(e) => setAssignment((prev) => ({ ...prev, kraWeightage: e.target.value }))}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Due Date</label>
                  <input
                    type="date"
                    value={assignment.dueDate}
                    onChange={(e) => setAssignment((prev) => ({ ...prev, dueDate: e.target.value }))}
                    required
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  {isMissingDueDate && (
                    <p className="mt-1 text-xs text-red-600">Pick a due date to continue.</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">2. Assign Employees</h2>
                <p className="text-sm text-gray-500">Pick one or more team members who will own this KRA.</p>
              </div>
              <span className="inline-flex items-center text-xs font-semibold px-3 py-1 rounded-full bg-indigo-50 text-indigo-700">
                {assignment.employeeIds.length || 0} selected
              </span>
            </div>
            <select
              multiple
              value={assignment.employeeIds}
              onChange={(e) => {
                const options = Array.from(e.target.selectedOptions);
                setAssignment((prev) => ({ ...prev, employeeIds: options.map((o) => o.value) }));
              }}
              className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 h-48"
            >
              <option disabled value="">Select Team Members</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>{emp.fullName || `${emp.firstName} ${emp.lastName}`}</option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">3. Assign Targets</h2>
                <p className="text-sm text-gray-500">
                  Set KPI targets for every selected employee. All fields are required before assigning.
                </p>
              </div>
              <div className="inline-flex items-center rounded-full bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700">
                {kraKpis.length} KPIs mapped
              </div>
            </div>
            {assignment.employeeIds.length === 0 ? (
              <p className="text-sm text-gray-500">
                Select at least one employee to start assigning KPI targets.
              </p>
            ) : loadingKpis ? (
              <p className="text-sm text-gray-500">Loading KPIs...</p>
            ) : kraKpis.length === 0 ? (
              <p className="text-sm text-amber-600">
                No KPIs are linked to this KRA yet. Add KPIs to continue.
              </p>
            ) : (
              <div className="space-y-5">
                {assignment.employeeIds.map((empId) => {
                  const employee = employees.find((emp) => emp._id === empId);
                  const employeeName =
                    employee?.fullName || `${employee?.firstName || ''} ${employee?.lastName || ''}`.trim();
                  return (
                    <div key={empId} className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-gray-900">{employeeName || 'Employee'}</p>
                          <p className="text-xs text-gray-500">Targets for {kraKpis.length} KPIs</p>
                        </div>
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-gray-600">
                          {assignment.dueDate ? `Due ${assignment.dueDate}` : 'Due date pending'}
                        </span>
                      </div>
                      <div className="space-y-3">
                        {kraKpis.map((kpi) => {
                          const entry = targetsByEmployee[empId]?.[kpi._id] || {};
                          return (
                            <div
                              key={`${empId}-${kpi._id}`}
                              className="rounded-xl border border-white bg-white p-4 shadow-sm space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-sm font-semibold text-gray-900">
                                    {kpi.title || kpi.name}
                                  </p>
                                  <p className="text-xs text-gray-500">
                                    Weightage: {kpi.weightage || 0}% • Tasks: {kpi.taskCount || 0}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigate?.('tasks', {
                                      kpiId: kpi._id,
                                      kpiName: kpi.title || kpi.name,
                                    })
                                  }
                                  className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                                >
                                  View tasks
                                </button>
                              </div>
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                  <label className="text-xs font-semibold uppercase text-gray-500">
                                    Target value *
                                  </label>
                                  <input
                                    type="text"
                                    value={entry.value || ''}
                                    onChange={(e) => handleTargetChange(empId, kpi._id, 'value', e.target.value)}
                                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    placeholder="e.g., 10 demos"
                                  />
                                </div>
                                <div>
                                  <label className="text-xs font-semibold uppercase text-gray-500">
                                    Unit / Notes
                                  </label>
                                  <input
                                    type="text"
                                    value={entry.unit || ''}
                                    onChange={(e) => handleTargetChange(empId, kpi._id, 'unit', e.target.value)}
                                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    placeholder="Units, timeline, etc."
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-100 shadow p-5 sm:p-6 space-y-4">
            <h3 className="text-lg font-semibold text-gray-900">Assignment Snapshot</h3>
            <div className="space-y-4 text-sm text-gray-600">
              <div className="flex items-center justify-between">
                <span>KRA selected</span>
                <span className="font-semibold text-gray-900">
                  {assignment.kraId ? (deptKras.find((k) => k._id === assignment.kraId)?.title || 'Selected') : 'Not selected'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Employees assigned</span>
                <span className="font-semibold text-gray-900">{assignment.employeeIds.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Due date</span>
                <span className="font-semibold text-gray-900">{assignment.dueDate || 'Not set'}</span>
              </div>
            </div>
            <div className="text-xs text-gray-400 uppercase tracking-wide">Ensure all fields are valid before assigning.</div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow p-5 sm:p-6 space-y-4">
            <h3 className="text-lg font-semibold text-gray-900">Finalize Assignment</h3>
            <div className="space-y-3 text-sm text-gray-600">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${assignment.kraId ? 'bg-green-500' : 'bg-gray-300'}`} />
                Select a KRA
              </div>
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${assignment.employeeIds.length ? 'bg-green-500' : 'bg-gray-300'}`} />
                Assign at least one employee
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  setAssignment({ kraId: '', kraWeightage: '', employeeIds: [], dueDate: '' });
                }}
                className="px-4 py-2.5 border border-gray-200 rounded-xl font-medium hover:bg-gray-50"
              >
                Reset Form
              </button>
              <button
                type="button"
                disabled={isAssignDisabled}
                onClick={handleAssign}
                className="px-4 py-2.5 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:saturate-50 disabled:blur-[2px]"
              >
                {saving ? 'Assigning...' : 'Assign KRA'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </HodPageShell>
  );
};

export default AssignKRA;
