// Imported only by server services. A key alone can never enable paid dispatch.
import { DomainError } from './domain';
import { z } from 'zod';
const localDemoQuotaSchema=z.object({userId:z.string().min(1).max(100),startsAt:z.iso.datetime(),expiresAt:z.iso.datetime()}).strict();
// Explicit, short-lived operator setting for one synthetic learner; never production.
export function hourlyAttemptLimit(userId:string,time:Date,env:Readonly<Record<string,string|undefined>>=process.env):5|10 {
 if(env.NODE_ENV!=='development'||env.ENABLE_SYNTHETIC_PILOT!=='true'||env.AI_MODE!=='groq'||!env.LOCAL_DEMO_QUOTA)return 5;
 try {
  const window=localDemoQuotaSchema.parse(JSON.parse(env.LOCAL_DEMO_QUOTA));
  const start=Date.parse(window.startsAt),end=Date.parse(window.expiresAt),now=time.getTime();
  return window.userId===userId&&end>start&&end-start<=2*3600000&&now>=start&&now<end?10:5;
 }catch{return 5;}
}
export const AI_LIMITS = { bytes: 2 * 1024 * 1024, pages: 10, text: 20000, candidates: 40, parserMs: 8000, totalMs: 45000, providerMs: 12000, resourceSearchMs: 20000, outputBytes: 100000 } as const;
export function mockConfiguration() {
 if(process.env.NODE_ENV==='production'||process.env.AI_MODE!=='mock')throw new DomainError('AI_DISABLED','Only explicitly configured local mock processing is available. Paid AI is disabled.',503);
 const secret=signingSecret();
 if(!process.env.AI_BUDGET_ID)throw new DomainError('FUNDING_STOP','Configure the shared mock budget before processing.',503);
 return {secret,budgetId:process.env.AI_BUDGET_ID};
}
export function signingSecret(){
 const secret=process.env.AI_SIGNING_SECRET;
 if(!secret||secret.length<32)throw new DomainError('AI_CONFIGURATION','Configure a server signing secret of at least 32 characters.',503);
 return secret;
}
