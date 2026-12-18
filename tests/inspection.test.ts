import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectionPlacement,isTileTap} from '../lib/game/inspection.ts';
import {BOARD} from '../lib/game/data.ts';
import {Vector3,OrthographicCamera,Raycaster,Plane,Vector2} from 'three';
test('inspection stays within desktop, phone, landscape and visual viewport edges',()=>{
 for(const [vw,vh] of [[1440,900],[390,844],[360,800],[844,390]])for(const x of [5,vw/2,vw-5])for(const y of [5,vh/2,vh-5]){
  const w=Math.min(340,vw-24),h=Math.min(650,vh-24),p=inspectionPlacement(x,y,w,h,vw,vh);
  assert.ok(p.left>=12&&p.top>=12);assert.ok(p.left+w<=vw-12&&p.top+h<=vh-12);
  assert.equal(p.left+w/2+p.dx,x);assert.equal(p.top+h*.85+p.dy,y);
 }
 const p=inspectionPlacement(180,400,300,500,360,700,0,60);assert.ok(p.top>=72);
});
test('taps tolerate small movement but scrolling and cancelled pointers never select',()=>{
 assert.equal(isTileTap({x:20,y:20},24,24),true);assert.equal(isTileTap({x:20,y:20},20,29),false);assert.equal(isTileTap(null,20,20),false);
});
test('every city name projects back onto its own ground tile in both camera views',()=>{
 for(const overhead of [false,true]){
  const cam=new OrthographicCamera(-8,8,6,-6,.1,100);cam.position.set(0,overhead?19:15,overhead?.01:10.5);cam.lookAt(0,0,0);cam.updateMatrixWorld();
  for(const tile of BOARD){
   const source=new Vector3((tile.x-.5)*14,.052,(tile.y-.5)*10.5+.355),ndc=source.clone().project(cam);
   const ray=new Raycaster();ray.setFromCamera(new Vector2(ndc.x,ndc.y),cam);const hit=ray.ray.intersectPlane(new Plane(new Vector3(0,1,0),-.052),new Vector3())!;
   assert.ok(hit.distanceTo(source)<.00001,tile.name);
  }
 }
});
