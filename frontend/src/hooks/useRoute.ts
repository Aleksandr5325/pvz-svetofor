import { useEffect, useState } from 'react';

export type Route =
  | { name: 'login' }
  | { name: 'register'; token: string }
  | { name: 'list' }
  | { name: 'map' }
  | { name: 'operator' }
  | { name: 'admin'; api: boolean }
  | { name: 'dashboard' }
  | { name: 'report' }
  | { name: 'notifications' }
  | { name: 'analysis' };

export type View = 'list' | 'map';

export function parseRoute(hash: string): Route {
  const clean = (hash || '').replace(/^#\/?/, '');
  const [head, ...rest] = clean.split('/');
  switch (head) {
    case 'login':
    case '':
      return { name: 'login' };
    case 'register':
      return { name: 'register', token: rest.join('/') || '' };
    case 'list':
      return { name: 'list' };
    case 'map':
      return { name: 'map' };
    case 'operator':
      return { name: 'operator' };
    case 'admin':
      return { name: 'admin', api: rest[0] === 'api' };
    case 'dashboard':
      return { name: 'dashboard' };
    case 'report':
      return { name: 'report' };
    case 'notifications':
      return { name: 'notifications' };
    case 'analysis':
      return { name: 'analysis' };
    default:
      return { name: 'list' };
  }
}

export function navigate(route: string): void {
  window.location.hash = route;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const update = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}
