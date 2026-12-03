import test from 'node:test';
import assert from 'node:assert/strict';
import {readings,editorialChunks} from '../src/lib/editorial';
import {concepts} from '../src/lib/concepts';
import {selectContext} from '../src/lib/context-selection';

function validDate(value:string){
 return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
}

test('the active catalog has at most 20 readings with unique IDs, canonical sources and valid topics and dates',()=>{
 const topics=new Set(concepts.map(concept=>concept.category));
 assert.ok(readings.length>0 && readings.length<=20);
 assert.equal(new Set(readings.map(r=>r.id)).size,readings.length);
 assert.equal(new Set(readings.map(r=>r.url)).size,readings.length);
 assert.deepEqual(readings.map(r=>r.publishedAt),readings.map(r=>r.publishedAt).sort().reverse());
 for(const r of readings){
  assert.ok(topics.has(r.topic),r.id);
  assert.match(r.url,/^https:\/\/www\.productgurus\.com\.br\/p\/[a-z0-9-]+$/);
  assert.ok(validDate(r.publishedAt) && validDate(r.reviewedAt) && r.publishedAt<=r.reviewedAt,r.id);
  assert.ok(r.summary.trim() && r.exercise.trim() && r.limit.trim() && r.keywords.trim(),r.id);
 }
 assert.equal(editorialChunks().length,readings.length);
});

test('each active reading can be discovered and attributed without books',()=>{
 for(const reading of readings){
  const result=selectContext(reading.title,[],{chunks:[],df:{},averageLength:1});
  const source=result.sources.find(s=>s.reference===reading.id);
  assert.equal(source?.kind,'editorial',reading.id);
  assert.equal(source?.url,reading.url);
  assert.equal(source?.publishedAt,reading.publishedAt);
  assert.equal(source?.reviewedAt,reading.reviewedAt);
  assert.ok(result.text.includes('Exercício proposto pela Bússola: '+reading.exercise),reading.id);
 }
});
