const root = document.documentElement;
document.querySelector('#theme')?.addEventListener('click', () => {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch { /* private mode */ }
});

for (const box of document.querySelectorAll('.cmd')) {
  box.querySelector('button').addEventListener('click', async ({ currentTarget: button }) => {
    const code = box.querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(code);
      button.textContent = 'Selected';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 1500);
  });
}

for (const pre of document.querySelectorAll('.article main pre')) {
  const wrap = document.createElement('div');
  wrap.className = 'code';
  pre.replaceWith(wrap);
  wrap.append(pre);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';
  button.setAttribute('aria-label', 'Copy code');
  wrap.append(button);
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent);
      button.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(pre);
      button.textContent = 'Selected';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 1500);
  });
}

const copyMd = document.querySelector('.copy-md');
if (copyMd) {
  const text = fetch(copyMd.dataset.src).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.statusText))));
  text.catch(() => {});
  copyMd.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(await text);
      copyMd.textContent = 'Copied';
    } catch {
      copyMd.textContent = 'Copy failed: open Plain Markdown';
    }
    setTimeout(() => { copyMd.textContent = 'Copy SKILL.md'; }, 2000);
  });
}

const input = document.querySelector('#q');
if (input) {
  const groups = [...document.querySelectorAll('.group')].map((el) => ({
    el, rows: [...el.querySelectorAll('li')].map((li) => ({ li, text: `${li.textContent} ${li.dataset.more} ${el.dataset.title}`.toLowerCase().replaceAll('-', ' ') })),
  }));
  const out = document.querySelector('#count');
  const filter = () => {
    const words = input.value.toLowerCase().replaceAll('-', ' ').split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const { el, rows } of groups) {
      let any = false;
      for (const { li, text } of rows) {
        const hit = words.every((w) => text.includes(w));
        li.hidden = !hit;
        if (hit) { any = true; shown++; }
      }
      el.hidden = !any;
    }
    out.textContent = shown ? `${shown} ${shown === 1 ? 'skill' : 'skills'}${words.length ? ' found' : ''}` : 'No skill matches. Try one word, such as "checkout" or "index".';
  };
  input.addEventListener('input', filter);
  const start = new URLSearchParams(location.search).get('q');
  if (start) input.value = start;
  filter();
}
