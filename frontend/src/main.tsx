const params = new URLSearchParams(location.search);
if (params.has('admin') || params.has('api')) {
  void import('./adminMain');
} else {
  void import('./monitorMain');
}
