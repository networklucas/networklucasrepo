import 'server-only';
import {openaiConfigured,reserve,budgetStatus} from './budget';
import {runGemini,runOpenAI,recoverable,ProviderError} from './providers';
import {withFallback} from './orchestration';
import type {Message,ChatEvent} from './types';

/** Shared by chat, memory and problem paths. Never exposes drafts. */
export function modelGenerator(options:{confidential:boolean;deep:boolean;signal:AbortSignal;initialGeminiOnly?:boolean}){
 return async(instructions:string,messages:Message[],maxOutput:number)=>{
  const {signal,deep,confidential}=options;signal.throwIfAborted();let candidate='',model:string|undefined;
  const reason='Gemini ativo. Sol ainda não foi configurado.';
  const primary=!options.initialGeminiOnly&&openaiConfigured()?async(onText:(text:string)=>void)=>{
   let hold;try{hold=await reserve(instructions+messages.map(m=>m.content).join('\n'),maxOutput);}catch{throw new ProviderError('BUDGET_UNAVAILABLE');}if(!hold)throw new ProviderError('credit_balance_exhausted');
   try{const result=await runOpenAI({instructions,messages,maxOutput,deep,signal,onText});if(result.cost!==undefined)await hold.settle(result.cost);model=process.env.OPENAI_MODEL||'gpt-6.1-sol';}catch(e){const status=(e as {status?:number}).status;if(status&&[400,401,403,404,429].includes(status))await hold.settle(0);throw e;}
  }:undefined;
  let safePrimary=primary;
  if(primary){try{if(!(await budgetStatus()).available)safePrimary=undefined;}catch{safePrimary=undefined;}}
  const emit=(event:ChatEvent)=>{if(event.type==='delta')candidate+=event.text;else if(event.type==='reset')candidate='';};
  await withFallback({primary:safePrimary,backup:process.env.GEMINI_API_KEY?async onText=>{const result=await runGemini({instructions,messages,maxOutput,deep,signal,onText,onReset:()=>{candidate='';},initialOnly:options.initialGeminiOnly});model=result.model;}:undefined,confidential,reason,signal,retryable:recoverable,emit});
  signal.throwIfAborted();return {text:candidate,model};
 };
}
