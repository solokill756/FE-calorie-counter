import { readdirSync, readFileSync } from 'fs';
import { join, relative, sep } from 'path';

const source = join(__dirname, '../..');
const files = readdirSync(source, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name))
  .map((name) => relative(source, join(source, name)).split(sep).join('/'))
  .filter((name) => name !== 'components/ui.tsx');
const read = (name: string) => readFileSync(join(source, name), 'utf8');

test('only ui.tsx holds colours', () => {
  expect(files.length).toBeGreaterThan(100);
  const colour = /#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b|\brgba?\(/i;
  expect(files.filter((name) => name !== 'components/__tests__/colours.test.ts' && colour.test(read(name)))).toEqual([]);
});

test('texts and text fields come from ui.tsx, which knows the font', () => {
  const imported = /import \{[^}]*\b(?:Text|TextInput)\b[^}]*\} from 'react-native'/;
  expect(files.filter((name) => !name.includes('__tests__') && imported.test(read(name)))).toEqual([]);
});
