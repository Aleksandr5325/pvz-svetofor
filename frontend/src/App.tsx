import { AdminPage } from './adminMain';
import { AppHeader } from './components/AppHeader';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useRoute } from './hooks/useRoute';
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
            user.role === 'admin' ? (
              <AdminPage />
            ) : (
              <section className="panel-workspace p-3">
                <h1>Доступ ограничен</h1>
                <p>Справочники доступны только администратору.</p>
                <a href="#list">К списку ПВЗ</a>
              </section>
            )
          ) : route.name === 'list' || route.name === 'map' ? (
            <PvzPage view={route.name} />
          ) : route.name === 'operator' && user ? (
            <OperatorPage user={user} />
          ) : route.name === 'dashboard' && user ? (
            <DashboardPage user={user} />
          ) : route.name === 'report' && user ? (
            <ReportPage user={user} />
          ) : route.name === 'notifications' ? (
            user.role === 'supervisor' ? (
              <NotificationsPage />
            ) : (
              <AccessDenied text="Оповещения доступны только супервайзеру." />
            )
          ) : route.name === 'analysis' ? (
            user.role === 'analyst' ? (
              <AnalysisPage />
            ) : (
              <AccessDenied text="Анализ сети доступен только аналитику." />
            )
          ) : (
            <PvzPage view="list" />
          )}
        </div>
      </main>
    </>
  );
}

function AccessDenied({ text }: { text: string }) {
  return (
    <section className="panel-workspace p-3" role="alert">
      <h1>Доступ ограничен</h1>
      <p>{text}</p>
      <a href="#list">К списку ПВЗ</a>
    </section>
  );
}
