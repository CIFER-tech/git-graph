// 分岐図の計算（画面に依存しない）

// 子が親より上になる順に並べる。その中では新しい順。
export function sortCommits(commits) {
  const bySha = new Map(commits.map(c => [c.sha, c]));
  const children = new Map(commits.map(c => [c.sha, 0]));
  for (const c of commits)
    for (const p of c.parents)
      if (children.has(p)) children.set(p, children.get(p) + 1);
  const ready = commits.filter(c => children.get(c.sha) === 0);
  const result = [];
  while (ready.length) {
    let best = 0;
    for (let i = 1; i < ready.length; i++)
      if (ready[i].date > ready[best].date) best = i;
    const [c] = ready.splice(best, 1);
    result.push(c);
    for (const p of c.parents) {
      if (!children.has(p)) continue;
      children.set(p, children.get(p) - 1);
      if (children.get(p) === 0) ready.push(bySha.get(p));
    }
  }
  return result;
}

// 各行の点の列と、上半分・下半分の線 [開始列, 終了列] を返す。
export function layout(commits) {
  const lanes = []; // 列ごとの「次に来るコミット」
  const free = () => {
    const i = lanes.indexOf(null);
    return i < 0 ? lanes.length : i;
  };
  return commits.map(c => {
    let col = lanes.indexOf(c.sha);
    if (col < 0) col = free();
    const top = [];
    const bottom = [];
    lanes.forEach((sha, i) => {
      if (sha === null) return;
      if (sha === c.sha) {
        top.push([i, col]);
        lanes[i] = null;
      } else {
        top.push([i, i]);
        bottom.push([i, i]);
      }
    });
    lanes[col] = null;
    c.parents.forEach((p, n) => {
      let j = n === 0 ? col : lanes.indexOf(p);
      if (j < 0) j = free();
      lanes[j] = p;
      bottom.push([col, j]);
    });
    while (lanes.length && lanes[lanes.length - 1] === null) lanes.pop();
    return { commit: c, col, top, bottom };
  });
}
