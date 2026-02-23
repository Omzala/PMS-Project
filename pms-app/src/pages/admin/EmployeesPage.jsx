import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Users,
  Mail,
  Phone,
  Calendar,
  ArrowLeft,
  Loader,
  Search,
  Plus,
  Trash2,
  ChevronDown,
} from 'lucide-react';
import api from '../../services/api';
import AddEmployeeModal from '../../components/modals/Addemployeemodal';
import EditEmployeeModal from '../../components/modals/EditEmployeeModal';
import AdminPageShell, { AdminSection } from '../../components/shared/AdminPageShell';

export const EmployeesPage = ({ onNavigate, navigationParams, user }) => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [isDepartmentPanelOpen, setIsDepartmentPanelOpen] = useState(false);
  const [departmentSearch, setDepartmentSearch] = useState('');
  const departmentPanelRef = useRef(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [deletingEmployeeId, setDeletingEmployeeId] = useState(null);

  const { departmentId, departmentName } = navigationParams || {};

  // Get user role
  const userRole = user?.role || user?.roleId?.name || 'Employee';
  const userDepartmentId = user?.departmentId?._id || user?.departmentId;
  const userDepartmentName =
    user?.department?.name ||
    user?.departmentId?.name ||
    user?.departmentName ||
    '';

  // Only Admin can add employees
  const canAddEmployee = userRole === 'Admin';

  const fetchEmployees = useCallback(async () => {
    try {
      setLoading(true);

      const employeeRequest = departmentId
        ? api.get(`/users/department/${departmentId}`)
        : api.get('/users');

      const [response, departmentsResponse] = await Promise.all([
        employeeRequest,
        api.get('/departments'),
      ]);

      const departmentList = departmentsResponse.data?.success
        ? departmentsResponse.data.departments || []
        : [];

      console.log('Employees API response:', response.data);

      if (response.data.success) {
        const normalizeDepartments = (employee) => {
          const baseDepartments = employee.departments?.length
            ? employee.departments
            : employee.department
              ? [employee.department]
              : [];

          const managedDepartments = departmentList
            .filter((dept) => String(dept.hodId) === String(employee._id))
            .map((dept) => dept.name)
            .filter(Boolean);

          const combined = [...baseDepartments];
          managedDepartments.forEach((deptName) => {
            if (!combined.includes(deptName)) {
              combined.push(deptName);
            }
          });

          if (departmentId && (departmentName || baseDepartments.length === 0)) {
            const specificName = departmentName || managedDepartments.find((name) => name);
            if (specificName && !combined.includes(specificName)) {
              combined.push(specificName);
            }
          }

          return combined;
        };

        const withDepartments = (response.data.users || []).map((employee) => ({
          ...employee,
          normalizedDepartments: normalizeDepartments(employee),
        }));

        const sorted = [...withDepartments].sort((a, b) => {
          const rank = (employee) => {
            const role = (employee.role || '').toLowerCase();
            if (role.includes('super admin') || role === 'admin') return 0;
            if (role === 'hod' || role.includes('head of department')) return 1;
            if (role.includes('associate hod')) return 2;
            return 3;
          };
          const rankDiff = rank(a) - rank(b);
          if (rankDiff !== 0) return rankDiff;
          return (a.fullName || '').localeCompare(b.fullName || '');
        });
        setEmployees(sorted);
        setError(null);
      }
    } catch (err) {
      console.error('Error fetching employees:', err);
      setError(err.response?.data?.message || 'Failed to load team members');
    } finally {
      setLoading(false);
    }
  }, [departmentId, departmentName]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    if (!isDepartmentPanelOpen) return undefined;
    const handleClickOutside = (event) => {
      if (
        departmentPanelRef.current &&
        !departmentPanelRef.current.contains(event.target)
      ) {
        setIsDepartmentPanelOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDepartmentPanelOpen]);

  useEffect(() => {
    if (!isDepartmentPanelOpen) {
      setDepartmentSearch('');
    }
  }, [isDepartmentPanelOpen]);

  const handleAddEmployeeSuccess = (newEmployee) => {
    console.log('New employee added:', newEmployee);
    fetchEmployees(); // Refresh the list
  };

  const handleEditEmployeeSuccess = (updatedEmployee) => {
    console.log('Employee updated:', updatedEmployee);
    setSelectedEmployee(null);
    fetchEmployees();
  };

  const openEditModal = (employee) => {
    setSelectedEmployee(employee);
    setIsEditModalOpen(true);
  };

  const handleDeleteEmployee = async (employeeId) => {
    if (!employeeId) return;
    if (!window.confirm('Are you sure you want to delete this team member? This action cannot be undone.')) {
      return;
    }

    try {
      setDeletingEmployeeId(employeeId);
      await api.delete(`/users/${employeeId}`);
      fetchEmployees();
    } catch (err) {
      console.error('Error deleting employee:', err);
      alert(err.response?.data?.message || 'Failed to delete team member');
    } finally {
      setDeletingEmployeeId(null);
    }
  };

  const departmentOptions = useMemo(() => {
    const names = new Set();
    employees.forEach((employee) => {
      (employee.normalizedDepartments || []).forEach((deptName) => {
        if (deptName) {
          names.add(deptName);
        }
      });
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [employees]);
  const departmentMeta = useMemo(() => {
    const counts = {};
    employees.forEach((employee) => {
      (employee.normalizedDepartments || []).forEach((dept) => {
        if (!dept) return;
        counts[dept] = (counts[dept] || 0) + 1;
      });
    });
    return departmentOptions.map((dept) => ({
      name: dept,
      count: counts[dept] || 0,
    }));
  }, [departmentOptions, employees]);
  const filteredDepartmentOptions = useMemo(() => {
    const search = departmentSearch.trim().toLowerCase();
    if (!search) return departmentMeta;
    return departmentMeta.filter(({ name }) =>
      name.toLowerCase().includes(search)
    );
  }, [departmentMeta, departmentSearch]);

  const filteredEmployees = employees.filter(employee => {
    const matchesSearch =
      employee.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      employee.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      employee.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      employee.designation?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'All' || employee.status === statusFilter;
    const matchesDepartment =
      !!departmentId ||
      departmentFilter === 'All' ||
      (employee.normalizedDepartments || []).some(
        (dept) => dept?.toLowerCase() === departmentFilter.toLowerCase()
      );

    return matchesSearch && matchesStatus && matchesDepartment;
  });

  const headerActions = (
    <div className="flex flex-wrap items-center gap-3">
      {departmentId && (
        <button
          onClick={() => onNavigate?.('departments')}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:border-blue-200 hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to departments
        </button>
      )}
      {canAddEmployee && (
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} />
          Add team member
        </button>
      )}
    </div>
  );

  const shellProps = {
    title: departmentName ? `${departmentName} team members` : 'All team members',
    subtitle: 'ADMIN PORTAL',
    description: `${filteredEmployees.length} ${filteredEmployees.length === 1 ? 'person' : 'people'
      } found`,
    icon: Users,
    actions: headerActions,
  };

  const getStatusBadge = (status) => {
    const styles = {
      Active: 'bg-green-100 text-green-700 border-green-200',
      Inactive: 'bg-red-100 text-red-700 border-red-200',
      'On Leave': 'bg-amber-100 text-amber-700 border-amber-200'
    };
    return styles[status] || 'bg-gray-100 text-gray-700 border-gray-200';
  };

  const getRoleColor = (role) => {
    const colors = {
      'HOD': 'bg-purple-100 text-purple-700',
      'Associate HOD': 'bg-blue-100 text-blue-700',
      'Team Leader': 'bg-green-100 text-green-700',
      'Manager': 'bg-blue-100 text-blue-700',
      'Assistant': 'bg-cyan-100 text-cyan-700',
      'Specialist': 'bg-teal-100 text-teal-700',
      'Executive': 'bg-gray-100 text-gray-700',
    };

    for (const key in colors) {
      if (role?.includes(key)) {
        return colors[key];
      }
    }
    return 'bg-gray-100 text-gray-700';
  };

  if (loading) {
    return (
      <AdminPageShell {...shellProps}>
        <AdminSection>
          <div className="flex h-48 items-center justify-center gap-3 text-gray-600">
            <Loader className="h-6 w-6 animate-spin text-blue-600" />
            Loading team members...
          </div>
        </AdminSection>
      </AdminPageShell>
    );
  }

  if (error) {
    return (
      <>
        <AdminPageShell {...shellProps}>
          <AdminSection>
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-700">
              <p className="text-base font-semibold">Unable to load team members</p>
              <p className="mt-1 text-sm">{error}</p>
              <button
                onClick={fetchEmployees}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
              >
                Try again
              </button>
            </div>
          </AdminSection>
        </AdminPageShell>
      </>
    );
  }

  const renderDepartmentPanel = () =>
    isDepartmentPanelOpen ? (
      <div
        ref={departmentPanelRef}
        className="rounded-2xl border border-gray-200 bg-white shadow-lg"
      >
        <div className="border-b border-gray-100 px-4 py-3 flex items-center gap-2">
          <Search className="h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={departmentSearch}
            onChange={(event) => setDepartmentSearch(event.target.value)}
            placeholder="Search departments..."
            className="flex-1 border-none bg-transparent text-sm text-gray-700 focus:outline-none"
          />
        </div>
        <div className="max-h-64 overflow-y-auto p-3 space-y-1">
          <button
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm ${departmentFilter === 'All'
              ? 'bg-blue-600 text-white'
              : 'text-gray-800 hover:bg-gray-50'
              }`}
            onClick={() => {
              setDepartmentFilter('All');
              setIsDepartmentPanelOpen(false);
            }}
          >
            <span>All departments</span>
            <span className="text-xs text-inherit">{employees.length}</span>
          </button>
          {filteredDepartmentOptions.length === 0 ? (
            <p className="px-2 py-4 text-center text-sm text-gray-500">No matches</p>
          ) : (
            filteredDepartmentOptions.map(({ name, count }) => (
              <button
                key={name}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm ${departmentFilter === name
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-800 hover:bg-gray-50'
                  }`}
                onClick={() => {
                  setDepartmentFilter(name);
                  setIsDepartmentPanelOpen(false);
                }}
              >
                <span className="truncate">{name}</span>
                <span className="text-xs text-inherit">{count}</span>
              </button>
            ))
          )}
        </div>
      </div>
    ) : null;

  const EmptyState = () => (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <Users size={48} className="text-gray-300" />
      <div>
        <h3 className="text-lg font-semibold text-gray-900">No team members found</h3>
        <p className="text-sm text-gray-600">
          {searchTerm || statusFilter !== 'All' || departmentFilter !== 'All'
            ? 'Try adjusting your search or filter criteria.'
            : departmentName
              ? `No team members found in ${departmentName}.`
              : 'Add team members to see them listed here.'}
        </p>
      </div>
      {canAddEmployee && (
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={16} />
          Add team member
        </button>
      )}
    </div>
  );

  return (
    <>
      <AdminPageShell {...shellProps}>
        <AdminSection className="space-y-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-1 flex-col gap-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search team members, codes, or roles..."
                  className="w-full rounded-2xl border border-gray-200 bg-white py-2.5 pl-10 pr-4 text-sm text-gray-800 focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {['All', 'Active', 'Inactive', 'On Leave'].map((status) => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${statusFilter === status
                      ? 'border-blue-200 bg-blue-50 text-blue-600'
                      : 'border-transparent bg-gray-100 text-gray-600 hover:border-gray-200'
                      }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Department</p>
                <button
                  type="button"
                  onClick={() => setIsDepartmentPanelOpen((prev) => !prev)}
                  className="mt-1 inline-flex w-full items-center justify-between rounded-2xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:border-blue-200 lg:w-64"
                >
                  <span>{departmentFilter === 'All' ? 'All departments' : departmentFilter}</span>
                  <ChevronDown size={16} className="text-gray-400" />
                </button>
              </div>
              {renderDepartmentPanel()}
            </div>
          </div>
        </AdminSection>

        <AdminSection>
          {filteredEmployees.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {filteredEmployees.map((employee) => (
                <div
                  key={employee._id}
                  className="rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex flex-col gap-4 p-5">
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-lg font-semibold text-white">
                        {(employee.firstName || employee.fullName || 'E').charAt(0)}
                        {(employee.lastName || '').charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-base font-semibold text-gray-900">{employee.fullName}</p>
                            <p className="text-xs text-gray-500">{employee.designation || 'Designation not set'}</p>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${getStatusBadge(employee.status)}`}>
                              {employee.status || 'Active'}
                            </span>
                            {/* Display Rating */}
                            <div className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 border border-amber-100">
                              <span className="text-amber-500">★</span>
                              <span>{employee.averageRating ? Number(employee.averageRating).toFixed(2) : 'N/A'}</span>
                            </div>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-500">
                          {employee.employeeCode && <span>#{employee.employeeCode}</span>}
                          {employee.workType && <span>{employee.workType}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="space-y-2 text-sm text-gray-600">
                      <div className="flex items-center gap-2">
                        <Mail size={16} className="text-gray-400" />
                        <span className="truncate">{employee.email}</span>
                      </div>
                      {employee.phoneNumber && (
                        <div className="flex items-center gap-2">
                          <Phone size={16} className="text-gray-400" />
                          <span>{employee.phoneNumber}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <Calendar size={16} className="text-gray-400" />
                        <span>
                          Joined{' '}
                          {employee.joiningDate
                            ? new Date(employee.joiningDate).toLocaleDateString()
                            : 'date not set'}
                        </span>
                      </div>
                      {(employee.normalizedDepartments || []).length > 0 && (
                        <div className="pt-2">
                          <p className="text-xs uppercase tracking-wide text-gray-500">Departments</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {employee.normalizedDepartments.map((dept) => (
                              <span
                                key={dept}
                                className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs text-gray-600"
                              >
                                {dept}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/70 px-5 py-3 text-sm">
                    <span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${getRoleColor(employee.role)}`}>
                      {employee.role || 'Team Member'}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => openEditModal(employee)}
                        className="font-semibold text-blue-600 hover:text-blue-700"
                      >
                        View details
                      </button>
                      {canAddEmployee && (
                        <button
                          onClick={() => handleDeleteEmployee(employee._id)}
                          className="text-red-600 hover:text-red-700"
                          disabled={deletingEmployeeId === employee._id}
                        >
                          {deletingEmployeeId === employee._id ? 'Deleting...' : <Trash2 size={16} />}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminSection>

        <AdminSection className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: 'Total', value: employees.length },
            { label: 'Active', value: employees.filter((emp) => emp.status === 'Active').length },
            { label: 'Inactive', value: employees.filter((emp) => emp.status === 'Inactive').length },
            { label: 'On leave', value: employees.filter((emp) => emp.status === 'On Leave').length },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-gray-100 bg-white p-4">
              <p className="text-sm text-gray-500">{item.label}</p>
              <p className="text-2xl font-semibold text-gray-900">{item.value}</p>
            </div>
          ))}
        </AdminSection>
      </AdminPageShell >

      {canAddEmployee && (
        <AddEmployeeModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onSuccess={handleAddEmployeeSuccess}
          userRole={userRole}
          userDepartmentId={userDepartmentId}
          userDepartmentName={userDepartmentName}
        />
      )
      }
      {
        canAddEmployee && selectedEmployee && (
          <EditEmployeeModal
            isOpen={isEditModalOpen}
            onClose={() => {
              setIsEditModalOpen(false);
              setSelectedEmployee(null);
            }}
            employee={selectedEmployee}
            onSuccess={handleEditEmployeeSuccess}
          />
        )
      }
    </>
  );
};
