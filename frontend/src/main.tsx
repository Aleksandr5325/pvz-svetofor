const url = new URL(location.href);
if (url.searchParams.has('admin') || url.searchParams.has('api')) {
  url.hash = url.searchParams.has('api') ? 'admin/api' : 'admin';
  url.searchParams.delete('admin');
  url.searchParams.delete('api');
  history.replaceState(null, '', url);
}
void import('./monitorMain');
