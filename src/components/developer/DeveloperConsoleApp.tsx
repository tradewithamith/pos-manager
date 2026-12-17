import { useState } from 'react';
import type { DeveloperAccount, DeveloperView } from '../../types/developer.ts';
import { DeveloperClientsView } from './DeveloperClientsView.tsx';
import { DeveloperDeploymentsView } from './DeveloperDeploymentsView.tsx';
import { DeveloperInstallationsView } from './DeveloperInstallationsView.tsx';
import { DeveloperLayout } from './DeveloperLayout.tsx';
import { DeveloperLicensesView } from './DeveloperLicensesView.tsx';
import { DeveloperOverviewView } from './DeveloperOverviewView.tsx';
import { DeveloperSettingsView } from './DeveloperSettingsView.tsx';
import { InstallationWizardView } from './InstallationWizardView.tsx';

interface DeveloperConsoleAppProps {
  developer: DeveloperAccount;
  canAccessMasterPos: boolean;
  onOpenMasterPos: () => void;
  onSignOut: () => void;
  onSwitchAccount: () => void;
}

export function DeveloperConsoleApp({
  developer,
  canAccessMasterPos,
  onOpenMasterPos,
  onSignOut,
  onSwitchAccount,
}: DeveloperConsoleAppProps) {
  const [activeView, setActiveView] = useState<DeveloperView>('overview');
  const [selectedInstallationId, setSelectedInstallationId] = useState<
    number | null
  >(null);

  const handleOpenInstallation = (installationId: number) => {
    setSelectedInstallationId(installationId);
    setActiveView('installations');
  };

  return (
    <DeveloperLayout
      activeView={activeView}
      onNavigate={setActiveView}
      developer={developer}
      canAccessMasterPos={canAccessMasterPos}
      onOpenMasterPos={onOpenMasterPos}
      onSignOut={onSignOut}
      onSwitchAccount={onSwitchAccount}
    >
      {activeView === 'overview' && (
        <DeveloperOverviewView
          onNavigate={setActiveView}
          onSelectInstallation={handleOpenInstallation}
        />
      )}
      {activeView === 'clients' && (
        <DeveloperClientsView onSelectInstallation={handleOpenInstallation} />
      )}
      {activeView === 'wizard' && (
        <InstallationWizardView onOpenInstallation={handleOpenInstallation} />
      )}
      {activeView === 'installations' && (
        <DeveloperInstallationsView
          initialInstallationId={selectedInstallationId}
        />
      )}
      {activeView === 'licenses' && <DeveloperLicensesView />}
      {activeView === 'deployments' && (
        <DeveloperDeploymentsView
          onSelectInstallation={handleOpenInstallation}
        />
      )}
      {activeView === 'settings' && (
        <DeveloperSettingsView currentDeveloper={developer} />
      )}
    </DeveloperLayout>
  );
}
