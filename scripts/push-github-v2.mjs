/* POCKETROLL 35 — GitHub v2 test line pusher (branch ui-overhaul-preview).
   A NEW line: repo pocketroll-v2, Pages source main/root, plain mirror of the
   current branch HEAD — no build-name mutation (this line IS the redesign
   prototype; BUILD/CACHE stay equal and untouched, code is network-first).
   Usage: node scripts/push-github-v2.mjs --token <gh PAT> [--repo pocketroll-v2]
   The token is used in-memory only: push URL is transient, Pages calls use a
   header. Never write the token into git config or any committed file. */
import { execSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; };
const token = opt('token') || process.env.GH_TOKEN;
if (!token) { console.error('usage: node scripts/push-github-v2.mjs --token <gh PAT>'); process.exit(1); }
const owner = 'huckn1900';
const repo = opt('repo', 'pocketroll-v2');
const site = `https://${owner}.github.io/${repo}/`;
const api = (path, init) => fetch('https://api.github.com' + path, {
  ...init,
  headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', ...(init?.headers || {}) },
}).then(async r => ({ status: r.status, body: await r.json() }));

const branch = execSync('git rev-parse --abbrev-ref HEAD').toString().trim();
const sha = execSync('git rev-parse --short HEAD').toString().trim();

/* The line's repo is public by necessity: GitHub Free has no Pages on private. */
let have = await api(`/repos/${owner}/${repo}`);
if (have.status === 404) {
  have = await api('/user/repos', { method: 'POST', body: JSON.stringify({
    name: repo, private: false, auto_init: false,
    description: 'POCKETROLL 35 UI overhaul v2 test line (branch ui-overhaul-preview)' }) });
  console.log('create repo ->', have.status, have.body?.html_url || '');
} else {
  console.log('repo exists ->', have.status);
}

console.log(`pushing ${branch} @ ${sha} -> ${owner}/${repo}:main (force)`);
execSync(`git push --force https://${owner}:${token}@github.com/${owner}/${repo}.git HEAD:main`, { stdio: 'inherit' });

/* Pages source: main + root. First push creates the site lazily; force it. */
let pages = await api(`/repos/${owner}/${repo}/pages`);
if (pages.status === 404) {
  pages = await api(`/repos/${owner}/${repo}/pages`, { method: 'POST', body: JSON.stringify({ source: { branch: 'main', path: '/' } }) });
  console.log('pages create ->', pages.status);
} else {
  console.log('pages exists ->', pages.status, pages.body?.html_url || '');
}

/* Pages builds are lazy: poll the site, then verify the shell is really the app
   (CF-style trap does not apply on GH, but a stale edge cache does: ?cb= busts it). */
const cb = Date.now();
let ok = false;
for (let i = 0; i < 12; i++) {
  try {
    const res = await fetch(site + '?cb=' + cb);
    const html = await res.text();
    if (res.status === 200 && html.includes('POCKETROLL')) { ok = true; break; }
    console.log(`wait ${i + 1}/12 -> ${res.status}`);
  } catch (e) { console.log(`wait ${i + 1}/12 -> ${e.message}`); }
  await new Promise(r => setTimeout(r, 10000));
}
if (!ok) { console.error('site not live after 12 tries'); process.exit(1); }
const app = await fetch(site + 'app.js?cb=' + cb);
const appTxt = await app.text();
const sw = await fetch(site + 'sw.js?cb=' + cb);
const swTxt = await sw.text();
console.log('app.js', app.status, appTxt.startsWith('<!DOCTYPE') ? 'DOCTYPE FALLBACK (missing file!)' : `${appTxt.length} chars`);
console.log('sw.js ', sw.status, swTxt.startsWith('<!DOCTYPE') ? 'DOCTYPE FALLBACK (missing file!)' : `${swTxt.length} chars`);
console.log('live:', site);
console.log('pro on this line: append ?key=<owner key> to the URL');