import { layout } from './graph.js';
import { History } from './history.js';

const $ = id => document.getElementById(id);
// GitHub Pages は同じ持ち主の全ページで保存領域を共有するため、名前を分ける
const TOKEN = 'git-graph.token';
const REPO = 'git-graph.repo';
const COLORS = ['#2f81f7', '#e5534b', '#3fb950', '#d29922', '#a371f7', '#db61a2', '#39c5cf', '#f0883e'];
const ROW = 52;

const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  remove: k => { try { localStorage.removeItem(k); } catch {} },
};

let token = store.get(TOKEN);
let history_;
let branches = new Map();
let generation = 0; // 切り替え後に古い読み込み結果を捨てる

async function api(path) {
  const res = await fetch('https://api.github.com' + path, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
    cache: 'no-store',
  });
  if (res.ok) return res.json();
  const error = new Error(
    res.status === 401 ? 'トークンが使えません' :
    res.headers.get('x-ratelimit-remaining') === '0' ? '回数制限です。時間をおいてください' :
    res.status === 403 || res.status === 404 ? '読み取りの権限がありません' :
    res.status === 409 ? 'コミットがありません' : `失敗しました (${res.status})`);
  error.status = res.status;
  throw error;
}

async function apiAll(path) {
  const all = [];
  for (let page = 1; ; page++) {
    const items = await api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    all.push(...items);
    if (items.length < 100) return all;
  }
}

function element(tag, text, className) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}

const formatDate = d => new Date(d).toLocaleString('ja-JP', { dateStyle: 'short', timeStyle: 'short' });

function showLogin(message = '') {
  generation++;
  $('bar').hidden = $('legend').hidden = $('more').hidden = true;
  $('graph').replaceChildren();
  $('login').hidden = false;
  $('status').textContent = message;
}

async function run(task) {
  const mine = generation;
  $('status').textContent = '読み込み中';
  $('more').disabled = true;
  try {
    await task();
    if (mine === generation) $('status').textContent = '';
  } catch (e) {
    if (mine !== generation) return;
    if (e.status === 401) showLogin(e.message);
    else $('status').textContent = e.message;
  } finally {
    if (mine === generation) $('more').disabled = false;
  }
}

async function start() {
  $('login').hidden = true;
  $('bar').hidden = false;
  const mine = ++generation;
  await run(async () => {
    const repos = await apiAll('/user/repos?sort=pushed');
    if (mine !== generation) return;
    $('repo').replaceChildren(...repos.map(r => new Option(r.full_name)));
    const last = store.get(REPO);
    if (repos.some(r => r.full_name === last)) $('repo').value = last;
    if (repos.length) await open();
  });
}

async function open() {
  const mine = ++generation;
  const repo = $('repo').value;
  store.set(REPO, repo);
  $('graph').replaceChildren();
  $('legend').hidden = $('more').hidden = true;
  await run(async () => {
    const list = await apiAll(`/repos/${repo}/branches`);
    const names = new Map();
    for (const b of list) names.set(b.commit.sha, [...(names.get(b.commit.sha) ?? []), b.name]);
    const next = new History([...names.keys()], async sha =>
      (await api(`/repos/${repo}/commits?sha=${sha}&per_page=100`)).map(c => ({
        sha: c.sha,
        parents: c.parents.map(p => p.sha),
        date: Date.parse(c.commit.committer.date),
        title: c.commit.message.split('\n')[0],
        author: c.commit.author.name,
      })));
    await next.start();
    if (mine !== generation) return;
    branches = names;
    history_ = next;
    render();
  });
}

function graphSvg(row, width, step) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const make = (tag, attributes) => {
    const e = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
    svg.append(e);
  };
  svg.setAttribute('width', width);
  svg.setAttribute('height', ROW);
  const x = i => i * step + 7;
  const color = i => COLORS[i % COLORS.length];
  const line = (a, y1, b, y2, c) =>
    make('line', { x1: x(a), y1, x2: x(b), y2, stroke: color(c), 'stroke-width': 2 });
  for (const [a, b] of row.top) line(a, 0, b, ROW / 2, a);
  for (const [a, b] of row.bottom) line(a, ROW / 2, b, ROW, b);
  const merge = row.commit.parents.length > 1;
  make('circle', { cx: x(row.col), cy: ROW / 2, r: 4.5, 'stroke-width': 2,
    stroke: color(row.col), fill: merge ? 'Canvas' : color(row.col) });
  return svg;
}

function render() {
  const rows = layout(history_.visible());
  // 行ごとの列数。線が少ない行はコミット名を広く表示する
  const count = r => Math.max(r.col, ...r.top.flat(), ...r.bottom.flat()) + 1;
  const columns = Math.max(1, ...rows.map(count));
  const step = Math.min(14, 120 / columns); // 列が多いときは詰める
  $('graph').replaceChildren(...rows.map(row => {
    const c = row.commit;
    const meta = element('span', undefined, 'meta');
    for (const name of branches.get(c.sha) ?? []) meta.append(element('b', name, 'branch'));
    meta.append(`${formatDate(c.date)}　${c.author}`);
    const text = element('span', undefined, 'text');
    text.append(element('span', c.title, 'title'), meta);
    const button = element('button', undefined, 'row');
    button.type = 'button';
    button.append(graphSvg(row, Math.ceil((count(row) - 1) * step) + 14, step), text);
    button.onclick = () => showDetail(c.sha);
    const li = element('li');
    li.append(button);
    return li;
  }));
  $('legend').hidden = false;
  $('more').hidden = history_.pending().length === 0;
}

async function showDetail(sha) {
  const repo = $('repo').value;
  const body = $('body');
  const box = element('div', '読み込み中');
  body.replaceChildren(box);
  $('detail').showModal();
  try {
    const c = await api(`/repos/${repo}/commits/${sha}`);
    const link = element('a', '差分');
    link.href = c.html_url;
    link.target = '_blank';
    link.rel = 'noopener';
    const files = element('ul');
    const kinds = { added: '追加', removed: '削除', renamed: '改名' };
    for (const f of c.files ?? []) files.append(element('li', `${kinds[f.status] ?? '変更'}　${f.filename}`));
    box.replaceChildren(
      element('pre', c.commit.message),
      element('p', `${c.commit.author.name}　${formatDate(c.commit.author.date)}`),
      link, files);
    // GitHub は変更ファイルを 300 件ずつ返す
    if (c.files?.length === 300) box.append(element('p', '301件目以降は「差分」で確認してください'));
  } catch (e) {
    box.textContent = e.message;
  }
}

$('login').onsubmit = event => {
  event.preventDefault();
  token = $('token').value.trim();
  $('token').value = '';
  store.set(TOKEN, token);
  start();
};
$('repo').onchange = open;
$('reload').onclick = start;
$('forget').onclick = () => {
  if (!confirm('保存したトークンを削除しますか？')) return;
  store.remove(TOKEN);
  store.remove(REPO);
  token = null;
  showLogin();
};
$('more').onclick = () => {
  const mine = generation;
  run(async () => {
    await history_.more();
    if (mine === generation) render();
  });
};
$('close').onclick = () => $('detail').close();

if (token) start();
else showLogin();
