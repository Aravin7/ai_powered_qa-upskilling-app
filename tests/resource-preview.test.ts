import { describe, expect, it } from 'vitest';
import { mockResearchOutput, resourcePreviewRequestSchema, validateMockResourcePreview, validateResearchEnvelope } from '../src/lib/resource-preview';
import { createGroqProvider } from '../src/lib/groq-provider';
import { GROQ_MODEL } from '../src/lib/ai-execution';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResourcePreviews } from '../src/components/resource-previews';
import { PathwayExplorer } from '../src/components/pathway-explorer';
import { capabilityLibrary, type PathwaySuggestion } from '../src/lib/pathways';
import { demoState } from '../src/lib/domain';
const context={pathwayId:'direction-1',pathwayTitle:'Synthetic QA direction',topicId:'ci',topicTitle:'Continuous integration'};
describe('T15 resource preview contracts - synthetic only, no network',()=>{
 it('RP-01: preserves a grounded pair but labels every mock check synthetic, with no professional review',()=>{
  const envelope=validateResearchEnvelope(mockResearchOutput({kind:'resource_research',phase:'search',context}));
  const selection=mockResearchOutput({kind:'resource_research',phase:'select',context,candidates:envelope.candidates});
  const pair=validateMockResourcePreview(context,envelope,selection);
  expect(pair.resources).toHaveLength(2);expect(pair.resources.every(resource=>resource.reviewStatus==='synthetic_only')).toBe(true);
  expect(pair.professionalReview).toBeNull();
 });
 it('RP-02: mock page checks cannot be used as verification for real websites',()=>{
  const response=mockResearchOutput({kind:'resource_research',phase:'search',context}) as {results:{url:string}[];sources:{url:string}[]};
  response.results[0].url='https://docs.real-publisher.org/ci';response.sources[0].url=response.results[0].url;
  const envelope=validateResearchEnvelope(response);
  expect(()=>validateMockResourcePreview(context,envelope,{documentationId:envelope.candidates[0].id,supportingId:envelope.candidates[1].id})).toThrow(/synthetic fixture hosts/);
 });
 it('RP-03: missing sources, insufficient results and forged client context are rejected',()=>{
  expect(()=>validateResearchEnvelope({results:[],sources:[]})).toThrow(/pair/);
  expect(()=>validateResearchEnvelope({results:[{}],sources:[]})).toThrow();
  expect(()=>resourcePreviewRequestSchema.parse({operationKey:crypto.randomUUID(),suggestionId:'direction-1',topicId:'ci',expectedPlanningRevision:4,topicTitle:'forged',cvText:'private'})).toThrow();
 });

it('RP-04: missing LLM-only approval blocks dispatch', () => {
  let calls = 0;

  const provider = createGroqProvider({
    apiKey: 'synthetic-only',
    model: GROQ_MODEL,
    fetchImpl: async () => {
      calls++;
      throw new Error('Unexpected network call');
    },
  });

  expect(() =>
    provider.checkInput!({
      kind: 'resource_research',
      phase: 'search',
      context,
    })
  ).toThrow(/LLM-only resource recommendations require an approved workflow/);

  expect(calls).toBe(0);
});

describe('Resource preview rendering regression — synthetic state, no network',()=>{
 const direction:PathwaySuggestion={id:'direction-1',title:'Synthetic QA direction',why:'Explore QA',capabilityIds:['ci'],transferableSkillIds:[],practicalWork:'Practise QA',uncertainty:'Not a proficiency claim',provisional:true,libraryVersion:capabilityLibrary.version,generationMode:'mock'};
 function props(overrides:Partial<PathwaySuggestion>={},mode:'mock'|'groq'|'disabled'='mock'){
  const state=demoState();
  const selected={...direction,...overrides};
  state.processing={mode,policyVersion:'synthetic',provider:'synthetic',notice:'Synthetic only',connectedWorkflow:true};
  state.consents.roadmap_generation=true;
  state.pathwayExploration={preferences:{interests:['ai-assistance'],preferredWork:'exploration',codingPreference:'open'},suggestions:[selected],inputRevision:state.profile.planningRevision,libraryVersion:selected.libraryVersion,selectedSuggestionId:selected.id};
  return {state,direction:selected,pending:false,stale:false,onRequest:async()=>{throw new Error('Unexpected request');}};
 }
 it('RP-UI01: live selected v5 topics render without invoking the legacy mock panel',()=>{
  const input=props({libraryVersion:'qa-capabilities-draft-v5',generationMode:'groq',capabilityIds:['generated-test-review'],capabilityLabels:[{id:'generated-test-review',label:'Review generated tests'}]},'groq');
  const html=renderToStaticMarkup(createElement(PathwayExplorer,{...input,mode:'live'}));
  expect(html).toContain('Review generated tests');
  expect(html).not.toContain('Mock learning resource previews');
 });
 it('RP-UI02: switching to mock mode does not reinterpret a saved live or different-version direction',()=>{
  for(const override of [{generationMode:'groq' as const},{libraryVersion:'qa-capabilities-draft-v5'}]){
   expect(renderToStaticMarkup(createElement(ResourcePreviews,props(override)))).toBe('');
  }
 });
 it('RP-UI03: unknown saved mock topics show a recovery message instead of throwing or enabling a request',()=>{
  const html=renderToStaticMarkup(createElement(ResourcePreviews,props({capabilityIds:['retired-topic'],capabilityLabels:[{id:'retired-topic',label:'Retired topic'}]})));
  expect(html).toContain('Retired topic');
  expect(html).toContain('Clear the provisional direction, then request fresh direction suggestions');
  expect(html).not.toContain('<button');
 });
 it('RP-UI04: matching legacy mock topics still offer previews, with stale inputs disabled',()=>{
  const input=props({generationMode:undefined});
  const html=renderToStaticMarkup(createElement(ResourcePreviews,input));
  expect(html).toContain('Preview mock resources: Continuous integration');
  expect(html).not.toContain('disabled=""');
  expect(renderToStaticMarkup(createElement(ResourcePreviews,{...input,stale:true}))).toContain('disabled=""');
 });
});
});
