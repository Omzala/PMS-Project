import React from 'react';
import { Download } from 'lucide-react';
import DataExportPage from '../../components/shared/DataExportPage';
import HodPageShell, { HodSection } from '../../components/shared/HodPageShell';

export const ExportPage = ({ user }) => {
  const defaultDepartmentId =
    user?.departmentId?._id || user?.departmentId || user?.department?._id || '';

  return (
    <HodPageShell
      title="Data exports"
      subtitle="HOD PORTAL"
      description="Download KRAs, KPIs, and analytics snapshots for your department."
      icon={Download}
    >
      <HodSection className="space-y-6">
        <DataExportPage
          allowedDatasetIds={['analytics', 'kpis']}
          scopeLabel="department"
          defaultDepartmentId={defaultDepartmentId}
          embedded
        />
      </HodSection>
    </HodPageShell>
  );
};

export default ExportPage;
