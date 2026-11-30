import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_HOUSE,withUmbralIdentity} from '../src/lib/house';

test('upgrading an existing house preserves custom agent instructions and personal copy',()=>{
 const original=structuredClone(DEFAULT_HOUSE);
 original.house.name='Mi espacio';
 original.agent={name:'Mi agente',role:'Revisor',bio:'Instrucciones personales que deben conservarse.'};
 original.copy.welcomeTitle='Mi proyecto';
 original.brand.primary='218 100% 74%';
 const migrated=withUmbralIdentity(original);
 assert.deepEqual(migrated.agent,original.agent);
 assert.deepEqual(migrated.house,original.house);
 assert.deepEqual(migrated.copy,original.copy);
 assert.notEqual(migrated.brand.primary,original.brand.primary);
 assert.equal(original.brand.primary,'218 100% 74%');
 migrated.brand.primary='0 0% 0%';
 assert.notEqual(DEFAULT_HOUSE.brand.primary,migrated.brand.primary);
});
