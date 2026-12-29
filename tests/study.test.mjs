import test from 'node:test';
import assert from 'node:assert/strict';
import { mathAnswer } from '../src/study/math.ts';
import { respond } from '../src/study/lessons.ts';

test('calculator handles precedence, percentages and equations', () => {
  assert.equal(mathAnswer('2 + 3 * 4', false), 'Answer: 14');
  assert.equal(mathAnswer('12% of 600', false), 'Answer: 72');
  assert.equal(mathAnswer('3(2x − 4) = 18', false), 'Answer: x = 5');
  assert.match(mathAnswer('5 / 0', true), /undefined/);
  assert.equal(mathAnswer('What is photosynthesis?', true), undefined);
});

test('local topic quiz checks the follow-up answer', () => {
  const q = respond('Quiz me on photosynthesis', 'Homework helper', true);
  assert.match(q.answer, /What gas/);
  assert.match(respond('Oxygen', 'Quiz mode', true, q).answer, /Correct!/);
});
