import React, { useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext';
import { api } from './api/client';
import LoginPage from './components/LoginPage';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import InspectionDetailModal from './components/InspectionDetailModal';
import DashboardPage from './pages/DashboardPage';
import UploadPage from './pages/UploadPage';
import InspectionsPage from './pages/InspectionsPage';
import AssistantPage from './pages/AssistantPage';
import ReportsPage from './pages/ReportsPage';
import ApprovalsPage from './pages/ApprovalsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  const { user, loading, login, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [globalSearch, setGlobalSearch] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [modalInspection, setModalInspection] = useState(null);
  const [assistantInspectionId, setAssistantInspectionId] = useState(null);
  const [reportInspectionId, setReportInspectionId] = useState(null);

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    api
      .getDashboard()
      .then((d) => {
        setAlerts(d.critical_alerts || []);
        setPendingApprovals(d.kpis?.pending_approvals || 0);
      })
      .catch(() => {});
  }, [user, refreshKey]);

  const openInspectionById = async (id) => {
    try {
      const full = await api.getInspection(id);
      setModalInspection(full);
    } catch (e) {
      alert(`Could not load inspection details: ${e.message}`);
    }
  };

  const handleQuickSwitchRole = async (email) => {
    try {
      await login(email, 'Password@123');
      triggerRefresh();
    } catch (e) {
      alert(`Role switch failed: ${e.message}`);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-navy-900 flex items-center justify-center text-white text-sm">
        Initializing ManuComply AI...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        pendingApprovals={pendingApprovals}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          user={user}
          health={health}
          alerts={alerts}
          globalSearch={globalSearch}
          onGlobalSearchChange={setGlobalSearch}
          onSearchSubmit={() => setActiveTab('inspections')}
          onOpenMobile={() => setMobileOpen(true)}
          onLogout={logout}
          onQuickSwitchRole={handleQuickSwitchRole}
          onSelectAlert={(id) => openInspectionById(id)}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && (
            <DashboardPage
              onNavigate={setActiveTab}
              onOpenInspection={openInspectionById}
              onOpenReport={(id) => {
                setReportInspectionId(id);
                setActiveTab('reports');
              }}
              refreshKey={refreshKey}
            />
          )}

          {activeTab === 'upload' && (
            <UploadPage
              onDataChanged={triggerRefresh}
              onOpenAssistant={(id) => {
                setAssistantInspectionId(id);
                setActiveTab('assistant');
              }}
              onOpenReport={(id) => {
                setReportInspectionId(id);
                setActiveTab('reports');
              }}
            />
          )}

          {activeTab === 'inspections' && (
            <InspectionsPage
              initialSearch={globalSearch}
              onOpenInspection={openInspectionById}
              onDataChanged={triggerRefresh}
              refreshKey={refreshKey}
            />
          )}

          {activeTab === 'assistant' && (
            <AssistantPage initialInspectionId={assistantInspectionId} />
          )}

          {activeTab === 'reports' && (
            <ReportsPage initialInspectionId={reportInspectionId} refreshKey={refreshKey} />
          )}

          {activeTab === 'approvals' && (
            <ApprovalsPage
              onOpenInspection={openInspectionById}
              onDataChanged={triggerRefresh}
              refreshKey={refreshKey}
            />
          )}

          {activeTab === 'analytics' && <AnalyticsPage refreshKey={refreshKey} />}

          {activeTab === 'settings' && (
            <SettingsPage health={health} onDataChanged={triggerRefresh} />
          )}
        </main>
      </div>

      <InspectionDetailModal
        inspection={modalInspection}
        onClose={() => setModalInspection(null)}
        onUpdated={(updated) => {
          setModalInspection(updated);
          triggerRefresh();
        }}
        onOpenAssistant={(id) => {
          setAssistantInspectionId(id);
          setActiveTab('assistant');
        }}
        onOpenReport={(id) => {
          setReportInspectionId(id);
          setActiveTab('reports');
        }}
      />
    </div>
  );
}
