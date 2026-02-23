import React from 'react';
import { ArrowLeft } from 'lucide-react';
import {
    DASHBOARD_HEADER,
    DASHBOARD_SECTION,
    DASHBOARD_SHELL,
    DASHBOARD_WRAPPER,
} from '../../utils/dashboardStyles';

const EmployeePageShell = ({
    title,
    subtitle = 'TEAM MEMBER PORTAL',
    description,
    icon: Icon,
    onBack,
    actions,
    headerContent,
    children,
}) => {
    const renderHeader = () => {
        if (headerContent) {
            return headerContent;
        }

        if (!title && !subtitle && !description && !actions && !Icon && !onBack) {
            return null;
        }

        return (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-3">
                    {onBack && (
                        <button
                            onClick={onBack}
                            className="group flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-500 hover:border-blue-200 hover:text-blue-600"
                        >
                            <ArrowLeft size={20} className="transition-transform group-hover:-translate-x-0.5" />
                        </button>
                    )}
                    {Icon ? (
                        <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-3 text-white">
                            <Icon className="h-6 w-6" />
                        </div>
                    ) : null}
                    <div>
                        {subtitle && (
                            <p className="text-xs font-semibold uppercase tracking-wide text-blue-500">{subtitle}</p>
                        )}
                        {title && <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>}
                        {description && <p className="text-sm text-gray-600">{description}</p>}
                    </div>
                </div>
                {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
            </div>
        );
    };

    const header = renderHeader();

    return (
        <div className={DASHBOARD_WRAPPER}>
            <div className={`${DASHBOARD_SHELL} space-y-6`}>
                {header && <header className={DASHBOARD_HEADER}>{header}</header>}
                {children}
            </div>
        </div>
    );
};

export const EmployeeSection = ({ children, className = '' }) => (
    <section className={`${DASHBOARD_SECTION} ${className}`.trim()}>{children}</section>
);

export default EmployeePageShell;
