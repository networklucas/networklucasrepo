import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {NextRequest} from 'next/server';
import {POST} from '../src/app/api/chat/route';
import {VALIDATION_LIMIT} from '../src/lib/grounding';
import type {ChatEvent} from '../src/lib/types';

const initial='gemini-3.5-flash-lite';
const fallback='gemini-3.1-flash-lite';
const approved=JSON.stringify({supported:true,issues:[]});
const rejected=JSON.stringify({supported:false,issues:['Revise a afirmação.']});
const finalText='RICE combina alcance, impacto, confiança e esforço [S1, S2, S1].';
type Attempt={model:string;text:string;complete?:boolean};

async function chat(t:TestContext,attempts:Attempt[],initialGeminiOnly?:true){
 const originalEnv=process.env;
 process.env={...originalEnv,GEMINI_API_KEY:'fixture-key',GEMINI_MODELS:initial+','+fallback,OPENAI_ENABLED:'false'};
 t.after(()=>{process.env=originalEnv;});
 t.mock.method(console,'info',()=>{});
 t.mock.method(console,'warn',()=>{});
 const called:string[]=[];
 t.mock.method(globalThis,'fetch',async (input:RequestInfo|URL,init?:RequestInit)=>{
  const request=new Request(input,init);
  assert.equal(new URL(request.url).hostname,'generativelanguage.googleapis.com');
  const body=await request.json();
  const attempt=attempts[called.length];
  called.push(body.model);
  assert.ok(attempt,'Unexpected provider call');
  assert.equal(body.model,attempt.model);
  const events:unknown[]=[{event_type:'step.delta',index:0,delta:{type:'text',text:attempt.text}}];
  if(attempt.complete!==false)events.push({event_type:'interaction.completed',interaction:{id:'fixture',status:'completed'}});
  return new Response(events.map(event=>'data: '+JSON.stringify(event)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
 });
 const request=new NextRequest('https://fixture.example/api/chat',{
  method:'POST',body:JSON.stringify({message:'O que é RICE e como é calculado?',initialGeminiOnly})
 });
 const response=await POST(request);
 assert.equal(response.status,200);
 const events=(await response.text()).trim().split('\n').map(line=>JSON.parse(line) as ChatEvent);
 assert.deepEqual(called,attempts.map(attempt=>attempt.model));
 return events.filter(event=>event.type!=='phase'&&event.type!=='heartbeat');
}

test('chat publishes only the approved answer, grouped sources and its model',async t=>{
 const events=await chat(t,[{model:initial,text:finalText},{model:initial,text:approved}]);
 assert.deepEqual(events.map(e=>e.type),['delta','sources','done']);
 assert.deepEqual(events[0],{type:'delta',text:finalText});
 assert.deepEqual(events[1].type==='sources'&&events[1].sources.map(s=>s.id),['S1','S2']);
 assert.deepEqual(events[2],{type:'done',model:initial});
});

test('chat publishes only the revision model after a partial fallback during revision',async t=>{
 const events=await chat(t,[
  {model:initial,text:'Rascunho rejeitado [S1].'},{model:initial,text:rejected},
  {model:initial,text:'Rascunho interrompido',complete:false},{model:fallback,text:finalText},
  {model:initial,text:approved}
 ]);
 assert.deepEqual(events.map(e=>e.type),['delta','sources','done']);
 assert.deepEqual(events[0],{type:'delta',text:finalText});
 assert.deepEqual(events[2],{type:'done',model:fallback});
});

test('chat replaces an unparseable verdict with the public limitation',async t=>{
 const events=await chat(t,[{model:initial,text:finalText},{model:initial,text:'veredito inválido'}]);
 assert.deepEqual(events,[{type:'delta',text:VALIDATION_LIMIT},{type:'sources',sources:[]},{type:'done'}]);
});

test('chat rejects an unknown ID inside a citation group even if the reviewer approves',async t=>{
 const invalid='Resposta [S1, S999].';
 const events=await chat(t,[
  {model:initial,text:invalid},{model:initial,text:approved},
  {model:initial,text:invalid},{model:initial,text:approved}
 ]);
 assert.deepEqual(events,[{type:'delta',text:VALIDATION_LIMIT},{type:'sources',sources:[]},{type:'done'}]);
});

test('production diagnostic does not call secondary models when validation is interrupted',async t=>{
 const events=await chat(t,[{model:initial,text:finalText},{model:initial,text:'veredito parcial',complete:false}],true);
 assert.deepEqual(events.map(e=>e.type),['error']);
});
