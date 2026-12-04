import test from 'node:test';import assert from 'node:assert/strict';
import {BossGame,BOSS} from '../boss.mjs';import {SurvivalGame,FEVER} from '../survival.mjs';
const old={beginner:6000,normal:5000,hard:4000,demon:3000};
for(const level of Object.keys(old))for(const C of [SurvivalGame,BossGame])test(`${C.name} ${level}: exact 85%, three sessions, fresh retry`,()=>{
 const duration=(C===BossGame?old[level]:8000)*.85;
 const g=new C(level,()=>.5);g.land=()=>0;
 for(let i=0;i<3;i++){
  g.startFever();const end=g.feverUntil;
  assert.equal(end-g.feverStarted,duration);g.startFever();assert.equal(g.feverUntil,end);
  g.drain();g.advance(end-.001);assert.ok(g.feverActive);assert.equal(g.damage(99,'impact'),0);
  g.advance(end);assert.equal(g.feverActive,false);assert.equal(g.feverGauge,0);assert.equal(g.drain().filter(e=>e.type==='feverEnd').length,1);
  if(C===BossGame)assert.equal(g.phaseName,'warning');
  g.advance(end+1);assert.equal(g.drain().filter(e=>e.type==='feverEnd').length,0);
 }
 assert.equal(g.feverCount,3);const retry=new C(level,()=>.5);retry.startFever();assert.equal(retry.feverUntil,duration);assert.equal(retry.feverCount,1);
});
test('demon tuning remains intact',()=>{const b=BOSS.demon,g=new BossGame('demon',()=>.5);assert.equal(b.hp,30000);assert.equal(g.cfg.duration,180);assert.equal(b.gaugeGainMultiplier,.4);assert.equal(b.feverDamage,.03);assert.equal(g.throwIntervalMs,350*1.15);assert.equal(g.acornDamage,7.5);assert.equal(g.acornInvulnMs,500);assert.deepEqual(b.formationHeal,{min:2,max:3,weights:[1,1]});assert.equal(b.recoveryFormation.base,.15);assert.equal(b.recoveryFormation.cap,.45);assert.equal(b.pressure.defenseRatio,.8);assert.equal(b.pressure.berserkBonus,.1);assert.equal(FEVER.multiplier,3);});
