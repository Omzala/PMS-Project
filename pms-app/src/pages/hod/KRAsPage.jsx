import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { Search, Target, CheckCircle, Clock, ChevronRight, Milestone } from 'lucide-react';
import api, { assignmentAPI, kraAPI, userAPI, kpiAPI } from '../../services/api';
import HodPageShell, { HodSection } from '../../components/shared/HodPageShell';
const formatDateLabel = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const formatRelativeTime = (value) => {
  if (!value) return 'Unknown';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Unknown';
  const diffMs = Date.now() - parsed.getTime();
  if (diffMs < 0) return 'Just now';
  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes} min${diffMinutes === 1 ? '' : 's'} ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} hr${diffHours === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} mo${diffMonths === 1 ? '' : 's'} ago`;
  const diffYears = Math.floor(diffMonths / 12);
  return `${diffYears} yr${diffYears === 1 ? '' : 's'} ago`;
};

const derivePriorityFromWeight = (weight = 0) => {
  if (weight >= 30) return 'high';
  if (weight >= 15) return 'medium';
  return 'low';
};

const normalizeKpiStatus = (value) => {
  if (!value) return 'pending';
  const normalized = value.toString().trim().toLowerCase();
  if (!normalized) return 'pending';
  if (normalized.includes('complete')) return 'completed';
  if (normalized.includes('progress') || normalized.includes('active')) return 'active';
  if (normalized.includes('not') && normalized.includes('start')) return 'not_started';
  if (normalized.includes('draft')) return 'not_started';
  return normalized;
};

const formatKpiStatusLabel = (status) => {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'active':
      return 'Active';
    case 'not_started':
      return 'Not Started';
    default:
      return 'Pending';
  }
};

const deriveStatusFromKpis = (kpis = [], fallbackStatus = 'Active') => {
  if (!kpis.length) return fallbackStatus || 'Assigned';
  const statuses = kpis.map((item) =>
    normalizeKpiStatus(item?.kpiId?.status || item?.status || 'pending')
  );
  if (statuses.every((status) => status === 'completed')) return 'Completed';
  if (statuses.some((status) => status === 'active')) return 'Active';
  if (statuses.every((status) => status === 'not_started' || status === 'pending')) return 'Draft';

  return fallbackStatus || 'Active';
};

export const KRAsPage = ({ user, navigationParams, onNavigate }) => {
  const roleName = user?.role || user?.roleId?.name || user?.roleId;
  const isManager = useMemo(() => roleName === 'HOD' || roleName === 'Manager', [roleName]);

  const baseDepartmentId = user?.departmentId?._id || user?.departmentId;
  const [managedDepartments, setManagedDepartments] = useState([]);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(
    navigationParams?.departmentId || baseDepartmentId || ''
  );

  const [departmentKras, setDepartmentKras] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [assignmentFilterEmployeeId, setAssignmentFilterEmployeeId] = useState('');
  const [expandedAssignments, setExpandedAssignments] = useState({});

  const [activeTab, setActiveTab] = useState('assigned');
  const [searchQuery, setSearchQuery] = useState('');
  const [assignForm, setAssignForm] = useState({
    kraId: '',
    kraWeightage: '',
    employeeId: '',
    dueDate: '',
  });
  const [assignStep, setAssignStep] = useState('details');
  const [assignTargets, setAssignTargets] = useState({});
  const [assigning, setAssigning] = useState(false);
  const [formError, setFormError] = useState('');
  const [assignmentNotice, setAssignmentNotice] = useState(null);
  const [editingAssignmentId, setEditingAssignmentId] = useState(null);
  const [newKraForm, setNewKraForm] = useState({ name: '', description: '' });
  const [newKraLoading, setNewKraLoading] = useState(false);
  const [isKraFormOpen, setIsKraFormOpen] = useState(false);

  const [newKpiForm, setNewKpiForm] = useState({
    name: '',
    description: '',
    weightage: '',
    kraId: '',
  });
  const [newKpiLoading, setNewKpiLoading] = useState(false);
  const [isKpiFormOpen, setIsKpiFormOpen] = useState(false);
  const [isEditKraFormOpen, setIsEditKraFormOpen] = useState(false);
  const [isEditKpiFormOpen, setIsEditKpiFormOpen] = useState(false);
  const [editKraSelection, setEditKraSelection] = useState('');
  const [editKraFields, setEditKraFields] = useState({ name: '', description: '' });
  const [savingKraEdit, setSavingKraEdit] = useState(false);
  const [editKpiSelection, setEditKpiSelection] = useState({ kraId: '', kpiId: '' });
  const [editKpiFields, setEditKpiFields] = useState({ name: '', description: '', weightage: '' });
  const [editKpiList, setEditKpiList] = useState([]);
  const [editKpiListLoading, setEditKpiListLoading] = useState(false);
  const [savingKpiEdit, setSavingKpiEdit] = useState(false);
  const [inlineKpiEditor, setInlineKpiEditor] = useState(null);
  const [inlineKpiSaving, setInlineKpiSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    kraWeightage: '',
    dueDate: '',
    selectedKpiId: '',
    weightage: '',
  });
  const [editSelectedKpis, setEditSelectedKpis] = useState([]);
  const [editKpiOptions, setEditKpiOptions] = useState([]);
  const [editKpiLoading, setEditKpiLoading] = useState(false);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingAssignmentId, setDeletingAssignmentId] = useState(null);
  const [kraKpiMap, setKraKpiMap] = useState({});
  const [kraKpiLoading, setKraKpiLoading] = useState(false);
  const editingAssignment = useMemo(
    () => assignments.find((assignment) => assignment._id === editingAssignmentId),
    [assignments, editingAssignmentId]
  );
  const roundWeight = (value) => (Number.isFinite(value) ? Math.round(value * 100) / 100 : 0);
  const getEmployeeAssignedWeight = useCallback(
    (employeeId, excludeAssignmentId) => {
      if (!employeeId) return 0;
      return assignments
        .filter(
          (assignment) =>
            String(assignment?.employeeId?._id || assignment?.employeeId) === String(employeeId) &&
            assignment._id !== excludeAssignmentId
        )
        .reduce((sum, assignment) => sum + Number(assignment.kraWeightage || 0), 0);
    },
    [assignments]
  );

  const kraFocusAppliedRef = useRef(null);

  useEffect(() => {
    if (!navigationParams?.employeeId) return;
    setActiveTab('assigned');
    setAssignmentFilterEmployeeId(String(navigationParams.employeeId));
  }, [navigationParams?.employeeId]);

  useEffect(() => {
    const targetKraId = navigationParams?.kraId;
    if (!targetKraId || kraFocusAppliedRef.current === targetKraId) return;
    const matchedKra = departmentKras.find((kra) => String(kra._id) === String(targetKraId));
    const kraName = navigationParams?.kraName || matchedKra?.name || matchedKra?.title || '';
    if (!kraName) return;
    setActiveTab('assigned');
    setSearchQuery(kraName);
    kraFocusAppliedRef.current = targetKraId;
  }, [departmentKras, navigationParams?.kraId, navigationParams?.kraName]);

  useEffect(() => {
    let isMounted = true;
    api
      .get('/departments')
      .then((res) => {
        if (!isMounted) return;
        const departments = res?.data?.departments || [];
        setManagedDepartments(departments);
        setSelectedDepartmentId((current) => current || departments[0]?._id || '');
      })
      .catch((error) => console.error('Failed to load departments', error));
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (navigationParams?.departmentId) {
      setSelectedDepartmentId(navigationParams.departmentId);
      return;
    }
    if (!selectedDepartmentId) {
      const fallback = baseDepartmentId || managedDepartments[0]?._id || '';
      if (fallback) {
        setSelectedDepartmentId(fallback);
      }
    }
  }, [navigationParams?.departmentId, baseDepartmentId, managedDepartments, selectedDepartmentId]);

  const loadDepartmentData = useCallback(() => {
    if (!selectedDepartmentId) {
      setDepartmentKras([]);
      setEmployees([]);
      return Promise.resolve();
    }

    return Promise.all([
      kraAPI.byDepartment(selectedDepartmentId),
      userAPI.getByDepartment(selectedDepartmentId),
    ])
      .then(([kraRes, userRes]) => {
        setDepartmentKras(kraRes?.data?.kras || []);
        setEmployees(userRes?.data?.users || []);
      })
      .catch((error) => console.error('Failed to load KRAs/employees', error));
  }, [selectedDepartmentId]);

  useEffect(() => {
    loadDepartmentData();
  }, [loadDepartmentData]);

  const fetchDepartmentKpis = useCallback(
    async (krasList) => {
      const sourceKras = Array.isArray(krasList) ? krasList : departmentKras;
      const kraIds = sourceKras
        .map((kra) => kra?._id)
        .filter(Boolean);
      if (!kraIds.length) {
        setKraKpiMap({});
        return;
      }
      setKraKpiLoading(true);
      try {
        const res = await kpiAPI.list({
          kraIds: kraIds.join(','),
          includeTaskStats: true,
        });
        const list = res?.data?.kpis || [];
        const grouped = list.reduce((acc, kpi) => {
          const rawKey = kpi?.kraId?._id || kpi?.kraId;
          if (!rawKey) return acc;
          const key = rawKey.toString();
          if (!acc[key]) acc[key] = [];
          acc[key].push(kpi);
          return acc;
        }, {});
        setKraKpiMap(grouped);
      } catch (error) {
        console.error('Failed to load KPIs for department', error);
        setKraKpiMap({});
      } finally {
        setKraKpiLoading(false);
      }
    },
    [departmentKras]
  );

  useEffect(() => {
    fetchDepartmentKpis(departmentKras);
  }, [departmentKras, fetchDepartmentKpis]);

  const fetchAssignments = useCallback(() => {
    if (!selectedDepartmentId) return Promise.resolve();
    setLoadingAssignments(true);
    return assignmentAPI
      .listByDepartment(selectedDepartmentId)
      .then((res) => setAssignments(res?.data?.assignments || []))
      .catch((error) => console.error('Failed to load assignments', error))
      .finally(() => setLoadingAssignments(false));
  }, [selectedDepartmentId]);

  useEffect(() => {
    fetchAssignments();
  }, [fetchAssignments]);

  useEffect(() => {
    setEditKraSelection('');
    setEditKraFields({ name: '', description: '' });
    setEditKpiSelection({ kraId: '', kpiId: '' });
    setEditKpiFields({ name: '', description: '', weightage: '' });
    setEditKpiList([]);
  }, [selectedDepartmentId]);

  useEffect(() => {
    if (activeTab !== 'assign') {
      resetAssignForm();
    }
  }, [activeTab]);

  useEffect(() => {
    if (!assignmentNotice) return undefined;
    const timer = setTimeout(() => setAssignmentNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [assignmentNotice]);

  useEffect(() => {
    if (!editKraSelection) {
      setEditKraFields({ name: '', description: '' });
      return;
    }

    const selected = departmentKras.find((kra) => String(kra._id) === String(editKraSelection));
    if (!selected) {
      setEditKraSelection('');
      setEditKraFields({ name: '', description: '' });
      return;
    }

    setEditKraFields({
      name: selected.title || selected.name || '',
      description: selected.description || '',
    });
  }, [editKraSelection, departmentKras]);

  const fetchEditKpiList = useCallback(async (kraId) => {
    if (!kraId) return;
    setEditKpiListLoading(true);
    try {
      const res = await kpiAPI.byKra(kraId);
      setEditKpiList(res?.data?.kpis || []);
    } catch (error) {
      console.error('Failed to load KPIs for editing', error);
      setEditKpiList([]);
    } finally {
      setEditKpiListLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!editKpiSelection.kraId) {
      setEditKpiList([]);
      setEditKpiFields({ name: '', description: '', weightage: '' });
      setEditKpiListLoading(false);
      return;
    }

    fetchEditKpiList(editKpiSelection.kraId);
  }, [editKpiSelection.kraId, fetchEditKpiList]);

  useEffect(() => {
    if (!editKpiSelection.kpiId) {
      setEditKpiFields({ name: '', description: '', weightage: '' });
      return;
    }

    const selectedKpi = editKpiList.find(
      (kpi) => String(kpi._id) === String(editKpiSelection.kpiId)
    );

    if (!selectedKpi) {
      return;
    }

    setEditKpiFields({
      name: selectedKpi.title || selectedKpi.name || '',
      description: selectedKpi.description || '',
      weightage:
        selectedKpi.weightage || selectedKpi.weightage === 0
          ? String(selectedKpi.weightage)
          : '',
    });
  }, [editKpiSelection.kpiId, editKpiList]);

  const resetAssignForm = () => {
    setAssignForm({
      kraId: '',
      kraWeightage: '',
      employeeId: '',
      dueDate: '',
    });
    setFormError('');
    setAssignTargets({});
    setAssignStep('details');
  };

  const handleDepartmentChange = (deptId) => {
    setSelectedDepartmentId(deptId);
    setAssignmentFilterEmployeeId('');
    setActiveTab('assigned');
    resetAssignForm();
    setAssignmentNotice(null);
  };

  const handleKraChange = (kraId) => {
    const selected = departmentKras.find((kra) => String(kra._id) === String(kraId));
    setAssignForm((prev) => ({
      ...prev,
      kraId,
      kraWeightage:
        selected && (selected.weightage || selected.weightage === 0)
          ? String(selected.weightage)
          : '',
    }));
    setAssignTargets({});
    setAssignStep('details');
    setFormError('');
  };

  useEffect(() => {
    if (!departmentKras.length) {
      setNewKpiForm((prev) => ({ ...prev, kraId: '' }));
      return;
    }

    if (!newKpiForm.kraId || !departmentKras.some((kra) => kra._id === newKpiForm.kraId)) {
      setNewKpiForm((prev) => ({ ...prev, kraId: departmentKras[0]._id }));
    }
  }, [departmentKras, newKpiForm.kraId]);

  const handleCreateKra = async (event) => {
    event.preventDefault();
    if (!selectedDepartmentId) {
      setAssignmentNotice({ type: 'info', message: 'Select a department before creating a KRA.' });
      return;
    }

    if (!newKraForm.name.trim()) {
      setAssignmentNotice({ type: 'info', message: 'Please provide a KRA name.' });
      return;
    }

    setNewKraLoading(true);
    try {
      await kraAPI.create({
        name: newKraForm.name.trim(),
        description: newKraForm.description.trim(),
        departmentId: selectedDepartmentId,
      });
      setNewKraForm({ name: '', description: '' });
      await loadDepartmentData();
      setAssignmentNotice({ type: 'success', message: 'New KRA created successfully.' });
    } catch (error) {
      console.error('Failed to create KRA', error);
      setAssignmentNotice({ type: 'info', message: 'Unable to create KRA. Please try again.' });
    } finally {
      setNewKraLoading(false);
    }
  };

  const handleCreateKpi = async (event) => {
    event.preventDefault();
    if (!selectedDepartmentId) {
      setAssignmentNotice({ type: 'info', message: 'Select a department before creating a KPI.' });
      return;
    }

    if (!newKpiForm.kraId) {
      setAssignmentNotice({ type: 'info', message: 'Select a KRA for the KPI.' });
      return;
    }

    if (!newKpiForm.name.trim()) {
      setAssignmentNotice({ type: 'info', message: 'Please provide a KPI name.' });
      return;
    }

    const parsedWeightage = Number(newKpiForm.weightage);
    if (Number.isNaN(parsedWeightage) || parsedWeightage <= 0 || parsedWeightage > 100) {
      setAssignmentNotice({
        type: 'info',
        message: 'Provide a KPI weightage between 1 and 100.',
      });
      return;
    }

    setNewKpiLoading(true);
    try {
      await kpiAPI.create({
        name: newKpiForm.name.trim(),
        description: newKpiForm.description.trim(),
        kraId: newKpiForm.kraId,
        weightage: parsedWeightage,
      });
      setNewKpiForm({ name: '', description: '', weightage: '', kraId: departmentKras[0]?._id || '' });
      setIsKpiFormOpen(false);
      await loadDepartmentData();
      setAssignmentNotice({ type: 'success', message: 'New KPI created successfully.' });
    } catch (error) {
      console.error('Failed to create KPI', error);
      setAssignmentNotice({ type: 'info', message: 'Unable to create KPI. Please try again.' });
    } finally {
      setNewKpiLoading(false);
    }
  };

  const handleEditKraSubmit = async (event) => {
    event.preventDefault();
    if (!editKraSelection) {
      setAssignmentNotice({ type: 'info', message: 'Select a KRA to edit.' });
      return;
    }

    if (!editKraFields.name.trim()) {
      setAssignmentNotice({ type: 'info', message: 'Please provide a KRA name.' });
      return;
    }

    setSavingKraEdit(true);
    try {
      await kraAPI.update(editKraSelection, {
        name: editKraFields.name.trim(),
        description: editKraFields.description.trim(),
      });
      setAssignmentNotice({ type: 'success', message: 'KRA updated successfully.' });
      await loadDepartmentData();
    } catch (error) {
      console.error('Failed to update KRA', error);
      setAssignmentNotice({ type: 'info', message: 'Unable to update KRA. Please try again.' });
    } finally {
      setSavingKraEdit(false);
    }
  };

  const handleEditKpiSubmit = async (event) => {
    event.preventDefault();
    if (!editKpiSelection.kraId) {
      setAssignmentNotice({ type: 'info', message: 'Select a parent KRA to load KPIs.' });
      return;
    }

    if (!editKpiSelection.kpiId) {
      setAssignmentNotice({ type: 'info', message: 'Select a KPI to edit.' });
      return;
    }

    if (!editKpiFields.name.trim()) {
      setAssignmentNotice({ type: 'info', message: 'Please provide a KPI name.' });
      return;
    }

    const parsedWeightage = Number(editKpiFields.weightage);
    if (Number.isNaN(parsedWeightage) || parsedWeightage <= 0 || parsedWeightage > 100) {
      setAssignmentNotice({
        type: 'info',
        message: 'Provide a KPI weightage between 1 and 100.',
      });
      return;
    }

    setSavingKpiEdit(true);
    try {
      await kpiAPI.update(editKpiSelection.kpiId, {
        name: editKpiFields.name.trim(),
        description: editKpiFields.description.trim(),
        weightage: parsedWeightage,
      });
      setAssignmentNotice({ type: 'success', message: 'KPI updated successfully.' });
      await fetchEditKpiList(editKpiSelection.kraId);
      await loadDepartmentData();
    } catch (error) {
      console.error('Failed to update KPI', error);
      setAssignmentNotice({ type: 'info', message: 'Unable to update KPI. Please try again.' });
    } finally {
      setSavingKpiEdit(false);
    }
  };

  const kraWeightNumber = Number(assignForm.kraWeightage || 0);
  const employeeAssignedWeight = useMemo(
    () =>
      assignForm.employeeId
        ? getEmployeeAssignedWeight(assignForm.employeeId)
        : 0,
    [assignForm.employeeId, getEmployeeAssignedWeight]
  );
  const projectedEmployeeWeight =
    (Number.isNaN(employeeAssignedWeight) ? 0 : employeeAssignedWeight) +
    (Number.isNaN(kraWeightNumber) ? 0 : kraWeightNumber);
  const displayAssignCurrentWeight = roundWeight(employeeAssignedWeight);
  const displayAssignProjectedWeight = roundWeight(projectedEmployeeWeight);
  const exceedsEmployeeCap =
    Boolean(assignForm.employeeId && kraWeightNumber > 0) && projectedEmployeeWeight > 100;
  const canSubmit =
    assignForm.kraId &&
    assignForm.employeeId &&
    kraWeightNumber > 0 &&
    !exceedsEmployeeCap;

  const selectedKraKpis = useMemo(() => {
    if (!assignForm.kraId) return [];
    const list = kraKpiMap[assignForm.kraId] || [];
    return Array.isArray(list) ? list : [];
  }, [assignForm.kraId, kraKpiMap]);

  const assignTargetsValid =
    selectedKraKpis.length > 0 &&
    selectedKraKpis.every((kpi) => {
      const entry = assignTargets[kpi._id] || {};
      return entry.value && entry.value.toString().trim();
    });

  const getKraName = useCallback((kraId) => {
    const match = departmentKras.find((kra) => String(kra._id) === String(kraId));
    return match?.title || match?.name || 'KRA';
  }, [departmentKras]);

  const getEmployeeName = useCallback((employee) => {
    if (!employee) return 'Employee';

    if (typeof employee === 'string') {
      const matched = employees.find((emp) => String(emp._id) === String(employee));
      if (matched) {
        return matched.fullName || `${matched.firstName || ''} ${matched.lastName || ''}`.trim();
      }
      return 'Employee';
    }

    return employee.fullName || `${employee.firstName || ''} ${employee.lastName || ''}`.trim();
  }, [employees]);
  const selectedEmployeeName = useMemo(
    () => (assignForm.employeeId ? getEmployeeName(assignForm.employeeId) : 'this employee'),
    [assignForm.employeeId, getEmployeeName]
  );

  const handleAssignTargetChange = (kpiId, field, value) => {
    if (!kpiId) return;
    setAssignTargets((prev) => ({
      ...prev,
      [kpiId]: {
        ...prev[kpiId],
        [field]: value,
      },
    }));
  };

  const handleViewTasksForKpi = (kpi) => {
    if (!kpi?._id) return;
    onNavigate?.('tasks', {
      kpiId: kpi._id,
      kpiName: kpi.title || kpi.name,
      departmentId: selectedDepartmentId,
    });
  };

  const openInlineKpiEditor = (assignment, kpi) => {
    if (!assignment?._id || !kpi?._id) return;
    const currentWeight =
      kpi.assignmentMeta?.weightage ??
      kpi.weightage ??
      kpi.weight ??
      0;
    setInlineKpiEditor({
      assignmentId: assignment._id,
      kpiId: kpi._id,
      weightage: String(currentWeight),
      targetValue: kpi.assignmentMeta?.targetValue || '',
      targetUnit: kpi.assignmentMeta?.targetUnit || '',
    });
  };

  const handleInlineKpiEditorChange = (field, value) => {
    setInlineKpiEditor((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const handleInlineKpiEditorCancel = () => {
    setInlineKpiEditor(null);
    setInlineKpiSaving(false);
  };

  const handleInlineKpiEditorSave = async () => {
    if (!inlineKpiEditor) return;
    const { assignmentId, kpiId, weightage, targetValue, targetUnit } = inlineKpiEditor;
    const numericWeight = Number(weightage || 0);
    if (Number.isNaN(numericWeight) || numericWeight < 0 || numericWeight > 100) {
      setAssignmentNotice({
        type: 'info',
        message: 'Weightage must be between 0 and 100.',
      });
      return;
    }
    if (!targetValue?.toString().trim()) {
      setAssignmentNotice({
        type: 'info',
        message: 'Provide a target value before saving.',
      });
      return;
    }

    setInlineKpiSaving(true);
    try {
      const assignment = assignments.find((item) => item._id === assignmentId);
      if (!assignment) {
        throw new Error('Assignment not found');
      }
      const nextKpis = (assignment.kpis || []).map((item) => {
        const itemId = item?.kpiId?._id || item?.kpiId;
        if (String(itemId) !== String(kpiId)) {
          return {
            kpiId: itemId,
            weightage: Number(item.weightage || 0),
            targetValue: item.targetValue || '',
            targetUnit: item.targetUnit || '',
          };
        }
        return {
          kpiId: itemId,
          weightage: numericWeight,
          targetValue: targetValue.toString().trim(),
          targetUnit: targetUnit?.toString().trim() || '',
        };
      });

      await assignmentAPI.update(assignmentId, { kpis: nextKpis });
      await fetchAssignments();
      setAssignmentNotice({
        type: 'success',
        message: 'KPI weightage updated.',
      });
      handleInlineKpiEditorCancel();
    } catch (error) {
      console.error('Failed to update KPI weightage', error);
      setAssignmentNotice({
        type: 'info',
        message: 'Unable to update KPI weightage. Try again.',
      });
      setInlineKpiSaving(false);
    }
  };

  const handleOpenKpiWeightEditor = (kraId, kpiId, fallbackKpi = null) => {
    if (!kraId || !kpiId) return;
    setIsEditKpiFormOpen(true);

    if (fallbackKpi) {
      const fallbackWeight =
        fallbackKpi.weightage ??
        fallbackKpi.weight ??
        fallbackKpi.assignmentMeta?.weightage ??
        '';
      setEditKpiFields({
        name: fallbackKpi.title || fallbackKpi.name || '',
        description: fallbackKpi.description || '',
        weightage:
          fallbackWeight || fallbackWeight === 0 ? String(fallbackWeight) : '',
      });
    }

    setEditKpiSelection({ kraId, kpiId });
  };

  const handleSubmitAssignment = async () => {
    if (assignStep === 'details') {
      if (!canSubmit || !selectedDepartmentId) {
        setFormError('Fill in all fields before continuing.');
        setAssignmentNotice(null);
        return;
      }
      if (!selectedKraKpis.length) {
        setFormError('This KRA has no KPIs yet. Add KPIs before assigning.');
        return;
      }
      setAssignStep('targets');
      setFormError('');
      setAssignmentNotice({
        type: 'info',
        message: 'Assign KPI targets for this employee to finish the assignment.',
      });
      return;
    }

    if (!assignTargetsValid) {
      setFormError('Provide a target for every KPI before assigning.');
      return;
    }

    setAssigning(true);
    setFormError('');
    setAssignmentNotice(null);
    const assignedEmployeeName = getEmployeeName(assignForm.employeeId);
    const assignedKraName = getKraName(assignForm.kraId);

    try {
      const payloadKpis = selectedKraKpis.map((kpi) => {
        const entry = assignTargets[kpi._id] || {};
        return {
          kpiId: kpi._id,
          weightage: Number(kpi.weightage || 0),
          targetValue: entry.value?.toString().trim(),
          targetUnit: entry.unit?.toString().trim() || '',
        };
      });

      await assignmentAPI.create({
        departmentId: selectedDepartmentId,
        kraId: assignForm.kraId,
        kraWeightage: kraWeightNumber,
        dueDate: assignForm.dueDate || null,
        employeeId: assignForm.employeeId,
        kpis: payloadKpis,
      });
      await fetchAssignments();
      setAssignmentNotice({
        type: 'success',
        message: `${assignedKraName} assigned to ${assignedEmployeeName} successfully.`,
      });
      resetAssignForm();
      setActiveTab('assigned');
    } catch (error) {
      console.error('Failed to assign KRA', error);
      setFormError('Unable to assign KRA. Please try again.');
    } finally {
      setAssigning(false);
    }
  };

  const formatDateForInput = (value) => {
    if (!value) return '';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toISOString().slice(0, 10);
  };

  const loadEditKpiOptions = async (kraId) => {
    if (!kraId) {
      setEditKpiOptions([]);
      return;
    }

    setEditKpiLoading(true);
    try {
      const res = await kpiAPI.byKra(kraId);
      setEditKpiOptions(res?.data?.kpis || []);
    } catch (error) {
      console.error('Failed to load KPIs for editing', error);
      setEditKpiOptions([]);
    } finally {
      setEditKpiLoading(false);
    }
  };

  const startEditAssignment = async (assignment) => {
    if (!assignment) return;

    const assignmentId = assignment._id;
    const kraId = assignment?.kraId?._id || assignment?.kraId;

    setEditError('');
    setEditingAssignmentId(assignmentId);
    setEditForm({
      kraWeightage: assignment?.kraWeightage || '',
      dueDate: formatDateForInput(assignment?.dueDate),
      selectedKpiId: '',
      weightage: '',
    });
    setEditSelectedKpis(
      (assignment.kpis || []).map((kpi) => ({
        kpiId: kpi?.kpiId?._id || kpi?.kpiId,
        name: kpi?.kpiId?.title || kpi?.kpiId?.name || kpi?.name || 'KPI',
        description: kpi?.kpiId?.description || kpi?.description || '',
        weightage: Number(kpi.weightage || 0),
        targetValue: kpi?.targetValue || '',
        targetUnit: kpi?.targetUnit || '',
      }))
    );

    await loadEditKpiOptions(kraId);

    if (!expandedAssignments[assignmentId]) {
      toggleAssignmentExpansion(assignmentId);
    }
  };

  const cancelEditAssignment = () => {
    setEditingAssignmentId(null);
    setEditForm({
      kraWeightage: '',
      dueDate: '',
      selectedKpiId: '',
      weightage: '',
    });
    setEditSelectedKpis([]);
    setEditError('');
    setEditKpiOptions([]);
    setEditKpiLoading(false);
    setSavingEdit(false);
  };

  const handleEditRemoveKpi = (kpiId) => {
    setEditSelectedKpis((prev) => prev.filter((item) => String(item.kpiId) !== String(kpiId)));
  };

  const handleEditKpiWeightChange = (kpiId, weight) => {
    setEditSelectedKpis((prev) =>
      prev.map((item) =>
        String(item.kpiId) === String(kpiId) ? { ...item, weightage: weight } : item
      )
    );
  };

  const handleEditKpiTargetChange = (kpiId, field, value) => {
    setEditSelectedKpis((prev) =>
      prev.map((item) =>
        String(item.kpiId) === String(kpiId) ? { ...item, [field]: value } : item
      )
    );
  };

  const editTotalWeight = editSelectedKpis.reduce(
    (sum, item) => sum + Number(item.weightage || 0),
    0
  );
  const editEmployeeId =
    editingAssignment?.employeeId?._id || editingAssignment?.employeeId || null;
  const editEmployeeName = useMemo(
    () => (editingAssignment ? getEmployeeName(editingAssignment.employeeId) : 'this employee'),
    [editingAssignment, getEmployeeName]
  );
  const editEmployeeAssignedWeight = useMemo(
    () =>
      editEmployeeId
        ? getEmployeeAssignedWeight(editEmployeeId, editingAssignmentId)
        : 0,
    [editEmployeeId, getEmployeeAssignedWeight, editingAssignmentId]
  );
  const editKraWeightNumber = Number(editForm.kraWeightage || 0);
  const projectedEditWeight =
    (Number.isNaN(editEmployeeAssignedWeight) ? 0 : editEmployeeAssignedWeight) +
    (Number.isNaN(editKraWeightNumber) ? 0 : editKraWeightNumber);
  const displayEditCurrentWeight = roundWeight(editEmployeeAssignedWeight);
  const displayEditProjectedWeight = roundWeight(projectedEditWeight);
  const editExceedsEmployeeCap =
    Boolean(editEmployeeId && editKraWeightNumber > 0) && projectedEditWeight > 100;
  const canSaveEdit =
    editSelectedKpis.length > 0 &&
    editKraWeightNumber > 0 &&
    editTotalWeight <= 100 &&
    !editExceedsEmployeeCap &&
    editSelectedKpis.every(
      (item) => item.targetValue && item.targetValue.toString().trim()
    );

  const handleEditAddKpi = () => {
    const { selectedKpiId, weightage } = editForm;
    if (!selectedKpiId || !weightage) {
      setEditError('Select a KPI and provide its weightage before adding.');
      return;
    }

    const numericWeight = Number(weightage);
    if (Number.isNaN(numericWeight) || numericWeight <= 0) {
      setEditError('Weightage must be a positive number.');
      return;
    }

    if (numericWeight + editTotalWeight > 100) {
      setEditError('KPI weightages per KRA must add up to 100% or less.');
      return;
    }

    if (editSelectedKpis.some((item) => String(item.kpiId) === String(selectedKpiId))) {
      setEditError('This KPI is already added.');
      return;
    }

    const selectedKpiMeta = editKpiOptions.find((kpi) => String(kpi._id) === String(selectedKpiId));
    setEditSelectedKpis((prev) => [
      ...prev,
      {
        kpiId: selectedKpiId,
        name: selectedKpiMeta?.title || selectedKpiMeta?.name || 'KPI',
        description: selectedKpiMeta?.description || '',
        weightage: numericWeight,
        targetValue: '',
        targetUnit: '',
      },
    ]);
    setEditForm((prev) => ({ ...prev, selectedKpiId: '', weightage: '' }));
    setEditError('');
  };

  const handleDeleteAssignment = async (assignment) => {
    if (!assignment?._id) return;

    const assignmentId = assignment._id;
    const kraName =
      assignment?.kraId?.title || assignment?.kraId?.name || getKraName(assignment?.kraId);
    const employeeName = getEmployeeName(assignment?.employeeId);

    const confirmed = window.confirm(
      `Delete the assignment of "${kraName}" for ${employeeName}? This removes the linked KPIs for this employee.`
    );

    if (!confirmed) return;

    try {
      setDeletingAssignmentId(assignmentId);
      await assignmentAPI.remove(assignmentId);

      if (editingAssignmentId === assignmentId) {
        cancelEditAssignment();
      }

      setAssignmentNotice({
        type: 'success',
        message: `Removed "${kraName}" assignment for ${employeeName}.`,
      });

      await fetchAssignments();
    } catch (error) {
      console.error('Delete assignment error', error);
      setAssignmentNotice({
        type: 'info',
        message: 'Unable to delete this assignment right now. Please try again later.',
      });
    } finally {
      setDeletingAssignmentId(null);
    }
  };

  const handleSaveEditAssignment = async () => {
    if (!editingAssignmentId) return;

    const kraWeightNumber = Number(editForm.kraWeightage || 0);
    if (Number.isNaN(kraWeightNumber) || kraWeightNumber <= 0) {
      setEditError('Provide a valid KRA weightage before saving.');
      return;
    }

    if (editSelectedKpis.length === 0) {
      setEditError('Add at least one KPI before saving.');
      return;
    }

    if (editTotalWeight > 100) {
      setEditError('KPI weightages per KRA must add up to 100% or less.');
      return;
    }

    setSavingEdit(true);
    setEditError('');

    try {
      await assignmentAPI.update(editingAssignmentId, {
        kraWeightage: kraWeightNumber,
        dueDate: editForm.dueDate || null,
        kpis: editSelectedKpis.map((item) => ({
          kpiId: item.kpiId,
          weightage: Number(item.weightage || 0),
          targetValue: item.targetValue,
          targetUnit: item.targetUnit,
        })),
      });
      await fetchAssignments();
      setAssignmentNotice({
        type: 'success',
        message: 'KRA assignment updated successfully.',
      });
      cancelEditAssignment();
    } catch (error) {
      console.error('Failed to update assignment', error);
      setEditError('Unable to save changes. Please try again.');
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleAssignmentExpansion = (assignmentId) => {
    setExpandedAssignments((prev) => ({
      ...prev,
      [assignmentId]: !prev[assignmentId],
    }));
  };

  const assignmentCards = useMemo(() => {
    return assignments.map((assignment) => {
      const assignmentId = assignment._id;
      const kpis = assignment?.kpis || [];
      const totalKpis = kpis.length;
      const completedKpis = kpis.filter(
        (item) => normalizeKpiStatus(item?.kpiId?.status || item?.status) === 'completed'
      ).length;
      const progress = totalKpis > 0 ? Math.round((completedKpis / totalKpis) * 100) : 0;
      const completionLabel = totalKpis ? `${completedKpis}/${totalKpis} KPIs` : 'KPIs pending';
      const status = deriveStatusFromKpis(kpis, assignment?.status || assignment?.kraId?.status || 'Draft');
      const kraRawId = assignment?.kraId?._id || assignment?.kraId;
      const kraTitle =
        assignment?.kraId?.title || assignment?.kraId?.name || getKraName(kraRawId) || 'Key Result Area';
      const description = assignment?.kraId?.description || 'No description provided yet.';
      const employeeName = getEmployeeName(assignment?.employeeId);
      const departmentName =
        assignment?.departmentId?.name ||
        assignment?.kraId?.department?.name ||
        user?.departmentId?.name ||
        '--';
      const weightTotal = kpis.reduce((sum, kpi) => sum + Number(kpi.weightage || 0), 0);
      const selectedWeight =
        assignment?.kraWeightage !== undefined && assignment?.kraWeightage !== null
          ? Number(assignment.kraWeightage)
          : weightTotal;
      const weightage = Number.isFinite(selectedWeight) ? selectedWeight : 0;
      const priority = derivePriorityFromWeight(weightage);
      const lastUpdated = formatRelativeTime(assignment?.updatedAt || assignment?.createdAt);
      const dueDateLabel = assignment?.dueDate ? formatDateLabel(assignment?.dueDate) : 'Not set';
      const kpiCompletionPercent = totalKpis ? Math.round((completedKpis / totalKpis) * 100) : 0;

      return {
        id: assignmentId,
        assignment,
        kraId: kraRawId,
        kraTitle,
        description,
        employeeName,
        department: departmentName,
        status,
        priority,
        progress,
        completionLabel,
        kpiCompletionPercent,
        totalKpis,
        completedKpis,
        weightage,
        lastUpdated,
        dueDateLabel,
        dueDate: assignment?.dueDate,
        kpis,
      };
    });
  }, [assignments, getEmployeeName, getKraName, user?.departmentId]);

  const summaryStats = useMemo(() => {
    const stats = {
      total: assignmentCards.length,
      completed: 0,
      active: 0,
      overallProgress: 0,
      totalKPIs: 0,
      completedKPIs: 0,
    };
    let progressSum = 0;
    assignmentCards.forEach((item) => {
      progressSum += item.progress;
      stats.totalKPIs += item.totalKpis;
      stats.completedKPIs += item.completedKpis;
      if (item.status === 'Completed') stats.completed += 1;
      else if (item.status === 'Draft') stats.active += 1;
      else stats.active += 1;
    });
    stats.overallProgress = stats.total ? Math.round(progressSum / stats.total) : 0;
    return stats;
  }, [assignmentCards]);

  const remainingKpis = Math.max(summaryStats.totalKPIs - summaryStats.completedKPIs, 0);

  const summaryTiles = [
    {
      key: 'total',
      label: 'Total KRAs',
      value: summaryStats.total,
      helper: summaryStats.total ? `${summaryStats.active} active now` : 'Awaiting assignments',
      icon: Target,
      iconClasses: 'from-blue-50 to-blue-100 text-blue-700',
      cardClasses: 'border-blue-100 bg-blue-50/80',
    },
    {
      key: 'completed',
      label: 'Completed',
      value: summaryStats.completed,
      helper: summaryStats.completed ? `${summaryStats.completedKPIs} KPIs done` : 'Momentum building',
      icon: CheckCircle,
      iconClasses: 'from-emerald-50 to-emerald-100 text-emerald-700',
      cardClasses: 'border-emerald-100 bg-emerald-50/80',
    },
    {
      key: 'active',
      label: 'Active',
      value: summaryStats.active,
      helper: summaryStats.active ? `${remainingKpis} KPIs in flight` : 'All quiet',
      icon: Clock,
      iconClasses: 'from-amber-50 to-amber-100 text-amber-700',
      cardClasses: 'border-amber-100 bg-amber-50/80',
    },
  ];

  const filteredAssignments = assignmentCards.filter((item) => {
    const employeeId = item.assignment?.employeeId?._id || item.assignment?.employeeId;
    if (assignmentFilterEmployeeId && String(employeeId) !== String(assignmentFilterEmployeeId)) return false;
    if (searchQuery) {
      const haystack = `${item.kraTitle} ${item.employeeName}`.toLowerCase();
      if (!haystack.includes(searchQuery.toLowerCase())) return false;
    }
    return true;
  });

  if (!isManager) {
    return (
      <HodPageShell title="Team KRAs" subtitle="HOD PORTAL" description="Review assigned KRAs and KPIs.">
        <HodSection>
          <div className="text-sm text-gray-600">
            This page is only available to managers or heads of department.
          </div>
        </HodSection>
      </HodPageShell>
    );
  }

  if (!selectedDepartmentId && managedDepartments.length === 0) {
    return (
      <HodPageShell title="Team KRAs" subtitle="HOD PORTAL" description="Review assigned KRAs and KPIs." icon={Target}>
        <HodSection>
          <div className="text-sm text-gray-600">
            No departments found for your account. Please contact an administrator.
          </div>
        </HodSection>
      </HodPageShell>
    );
  }

  const showDepartmentSelector = managedDepartments.length > 1;
  const selectedDepartmentName =
    managedDepartments.find((dept) => dept._id === selectedDepartmentId)?.name || 'Department';

  const actions = showDepartmentSelector ? (
    <div className="w-full max-w-xs">
      <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">
        Department
      </label>
      <select
        value={selectedDepartmentId}
        onChange={(event) => handleDepartmentChange(event.target.value)}
        className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 focus:border-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
      >
        {managedDepartments.map((dept) => (
          <option key={dept._id} value={dept._id}>
            {dept.name}
          </option>
        ))}
      </select>
    </div>
  ) : null;

  const descriptionNode = (
    <span>
      Review assigned KRAs and KPIs, then open the Assign tab to create new goal mappings.
      <br />
      <span className="mt-2 text-xs font-semibold uppercase tracking-wide text-gray-500 inline-block">
        Working in <span className="text-gray-900">{selectedDepartmentName}</span>
      </span>
    </span>
  );

  return (
    <HodPageShell
      title="Team KRAs"
      subtitle="KRA OVERVIEW"
      description={descriptionNode}
      icon={Target}
      actions={actions}
    >
      {assignmentNotice && (
        <div
          className={`rounded-3xl border px-4 py-3 text-sm ${assignmentNotice.type === 'success'
            ? 'border-emerald-200/70 bg-emerald-50 text-emerald-800'
            : 'border-blue-200/70 bg-blue-50 text-blue-700'
            }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{assignmentNotice.message}</span>
            <button
              type="button"
              onClick={() => setAssignmentNotice(null)}
              className="text-xs font-semibold uppercase tracking-wide hover:opacity-80"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <HodSection className="space-y-6">
        <div className="mb-6 flex flex-wrap gap-2">
          {[
            { key: 'assigned', label: 'Assigned KRAs' },
            { key: 'assign', label: 'Assign KRA' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition ${activeTab === tab.key
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'assigned' ? (
          <>
            <section className="mb-6">
              <div className="grid grid-cols-1 justify-items-center gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {summaryTiles.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <article
                      key={tile.key}
                      className={`flex h-full w-full max-w-sm flex-col gap-4 rounded-3xl border bg-white/90 p-5 text-left transition hover:border-slate-300 ${tile.cardClasses}`}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <span
                          className={`flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br text-base font-semibold ${tile.iconClasses}`}
                        >
                          <Icon size={20} />
                        </span>
                        <div className="text-right">
                          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gray-400">
                            {tile.label}
                          </p>
                          <p className="text-xs font-medium text-gray-500">{tile.helper}</p>
                        </div>
                      </div>
                      <div>
                        <span className="text-3xl font-semibold text-gray-900">{tile.value}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section
              className="rounded-3xl border border-gray-100 bg-white p-4 lg:p-6 shadow-none transition-none"
              style={{ boxShadow: 'none', transition: 'none' }}
            >
              <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Team KRA List</h2>
                  <p className="text-sm text-gray-500">Monitor every assignment from a single view.</p>
                </div>
                <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-auto lg:gap-4">
                  <div className="relative flex-1 sm:min-w-[220px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search by KRA or team member..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-gray-100 bg-white/90 py-2 pl-9 pr-3 text-sm focus:border-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>
                  <div className="flex flex-col text-sm">
                    <label className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Filter by employee
                    </label>
                    <select
                      value={assignmentFilterEmployeeId}
                      onChange={(e) => setAssignmentFilterEmployeeId(e.target.value)}
                      className="w-full rounded-xl border border-gray-100 bg-white/90 px-3 py-2 text-sm focus:border-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    >
                      <option value="">All team members</option>
                      {employees.map((employee) => (
                        <option key={employee._id} value={employee._id}>
                          {getEmployeeName(employee)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {loadingAssignments ? (
                <div className="py-10 text-center text-sm text-gray-500">Loading assigned KRAs...</div>
              ) : filteredAssignments.length === 0 ? (
                <div className="py-10 text-center text-sm text-gray-500">
                  No KRAs assigned yet. Use the Assign tab to create goals.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredAssignments.map((card) => {
                    const assignmentId = card.id;
                    const sourceAssignment = card.assignment;
                    const isExpanded = !!expandedAssignments[assignmentId];
                    const kraIdentifierRaw =
                      card.kraId ||
                      sourceAssignment?.kraId?._id ||
                      sourceAssignment?.kraId;
                    const kraIdentifier = kraIdentifierRaw ? kraIdentifierRaw.toString() : '';
                    const assignmentKpiMap = (card.kpis || []).reduce((map, kpiEntry) => {
                      const key = kpiEntry?.kpiId?._id || kpiEntry?.kpiId;
                      if (key) {
                        map[String(key)] = kpiEntry;
                      }
                      return map;
                    }, {});
                    const fullKpiList = Array.isArray(kraKpiMap[kraIdentifier])
                      ? kraKpiMap[kraIdentifier].map((kpi) => {
                        const resolvedId = kpi?._id || kpi?.kpiId?._id || kpi?.kpiId;
                        const resolvedKey = resolvedId ? resolvedId.toString() : '';
                        return {
                          ...kpi,
                          _id: resolvedId,
                          assignmentMeta: assignmentKpiMap[resolvedKey],
                        };
                      })
                      : [];
                    return (
                      <article
                        key={assignmentId}
                        className="group overflow-hidden rounded-3xl border border-gray-100 bg-white"
                      >
                        <div className="flex flex-col gap-5 p-5">
                          <div className="flex flex-col gap-4">
                            <button
                              type="button"
                              onClick={() => toggleAssignmentExpansion(assignmentId)}
                              className={`flex flex-1 flex-col gap-4 rounded-2xl border p-2 text-left lg:flex-row lg:items-center ${isExpanded ? 'border-blue-100' : 'border-transparent'
                                }`}
                            >
                              <div className="flex flex-1 items-start gap-4">
                                <div
                                  className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-50 to-blue-100 text-blue-700 shadow-inner ${isExpanded ? 'from-blue-100 to-blue-200 text-blue-800' : ''
                                    }`}
                                >
                                  <Target className="h-5 w-5" />
                                </div>
                                <div className="flex-1 space-y-3">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-lg font-semibold text-slate-900">{card.kraTitle}</h3>
                                  </div>
                                  <p className="text-sm leading-relaxed text-slate-600">{card.description}</p>
                                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                    <span className="normal-case text-slate-600">
                                      Assigned to{' '}
                                      <span className="text-slate-900">{card.employeeName || 'Employee'}</span>
                                    </span>
                                    <span className="h-1 w-1 rounded-full bg-slate-300" />
                                    <span className="normal-case">Due {card.dueDateLabel}</span>
                                    <span className="h-1 w-1 rounded-full bg-slate-300" />
                                    <span className="normal-case">Updated {card.lastUpdated}</span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center justify-end">
                                <div
                                  className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-blue-500 text-white transition-all duration-300 ${isExpanded ? 'translate-x-1 rotate-90' : ''
                                    }`}
                                >
                                  <ChevronRight className="h-5 w-5" />
                                </div>
                              </div>
                            </button>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              {editingAssignmentId === assignmentId ? (
                                <button
                                  type="button"
                                  onClick={cancelEditAssignment}
                                  className="rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  Close editor
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => startEditAssignment(sourceAssignment)}
                                  className="rounded-md border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                                >
                                  Edit
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteAssignment(sourceAssignment)}
                                disabled={deletingAssignmentId === assignmentId}
                                className="rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-60"
                              >
                                {deletingAssignmentId === assignmentId ? 'Deleting...' : 'Delete'}
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-blue-50 bg-gradient-to-b from-white via-blue-50/50 to-white px-4 pb-5 pt-4 transition-all duration-300 sm:px-6">
                              <div className="mb-5 grid gap-3 text-xs text-slate-500 sm:grid-cols-2 lg:grid-cols-4">
                                <div className="rounded-2xl border border-blue-100 bg-white p-4">
                                  <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-slate-400">
                                    Department
                                  </p>
                                  <p className="mt-1 text-base font-semibold text-slate-900">{card.department || '--'}</p>
                                </div>
                                <div className="rounded-2xl border border-blue-100 bg-white p-4">
                                  <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-slate-400">
                                    Owner
                                  </p>
                                  <p className="mt-1 text-base font-semibold text-slate-900">
                                    {card.employeeName || 'Unassigned'}
                                  </p>
                                </div>
                                <div className="rounded-2xl border border-blue-100 bg-white p-4">
                                  <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-slate-400">
                                    Weightage
                                  </p>
                                  <p className="mt-1 text-base font-semibold text-slate-900">
                                    {card.weightage || card.weightage === 0 ? `${card.weightage}%` : '--'}
                                  </p>
                                </div>
                                <div className="rounded-2xl border border-blue-100 bg-white p-4">
                                  <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-slate-400">
                                    Due date
                                  </p>
                                  <p className="mt-1 text-base font-semibold text-slate-900">{card.dueDateLabel}</p>
                                </div>
                              </div>
                              <div className="mb-4 flex flex-wrap gap-2 text-[0.65rem] font-semibold uppercase tracking-wide text-slate-500">
                                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-slate-600">
                                  Updated {card.lastUpdated}
                                </span>
                              </div>

                              <p className="mb-3 flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-50 to-amber-100 text-amber-600 shadow-inner">
                                  <Milestone className="h-4 w-4" />
                                </span>
                                KPI Milestones
                              </p>
                              {fullKpiList.length === 0 ? (
                                <p className="rounded-2xl border border-dashed border-blue-200 bg-white/70 px-4 py-3 text-sm text-slate-600">
                                  No KPIs linked to this assignment yet. The employee has not added any KPIs for this KRA.
                                </p>
                              ) : (
                                <ul className="space-y-3 pl-5 text-sm text-slate-600">
                                  {fullKpiList.map((kpi) => {
                                    const kpiId = kpi?._id || kpi?.kpiId?._id || kpi?.kpiId;
                                    const assignmentMeta = kpi.assignmentMeta;
                                    const kpiText =
                                      kpi?.title ||
                                      kpi?.name ||
                                      kpi?.kpiId?.title ||
                                      kpi?.kpiId?.name ||
                                      '';
                                    const weightValue =
                                      assignmentMeta?.weightage ??
                                      kpi.weightage ??
                                      kpi?.weight ??
                                      0;
                                    const taskTotal = kpi.taskCount || 0;
                                    const isInlineEditing =
                                      inlineKpiEditor &&
                                      inlineKpiEditor.assignmentId === sourceAssignment._id &&
                                      String(inlineKpiEditor.kpiId) === String(kpi._id || kpiId);
                                    return (
                                      <li
                                        key={kpiId || kpiText}
                                        className="rounded-2xl border border-blue-50 bg-white p-4 text-slate-700"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                          <div>
                                            <p className="font-medium text-slate-900">{kpiText}</p>
                                            <p className="text-xs text-slate-500">
                                              Weightage: {weightValue}% • Target:{' '}
                                              {assignmentMeta?.targetValue
                                                ? `${assignmentMeta.targetValue} ${assignmentMeta.targetUnit || ''
                                                }`
                                                : 'Not set'}
                                            </p>
                                          </div>
                                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                                            <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-600">
                                              Tasks: {taskTotal}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleViewTasksForKpi({
                                                  _id: kpiId,
                                                  title: kpiText,
                                                })
                                              }
                                              className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-blue-600 hover:bg-blue-100"
                                            >
                                              View tasks
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => openInlineKpiEditor(sourceAssignment, kpi)}
                                              className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-600 hover:bg-amber-100"
                                            >
                                              Edit weightage & Target
                                            </button>
                                          </div>
                                        </div>
                                        {isInlineEditing && (
                                          <div className="mt-4 rounded-2xl border border-amber-100 bg-amber-50/50 p-4 text-sm text-slate-700">
                                            <div className="grid gap-3 md:grid-cols-3">
                                              <div>
                                                <label className="text-xs font-semibold uppercase text-gray-500">
                                                  Weightage (%)
                                                </label>
                                                <input
                                                  type="number"
                                                  min="0"
                                                  max="100"
                                                  value={inlineKpiEditor.weightage}
                                                  onChange={(e) =>
                                                    handleInlineKpiEditorChange('weightage', e.target.value)
                                                  }
                                                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                                                />
                                              </div>
                                              <div>
                                                <label className="text-xs font-semibold uppercase text-gray-500">
                                                  Target value *
                                                </label>
                                                <input
                                                  type="text"
                                                  value={inlineKpiEditor.targetValue}
                                                  onChange={(e) =>
                                                    handleInlineKpiEditorChange('targetValue', e.target.value)
                                                  }
                                                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                                                />
                                              </div>
                                              <div>
                                                <label className="text-xs font-semibold uppercase text-gray-500">
                                                  Unit / Notes
                                                </label>
                                                <input
                                                  type="text"
                                                  value={inlineKpiEditor.targetUnit}
                                                  onChange={(e) =>
                                                    handleInlineKpiEditorChange('targetUnit', e.target.value)
                                                  }
                                                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                                                />
                                              </div>
                                            </div>
                                            <div className="mt-4 flex flex-wrap gap-3">
                                              <button
                                                type="button"
                                                onClick={handleInlineKpiEditorCancel}
                                                className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                                              >
                                                Cancel
                                              </button>
                                              <button
                                                type="button"
                                                onClick={handleInlineKpiEditorSave}
                                                disabled={inlineKpiSaving}
                                                className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                                              >
                                                {inlineKpiSaving ? 'Saving...' : 'Save'}
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}

                              {editingAssignmentId === assignmentId ? (
                                <div className="mt-4 rounded-2xl border border-blue-100 bg-white p-4">
                                  <div className="grid gap-4 md:grid-cols-2">
                                    <div>
                                      <label className="text-xs font-semibold uppercase text-gray-500">
                                        Due Date
                                      </label>
                                      <input
                                        type="date"
                                        value={editForm.dueDate}
                                        onChange={(e) => setEditForm((prev) => ({ ...prev, dueDate: e.target.value }))}
                                        className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-xs font-semibold uppercase text-gray-500">
                                        KRA Weightage (%)
                                      </label>
                                      <input
                                        type="number"
                                        min="0"
                                        max="100"
                                        value={editForm.kraWeightage}
                                        onChange={(e) => setEditForm((prev) => ({ ...prev, kraWeightage: e.target.value }))}
                                        className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                      />
                                      <p
                                        className={`mt-1 text-xs ${editExceedsEmployeeCap ? 'text-red-600' : 'text-gray-500'
                                          }`}
                                      >
                                        {editEmployeeId
                                          ? editExceedsEmployeeCap
                                            ? `${editEmployeeName} already has ${displayEditCurrentWeight}% assigned. Saving these changes would raise their total to ${displayEditProjectedWeight}%.`
                                            : `${editEmployeeName} currently has ${displayEditCurrentWeight}% assigned. After saving: ${displayEditProjectedWeight}%.`
                                          : 'Employee totals unavailable for this assignment.'}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="mt-4 grid gap-3 md:grid-cols-[2fr_auto_auto]">
                                    <div>
                                      <label className="text-xs font-semibold uppercase text-gray-500">
                                        Add KPI
                                      </label>
                                      <select
                                        value={editForm.selectedKpiId}
                                        onChange={(e) =>
                                          setEditForm((prev) => ({
                                            ...prev,
                                            selectedKpiId: e.target.value,
                                          }))
                                        }
                                        disabled={editKpiLoading || editKpiOptions.length === 0}
                                        className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                                      >
                                        <option value="">
                                          {editKpiLoading ? 'Loading KPIs...' : 'Select KPI'}
                                        </option>
                                        {editKpiOptions
                                          .filter(
                                            (kpi) =>
                                              !editSelectedKpis.some(
                                                (item) => String(item.kpiId) === String(kpi._id)
                                              )
                                          )
                                          .map((kpi) => (
                                            <option key={kpi._id} value={kpi._id}>
                                              {kpi.title || kpi.name}
                                            </option>
                                          ))}
                                      </select>
                                    </div>
                                    <div>
                                      <label className="text-xs font-semibold uppercase text-gray-500">
                                        Weight (%)
                                      </label>
                                      <input
                                        type="number"
                                        min="0"
                                        max="100"
                                        value={editForm.weightage}
                                        onChange={(e) =>
                                          setEditForm((prev) => ({ ...prev, weightage: e.target.value }))
                                        }
                                        className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                      />
                                    </div>
                                    <div className="flex items-end">
                                      <button
                                        type="button"
                                        onClick={handleEditAddKpi}
                                        className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                        disabled={editKpiLoading}
                                      >
                                        Add KPI
                                      </button>
                                    </div>
                                  </div>

                                  <div className="mt-4 space-y-2">
                                    {editSelectedKpis.length === 0 ? (
                                      <p className="text-xs text-gray-500">Added KPIs will appear here for editing.</p>
                                    ) : (
                                      editSelectedKpis.map((item) => (
                                        <div
                                          key={item.kpiId}
                                          className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-3"
                                        >
                                          <div>
                                            <p className="text-sm font-semibold text-gray-900">{item.name}</p>
                                            <p className="text-xs text-gray-500">
                                              {item.description || 'No description provided'}
                                            </p>
                                          </div>
                                          <div className="grid gap-2 md:grid-cols-4">
                                            <div>
                                              <label className="text-[11px] font-semibold uppercase text-gray-500">
                                                Weight (%)
                                              </label>
                                              <input
                                                type="number"
                                                min="0"
                                                max="100"
                                                value={item.weightage}
                                                onChange={(e) =>
                                                  handleEditKpiWeightChange(item.kpiId, e.target.value)
                                                }
                                                className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                              />
                                            </div>
                                            <div>
                                              <label className="text-[11px] font-semibold uppercase text-gray-500">
                                                Target value *
                                              </label>
                                              <input
                                                type="text"
                                                value={item.targetValue || ''}
                                                onChange={(e) =>
                                                  handleEditKpiTargetChange(item.kpiId, 'targetValue', e.target.value)
                                                }
                                                className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                placeholder="e.g., 15 demos"
                                              />
                                            </div>
                                            <div>
                                              <label className="text-[11px] font-semibold uppercase text-gray-500">
                                                Unit / Notes
                                              </label>
                                              <input
                                                type="text"
                                                value={item.targetUnit || ''}
                                                onChange={(e) =>
                                                  handleEditKpiTargetChange(item.kpiId, 'targetUnit', e.target.value)
                                                }
                                                className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                placeholder="Units, timeline, etc."
                                              />
                                            </div>
                                            <div className="flex items-end justify-end">
                                              <button
                                                type="button"
                                                onClick={() => handleEditRemoveKpi(item.kpiId)}
                                                className="rounded-lg border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                                              >
                                                Remove
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      ))
                                    )}
                                  </div>
                                  <p className="mt-2 text-xs text-gray-500">Total KPI weight: {editTotalWeight}% / 100%</p>
                                  {editError && <p className="mt-2 text-sm text-red-600">{editError}</p>}
                                  <div className="mt-4 flex flex-wrap justify-end gap-3">
                                    <button
                                      type="button"
                                      onClick={cancelEditAssignment}
                                      className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleSaveEditAssignment}
                                      disabled={!canSaveEdit || savingEdit}
                                      className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                                    >
                                      {savingEdit ? 'Saving...' : 'Save Changes'}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="mt-4">
                                  <button
                                    type="button"
                                    onClick={() => startEditAssignment(sourceAssignment)}
                                    className="rounded-lg border border-purple-200 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-purple-700 hover:bg-purple-50"
                                  >
                                    Edit KRA
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          <section className="rounded-3xl border border-gray-100 bg-white/95 p-4 sm:p-6">
            <div className="mb-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setIsKraFormOpen((prev) => !prev)}
                className="rounded-full border border-purple-200 bg-purple-50 px-4 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-100"
              >
                {isKraFormOpen ? 'Close KRA Form' : 'Add KRA'}
              </button>
              <button
                type="button"
                onClick={() => setIsKpiFormOpen((prev) => !prev)}
                className="rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
              >
                {isKpiFormOpen ? 'Close KPI Form' : 'Add KPI'}
              </button>
              <button
                type="button"
                onClick={() => setIsEditKraFormOpen((prev) => !prev)}
                className="rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-700 hover:bg-amber-100"
              >
                {isEditKraFormOpen ? 'Close KRA Edit' : 'Edit KRA'}
              </button>
              <button
                type="button"
                onClick={() => setIsEditKpiFormOpen((prev) => !prev)}
                className="rounded-full border border-green-200 bg-green-50 px-4 py-2 text-sm font-semibold text-green-700 hover:bg-green-100"
              >
                {isEditKpiFormOpen ? 'Close KPI Edit' : 'Edit KPI'}
              </button>
            </div>

            <div className="grid gap-4 mb-6 lg:grid-cols-2">
              {isKraFormOpen && (
                <form onSubmit={handleCreateKra} className="rounded-2xl border border-gray-100 bg-white/90 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-800">Create KRA</h3>
                    <button
                      type="submit"
                      disabled={!newKraForm.name.trim() || !selectedDepartmentId || newKraLoading}
                      className="inline-flex items-center rounded-lg bg-purple-600 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white hover:bg-purple-700 disabled:opacity-50"
                    >
                      {newKraLoading ? 'Saving...' : 'Add KRA'}
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Name</label>
                      <input
                        type="text"
                        value={newKraForm.name}
                        onChange={(e) => setNewKraForm((prev) => ({ ...prev, name: e.target.value }))}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                        placeholder="e.g., Student Success & Support"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Description</label>
                      <textarea
                        value={newKraForm.description}
                        onChange={(e) =>
                          setNewKraForm((prev) => ({ ...prev, description: e.target.value }))
                        }
                        rows={3}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                        placeholder="Describe the focus of this KRA"
                      />
                    </div>
                  </div>
                </form>
              )}

              {isKpiFormOpen && (
                <form onSubmit={handleCreateKpi} className="rounded-2xl border border-gray-100 bg-white/90 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-800">Create KPI</h3>
                    <button
                      type="submit"
                      disabled={
                        !newKpiForm.name.trim() ||
                        !newKpiForm.kraId ||
                        !newKpiForm.weightage ||
                        newKpiLoading
                      }
                      className="inline-flex items-center rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {newKpiLoading ? 'Saving...' : 'Add KPI'}
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">KRA</label>
                      <select
                        value={newKpiForm.kraId}
                        onChange={(e) => setNewKpiForm((prev) => ({ ...prev, kraId: e.target.value }))}
                        disabled={!departmentKras.length}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {departmentKras.length === 0 && <option value="">No KRAs available</option>}
                        {departmentKras.map((kra) => (
                          <option key={kra._id} value={kra._id}>
                            {kra.title || kra.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Name</label>
                      <input
                        type="text"
                        value={newKpiForm.name}
                        onChange={(e) => setNewKpiForm((prev) => ({ ...prev, name: e.target.value }))}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="e.g., Application turnaround time"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Weightage (%)</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        step="0.1"
                        value={newKpiForm.weightage}
                        onChange={(e) =>
                          setNewKpiForm((prev) => ({ ...prev, weightage: e.target.value }))
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="e.g., 25"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Description</label>
                      <textarea
                        value={newKpiForm.description}
                        onChange={(e) =>
                          setNewKpiForm((prev) => ({ ...prev, description: e.target.value }))
                        }
                        rows={2}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Add helpful context for this KPI"
                      />
                    </div>
                  </div>
                </form>
              )}
              {isEditKraFormOpen && (
                <form onSubmit={handleEditKraSubmit} className="rounded-2xl border border-gray-100 bg-white/90 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-800">Edit KRA</h3>
                    <button
                      type="submit"
                      disabled={!editKraSelection || !editKraFields.name.trim() || savingKraEdit}
                      className="inline-flex items-center rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white hover:bg-amber-600 disabled:opacity-50"
                    >
                      {savingKraEdit ? 'Saving...' : 'Update KRA'}
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Select KRA</label>
                      <select
                        value={editKraSelection}
                        onChange={(e) => setEditKraSelection(e.target.value)}
                        disabled={!departmentKras.length}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="">Choose a KRA</option>
                        {departmentKras.map((kra) => (
                          <option key={kra._id} value={kra._id}>
                            {kra.title || kra.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Name</label>
                      <input
                        type="text"
                        value={editKraFields.name}
                        onChange={(e) => setEditKraFields((prev) => ({ ...prev, name: e.target.value }))}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                        placeholder="Update KRA name"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Description</label>
                      <textarea
                        value={editKraFields.description}
                        onChange={(e) =>
                          setEditKraFields((prev) => ({ ...prev, description: e.target.value }))
                        }
                        rows={3}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                        placeholder="Update description"
                      />
                    </div>
                  </div>
                </form>
              )}
              {isEditKpiFormOpen && (
                <form onSubmit={handleEditKpiSubmit} className="rounded-2xl border border-gray-100 bg-white/90 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-800">Edit KPI</h3>
                    <button
                      type="submit"
                      disabled={
                        !editKpiSelection.kraId ||
                        !editKpiSelection.kpiId ||
                        !editKpiFields.name.trim() ||
                        !editKpiFields.weightage ||
                        savingKpiEdit
                      }
                      className="inline-flex items-center rounded-lg bg-green-600 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white hover:bg-green-700 disabled:opacity-50"
                    >
                      {savingKpiEdit ? 'Saving...' : 'Update KPI'}
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Select KRA</label>
                      <select
                        value={editKpiSelection.kraId}
                        onChange={(e) =>
                          setEditKpiSelection((prev) => ({ ...prev, kraId: e.target.value, kpiId: '' }))
                        }
                        disabled={!departmentKras.length}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                      >
                        <option value="">Choose a KRA</option>
                        {departmentKras.map((kra) => (
                          <option key={kra._id} value={kra._id}>
                            {kra.title || kra.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Select KPI</label>
                      <select
                        value={editKpiSelection.kpiId}
                        onChange={(e) =>
                          setEditKpiSelection((prev) => ({ ...prev, kpiId: e.target.value }))
                        }
                        disabled={!editKpiSelection.kraId || editKpiListLoading || editKpiList.length === 0}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 disabled:bg-gray-100"
                      >
                        <option value="">
                          {editKpiSelection.kraId
                            ? editKpiListLoading
                              ? 'Loading KPIs...'
                              : editKpiList.length === 0
                                ? 'No KPIs found'
                                : 'Choose a KPI'
                            : 'Select a KRA first'}
                        </option>
                        {editKpiList.map((kpi) => (
                          <option key={kpi._id} value={kpi._id}>
                            {kpi.title || kpi.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Name</label>
                      <input
                        type="text"
                        value={editKpiFields.name}
                        onChange={(e) => setEditKpiFields((prev) => ({ ...prev, name: e.target.value }))}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                        placeholder="Update KPI name"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Weightage (%)</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        step="0.1"
                        value={editKpiFields.weightage}
                        onChange={(e) =>
                          setEditKpiFields((prev) => ({ ...prev, weightage: e.target.value }))
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                        placeholder="e.g., 15"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 mb-1 block">Description</label>
                      <textarea
                        value={editKpiFields.description}
                        onChange={(e) =>
                          setEditKpiFields((prev) => ({ ...prev, description: e.target.value }))
                        }
                        rows={3}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                        placeholder="Update description"
                      />
                    </div>
                  </div>
                </form>
              )}
            </div>

            <div className="mb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Draft Goals</h2>
                  <p className="text-sm text-gray-500">
                    Walk through each step to assign a KRA and KPI targets to an employee.
                  </p>
                </div>
                <div className="flex rounded-full border border-gray-200 bg-gray-50 p-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {[
                    { key: 'details', label: 'Assignment Details' },
                    { key: 'targets', label: 'Assign Targets' },
                  ].map((step) => (
                    <button
                      key={step.key}
                      type="button"
                      onClick={() => (step.key === 'details' ? setAssignStep('details') : null)}
                      disabled={step.key === 'targets' && assignStep !== 'targets'}
                      className={`px-3 py-1.5 rounded-full transition ${assignStep === step.key ? 'bg-white text-purple-700' : 'text-gray-500'
                        }`}
                    >
                      {step.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {assignStep === 'details' ? (
              <div className="overflow-x-auto">
                <table className="kra-assignment-table min-w-full table-fixed divide-y divide-gray-100 bg-white text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="w-48 px-4 py-3 text-left font-medium tracking-wide">Employee</th>
                      <th className="w-1/2 px-4 py-3 text-left font-medium tracking-wide">
                        Goals and Milestones
                      </th>
                      <th className="w-40 px-4 py-3 text-left font-medium tracking-wide">Weightage</th>
                      <th className="w-44 px-4 py-3 text-left font-medium tracking-wide">Due On</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    <tr className="align-top">
                      <td className="w-48 px-4 py-4 align-top">
                        <select
                          value={assignForm.employeeId}
                          onChange={(e) =>
                            setAssignForm((prev) => ({ ...prev, employeeId: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="">Select</option>
                          {employees.map((employee) => (
                            <option key={employee._id} value={employee._id}>
                              {getEmployeeName(employee)}
                            </option>
                          ))}
                        </select>
                        <p className="mt-3 text-xs text-gray-500">Choose who will own this goal.</p>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <div className="text-sm font-semibold text-gray-800">
                          <select
                            value={assignForm.kraId}
                            onChange={(e) => handleKraChange(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="">Enter goal (Select KRA)</option>
                            {departmentKras.map((kra) => (
                              <option key={kra._id} value={kra._id}>
                                {kra.title || kra.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        {assignForm.kraId && (
                          <p className="mt-2 text-xs text-gray-500">
                            {kraKpiLoading
                              ? 'Loading KPIs...'
                              : `${selectedKraKpis.length} KPIs linked to this KRA`}
                          </p>
                        )}
                      </td>
                      <td className="w-40 px-4 py-4 align-top text-gray-900">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={assignForm.kraWeightage}
                          onChange={(e) =>
                            setAssignForm((prev) => ({ ...prev, kraWeightage: e.target.value }))
                          }
                          placeholder="Enter weightage"
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <p
                          className={`mt-2 text-xs ${exceedsEmployeeCap ? 'text-red-600' : 'text-gray-500'
                            }`}
                        >
                          {assignForm.employeeId
                            ? exceedsEmployeeCap
                              ? `${selectedEmployeeName} already has ${displayAssignCurrentWeight}% assigned. This would push their total to ${displayAssignProjectedWeight}%. Reduce the weightage before assigning.`
                              : `${selectedEmployeeName} currently has ${displayAssignCurrentWeight}% assigned. After this assignment: ${displayAssignProjectedWeight}%.`
                            : 'Select an employee to view current workload totals.'}
                        </p>
                      </td>
                      <td className="w-44 px-4 py-4 align-top">
                        <input
                          type="date"
                          value={assignForm.dueDate}
                          onChange={(e) =>
                            setAssignForm((prev) => ({ ...prev, dueDate: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <p className="mt-2 text-xs text-gray-500">Set goal deadline</p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-2xl border border-purple-100 bg-purple-50/50 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-purple-500">
                      Assign Targets
                    </p>
                    <h3 className="text-lg font-semibold text-gray-900">
                      {getKraName(assignForm.kraId)}
                    </h3>
                    <p className="text-sm text-gray-500">
                      Provide a measurable target for each KPI before finalizing the assignment.
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-semibold text-gray-900">{selectedEmployeeName}</p>
                    <p className="text-xs text-gray-500">Due {assignForm.dueDate || 'Not set'}</p>
                  </div>
                </div>
                <div className="mt-4 space-y-3">
                  {selectedKraKpis.length === 0 && (
                    <div className="rounded-lg border border-dashed border-purple-200 bg-white p-4 text-sm text-gray-600">
                      Add KPIs to this KRA in order to assign targets.
                    </div>
                  )}
                  {selectedKraKpis.map((kpi) => {
                    const targetEntry = assignTargets[kpi._id] || {};
                    return (
                      <div
                        key={kpi._id}
                        className="rounded-2xl border border-gray-100 bg-white p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-gray-900">
                              {kpi.title || kpi.name}
                            </p>
                            <p className="text-xs text-gray-500">
                              Weightage: {kpi.weightage || kpi.weight || 0}% ? Tasks: {kpi.taskCount || 0}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => handleViewTasksForKpi(kpi)}
                                className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-semibold text-blue-600 hover:bg-blue-100"
                              >
                                View tasks
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenKpiWeightEditor(assignForm.kraId, kpi._id, kpi)}
                                className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-semibold text-amber-600 hover:bg-amber-100"
                              >
                                Edit weightage & Target
                              </button>
                            </div>
                          </div>
                          <div className="grid w-full gap-3 text-sm sm:max-w-md sm:grid-cols-2">
                            <div>
                              <label className="text-xs font-semibold uppercase text-gray-500">
                                Target value *
                              </label>
                              <input
                                type="text"
                                value={targetEntry.value || ''}
                                onChange={(e) =>
                                  handleAssignTargetChange(kpi._id, 'value', e.target.value)
                                }
                                placeholder="e.g., 50 leads"
                                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-semibold uppercase text-gray-500">
                                Unit / Notes
                              </label>
                              <input
                                type="text"
                                value={targetEntry.unit || ''}
                                onChange={(e) =>
                                  handleAssignTargetChange(kpi._id, 'unit', e.target.value)
                                }
                                placeholder="Units, timeframe, etc."
                                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {formError && <p className="mt-4 text-sm text-red-600">{formError}</p>}

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              {assignStep === 'targets' && (
                <button
                  type="button"
                  onClick={() => setAssignStep('details')}
                  className="inline-flex items-center justify-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={resetAssignForm}
                className="inline-flex items-center justify-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleSubmitAssignment}
                disabled={
                  assigning ||
                  (assignStep === 'details' ? !canSubmit : !assignTargetsValid || !canSubmit)
                }
                className="inline-flex items-center justify-center rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
              >
                {assignStep === 'details'
                  ? 'Next: Assign Targets'
                  : assigning
                    ? 'Assigning...'
                    : 'Assign KRA'}
              </button>
            </div>

          </section>
        )}
      </HodSection>
    </HodPageShell>
  );
};

export default KRAsPage;
