'use strict';
// Assemble and run the actual player against the actual HGRA encoder.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const ctx=vm.createContext({console});
vm.runInContext(read('res/ASM_core.js'),ctx);
vm.runInContext(read('res/EMU_cpu6502.js'),ctx);
const a=new ctx.ASM({dialect:'raJS'}).assemble(read('asm/GFX/HGRA_PLAYER.S'));
assert.equal(a.errors.length,0,JSON.stringify(a.errors));
const sy=a.symtab;
assert.ok(sy.HGRA_PLAY>=0x1000&&sy.HGRA_END===0x2000);
assert.equal(a.bytes.length,0x2000-sy.HGRA_PLAY);
assert.ok(a.bytes.every((b,i)=>b.pc===sy.HGRA_PLAY+i));
const core=read('tools/HGR_ANIM_STUDIO.html').match(/\/\* HGR_ANIMATION_CORE_BEGIN \*\/([\s\S]*?)\/\* HGR_ANIMATION_CORE_END \*\//)[1];
const enc=new Function(core+'\nreturn {hgrOffset,encodeMaskCandidates,applyHgraPayload,joinBinaryParts,putLE16,putLE32,buildHgraBinary};')();
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function machine(bin){
 const m=new Uint8Array(65536);m.set(bin,0x2000);
 for(const b of a.bytes)m[b.pc]=b.val;
 for(let i=6;i<14;i++)m[i]=i*17;
 m[0x1fe]=0xff;m[0x1ff]=4;
 let key=false;
 const switches=[],writes=[];
 const cpu=new ctx.Cpu6502({read:adr=>{
  if(adr===0xc000)return key?0x80:0;
  if(adr===0xc010){key=false;return 0;}
  if(adr>=0xc050&&adr<=0xc057){switches.push(adr);return 0;}
  return m[adr];
 },write:(adr,v)=>{m[adr]=v;if(adr>=0x2000&&adr<0x6000)writes.push(adr);}});
 cpu.setState({pc:sy.HGRA_PLAY,sp:0xfd,p:0x28});
 function until(pred,max=2000000){
  let steps=0;while(!pred(cpu.watch())&&steps++<max)cpu.cycle();
  assert.ok(steps<max,'timeout at $'+cpu.watch().pc.toString(16));
 }
 return {m,cpu,switches,writes,until,press:()=>key=true};
}
function makeBin(height,g,loop,initial,records,delay=0){
 const header=new Uint8Array(16);header.set([72,71,82,65,2,height,Number(loop),g]);
 enc.putLE32(header,8,records.length+(loop?0:1));enc.putLE32(header,12,delay);
 const parts=[initial,header];
 for(const r of records){
  const rec=new Uint8Array(7);rec[0]=r.mode;enc.putLE16(rec,1,r.payload.length);
  enc.putLE32(rec,3,r.delay??0);parts.push(rec,r.payload);
 }
 return enc.joinBinaryParts(parts);
}
function stopped(m,status=0){
 assert.equal(m.m[sy.HGRA_STATUS],status);
 assert.equal(m.cpu.watch().sp,0xff);
 assert.ok(m.m.slice(6,14).every((v,i)=>v===(i+6)*17),'restore ZP');
 assert.equal(m.cpu.watch().p&0x0c,0x08,'restore decimal and interrupt flags');
 assert.ok(m.switches.includes(0xc051),'restore text mode');
}
let cases=0;
for(const h of [160,192])for(const g of [1,2,4,8]){
 const initial=Uint8Array.from({length:8192},(_,i)=>(i*31+17)&255);
 const target=Uint8Array.from({length:8192},(_,i)=>(i*7+99)&255);
 const mask=new Uint8Array(h*40);
 for(const row of [0,8,64,128,h-g])for(let y=row;y<Math.min(h,row+g);y++)for(let c=2;c<13;c++)mask[y*40+c]=1;
 const candidates=enc.encodeMaskCandidates(mask,target,h,g);
 assert.deepEqual(candidates.map(c=>c.mode),[1,2,3]);
 for(const rec of [{mode:0,payload:new Uint8Array(0)},...candidates]){
  const expected=initial.slice();enc.applyHgraPayload(expected,rec.mode,rec.payload,h,g);
  const bin=makeBin(h,g,false,initial,[rec]),m=machine(bin);
  m.until(s=>s.pc===sy.WAIT_END||s.pc===0x500);
  assert.equal(m.cpu.watch().pc,sy.WAIT_END);
  assert.ok(eq(m.m.slice(0x2000,0x4000),expected),'decoded page');
  assert.ok(eq(m.m.slice(0x4000,0x2000+bin.length),bin.slice(8192)),'immutable stream');
  assert.ok(m.writes.every(p=>p>=0x2000&&p<0x4000));
  assert.ok(m.switches.includes(h===160?0xc053:0xc052));
  m.press();m.until(s=>s.pc===0x500);stopped(m);cases++;
 }
}
// Execute two complete loops from the actual exporter.
for(const h of [160,192]){
 const first=new Uint8Array(8192),second=first.slice();
 const rgb0=new Uint8Array(280*h*3),rgb1=rgb0.slice();
 for(let y=0;y<8;y++)for(let c=2;c<13;c++){
  rgb1[(y*280+c*7)*3]=255;second[enc.hgrOffset(y,c)]=0xD5;
 }
 const anim={height:h,frames:[{frameNumber:1,delayMs:1,rgb:rgb0,hgr:first},{frameNumber:2,delayMs:1,rgb:rgb1,hgr:second}]};
 const settings={threshold:16,verticalGranularity:4,previewXYRaster:false,brushSize:1,viewMode:'highlight',showByteMask:false,transitionIndex:1,loopAnimation:true};
 const out=enc.buildHgraBinary(anim,settings,new Map());
 assert.equal(out.loopMismatch,0);
 const m=machine(enc.joinBinaryParts(out.parts));
 for(let step=0;step<5;step++){
  m.until(s=>s.pc===sy.NEXT_RECORD);
  assert.ok(eq(m.m.slice(0x2000,0x4000),step%2?second:first),'loop step '+step);
  if(step<4)m.until(s=>s.pc!==sy.NEXT_RECORD);
 }
 m.press();m.until(s=>s.pc===0x500);stopped(m);cases++;
}
// Extended run crossing a 256-byte boundary.
{
 const start=0x07f8,len=255,payload=new Uint8Array(len+3);
 enc.putLE16(payload,0,start|0xe000);payload[2]=len;
 for(let i=0;i<len;i++)payload[i+3]=i;
 const m=machine(makeBin(192,1,false,new Uint8Array(8192),[{mode:1,payload}]));
 m.until(s=>s.pc===sy.WAIT_END||s.pc===0x500);
 assert.equal(m.cpu.watch().pc,sy.WAIT_END);
 assert.ok(eq(m.m.slice(0x2000+start,0x2000+start+len),payload.slice(3)));
 m.press();m.until(s=>s.pc===0x500);stopped(m);cases++;
}
// Reject invalid/truncated records and out-of-range writes.
const initial=new Uint8Array(8192);
const invalid=[{mode:4,payload:new Uint8Array(0)},{mode:1,payload:Uint8Array.of(0,0)},
 {mode:1,payload:Uint8Array.of(0xff,0x3f,1,2)},{mode:0,payload:Uint8Array.of(1)},
 {mode:2,payload:new Uint8Array(1)},{mode:3,payload:new Uint8Array(1)}];
for(const rec of invalid){
 const m=machine(makeBin(160,1,false,initial,[rec]));
 m.until(s=>s.pc===0x500);stopped(m,2);assert.ok(m.writes.every(p=>p<0x4000));cases++;
}
for(const bad of ['magic','overflow']){
 const bin=makeBin(160,1,false,initial,[{mode:0,payload:new Uint8Array(0)}]);
 if(bad==='magic')bin[8192]=0;
 else {bin[8192+17]=0xff;bin[8192+18]=0xff;}
 const m=machine(bin);m.until(s=>s.pc===0x500);stopped(m,bad==='magic'?1:2);cases++;
}
{
 const m=machine(makeBin(160,1,false,initial,[{mode:0,payload:new Uint8Array(0)}],0x10000));
 m.until(s=>s.pc===sy.WAIT_TICK);m.press();m.until(s=>s.pc===0x500);stopped(m);cases++;
}
console.log('HGRA player verified:',cases,'CPU cases, origin $'+sy.HGRA_PLAY.toString(16),a.bytes.length,'bytes, end $1FFF');
