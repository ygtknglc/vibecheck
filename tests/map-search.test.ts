import test from 'node:test';
import assert from 'node:assert/strict';
import {mapResults} from '../server/mapSearch';
test('map search validates coordinates and uses only bounded public place labels',()=>{
 assert.deepEqual(mapResults({features:[{geometry:{coordinates:[29,41]},properties:{name:'Park',street:'Sahil',housenumber:'2',city:'İstanbul',country:'Türkiye'}}]}),[{lat:41,lng:29,name:'Park',address:'Sahil 2, İstanbul, Türkiye'}]);
 assert.deepEqual(mapResults({features:[{geometry:{coordinates:[0,91]}},{geometry:{coordinates:['invalid',41]}}]}),[]);
 assert.deepEqual(mapResults({features:null}),[]);
});
