import {test} from 'node:test';import assert from 'node:assert/strict';import {groups,groupDates,CHECKED} from '../dist/saudi.mjs';
const get=id=>groups.find(g=>g.id===id);
test('verified periodic rules and rollover',()=>{assert.equal(groupDates(get('salary'),CHECKED)[0][0],'2027-01-27');assert.equal(groupDates(get('social'),CHECKED)[0][0],'2027-01-01');assert.equal(groupDates(get('pension'),CHECKED)[0][2],'منشور');assert.equal(groupDates(get('citizen'),'2027-04-01')[0][0],'2027-04-11');assert.equal(groupDates(get('citizen'),'2027-09-01')[0][0],'2027-09-09')});
test('school dates expire without extrapolation and religious dates withheld',()=>{assert.equal(groupDates(get('school'),CHECKED)[0][0],'2027-01-08');assert.equal(groupDates(get('school'),'2027-08-23').length,0);assert.equal(groupDates(get('religious'),CHECKED).length,0);assert.equal(groupDates(get('national'),CHECKED)[0][0],'2027-02-22');assert.ok(groups.every(g=>g.url.startsWith('https://')))});

test('salary weekends use a labeled estimate and official pension override replaces its cycle',()=>{
 assert.deepEqual(groupDates(get('salary'),'2027-02-01')[0].slice(0,3),['2027-02-28','رواتب موظفي الدولة','دوري تقديري']);
 assert.equal(groupDates(get('salary'),'2027-08-01')[0][0],'2027-08-26');
 const pension=groupDates(get('pension'),'2026-12-31',2);
 assert.equal(pension[0][0],'2026-12-31');
 assert.match(pension[0][3].url,/gosi\.gov\.sa/);
 assert.equal(pension.some(([date])=>date==='2027-01-01'),false);
 assert.equal(groupDates(get('pension'),'2027-01-01')[0][0],'2027-02-01');
});
