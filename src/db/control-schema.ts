// VALTKAIN developer control-plane schema.
// These tables are physically stored in the CONTROL_SQL database, not the POS database.
import {
  availableModules,
  developerAccounts,
  developerClients,
  deploymentTargets,
  clientInstallations,
  clientBrandings,
  clientModuleConfigs,
  clientLicenses,
  licenseHistory,
  deploymentRecords,
  developerAuditLogs,
} from './schema.ts';

export {
  availableModules,
  developerAccounts,
  developerClients,
  deploymentTargets,
  clientInstallations,
  clientBrandings,
  clientModuleConfigs,
  clientLicenses,
  licenseHistory,
  deploymentRecords,
  developerAuditLogs,
};

export const controlPlaneSchema = {
  availableModules,
  developerAccounts,
  developerClients,
  deploymentTargets,
  clientInstallations,
  clientBrandings,
  clientModuleConfigs,
  clientLicenses,
  licenseHistory,
  deploymentRecords,
  developerAuditLogs,
};
