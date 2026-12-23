/** How well the home screen search reads conditions: `npx tsx training/evaluate_search.ts [dev|test]`. */
import { readFileSync } from 'node:fs';
import { constraintsOf } from '../server/engine/search';

export function score(set: 'dev' | 'test') {
  const rows = readFileSync(new URL(`./data/search-${set}.jsonl`, import.meta.url), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const wrong = rows.flatMap(row => {
    const read = constraintsOf(row.q);
    const got = { environment: read.environment || null, cheap: read.cheap, team: read.team || null };
    return got.environment === row.environment && got.cheap === row.cheap && got.team === row.team ? [] : [{ q: row.q, got }];
  });
  return { total: rows.length, right: rows.length - wrong.length, wrong };
}

if (process.argv[1]?.endsWith('evaluate_search.ts')) {
  const result = score(process.argv[2] === 'test' ? 'test' : 'dev');
  console.log(`${result.right}/${result.total} sentences read correctly`);
  for (const miss of result.wrong) console.log(' ', miss.q, JSON.stringify(miss.got));
}
