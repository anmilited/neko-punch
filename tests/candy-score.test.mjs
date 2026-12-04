import test from 'node:test';
import assert from 'node:assert/strict';
import {candyPose} from '../candy-score.mjs';
for(const d of [360,400,415])test('continuous candy timeline '+d,()=>{assert.equal(candyPose(0,d).alpha,0);assert.equal(candyPose(d,d).alpha,0);assert.ok(candyPose(.2*d,d).scale>1.3);assert.ok(candyPose(.85*d,d).scale>candyPose(.55*d,d).scale);for(let t=1;t<d;t++){const p=candyPose(t,d);assert.ok(p.travel>candyPose(t-1,d).travel);assert.ok(p.alpha>=0&&p.alpha<=1);}});
