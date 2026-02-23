import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import api, { kraAPI, kpiAPI, taskAPI, userAPI } from '../../services/api';

const formatDate = (value) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const exportToCSV = (filename, rows, columns) => {
  if (!Array.isArray(columns) || !columns.length) {
    throw new Error('No column definition provided for export.');
  }

  const safeRows = Array.isArray(rows) ? rows : [];
  const header = columns.map((col) => `"${col.header}"`).join(',');

  const body = safeRows.map((row) =>
    columns
      .map((col) => {
        const raw =
          typeof col.accessor === 'function'
            ? col.accessor(row)
            : row?.[col.accessor];
        const value = raw === undefined || raw === null ? '' : String(raw);
        return `"${value.replace(/"/g, '""')}"`;
      })
      .join(',')
  );

  const csvContent = [header, ...body].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename || 'export.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1500);
};

const percentage = (part, total) => {
  if (!total) return 0;
  return Math.round((part / total) * 100);
};

const datasetDefinitions = {
  analytics: {
    id: 'analytics',
    name: 'Analytics Snapshot',
    description: 'Department-level metrics for leadership decks and reviews.',
    filename: 'analytics-export.csv',
    icon: BarChart3,
    tone: 'blue',
    requiresDepartment: true,
    fetchData: async ({ departmentId } = {}) => {
      if (!departmentId) {
        throw new Error('Please select a department before exporting analytics.');
      }

      const [deptRes, userRes, kraRes, kpiRes, taskRes] = await Promise.all([
        api.get(`/departments/${departmentId}`),
        userAPI.list({ department: departmentId }),
        kraAPI.byDepartment(departmentId),
        kpiAPI.list(),
        taskAPI.list(),
      ]);

      const department = deptRes?.data?.department || deptRes?.data || {};
      const departmentKras = kraRes?.data?.kras || [];
      const allKpis = kpiRes?.data?.kpis || [];
      const employees = userRes?.data?.users || [];
      const tasks = taskRes?.data?.tasks || [];

      const kraIds = new Set(
        departmentKras
          .map((kra) => (kra?._id || kra?.id || '').toString())
          .filter(Boolean)
      );

      const departmentKpis = allKpis.filter((kpi) => {
        const kraId = kpi?.kraId?._id || kpi?.kraId || '';
        if (!kraId) return false;
        return kraIds.has(kraId.toString());
      });

      const kpiIds = new Set(
        departmentKpis
          .map((kpi) => (kpi?._id || kpi?.id || '').toString())
          .filter(Boolean)
      );

      const departmentTasks = tasks.filter((task) => {
        const kpiId = task?.kpiId?._id || task?.kpiId || '';
        if (!kpiId) return false;
        return kpiIds.has(kpiId.toString());
      });

      const activeEmployees = employees.filter((user) => (user.status || '').toLowerCase() === 'active').length;
      const completedKras = departmentKras.filter((kra) => (kra.status || '').toLowerCase() === 'completed').length;
      const completedKpis = departmentKpis.filter((kpi) => (kpi.status || '').toLowerCase() === 'completed').length;
      const completedTasks = departmentTasks.filter((task) => (task.status || '').toLowerCase() === 'completed').length;

      const overdueTasks = departmentTasks.filter((task) => {
        if (!task?.dueDate) return false;
        const due = new Date(task.dueDate);
        if (Number.isNaN(due.getTime())) return false;
        return due < new Date() && (task.status || '').toLowerCase() !== 'completed';
      }).length;

      const avgKpiProgress = departmentKpis.length
        ? Math.round(
          departmentKpis.reduce(
            (sum, kpi) => sum + (kpi.progress ?? kpi.currentProgress ?? 0),
            0
          ) / departmentKpis.length
        )
        : 0;

      const rows = [
        {
          metric: 'Department',
          value: department?.name || 'Department',
          details: department?.hod
            ? `HOD: ${department.hod}${department?.hodEmail ? ` (${department.hodEmail})` : ''}`
            : department?.code
              ? `Code: ${department.code}`
              : '',
        },
        {
          metric: 'Headcount (active / total)',
          value: `${activeEmployees}/${employees.length}`,
          details: `${employees.length ? percentage(activeEmployees, employees.length) : 0}% active`,
        },
        {
          metric: 'KRAs (completed / total)',
          value: `${completedKras}/${departmentKras.length}`,
          details: `${percentage(completedKras, departmentKras.length)}% completion`,
        },
        {
          metric: 'KPIs (completed / total)',
          value: `${completedKpis}/${departmentKpis.length}`,
          details: `${percentage(completedKpis, departmentKpis.length)}% complete . Avg progress ${avgKpiProgress}%`,
        },
        {
          metric: 'Tasks (completed / total)',
          value: `${completedTasks}/${departmentTasks.length}`,
          details: `${percentage(completedTasks, departmentTasks.length)}% complete . ${overdueTasks} overdue`,
        },
      ];

      return rows;
    },
    columns: [
      { header: 'Metric', accessor: 'metric' },
      { header: 'Value', accessor: 'value' },
      { header: 'Details', accessor: 'details' },
    ],
  },
  kpis: {
    id: 'kpis',
    name: 'KPIs',
    description: 'Download KPI list with owners, KRAs, and progress.',
    filename: 'kpis-export.csv',
    icon: Activity,
    tone: 'emerald',
    requiresEmployee: true,
    fetchData: async ({ employeeId } = {}) => {
      if (!employeeId) {
        throw new Error('Please select an employee to export KPIs.');
      }
      const res = await kpiAPI.list({ userId: employeeId });
      if (!res?.data?.success) {
        throw new Error(res?.data?.message || 'Unable to fetch KPIs.');
      }
      return res.data.kpis || [];
    },
    columns: [
      { header: 'KPI Name', accessor: (row) => row.name || row.title || '' },
      {
        header: 'Parent KRA',
        accessor: (row) => row.kraId?.title || row.kraId?.name || '',
      },
      {
        header: 'Assigned To',
        accessor: (row) =>
          row.assignedTo
            ? `${row.assignedTo.firstName || ''} ${row.assignedTo.lastName || ''}`.trim()
            : '',
      },
      {
        header: 'Progress (%)',
        accessor: (row) => row.progress ?? row.currentProgress ?? '',
      },
      { header: 'Status', accessor: (row) => row.status || 'Not Started' },
      { header: 'Due Date', accessor: (row) => formatDate(row.dueDate) },
    ],
  },
};

const toneClasses = {
  blue: {
    border: 'border-blue-100',
    badge: 'bg-blue-50 text-blue-700',
    icon: 'text-blue-600',
    button: 'bg-blue-600 hover:bg-blue-700',
  },
  purple: {
    border: 'border-purple-100',
    badge: 'bg-purple-50 text-purple-700',
    icon: 'text-purple-600',
    button: 'bg-purple-600 hover:bg-purple-700',
  },
  rose: {
    border: 'border-rose-100',
    badge: 'bg-rose-50 text-rose-700',
    icon: 'text-rose-600',
    button: 'bg-rose-600 hover:bg-rose-700',
  },
  emerald: {
    border: 'border-emerald-100',
    badge: 'bg-emerald-50 text-emerald-700',
    icon: 'text-emerald-600',
    button: 'bg-emerald-600 hover:bg-emerald-700',
  },
  amber: {
    border: 'border-amber-100',
    badge: 'bg-amber-50 text-amber-700',
    icon: 'text-amber-600',
    button: 'bg-amber-500 hover:bg-amber-600',
  },
};

const scopeCopy = {
  organization: 'Entire organization',
  department: 'Managed departments',
  team: 'Assigned team',
};

const DataExportPage = ({
  allowedDatasetIds,
  scopeLabel = 'organization',
  defaultDepartmentId = '',
  restrictedDepartments = null,
}) => {
  const [exportingId, setExportingId] = useState(null);
  const [statusBanner, setStatusBanner] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [departmentLoading, setDepartmentLoading] = useState(false);
  const [departmentError, setDepartmentError] = useState(null);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(defaultDepartmentId || '');
  const [employees, setEmployees] = useState([]);
  const [employeeLoading, setEmployeeLoading] = useState(false);
  const [employeeError, setEmployeeError] = useState(null);
  const [employeeFilterDeptId, setEmployeeFilterDeptId] = useState('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');

  const datasets = useMemo(() => {
    if (allowedDatasetIds?.length) {
      return allowedDatasetIds
        .map((id) => datasetDefinitions[id])
        .filter(Boolean);
    }
    return Object.values(datasetDefinitions);
  }, [allowedDatasetIds]);

  const requiresDepartmentSelection = useMemo(
    () => datasets.some((dataset) => dataset.requiresDepartment),
    [datasets]
  );

  const requiresEmployeeSelection = useMemo(
    () => datasets.some((dataset) => dataset.requiresEmployee),
    [datasets]
  );

  const normalizedRestrictedDepartments = useMemo(() => {
    if (!Array.isArray(restrictedDepartments) || !restrictedDepartments.length) return null;
    return restrictedDepartments
      .map((dept) => {
        if (!dept) return null;
        const id =
          dept?._id ||
          dept?.id ||
          dept?.departmentId?._id ||
          dept?.departmentId ||
          dept?.department?._id ||
          dept;
        if (!id) return null;
        const name =
          dept?.name ||
          dept?.departmentName ||
          dept?.department?.name ||
          dept?.departmentId?.name ||
          'Department';
        return { _id: String(id), name };
      })
      .filter(Boolean);
  }, [restrictedDepartments]);

  const loadDepartments = useCallback(async () => {
    if (!requiresDepartmentSelection && !requiresEmployeeSelection) return;

    if (normalizedRestrictedDepartments?.length) {
      const deptList = normalizedRestrictedDepartments;
      setDepartments(deptList);
      setSelectedDepartmentId((prev) => {
        if (prev && deptList.some((dept) => String(dept._id) === String(prev))) {
          return prev;
        }
        if (
          defaultDepartmentId &&
          deptList.some((dept) => String(dept._id) === String(defaultDepartmentId))
        ) {
          return defaultDepartmentId;
        }
        return deptList[0]?._id || '';
      });
      setDepartmentLoading(false);
      return;
    }

    setDepartmentLoading(true);
    setDepartmentError(null);
    try {
      const res = await api.get('/departments');
      const deptList = res?.data?.departments || [];
      setDepartments(deptList);
      setSelectedDepartmentId((prev) => {
        if (prev && deptList.some((dept) => String(dept._id) === String(prev))) {
          return prev;
        }
        if (
          defaultDepartmentId &&
          deptList.some((dept) => String(dept._id) === String(defaultDepartmentId))
        ) {
          return defaultDepartmentId;
        }
        return deptList[0]?._id || '';
      });
    } catch (error) {
      setDepartmentError(
        error?.response?.data?.message || 'Unable to load departments for analytics.'
      );
    } finally {
      setDepartmentLoading(false);
    }
  }, [
    requiresDepartmentSelection,
    requiresEmployeeSelection,
    defaultDepartmentId,
    normalizedRestrictedDepartments,
  ]);

  const loadEmployees = useCallback(
    async (departmentId = 'all') => {
      if (!requiresEmployeeSelection) return;
      setEmployeeLoading(true);
      setEmployeeError(null);
      try {
        let res;
        if (departmentId && departmentId !== 'all') {
          res = await userAPI.getByDepartment(departmentId);
        } else {
          res = await userAPI.list();
        }
        if (res?.data?.users) {
          setEmployees(res.data.users);
        } else if (Array.isArray(res?.data)) {
          setEmployees(res.data);
        } else {
          setEmployees([]);
        }
      } catch (error) {
        setEmployeeError(error?.response?.data?.message || 'Unable to load employees.');
      } finally {
        setEmployeeLoading(false);
      }
    },
    [requiresEmployeeSelection]
  );

  useEffect(() => {
    if (requiresDepartmentSelection) {
      loadDepartments();
    }
  }, [requiresDepartmentSelection, loadDepartments]);

  useEffect(() => {
    if (requiresEmployeeSelection) {
      loadEmployees(employeeFilterDeptId);
    }
  }, [requiresEmployeeSelection, loadEmployees, employeeFilterDeptId]);

  useEffect(() => {
    if (requiresEmployeeSelection) {
      setSelectedEmployeeId('');
    }
  }, [employeeFilterDeptId, requiresEmployeeSelection]);

  useEffect(() => {
    if (!defaultDepartmentId) return;
    setSelectedDepartmentId(defaultDepartmentId);
  }, [defaultDepartmentId]);

  useEffect(() => {
    if (!requiresEmployeeSelection) return;
    if (!selectedEmployeeId) return;
    const exists = employees.some((employee) => String(employee._id) === String(selectedEmployeeId));
    if (!exists) {
      setSelectedEmployeeId('');
    }
  }, [employees, requiresEmployeeSelection, selectedEmployeeId]);

  const handleExport = useCallback(async (dataset) => {
    if (!dataset) return;
    if (dataset.requiresDepartment && !selectedDepartmentId) {
      setStatusBanner({
        type: 'error',
        message: 'Select a department before exporting analytics.',
      });
      return;
    }
    if (dataset.requiresEmployee && !selectedEmployeeId) {
      setStatusBanner({
        type: 'error',
        message: 'Select an employee before exporting KPIs.',
      });
      return;
    }
    try {
      setStatusBanner(null);
      setExportingId(dataset.id);
      const rows = await dataset.fetchData({
        departmentId: dataset.requiresDepartment ? selectedDepartmentId : undefined,
        employeeId: dataset.requiresEmployee ? selectedEmployeeId : undefined,
      });
      exportToCSV(dataset.filename, rows, dataset.columns);
      const exportedCount = Array.isArray(rows) ? rows.length : 0;
      setStatusBanner({
        type: 'success',
        message: `${dataset.name} exported successfully (${exportedCount} rows).`,
      });
    } catch (error) {
      setStatusBanner({
        type: 'error',
        message:
          error?.response?.data?.message ||
          error?.message ||
          'Failed to export data. Please try again.',
      });
    } finally {
      setExportingId(null);
    }
  }, [selectedDepartmentId, selectedEmployeeId]);

  return (
    <div className="flex-1 bg-gray-50 p-4 lg:p-6 overflow-auto">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="bg-white border border-gray-200 rounded-2xl p-6 lg:p-8">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-600 bg-blue-50 px-3 py-1 rounded-full mb-2">
                <ShieldCheck size={14} />
                Secure exports
              </p>
              <h1 className="text-2xl lg:text-3xl font-bold text-gray-900">Export Data</h1>
              <p className="text-gray-600 mt-2">
                Generate CSV snapshots for audits, reporting, or quick analysis. Scope:{' '}
                <span className="font-semibold text-gray-900">
                  {scopeCopy[scopeLabel] || scopeCopy.organization}
                </span>
                .
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto"></div>
          </div>
        </div>

        {statusBanner && (
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${statusBanner.type === 'success'
                ? 'bg-green-50 border-green-200 text-green-800'
                : 'bg-red-50 border-red-200 text-red-700'
              }`}
          >
            {statusBanner.type === 'success' ? (
              <CheckCircle2 size={18} />
            ) : (
              <AlertCircle size={18} />
            )}
            <p className="text-sm font-medium">{statusBanner.message}</p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 auto-rows-fr items-stretch">
          {datasets.map((dataset) => {
            const tone = toneClasses[dataset.tone] || toneClasses.blue;
            const Icon = dataset.icon || FileSpreadsheet;
            return (
              <div
                key={dataset.id}
                className={`bg-white border ${tone.border} rounded-2xl p-6 flex flex-col gap-4 h-full`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${tone.badge}`}>
                    <Icon size={22} className={tone.icon} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">{dataset.name}</h3>
                    <p className="text-sm text-gray-500">{dataset.description}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                  {dataset.columns.map((col) => (
                    <span
                      key={`${dataset.id}-${col.header}`}
                      className="px-2 py-1 rounded-full bg-gray-100 text-gray-700 border border-gray-200"
                    >
                      {col.header}
                    </span>
                  ))}
                </div>
                {dataset.requiresDepartment && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-600">Select department</label>
                    <div className="relative">
                      <select
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        value={selectedDepartmentId}
                        onChange={(event) => setSelectedDepartmentId(event.target.value)}
                        disabled={departmentLoading || !departments.length}
                      >
                        {!departments.length && !departmentLoading && (
                          <option value="">No departments available</option>
                        )}
                        {departmentLoading && <option value="">Loading departments...</option>}
                        {!departmentLoading &&
                          departments.map((dept) => (
                            <option key={dept._id} value={dept._id}>
                              {dept.name}
                            </option>
                          ))}
                      </select>
                    </div>
                    {departmentError && (
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-red-600">{departmentError}</p>
                        <button
                          type="button"
                          className="text-xs text-blue-600 font-medium"
                          onClick={loadDepartments}
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {dataset.requiresEmployee && (
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-gray-600">
                        Filter employees by department
                      </label>
                      <div className="relative">
                        <select
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          value={employeeFilterDeptId}
                          onChange={(event) => setEmployeeFilterDeptId(event.target.value)}
                          disabled={departmentLoading}
                        >
                          <option value="all">All departments</option>
                          {departments.map((dept) => (
                            <option key={`emp-filter-${dept._id}`} value={dept._id}>
                              {dept.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-gray-600">Select team member</label>
                      <div className="relative">
                        <select
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          value={selectedEmployeeId}
                          onChange={(event) => setSelectedEmployeeId(event.target.value)}
                          disabled={employeeLoading || !employees.length}
                        >
                          <option value="">Choose a team member</option>
                          {employeeLoading && <option value="">Loading team members...</option>}
                          {!employeeLoading &&
                            employees.map((employee) => (
                              <option key={employee._id} value={employee._id}>
                                {employee.fullName || employee.email || employee.employeeCode}
                              </option>
                            ))}
                        </select>
                      </div>
                      {employeeError && (
                        <div className="flex items-center justify-between">
                          <p className="text-xs text-red-600">{employeeError}</p>
                          <button
                            type="button"
                            className="text-xs text-blue-600 font-medium"
                            onClick={() => loadEmployees(employeeFilterDeptId)}
                          >
                            Retry
                          </button>
                        </div>
                      )}
                      {!employeeLoading && !employees.length && (
                        <p className="text-xs text-gray-500">
                          No employees found for the selected department.
                        </p>
                      )}
                    </div>
                  </div>
                )}
                <div className="mt-auto pt-2">
                  <button
                    type="button"
                    onClick={() => handleExport(dataset)}
                    disabled={
                      exportingId === dataset.id ||
                      (dataset.requiresDepartment && (!selectedDepartmentId || departmentLoading)) ||
                      (dataset.requiresEmployee && (!selectedEmployeeId || employeeLoading))
                    }
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white font-medium transition ${tone.button} disabled:opacity-60 w-full`}
                  >
                    {exportingId === dataset.id ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Preparing...
                      </>
                    ) : (
                      <>
                        <Download size={16} />
                        Export CSV
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default DataExportPage;
