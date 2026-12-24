import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { applySavedPrimaryColor, initThemeMode } from './lib/theme';
import AdminLayout from './layouts/AdminLayout';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Usage = lazy(() => import('./pages/Usage'));
const Models = lazy(() => import('./pages/Models'));
const ImageModels = lazy(() => import('./pages/ImageModels'));
const UserPrompts = lazy(() => import('./pages/UserPrompts'));
const MCPManagement = lazy(() => import('./pages/MCPManagement'));
const ErrorLogs = lazy(() => import('./pages/ErrorLogs'));
const Tools = lazy(() => import('./pages/Tools'));
const AddInOffice = lazy(() => import('./pages/AddInOffice'));
const AddInWps = lazy(() => import('./pages/AddInWps'));
const AddInOnlyOffice = lazy(() => import('./pages/AddInOnlyOffice'));
const AgentSettings = lazy(() => import('./pages/AgentSettings'));

export default function App() {
  const { t } = useTranslation('common');
  // 初始化主题模式（与聊天端共享 localStorage），再应用管理后台配置的品牌色。
  useEffect(() => {
    initThemeMode();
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
        <Route element={<AdminLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/usage" element={<Usage />} />
          <Route path="/models" element={<Models />} />
          <Route path="/image-models" element={<ImageModels />} />
          <Route path="/user-prompts" element={<UserPrompts />} />
          <Route path="/mcp" element={<MCPManagement />} />
          <Route path="/error-logs" element={<ErrorLogs />} />
          <Route path="/tools" element={<Tools />} />
          <Route path="/add-in-office" element={<AddInOffice />} />
          <Route path="/add-in-wps" element={<AddInWps />} />
          <Route path="/add-in-onlyoffice" element={<AddInOnlyOffice />} />
          <Route path="/agent-settings" element={<AgentSettings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

