import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ActivityLogsPage } from './pages/ActivityLogsPage';
import { ApiDocsPage } from './pages/ApiDocsPage';
import { CodeWorkspacePage } from './pages/CodeWorkspacePage';
import { CreateIntegrationPage } from './pages/CreateIntegrationPage';
import { DashboardPage } from './pages/DashboardPage';
import { DeploymentPage } from './pages/DeploymentPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { SecurityCenterPage } from './pages/SecurityCenterPage';
import { SettingsPage } from './pages/SettingsPage';
import { TestCenterPage } from './pages/TestCenterPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="integrations" element={<IntegrationsPage />} />
          <Route path="create" element={<CreateIntegrationPage />} />
          <Route path="workspace" element={<CodeWorkspacePage />} />
          <Route path="docs" element={<ApiDocsPage />} />
          <Route path="tests" element={<TestCenterPage />} />
          <Route path="deploy" element={<DeploymentPage />} />
          <Route path="logs" element={<ActivityLogsPage />} />
          <Route path="security" element={<SecurityCenterPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
