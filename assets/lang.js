/* The language of the reader: only at the root, only once, and never against the reader's own choice. */
(function () {
  document.documentElement.classList.add('js');
  var r = document.documentElement, key = 'littlewax-lang', all = (r.dataset.langs || '').split(' '), pick = null;
  try { pick = localStorage.getItem(key); } catch (e) {}
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[data-lang]'); if (a) try { localStorage.setItem(key, a.dataset.lang); } catch (_) {} });
  if (r.dataset.root !== 'yes' || /[?&]stay/.test(location.search)) return;
  function match(tag) {
    var t = tag.toLowerCase(), b = t.split('-')[0];
    if (b === 'zh') return /hant|tw|hk|mo/.test(t) ? 'zh-hant' : 'zh-hans';
    if (b === 'es') return t === 'es' || t === 'es-es' ? 'es-es' : 'es-419';
    if (b === 'pt') return 'pt-br';
    return all.indexOf(b) >= 0 ? b : null;
  }
  if (!pick) { var l = navigator.languages || [navigator.language || 'en']; for (var i = 0; i < l.length && !pick; i++) pick = match(l[i]); }
  if (pick && pick !== 'en' && all.indexOf(pick) >= 0) location.replace(pick + '/' + location.hash);
})();
