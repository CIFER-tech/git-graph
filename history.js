// 全ブランチの履歴を少しずつ読み込む
import { sortCommits } from './graph.js';

export class History {
  // fetchPage(sha): sha から過去へたどったコミットの配列を返す
  constructor(heads, fetchPage) {
    this.heads = heads;
    this.fetchPage = fetchPage;
    this.commits = new Map();
  }

  async load(sha) {
    for (const c of await this.fetchPage(sha)) this.commits.set(c.sha, c);
  }

  async start() {
    for (const sha of this.heads)
      if (!this.commits.has(sha)) await this.load(sha);
  }

  // まだ読んでいない親。bound はその親の日時の上限（子の日時）。
  pending() {
    const result = new Map();
    for (const c of this.commits.values())
      for (const p of c.parents)
        if (!this.commits.has(p))
          result.set(p, Math.min(c.date, result.get(p) ?? Infinity));
    return [...result].map(([sha, bound]) => ({ sha, bound }))
      .sort((a, b) => b.bound - a.bound);
  }

  async more() {
    const [next] = this.pending();
    if (next) await this.load(next.sha);
  }

  // 後から読む分が割り込まない範囲だけを返す
  visible() {
    const limit = this.pending()[0]?.bound ?? -Infinity;
    return sortCommits([...this.commits.values()].filter(c => c.date >= limit));
  }
}
