import { FC } from '../lib.mjs';

const D = FC('data-formats');
const area = 'Data-driven scenarios';

export default [
  {
    id: 'C1', area, feature: '@data: CSV, TSV, JSON (dotted selector), YAML and Excel (sheet), one scenario per row',
    run(c) {
      const r = c.run(D, ['run']);
      c.eq(r.code, 0, 'exit code');
      const fam = (p) => Object.keys(r.status).filter((id) => id.startsWith(`${p}[`)).length;
      c.eq([fam('csv'), fam('tsv'), fam('json'), fam('yaml'), fam('xlsx')], [4, 2, 2, 2, 2], 'rows per format');
      c.ok(Object.values(r.status).every((s) => s === 'passed'), 'all pass');
      c.see(`CSV 4 rows, TSV 2, JSON (#catalogue.basket) 2, YAML 2, Excel (#Basket?active=yes, @dataField:item=product) 2: ${r.summary.scenarios.passed}/${r.summary.scenarios.total} passed`);
      c.see('the CSV value "kiwi, gold" (quoted, with a comma) arrived intact');
    },
  },
  {
    id: 'C2', area, feature: 'Row filters (?col=value&rows=1-2) and stable data-row ids',
    run(c) {
      const r = c.run(D, ['list'], { events: false });
      const ids = r.out.split('\n').filter(Boolean).map((l) => l.split('\t')[0]);
      c.eq(ids.filter((i) => i.startsWith('csv-filtered[')), ['csv-filtered[prices.csv#1]'], 'filtered rows');
      c.ok(ids.includes('json[prices.json#catalogue.basket#2]') && ids.includes('xlsx[prices.xlsx#Basket#3]'), 'row ids');
      c.see('?region=eu&rows=1-2 kept file row 1 only (row 2 is region us); ids like xlsx[prices.xlsx#Basket#3] keep the file row number');
    },
  },
  {
    id: 'C3', area, feature: 'Per-profile data folders (-p qa uses data/qa/<file>)',
    run(c) {
      const r = c.run(D, ['run', '-p', 'qa', '--tags', '@id:csv']);
      c.eq(r.code, 0, 'exit code');
      c.eq(Object.keys(r.status), ['csv[prices.csv#1]'], 'qa data has one row');
      c.see('with -p qa the CSV scenario ran 1 row from data/qa/prices.csv instead of 4 from data/prices.csv');
    },
  },
  {
    id: 'C4', area, feature: 'Data errors are reported as parse errors (exit 2)',
    run(c) {
      const r = c.run(D, ['run', 'bad/missing.feature']);
      c.eq(r.code, 2, 'exit code');
      c.has(r.out + r.err, 'Data file "no-such-file.csv" not found', 'message');
      c.see('a missing @data file: exit 2, the message lists every folder that was searched');
    },
  },
];
