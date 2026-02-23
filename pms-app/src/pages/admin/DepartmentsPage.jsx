import React, { useEffect, useState } from 'react';
import { Building2, Loader, Plus, Target, Trash2, Users } from 'lucide-react';
import api from '../../services/api';
import AddDepartmentModal from '../../components/modals/Adddepartmentmodal';
import EditDepartmentModal from '../../components/modals/EditDepartmentModal';
import AdminPageShell, { AdminSection } from '../../components/shared/AdminPageShell';

const StatCard = ({ icon: Icon, iconClasses, label, value }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-5">
    <div className={`rounded-xl ${iconClasses} p-2`}>
      <Icon size={20} />
    </div>
    <div>
      <p className="text-sm text-gray-600">{label}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </div>
  </div>
);

const EmptyState = ({ canAddDepartment, onCreate }) => (
  <div className="text-center">
    <Building2 size={48} className="mx-auto mb-4 text-gray-300" />
    <h3 className="text-lg font-semibold text-gray-900">No departments found</h3>
    <p className="mt-2 text-sm text-gray-600">
      {canAddDepartment
        ? 'Create your first department to get started.'
        : 'No departments are assigned to you yet.'}
    </p>
    {canAddDepartment ? (
      <button
        type="button"
        onClick={onCreate}
        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
      >
        <Plus size={18} />
        Create department
      </button>
    ) : null}
  </div>
);

export const DepartmentsPage = ({ onNavigate, navigationParams, user }) => {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [deletingDepartmentId, setDeletingDepartmentId] = useState(null);

  const userRole = user?.role || user?.roleId?.name || 'Employee';
  const canAddDepartment = userRole === 'Admin';

  useEffect(() => {
    fetchDepartments();
  }, []);

  const fetchDepartments = async () => {
    try {
      setLoading(true);
      const response = await api.get('/departments');
      if (response.data.success) {
        setDepartments(response.data.departments || []);
      }
      setError(null);
    } catch (err) {
      console.error('Error fetching departments:', err);
      setError(err.response?.data?.message || 'Failed to load departments');
    } finally {
      setLoading(false);
    }
  };

  const handleAddDepartmentSuccess = () => {
    fetchDepartments();
  };

  const handleEditDepartmentSuccess = () => {
    setSelectedDepartment(null);
    fetchDepartments();
  };

  const openEditModal = (department) => {
    setSelectedDepartment(department);
    setIsEditModalOpen(true);
  };

  const handleDeleteDepartment = async (departmentId) => {
    if (!departmentId) return;
    if (!window.confirm('Are you sure you want to delete this department? This action cannot be undone.')) {
      return;
    }
    try {
      setDeletingDepartmentId(departmentId);
      await api.delete(`/departments/${departmentId}`);
      fetchDepartments();
    } catch (err) {
      console.error('Error deleting department:', err);
      alert(err.response?.data?.message || 'Failed to delete department');
    } finally {
      setDeletingDepartmentId(null);
    }
  };

  const handleDepartmentClick = (departmentId, departmentName) => {
    if (typeof onNavigate === 'function') {
      onNavigate('employees', { departmentId, departmentName });
    }
  };

  const getColorClasses = (index) => {
    const colors = ['blue', 'green', 'purple', 'amber', 'rose', 'cyan'];
    const color = colors[index % colors.length];
    const colorMap = {
      blue: {
        bg: 'bg-blue-50',
        border: 'border-blue-200',
        text: 'text-blue-700',
      },
      green: {
        bg: 'bg-green-50',
        border: 'border-green-200',
        text: 'text-green-700',
      },
      purple: {
        bg: 'bg-purple-50',
        border: 'border-purple-200',
        text: 'text-purple-700',
      },
      amber: {
        bg: 'bg-amber-50',
        border: 'border-amber-200',
        text: 'text-amber-700',
      },
      rose: {
        bg: 'bg-rose-50',
        border: 'border-rose-200',
        text: 'text-rose-700',
      },
      cyan: {
        bg: 'bg-cyan-50',
        border: 'border-cyan-200',
        text: 'text-cyan-700',
      },
    };
    return colorMap[color];
  };

  const headerActions =
    canAddDepartment && !loading && !error ? (
      <button
        type="button"
        onClick={() => setIsAddModalOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
      >
        <Plus size={18} />
        Add department
      </button>
    ) : null;

  const departmentCards = departments.length ? (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {departments.map((department, index) => {
        const colors = getColorClasses(index);
        return (
          <div
            key={department._id}
            role="button"
            tabIndex={0}
            onClick={() => handleDepartmentClick(department._id, department.name)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                handleDepartmentClick(department._id, department.name);
              }
            }}
            className={`rounded-2xl border ${colors.border} bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900">{department.name}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                  <span className="flex items-center gap-1">
                    <Users size={14} />
                    {department.employeeCount || 0} employees
                  </span>
                  {department.code ? (
                    <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px]">{department.code}</span>
                  ) : null}
                </div>
              </div>
              {canAddDepartment ? (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      openEditModal(department);
                    }}
                    className="text-blue-600 hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleDeleteDepartment(department._id);
                    }}
                    className="text-red-600 hover:text-red-800"
                    disabled={deletingDepartmentId === department._id}
                    title="Delete department"
                  >
                    {deletingDepartmentId === department._id ? 'Deleting...' : <Trash2 size={16} />}
                  </button>
                </div>
              ) : null}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-gray-200 pt-4">
              <div className="text-xs text-gray-600">
                {department.hod ? (
                  <span>
                    Managed by <span className="font-medium text-gray-900">{department.hod}</span>
                  </span>
                ) : (
                  <span className="text-gray-400">No manager assigned</span>
                )}
              </div>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  handleDepartmentClick(department._id, department.name);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${colors.bg} ${colors.text}`}
              >
                View team
              </button>
            </div>
          </div>
        );
      })}
    </div>
  ) : (
    <EmptyState canAddDepartment={canAddDepartment} onCreate={() => setIsAddModalOpen(true)} />
  );

  const stats = (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <StatCard
        icon={Users}
        iconClasses="bg-blue-50 text-blue-600"
        label="Total team members"
        value={departments.reduce((sum, dept) => sum + (dept.employeeCount || 0), 0)}
      />
      <StatCard
        icon={Target}
        iconClasses="bg-green-50 text-green-600"
        label="Active departments"
        value={departments.filter((dept) => dept.status === 'Active').length}
      />
      <StatCard
        icon={Building2}
        iconClasses="bg-purple-50 text-purple-600"
        label="Total departments"
        value={departments.length}
      />
    </div>
  );

  const shellProps = {
    title: 'Departments',
    description: 'Manage departments, view their HODs, and jump straight into each team.',
    icon: Building2,
    actions: headerActions,
  };

  return (
    <>
      <AdminPageShell {...shellProps}>
        {error ? (
          <AdminSection>
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          </AdminSection>
        ) : null}

        {loading ? (
          <AdminSection>
            <div className="flex h-48 items-center justify-center gap-3 text-gray-600">
              <Loader className="h-6 w-6 animate-spin text-blue-600" />
              Loading departments...
            </div>
          </AdminSection>
        ) : (
          <>
            <AdminSection>{stats}</AdminSection>
            <AdminSection className="space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Directory</p>
                <h2 className="text-lg font-semibold text-gray-900">Browse every department</h2>
                <p className="text-sm text-gray-600">
                  Select a department to open its team in the Employees tab.
                </p>
              </div>
              {departmentCards}
            </AdminSection>
          </>
        )}
      </AdminPageShell>

      {canAddDepartment ? (
        <AddDepartmentModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onSuccess={handleAddDepartmentSuccess}
          userRole={userRole}
          user={user}
        />
      ) : null}

      {canAddDepartment && selectedDepartment ? (
        <EditDepartmentModal
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false);
            setSelectedDepartment(null);
          }}
          onSuccess={handleEditDepartmentSuccess}
          department={selectedDepartment}
        />
      ) : null}
    </>
  );
};
