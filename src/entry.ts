const options = new URLSearchParams(location.search)
if (!location.search || options.has('ride')) {
  void import('./gameplay/ride')
} else if (options.has('boat')) {
  void import('./boat/inspection')
} else {
  void import('./prototype')
}
