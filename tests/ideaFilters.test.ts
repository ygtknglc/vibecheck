import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesIdeaFilters,priceTier} from '../server/ideaFilters';
test('duration buckets and relative price tiers enforce their actual boundaries',()=>{
 const idea={minutes:90,budget:100,minPeople:2,maxPeople:8,lovers:false};
 assert.equal(priceTier(0),'$');assert.equal(priceTier(100),'$');assert.equal(priceTier(101),'$$');assert.equal(priceTier(250),'$$');assert.equal(priceTier(251),'$$$');
 assert.equal(matchesIdeaFilters(idea,{duration:'short',budgetTier:'$',company:'duo'}),true);
 assert.equal(matchesIdeaFilters({...idea,minutes:45},{duration:'short'}),false);
 assert.equal(matchesIdeaFilters({...idea,minutes:180},{duration:'long'}),true);
 assert.equal(matchesIdeaFilters({...idea,minutes:240},{duration:'long'}),true);
 assert.equal(matchesIdeaFilters({...idea,minutes:150},{duration:'long'}),false);
 assert.equal(matchesIdeaFilters(idea,{company:'lovers'}),false);
 assert.equal(matchesIdeaFilters({...idea,lovers:true},{company:'lovers'}),true);
 assert.equal(matchesIdeaFilters(idea,{budgetTier:'$$'}),false);
});
