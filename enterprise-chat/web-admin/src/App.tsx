import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getToken } from './api/client';
import { applySavedPrimaryColor } from './lib/theme';
import AdminLayout from './layouts/AdminLayout';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Users = lazy(() => import('./pages/Users'));
const Models = lazy(() => import('./pages/Models'));
const ModelConfig = lazy(() => import('./pages/ModelConfig'));
const ImageModels = lazy(() => import('./pages/ImageModels'));
const Config = lazy(() => import('./pages/Config'));
const EmailConfig = lazy(() => import('./pages/EmailConfig'));
const Skills = lazy(() => import('./pages/Skills'));
const Agents = lazy(() => import('./pages/Agents'));
const BuiltinAgents = lazy(() => import('./pages/BuiltinAgents'));
const Usage = lazy(() => import('./pages/Usage'));
const Sessions = lazy(() => import('./pages/Sessions'));
const MCPManagement = lazy(() => import('./pages/MCPManagement'));
const AddInOffice = lazy(() => import('./pages/AddInOffice'));
const AddInOutlook = lazy(() => import('./pages/AddInOutlook'));
const AddInWps = lazy(() => import('./pages/AddInWps'));
const AddInOnlyOffice = lazy(() => import('./pages/AddInOnlyOffice'));
const OnlyOfficeConfig = lazy(() => import('./pages/OnlyOfficeConfig'));
const FormatPresets = lazy(() => import('./pages/FormatPresets'));
const UserPrompts = lazy(() => import('./pages/UserPrompts'));
const Tools = lazy(() => import('./pages/Tools'));
const AuditLogs = lazy(() => import('./pages/AuditLogs'));
const ErrorLogs = lazy(() => import('./pages/ErrorLogs'));

function RequireAuth({ children }: { children: JSX.Element }) {
  if (!getToken()) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  const { t } = useTranslation('common');
  // Apply the admin-configured brand primary color for the whole admin SPA.
  useEffect(() => {
    applySavedPrimaryColor();
  }, []);
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center text-sm text-muted-foreground">
          {t('loading')}
        </div>
      }
    >
      <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <RequireAuth>
            <AdminLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/users" element={<Users />} />
        <Route path="/usage" element={<Usage />} />
        <Route path="/models" element={<Models />} />
        <Route path="/model-config" element={<ModelConfig />} />
        <Route path="/image-models" element={<ImageModels />} />
        <Route path="/config" element={<Config />} />
        <Route path="/email-config" element={<EmailConfig />} />
        <Route path="/onlyoffice-config" element={<OnlyOfficeConfig />} />
        <Route path="/skills" element={<Skills />} />
        <Route path="/format-presets" element={<FormatPresets />} />
        <Route path="/agents" element={<Agents />} />
        <Route path="/agents/builtin" element={<BuiltinAgents />} />
        <Route path="/user-prompts" element={<UserPrompts />} />
        <Route path="/tools" element={<Tools />} />

        <Route path="/sessions" element={<Sessions />} />
        <Route path="/audit-logs" element={<AuditLogs />} />
        <Route path="/error-logs" element={<ErrorLogs />} />
        <Route path="/mcp" element={<MCPManagement />} />
        <Route path="/add-in-office" element={<AddInOffice />} />
        <Route path="/add-in-outlook" element={<AddInOutlook />} />
        <Route path="/add-in-wps" element={<AddInWps />} />
        <Route path="/add-in-onlyoffice" element={<AddInOnlyOffice />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
