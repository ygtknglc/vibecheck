import test from 'node:test';
import assert from 'node:assert/strict';
import { intersectAvailability, parseTime, pollWinner, upcomingDay } from '../src/lib/planning';
test('all members and multiple intervals determine the common time', () => {
  assert.deepEqual(intersectAvailability([[{ start: 14, end: 16 }, { start: 18, end: 23 }], [{ start: 15, end: 21 }], [{ start: 19.5, end: 24 }]]), [{ start: 19.5, end: 21 }]);
  assert.deepEqual(intersectAvailability([[{ start: 18, end: 19 }], [{ start: 19, end: 22 }]]), []);
  assert.deepEqual(intersectAvailability([[{ start: 18, end: 22 }], []]), []);
});
test('lower-voted selection cannot override the leader', () => {
  const ideas = [{ id: 'a', votedBy: ['one', 'two'] }, { id: 'b', votedBy: ['one'] }];
  assert.equal(pollWinner(ideas, 'b')?.id, 'a');
  assert.equal(pollWinner([...ideas, { id: 'c', votedBy: ['one', 'two'] }], 'c')?.id, 'c');
  assert.equal(pollWinner([]), undefined);
});
test('half hours and next dates are handled without fixed calendar labels', () => {
  assert.equal(parseTime('18:30'), 18.5); assert.ok(Number.isNaN(parseTime('24:30')));
  const current = new Date(2026, 9, 18); assert.ok(upcomingDay(0, current) > current);
});
