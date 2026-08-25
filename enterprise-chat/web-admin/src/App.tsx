import { Routes, Route, Navigate } from 'react-router-dom';
import { getToken } from './api/client';
import Login from './pages/Login';
import AdminLayout from './layouts/AdminLayout';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import Models from './pages/Models';
import Config from './pages/Config';
import Skills from './pages/Skills';
import Usage from './pages/Usage';
import AddInOffice from './pages/AddInOffice';
import AddInWps from './pages/AddInWps';
import AddInOnlyOffice from './pages/AddInOnlyOffice';

function RequireAuth({ children }: { children: JSX.Element }) {
  if (!getToken()) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  return (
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
        <Route path="/models" element={<Models />} />
        <Route path="/config" element={<Config />} />
        <Route path="/skills" element={<Skills />} />
        <Route path="/usage" element={<Usage />} />
        <Route path="/add-in-office" element={<AddInOffice />} />
        <Route path="/add-in-wps" element={<AddInWps />} />
        <Route path="/add-in-onlyoffice" element={<AddInOnlyOffice />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
