'use strict';
// Assemble and validate the native SID Player V2.3 image. No hand-filled gaps.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const source=path.join(root,'asm/AUDIO/SID_PLAYER_V2_3_AMPERSAND.S');
const core=path.join(root,'res/ASM_core.js');
const ctx=vm.createContext({console});
vm.runInContext(fs.readFileSync(core,'utf8'),ctx,{filename:core});
const a=new ctx.ASM({dialect:'raJS'}).assemble(fs.readFileSync(source,'utf8'));
if(a.errors.length)throw Error('ASM_core errors:\n'+a.errors.map(e=>e.err||JSON.stringify(e)).join('\n'));
if(!a.bytes.length)throw Error('No assembled bytes');
const begin=0x8000,limit=0x9400,found=new Set();
let last=begin-1;
for(const b of a.bytes){
 if(b.pc<begin||b.pc>=limit)throw Error('Out-of-bounds byte: $'+b.pc.toString(16));
 if(found.has(b.pc))throw Error('Duplicate byte: $'+b.pc.toString(16));
 if(b.pc!==last+1)throw Error('Gap / unsorted byte at $'+b.pc.toString(16));
 found.add(b.pc);last=b.pc;
}
const byteAt=p=>a.bytes[p-begin]?.val;
if([0x53,0x32,0x43,0x32].some((v,i)=>byteAt(0x8ff0+i)!==v))
 throw Error('S2C2 marker damaged');
if(byteAt(begin)!==0x4c)throw Error('BRUN entry must JMP to ampersand installer');
for(const [name,lo,hi] of [
 ['NATIVE_ENTRY',0x8000,0x8001],
 ['AMP_INSTALL',0x8ff4,0x9300],
 ['AMP_HANDLER',0x8ff4,0x9300],
 ['AMP_INFO',0x8ff4,0x9300],
 ['AMP_PREVIOUS',0x8ff4,0x9300],
 ['AMP_TITLE',0x8ff4,0x9300],
 ['IRQ_HANDLER',0x9300,0x93e0],
 ['BG_STOP',0x9300,0x93e0],
 ['BG_OLD_IRQ',0x93e0,0x9400]
]){
 const n=a.symtab[name];if(!Number.isInteger(n)||n<lo||n>=hi)
  throw Error('Unsafe or missing symbol '+name+': '+n);
}
console.log('SID Player V2.3 assembly OK:',JSON.stringify({
 origin:begin.toString(16),end:last.toString(16),length:a.bytes.length,
 installer:a.symtab.AMP_INSTALL,dispatcher:a.symtab.AMP_HANDLER,
 info:a.symtab.AMP_INFO,stop:a.symtab.BG_STOP
}));
