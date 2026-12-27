const options = new URLSearchParams(location.search)
if (!location.search || options.has('boat')) {
  void import('./boat/inspection')
} else {
  void import('./prototype')
}
