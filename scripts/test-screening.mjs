import assert from 'node:assert/strict'
import { build } from '../web/node_modules/esbuild/lib/main.js'
const bundled=await build({stdin:{contents:`export * from './featured';export * from './screening';export * from './time';export * from './render/scene';export * from './project';`,resolveDir:'web/src'},bundle:true,write:false,format:'esm',platform:'node',loader:{'.png':'dataurl'}})
const {makeFeatured,screeningClock,clockLabel,buildScene,duplicateProject,fullLabel}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'))
const p=makeFeatured(), clock=screeningClock(p)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b)
near(clock.total,18)
near(clock.elapsed(6),5.4);near(clock.elapsed(12),12.6)
for(const t of [0,.1,2,5.99,6,6.8,10.3,12,16.9,17.9,18])near(t,clock.position(clock.elapsed(t)))
assert.equal(clock.position(500),18);assert.equal(clock.position(-1),0)
assert.equal(clockLabel(clock.total),'0:18')
const legacy=screeningClock({stepCount:3,stepSeconds:1.2});near(legacy.total,3.6);near(legacy.position(2.4),2)
assert.equal(p.eras.length,3);assert.ok(p.warlords.every(w=>w.icon.startsWith('data:image/png;base64,')))
for(const t of [2,8,14]) {const scene=buildScene(p,t);assert.ok(scene.era && scene.caption);assert.equal(scene.countries.filter(c=>c.cell.length>2).length,3);assert.equal(scene.warlords.length,2)}
assert.equal(buildScene(p,8).relations.length,1);assert.equal(buildScene(p,15).events.length,1)
const copy=duplicateProject(p);assert.notEqual(copy.id,p.id);copy.captions[0].text='別の字幕';assert.notEqual(copy.captions[0].text,p.captions[0].text)
assert.equal(fullLabel({...p,granularity:'year'},0),'230年');assert.equal(fullLabel(p,17),'230年4月18日')
console.log('PASS: 18-second three-scene vignette, independent copies, dates, mixed-speed clock boundaries, old fixed-speed projects and round trips.')
