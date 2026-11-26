import test from 'node:test';
import assert from 'node:assert/strict';
import {readings,editorialChunks} from '../src/lib/editorial';
import {concepts} from '../src/lib/concepts';
import {selectContext} from '../src/lib/context-selection';

test('recent readings preserve original entries and have unique sources and valid topics',()=>{
 const oldIds=['metodos','escolhas','riscos','aprendizado','experimentos'];
 const topics=new Set(concepts.map(concept=>concept.category));
 assert.equal(new Set(readings.map(r=>r.id)).size,readings.length);
 assert.equal(new Set(readings.map(r=>r.url)).size,readings.length);
 assert.ok(oldIds.every(id=>readings.some(r=>r.id===id)));
 assert.equal(readings.filter(r=>r.reviewedAt==='2026-11-26').length,8);
 assert.deepEqual(readings.map(r=>r.publishedAt),readings.map(r=>r.publishedAt).sort().reverse());
 for(const r of readings){
  assert.ok(topics.has(r.topic));
  assert.match(r.url,/^https:\/\/www\.productgurus\.com\.br\/p\//);
  assert.ok(r.publishedAt<=r.reviewedAt);
  assert.ok(r.summary&&r.exercise&&r.limit);
 }
 assert.equal(editorialChunks().length,readings.length);
});

test('a curated MVP source can be retrieved and attributed in the copilot without books',()=>{
 const result=selectContext('MVP Nubank Tamiris piloto',[],{chunks:[],df:{},averageLength:1});
 const source=result.sources.find(s=>s.reference==='mvp-promessa-minima');
 assert.equal(source?.kind,'editorial');
 assert.equal(source?.url,'https://www.productgurus.com.br/p/seu-mvp-deu-errado-ou-nunca-foi-testado');
 assert.equal(source?.publishedAt,'2026-11-24');
 assert.equal(source?.reviewedAt,'2026-11-26');
 assert.match(result.text,/Exercício proposto pela Bússola/);
});
