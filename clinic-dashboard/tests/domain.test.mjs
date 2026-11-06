import test from 'node:test';
import assert from 'node:assert/strict';
import {validSlot,slotKeys,metrics,phone} from '../lib/domain.mjs';
const before=Date.parse('2026-10-01T00:00:00Z');
test('clinic slots follow Eastern daylight saving, not a fixed UTC offset',()=>{
 assert.equal(validSlot('2026-10-05T13:00:00Z','new_patient',before),true);
 assert.equal(validSlot('2026-11-05T14:00:00Z','new_patient',before),true);
 assert.equal(validSlot('2026-11-05T13:00:00Z','new_patient',before),false);
});
test('closed days, last appointment duration, and slot alignment are enforced',()=>{
 assert.equal(validSlot('2026-11-08T15:00:00Z','new_patient',before),false);
 assert.equal(validSlot('2026-11-07T17:40:00Z','follow_up',before),true);
 assert.equal(validSlot('2026-11-07T17:40:00Z','new_patient',before),false);
 assert.equal(validSlot('2026-11-05T14:05:00Z','new_patient',before),false);
 assert.equal(validSlot('2026-11-05T14:00:00','new_patient',before),false);
});
test('overlapping appointment types share database lock slots',()=>{
 const a=slotKeys('2026-11-05T14:00:00Z','new_patient');
 const b=slotKeys('2026-11-05T14:20:00Z','follow_up');
 assert.equal(a.some(x=>b.includes(x)),true);
 assert.equal(a.includes('2026-11-05T14:30:00.000Z'),false);
});
test('unknown conversion is not displayed as zero and bookings need evidence',()=>{
 const unknown=metrics([],[],[]);assert.equal(unknown.conversion,null);assert.equal(unknown.avgDuration,null);
 const calls=[{id:'a',status:'done',intent:'booking',duration:60},{id:'b',status:'done',intent:'booking',duration:120}];
 const result=metrics(calls,[{status:'confirmed',conversation_id:'a'}],[{status:'New',conversation_id:'b'}]);
 assert.equal(result.conversion,.5);assert.equal(result.conversionDenominator,2);assert.equal(result.avgDuration,90);assert.equal(result.escalation,.5);
});
test('phone normalization requires a country code',()=>{
 assert.equal(phone('+1 (202) 555-0142'),'+12025550142');
 assert.throws(()=>phone('2025550142'));assert.throws(()=>phone('not a number'));
});
