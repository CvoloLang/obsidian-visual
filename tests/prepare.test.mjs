import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareDiagram, prepareVaultDiagram, resolveFormat } from '../src/prepare.ts';

test('Book JSON and TOML fences resolve to the same canonical document', () => {
  assert.equal(resolveFormat('{"title":"Memory"}', '```diagram json'), 'json');
  assert.equal(resolveFormat('title = "Memory"', '```diagram toml'), 'toml');
  assert.equal(resolveFormat('title = "Memory"'), 'toml');
  assert.deepEqual(JSON.parse(prepareDiagram('title = "Memory"', 'toml', {})),
    JSON.parse(prepareDiagram('{"title":"Memory"}', 'json', {})));
});

test('bundled style libraries merge with local styles and prefer TOML', () => {
  const source = '{"styleLibrary":"memory","styles":{"cell":{"stroke":"#123456"}}}';
  const libraries = { 'memory.toml': '[styles.cell]\nfill = "#abcdef"\n',
    'memory.json': '{"styles":{"cell":{"fill":"#000000"}}}' };
  assert.deepEqual(JSON.parse(prepareDiagram(source, 'json', libraries)),
    { styles: { cell: { fill: '#abcdef', stroke: '#123456' } } });
});

test('untrusted library names and documents are rejected', () => {
  assert.throws(() => prepareDiagram('{"styleLibrary":"../memory"}', 'json', {}), /invalid style name/);
  assert.throws(() => prepareDiagram('{"styleLibrary":"missing"}', 'json', {}), /missing style library/);
  assert.throws(() => prepareDiagram('{"__proto__":{}}', 'json', {}), /reserved property/);
  assert.throws(() => prepareDiagram('{"styleLibrary":"bad"}', 'json', {'bad.json':'{"styles":{},"script":"x"}'}), /requires a styles table/);
});

test('custom libraries override same-name bundled files, with TOML priority', async () => {
  const source = '{"styleLibrary":"memory"}';
  const bundled = { 'memory.toml': '[styles.cell]\nfill = "#000000"' };
  const reads = [];
  const result = await prepareVaultDiagram(source, 'json', bundled, async key => {
    reads.push(key);
    return '[styles.cell]\nfill = "#abcdef"';
  });
  assert.equal(JSON.parse(result).styles.cell.fill, '#abcdef');
  assert.deepEqual(reads, ['memory.toml']);
});

test('no file lookup for diagrams without libraries or invalid references', async () => {
  const unexpected = async () => assert.fail('Unexpected file lookup');
  assert.equal(await prepareVaultDiagram('{"title":"Memory"}', 'json', {}, unexpected), '{"title":"Memory"}');
  await assert.rejects(prepareVaultDiagram('{"styleLibrary":"../memory"}', 'json', {}, unexpected), /invalid style name/);
});

test('custom invalid data is reported instead of silently falling back', async () => {
  await assert.rejects(prepareVaultDiagram('{"styleLibrary":"memory"}', 'json',
    { 'memory.toml': '[styles.cell]\nfill = "#000000"' }, async () => 'script = "bad"'), /requires a styles table/);
});

test('CVIS fences compile to interactive runtime JSON with or without section metadata', async () => {
  const source = 'diagram "Counter" { slider count = 1 in 0..5; metric { code = formatNumber(count); } }';
  assert.equal(resolveFormat(source, '\x60\x60\x60diagram cvis'), 'cvis');
  assert.equal(resolveFormat(source, '\x60\x60\x60diagram'), 'cvis');
  assert.equal(resolveFormat('// comment\n' + source), 'cvis');
  assert.equal(resolveFormat(source), 'cvis');
  assert.equal(resolveFormat(source, '\x60\x60\x60diagram toml'), 'toml');
  const prepared = await prepareVaultDiagram(source, 'cvis', {}, async () => assert.fail('Unexpected vault lookup'));
  const { materializeDiagram } = await import('@cvolo/visuals');
  assert.equal(JSON.parse(materializeDiagram(prepared,{count:4})).body.code,'4');
  assert.throws(() => prepareDiagram('diagram "Invalid" { node { title = missing; } }','cvis',{}), /Unknown variable missing/);
});

test('portable fence aliases preserve explicit format selection', () => {
  const source = 'diagram "Counter" { metric { title = "Value"; } }';
  assert.equal(resolveFormat(source, '~~~diagram format=CVIS'), 'cvis');
  assert.equal(resolveFormat(source, '> ```diagram format=json'), 'json');
  assert.equal(resolveFormat(source, '```diagram format=toml'), 'toml');
  assert.throws(() => resolveFormat(source, '```diagram yaml'), /expected diagram/);
});

test('CVIS 0.3.0 compiles shared controls, explicit steps and dynamic edges', async () => {
  const source = `diagram "Shared connection"
{
    control count "Count": number
    {
        min = 0;
        max = 10;
        step = 0.5;
        default = 2;
    }

    shared = { scope = "test-counter"; controls = ["count"]; };
    edges = count > 0 ? [{ from = "first"; to = "second"; arrow = false; }] : [];

    row
    {
        node first { title = "First"; }
        node second { title = formatNumber(count); }
    }
}`;
  const prepared = prepareDiagram(source, 'cvis', {});
  const document = JSON.parse(prepared);
  assert.equal(document.controls[0].step, 0.5);
  assert.deepEqual(document.shared, { scope: 'test-counter', controls: ['count'] });
  const { materializeDiagram } = await import('@cvolo/visuals');
  assert.equal(JSON.parse(materializeDiagram(prepared, { count: 2.5 })).edges[0].arrow, false);
  assert.equal(JSON.parse(materializeDiagram(prepared, { count: 0 })).edges.length, 0);
});
