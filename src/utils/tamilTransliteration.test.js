import test from 'node:test';
import assert from 'node:assert/strict';
import { transliterateTamilText } from './tamilTransliteration.js';

test('transliterates Latin finance notes while preserving identifiers and numbers', () => {
  assert.equal(transliterateTamilText('vanakkam'), 'வணக்கம்');
  assert.equal(transliterateTamilText('loan 12345'), 'லோன் 12345');
  assert.equal(transliterateTamilText('TN09AB1234'), 'TN09AB1234');
  assert.equal(transliterateTamilText('வணக்கம்'), 'வணக்கம்');
});
