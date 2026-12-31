import assert from 'node:assert/strict';
import test from 'node:test';
import { toCsv } from '../src/csv.js';

test('a name that starts like a formula is written as text', () => {
  for (const name of ['=HYPERLINK("http://example.com")', '+1+1', '-1+1', '@SUM(A1)', '\t=1+1']) {
    const [cell] = toCsv([[name]]).replace(/^"/, '').split('\r\n');
    assert.ok(cell.startsWith("'"), `${JSON.stringify(name)} became ${cell}`);
  }
});

test('commas, quotes and line breaks stay inside their cell', () => {
  assert.equal(toCsv([['Rao, Vikram', 'the "big" room', 'two\nlines']]), '"Rao, Vikram","the ""big"" room","two\nlines"');
});

test('numbers stay numbers, also negative ones', () => {
  assert.equal(toCsv([[1, -2.5, 'Zoë'], [3, 4, 'दीया']]), '1,-2.5,Zoë\r\n3,4,दीया');
});
