const options = new URLSearchParams(location.search)
if (!location.search || options.has('ride')) {
  void import('./gameplay/ride').catch(()=>{
    const root=document.getElementById('startup')??document.body
    const retry=document.createElement('button')
    retry.textContent='Try again'
    retry.onclick=()=>location.reload()
    root.replaceChildren('Game files could not load. Check the local server and reload.',retry)
  })
} else if (options.has('boat')) {
  void import('./boat/inspection')
} else {
  void import('./prototype')
}
