import React from 'react';
import { FileSpreadsheet } from 'lucide-react';
import DataExportPage from '../../components/shared/DataExportPage';
import AdminPageShell, { AdminSection } from '../../components/shared/AdminPageShell';

export const ExportPage = ({ user }) => {
  const defaultDepartmentId =
    user?.departmentId?._id || user?.departmentId || user?.department?._id || '';

  return (
    <AdminPageShell
      title="Data exports"
      subtitle="ADMIN PORTAL"
      description="Generate CSV packets for leadership reviews, analytics decks, and audit-ready archives."
      icon={FileSpreadsheet}
    >
      <AdminSection className="space-y-6">
        <DataExportPage
          allowedDatasetIds={['analytics', 'kpis']}
          scopeLabel="organization"
          defaultDepartmentId={defaultDepartmentId}
          embedded
        />
      </AdminSection>
    </AdminPageShell>
  );
};

export default ExportPage;
