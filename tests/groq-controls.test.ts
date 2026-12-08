import { expect,it } from 'vitest';
import { configurationVersion,groqConfigurationSchema } from '../src/lib/ai-execution';
import { syntheticGroqConfiguration, syntheticWorkflowConfiguration } from './fixtures/groq-configuration';
import { hourlyAttemptLimit } from '../src/lib/ai-config';
const demoWindow={userId:'synthetic-learner',startsAt:'2026-12-08T14:00:00.000Z',expiresAt:'2026-12-08T15:30:00.000Z'};
const demoEnvironment={NODE_ENV:'development',ENABLE_SYNTHETIC_PILOT:'true',AI_MODE:'groq',LOCAL_DEMO_QUOTA:JSON.stringify(demoWindow)};
it('local demo quota gives only the named learner ten attempts during the bounded window',()=>{
 expect(hourlyAttemptLimit('synthetic-learner',new Date(demoWindow.startsAt),demoEnvironment)).toBe(10);
 expect(hourlyAttemptLimit('other-learner',new Date(demoWindow.startsAt),demoEnvironment)).toBe(5);
});
it.each([
 {NODE_ENV:'production'},{NODE_ENV:'test'},{ENABLE_SYNTHETIC_PILOT:'false'},{AI_MODE:'mock'},
 {LOCAL_DEMO_QUOTA:undefined},{LOCAL_DEMO_QUOTA:'invalid'},
 {LOCAL_DEMO_QUOTA:JSON.stringify({...demoWindow,expiresAt:'2026-12-09T15:30:00.000Z'})},
 {LOCAL_DEMO_QUOTA:JSON.stringify({...demoWindow,limit:100})},
])('local demo quota fails closed for unsupported configuration %j',change=>{
 expect(hourlyAttemptLimit('synthetic-learner',new Date(demoWindow.startsAt),{...demoEnvironment,...change})).toBe(5);
});
it('local demo quota restores five at expiry and cannot start early',()=>{
 for(const time of [new Date(Date.parse(demoWindow.startsAt)-1),new Date(demoWindow.expiresAt),new Date(Date.parse(demoWindow.expiresAt)+1)])expect(hourlyAttemptLimit('synthetic-learner',time,demoEnvironment)).toBe(5);
});
it('GR-01 / R11: fixed model, confirmed free account and synthetic scope are mandatory',()=>{
 const config=syntheticGroqConfiguration();
 for(const changes of [{model:'gemini-flash-latest'},{freePlanConfirmed:false},{dataScope:'real-cvs'},{ceilingRequests:0},{unknown:true}])expect(groqConfigurationSchema.safeParse({...config,...changes}).success).toBe(false);
});
it('GR-02 / R03/R11: notice, allowance, expiry and request limits bind consent and operations',()=>{
 const config=syntheticGroqConfiguration();const version=configurationVersion(config);
 for(const changes of [{ceilingRequests:10},{privacyNotice:config.privacyNotice+' Changed.'},{maxOutputTokens:2048},{expiresAt:new Date(Date.now()+7200000).toISOString()}])expect(configurationVersion({...config,...changes})).not.toBe(version);
});
it('GR-03 / R03/R11: connected workflow approval binds its exact notice and permits no paid native-tool fallback',()=>{
 const config=syntheticWorkflowConfiguration();expect(groqConfigurationSchema.safeParse(config).success).toBe(true);
 expect(configurationVersion(config)).not.toBe(configurationVersion(syntheticGroqConfiguration()));
 for(const change of [{maximumCharge:1},{freeNativeToolsConfirmed:false},{approvalReference:''},{approvedNoticeSha256:'0'.repeat(64)},{maxReportedToolCalls:0}])expect(groqConfigurationSchema.safeParse({...config,workflow:{...config.workflow,...change}}).success).toBe(false);
 expect(groqConfigurationSchema.safeParse({...config,privacyNotice:config.privacyNotice+' Changed.'}).success).toBe(false);
});
it('GR-04: native browser allowance defaults to six, rejects seven and changes the configuration binding',()=>{
 const config=syntheticWorkflowConfiguration();
 expect(config.workflow!.maxReportedToolCalls).toBe(6);
 const {maxReportedToolCalls:omitted,...workflow}=config.workflow!;void omitted;
 expect(groqConfigurationSchema.parse({...config,workflow}).workflow!.maxReportedToolCalls).toBe(6);
 expect(groqConfigurationSchema.safeParse({...config,workflow:{...workflow,maxReportedToolCalls:7}}).success).toBe(false);
 expect(configurationVersion(config)).not.toBe(configurationVersion({...config,workflow:{...workflow,maxReportedToolCalls:2}}));
});
