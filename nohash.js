/* Keep kortzmade.com URLs clean: in-page links scroll smoothly without adding "#..." to the address bar. */
(function(){
  function target(id){ return id === 'top' ? document.documentElement : document.getElementById(id); }
  function go(id, smooth){
    var el = target(id); if (!el) return false;
    if (id === 'top') window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
    else el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    return true;
  }
  function clean(){ if (location.hash) history.replaceState(null, '', location.pathname + location.search); }
  document.addEventListener('click', function(e){
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
    var id = decodeURIComponent(a.getAttribute('href').slice(1));
    if (!id) { e.preventDefault(); return; }
    if (go(id, true)) { e.preventDefault(); clean(); }
  });
  if (location.hash && location.hash.length > 1) {
    var id = decodeURIComponent(location.hash.slice(1)); clean();
    window.addEventListener('load', function(){ setTimeout(function(){ go(id, false); }, 60); });
  } else clean();
})();
