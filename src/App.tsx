import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { ToastProvider } from './components/ui';
import { DashboardPage } from './pages/DashboardPage';
import { ProblemBankPage } from './pages/ProblemBankPage';
import { TopicsPatternsPage } from './pages/TopicsPatternsPage';
import { PracticeArenaPage } from './pages/PracticeArenaPage';
import { RevisionCenterPage } from './pages/RevisionCenterPage';
import { AnalyticsReportsPage } from './pages/AnalyticsReportsPage';
import { BackupRestorePage } from './pages/BackupRestorePage';

const AppShell: React.FC = () => {
  const { loading, activeNav } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-xs text-center space-y-4">
          <div className="flex justify-center">
            <img
              src="/brand/wordmark-light@96.png"
              alt="GoDSA"
              className="gd-brand-light h-7 w-auto object-contain"
            />
            <img
              src="/brand/wordmark-dark@96.png"
              alt="GoDSA"
              className="gd-brand-dark h-7 w-auto object-contain"
            />
          </div>
          <div className="space-y-2">
            <div className="gd-skeleton h-1.5 w-44 mx-auto" />
            <p className="text-xs text-fg-subtle">Loading local IndexedDB workspace...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Layout>
      {activeNav === 'dashboard' && <DashboardPage />}
      {activeNav === 'problems' && <ProblemBankPage />}
      {activeNav === 'topics' && <TopicsPatternsPage />}
      {activeNav === 'practice' && <PracticeArenaPage />}
      {activeNav === 'revision' && <RevisionCenterPage />}
      {activeNav === 'analytics' && <AnalyticsReportsPage />}
      {activeNav === 'backup' && <BackupRestorePage />}
    </Layout>
  );
};

export function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ToastProvider>
  );
}

export default App;
