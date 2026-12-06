import { AdminPage } from './adminMain';
import { AppHeader } from './components/AppHeader';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useRoute } from './hooks/useRoute';
import { getPvzByRole } from './services/pvzService';
import { PvzPage } from './pages/PvzPage';
import { LoginPage } from './pages/LoginPage';
import { OperatorPage } from './pages/OperatorPage';
import { DashboardPage } from './pages/DashboardPage';
import { ReportPage } from './pages/ReportPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AnalysisPage } from './pages/AnalysisPage';

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}

function Shell() {
  const route = useRoute();
  const { user, sessionExpired, logout } = useAuth();
  const pvz = user ? getPvzByRole(user) : [];

  // Оболочка для публичных/защищённых маршрутов.
  if (sessionExpired) {
    return (
      <>
        <AppHeader user={null} route={route} />
        <main className="container-xl py-3 py-md-4">
          <LoginPage route={route} expired />
        </main>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <AppHeader user={null} route={route} />
        <main className="container-xl py-3 py-md-4">
          <LoginPage route={route} />
        </main>
      </>
    );
  }

  return (
    <>
      <AppHeader user={user} route={route} onLogout={logout} />
      <main className="container-xl py-3 py-md-4">
        <div key={route.name} className="page-enter">
          {route.name === 'admin' ? (
            user.role === 'admin' ? <AdminPage api={route.api} /> : (
              <section className="panel-workspace p-3">
                <h1>Доступ ограничен</h1>
                <p>Справочники доступны только администратору.</p>
                <a href="#list">К списку ПВЗ</a>
              </section>
            )
          ) : route.name === 'list' || route.name === 'map' ? (
            <PvzPage view={route.name} itemsOverride={pvz} />
          ) : route.name === 'operator' && user ? (
            <OperatorPage user={user} />
          ) : route.name === 'dashboard' && user ? (
            <DashboardPage user={user} />
          ) : route.name === 'report' && user ? (
            <ReportPage user={user} />
          ) : route.name === 'notifications' ? (
            <NotificationsPage />
          ) : route.name === 'analysis' ? (
            <AnalysisPage />
          ) : (
            <PvzPage view="list" itemsOverride={pvz} />
          )}
        </div>
      </main>
    </>
  );
}
