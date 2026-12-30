// English or Kiswahili: ?lang=sw, as the bus app opens these pages, or the button at the top.
const button = document.getElementById('language');
function show(language) {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-lang]').forEach((part) => { part.hidden = part.dataset.lang !== language; });
  button.textContent = language === 'sw' ? 'English' : 'Kiswahili';
  document.title = document.querySelector(`[data-lang="${language}"] h1`).textContent;
  document.querySelectorAll('a[data-keep]').forEach((link) => { link.search = `?lang=${language}`; });
}
button.addEventListener('click', () => show(document.documentElement.lang === 'sw' ? 'en' : 'sw'));
show(new URLSearchParams(location.search).get('lang') === 'sw' ? 'sw' : 'en');

// Which version there is. Until its file has an address, the page says that it is not out yet.
if (document.querySelector('[data-get]')) {
  fetch('app.json', { cache: 'no-store' }).then((answer) => answer.json()).then((app) => {
    if (!app.file.startsWith('https://')) return;
    document.querySelectorAll('[data-get]').forEach((part) => { part.hidden = false; });
    document.querySelectorAll('[data-wait]').forEach((part) => { part.hidden = true; });
    document.querySelectorAll('a.get').forEach((link) => { link.href = app.file; });
    document.querySelectorAll('[data-version]').forEach((part) => { part.textContent = `${app.version}, ${new Date(`${app.day}T12:00`).toLocaleDateString(part.closest('[data-lang]').dataset.lang === 'sw' ? 'sw' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${app.size}`; });
    document.querySelectorAll('[data-sum]').forEach((part) => { part.textContent = app.sha256; });
  }).catch(() => {});
}
