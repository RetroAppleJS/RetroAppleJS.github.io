'use strict';
// Compiles the actual DOS-native ampersand player through ASM_core.js.
// A 3,887-byte relocated player plus two 256-byte runtime shadow buffers
// must make a contiguous DOS binary ending at $95FF, below ProntoDOS $9600.
// This is a fixed right-aligned layout; changes in code length MUST fail CI
// until the ORG and/or shadow allocation are adjusted explicitly.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const source=path.join(root,'asm/AUDIO/SID_PLAYER_V2_3_DOS_AMPERSAND.S');
const core=path.join(root,'res/ASM_core.js');
const context=vm.createContext({console});
vm.runInContext(fs.readFileSync(core,'utf8'),context,{filename:core});
const sourceText=fs.readFileSync(source,'utf8');
const a=new context.ASM({dialect:'raJS'}).assemble(sourceText);
if(a.errors.length)throw Error('Assembler errors:\n'+a.errors.map(e=>e.err||JSON.stringify(e)).join('\n'));
if(!a.bytes.length)throw Error('No assembled bytes');
const ORIGIN=0x84d1, PRONTODOS=0x9600;
let last=ORIGIN-1;
for(const b of a.bytes){
 if(b.pc!==last+1)throw Error('Gap / overlap / out-of-order assembly at $'+b.pc.toString(16));
 if(b.pc<ORIGIN||b.pc>=PRONTODOS)
  throw Error('Player byte outside permitted $84D1-$95FF: $'+b.pc.toString(16));
 last=b.pc;
}
if(last!==0x95ff || a.bytes.length!==(PRONTODOS-ORIGIN))
 throw Error('Relocated image must end at $95FF (got $'+last.toString(16)+
             ', '+a.bytes.length+' bytes)');
const sy=a.symtab;
for(const [name,lo,hi] of [
 ['NATIVE_ENTRY',ORIGIN,ORIGIN+1],
 ['PAD_TO_CONTROLS',ORIGIN,0x9400],
 ['BG_REPLAY',ORIGIN,0x9400],
 ['AMP_INSTALL',ORIGIN,0x9400],
 ['AMP_RESERVE_HIMEM',ORIGIN,0x9400],
 ['AMP_RESERVE_HIMEM',ORIGIN,0x9400],
 ['AMP_HANDLER',ORIGIN,0x9400],
 ['AMP_INFO',ORIGIN,0x9400],
 ['AMP_PLAY_FIRST',ORIGIN,0x9400],
 ['AMP_SAVED_LINE',ORIGIN,0x9400],
 ['PAD_TO_IRQ',ORIGIN,0x9400],
 ['IRQ_HANDLER',ORIGIN,0x9400],
 ['BG_STOP',ORIGIN,0x9400],
 ['BG_OLD_IRQ',ORIGIN,0x9400],
 ['MUSIC_SHADOW_STORAGE',0x9400,0x9401],
 ['APPLE_SHADOW_STORAGE',0x9500,0x9501]
]){
 const n=sy[name];
 if(!Number.isInteger(n)||n<lo||n>=hi)
  throw Error('Unsafe or missing '+name+': $'+n?.toString(16));
}
if(sy.AMP_SAVED_LINE+256>sy.IRQ_HANDLER)throw Error('Input backup overlaps IRQ');
if(sy.BG_REPLAY!==sy.PAD_TO_CONTROLS)
 throw Error('Replay routine must immediately follow parser, without padding');
if(sy.BG_REPLAY<=sy.NATIVE_ENTRY || sy.BG_REPLAY>=sy.AMP_INSTALL)
 throw Error('Replay routine must remain in the resident playback block');
if(/\.RES\s+\$8800|\.RES\s+\$9300|\.RES\s+\$93E0/.test(sourceText))
 throw Error('Obsolete fixed-address padding has returned');
if(sy.PAD_TO_IRQ!==sy.IRQ_HANDLER)
 throw Error('Unexpected padding before packed IRQ');
if(sy.BG_OLD_IRQ!==sy.PAD_TO_STATE)
 throw Error('Unexpected padding before packed state');
if(sy.BG_OLD_IRQ<=sy.BG_STOP || sy.BG_STOP<=sy.IRQ_HANDLER)
 throw Error('Incorrect packed IRQ and state ordering');
// The executable/data bytes must end exactly at $93FF, followed by
// zero-initialized memory for the C64/music and foreground ZP shadows.
if(sy.MUSIC_SHADOW_STORAGE!==0x9400 ||
   sy.APPLE_SHADOW_STORAGE!==0x9500 ||
   sy.MUSIC_SHADOW_STORAGE!==sy.BG_SPEED_BYTE+1)
 throw Error('Resident code must terminate at $93FF, followed by shadow buffers');
if(sy.APPLE_SHADOW_STORAGE!==sy.MUSIC_SHADOW_STORAGE+256)
 throw Error('Two zero-page shadows must be exactly 256 bytes each');
if(!/DESC\s+EQU \$9400/.test(sourceText) ||
   !/MUSICZP\s+EQU \$9400/.test(sourceText) ||
   !/SAVEZP\s+EQU \$9500/.test(sourceText))
 throw Error('Native descriptor, music and foreground shadow pointers changed');
const byteAt=p=>a.bytes[p-ORIGIN]?.val;
for(let p=0x9400;p<PRONTODOS;p++)
 if(byteAt(p)!==0)throw Error('Uninitialized ZP shadow byte at $'+p.toString(16));
if(byteAt(ORIGIN)!==0x4c)throw Error('BRUN must JMP AMP_INSTALL');
if(byteAt(sy.NATIVE_ENTRY+1)!==(sy.AMP_INSTALL&255) ||
   byteAt(sy.NATIVE_ENTRY+2)!==(sy.AMP_INSTALL>>8))
 throw Error('BRUN jump target wrong');

// BRUN installs the hook, protects Applesoft HIMEM/FRETOP, and
// exits via DOS warmstart. Pure assembler layout is not enough.
const bootSource=sourceText.slice(
 sourceText.indexOf('\nAMP_INSTALL\n'),
 sourceText.indexOf('\nAMP_HANDLER\n'));
const installSource=sourceText.slice(
 sourceText.indexOf('\nAMP_INSTALL\n'),
 sourceText.indexOf('\nAMP_HELP\n'));
const helpSource=sourceText.slice(
 sourceText.indexOf('\nAMP_HELP\n'),
 sourceText.indexOf('\nAMP_RESERVE_HIMEM\n'));
const himemSource=sourceText.slice(
 sourceText.indexOf('\nAMP_RESERVE_HIMEM\n'),
 sourceText.indexOf('\nAMP_HANDLER\n'));
if(!/AMP_INSTALL[\s\S]*?JSR AMP_RESERVE_HIMEM/.test(installSource) ||
   !/JSR PRINT_AX[\s\S]*?JMP \$03D0/.test(helpSource) ||
   !/STA \$73\s+STA \$6F/.test(himemSource) ||
   !/STA \$74\s+STA \$70/.test(himemSource))
 throw Error('BRUN must reserve HIMEM and exit through DOS warmstart');
if(byteAt(sy.AMP_INSTALL)!==0x20 ||
   byteAt(sy.AMP_INSTALL+1)!==(sy.AMP_RESERVE_HIMEM&255) ||
   byteAt(sy.AMP_INSTALL+2)!==(sy.AMP_RESERVE_HIMEM>>8))
 throw Error('BRUN must reserve HIMEM before output');
if(!/ERROR_TEXT\s+ASC 'SID 2B1 ERROR '/.test(sourceText) ||
   !/BAD_DONE\s+[\s\S]*?LDA ERRORCD/.test(sourceText))
 throw Error('SID errors should reveal their diagnostic code');

// CPU-level smoke test using the real RetroAppleJS 6502 implementation.
vm.runInContext(fs.readFileSync(path.join(root,'res/EMU_cpu6502.js'),'utf8'),context,
                {filename:'res/EMU_cpu6502.js'});
function makeMachine(initialHimem){
 const memory=new Uint8Array(65536);
 for(const byte of a.bytes) memory[byte.pc]=byte.val;
 memory[0x03f5]=0x60; memory[0x03f6]=0xea; memory[0x03f7]=0xea;
 memory[0x73]=initialHimem&0xff; memory[0x74]=initialHimem>>8;
 memory[0x6f]=initialHimem&0xff; memory[0x70]=initialHimem>>8;
 memory[0xfded]=0x60; memory[0xfd8e]=0x60; // stub ROM output
 let outputCalls=0;
 const hw={read:adr=>{
   if(adr===0xfded||adr===0xfd8e)outputCalls++;
   return memory[adr];
 },write:(adr,v)=>{memory[adr]=v;}};
 const cpu=new context.Cpu6502(hw);
 cpu.setState({pc:ORIGIN,sp:0xff,p:0x24});
 let steps=0;
 while(cpu.watch().pc!==0x03d0 && steps++<20000)cpu.cycle();
 if(cpu.watch().pc!==0x03d0)throw Error('BRUN failed to reach DOS warmstart');
 const himem=memory[0x73]|(memory[0x74]<<8);
 const freetop=memory[0x6f]|(memory[0x70]<<8);
 if(memory[0x03f5]!==0x4c ||
    (memory[0x03f6]|(memory[0x03f7]<<8))!==sy.AMP_HANDLER)
  throw Error('BRUN failed to install ampersand vector');
 return {memory,cpu,himem,freetop,
  resetOutput:()=>{outputCalls=0;},
  getOutput:()=>outputCalls};
}
for(const [initial,expected] of [[0x9600,ORIGIN],[0x8000,0x8000]]){
 const boot=makeMachine(initial);
 if(boot.himem!==expected||boot.freetop!==expected)
  throw Error('BRUN failed to protect or preserve HIMEM/FRETOP');
}

// Synthetic PSID v2 verifies first &PLAY after BLOAD: descriptor,
// slot-4 SID detection, checksum, INIT return, and IRQ installation.
const machine=makeMachine(0x9600);
const m=machine.memory, cpu=machine.cpu, base=0x6000;
const fields=[
 [0,0x50],[1,0x53],[2,0x49],[3,0x44],
 [4,0],[5,2], [6,0],[7,0x7c],
 [8,0x10],[9,0], [10,0x10],[11,0], [12,0x10],[13,1],
 [14,0],[15,1],[16,0],[17,1],
 [0x7c,0x60],[0x7d,0x60]
];
for(const [off,value] of fields)m[base+off]=value;
for(const [i,ch] of [...'TEST'].entries())m[base+0x16+i]=ch.charCodeAt(0);
m[0xaa72]=0;m[0xaa73]=0x60;
m[0xaa60]=0x7e;m[0xaa61]=0;
m[0xc0c0]=0x53; // SID slot 4 signature
m[0x01fe]=0xff;m[0x01ff]=0x04; // caller return -> $0500
cpu.setState({pc:sy.AMP_PLAY_FIRST,sp:0xfd,p:0x24});
machine.resetOutput();
let playSteps=0;
while(cpu.watch().pc!==0x0500 && playSteps++<120000)cpu.cycle();
if(cpu.watch().pc!==0x0500)
 throw Error('First &PLAY did not return to BASIC caller');
if(m[sy.ERRORCD]!==0 || m[sy.BG_REPLAY_READY]!==1 ||
   m[sy.ACTIVE]!==1 || m[0x1000]!==0x60 || m[sy.BG_SELECTED]!==0)
 throw Error('First &PLAY failed native PSID2 INSTALL; error '+m[sy.ERRORCD]);
if(machine.getOutput()!==0)throw Error('Successful &PLAY emitted console output');

// The timer IRQ is hardwired to slot 4. A different peripheral's
// C0n0 register can coincidentally read $53, so an all-slot signature
// scan must NOT reject the real SID card due to an earlier false match.
// Execute the FIND_SID routine through the actual 6502 implementation.
function checkSidSlot4Probe(slot1Value,slot4Value,expectedPresent) {
 const mem=new Uint8Array(65536);
 for(const byte of a.bytes)mem[byte.pc]=byte.val;
 mem[0xc090]=slot1Value;
 mem[0xc0c0]=slot4Value;
 mem[0x01fe]=0xff;mem[0x01ff]=0x04; // RTS at $0500
 let slot1Reads=0,slot4Reads=0;
 const hw={read:adr=>{
   if(adr===0xc090)slot1Reads++;
   if(adr===0xc0c0)slot4Reads++;
   return mem[adr];
 },write:(adr,value)=>{mem[adr]=value;}};
 const cpu=new context.Cpu6502(hw);
 cpu.setState({pc:sy.FIND_SID,sp:0xfd,p:0x24});
 let steps=0;
 while(cpu.watch().pc!==0x0500 && steps++<2000)cpu.cycle();
 const state=cpu.watch();
 if(state.pc!==0x0500 || slot4Reads!==1 || slot1Reads!==0)
  throw Error('FIND_SID must read only the dedicated SID slot4 register');
 if(((state.p&1)===0)!==expectedPresent)
  throw Error('FIND_SID reported wrong presence/absence for slot4');
 if(expectedPresent && state.x!==0x40)
  throw Error('FIND_SID did not return physical slot4 in X');
}
checkSidSlot4Probe(0x53,0x53,true); // earlier false signature cannot win
checkSidSlot4Probe(0x53,0xff,false); // false positive alone cannot pass
checkSidSlot4Probe(0xff,0x53,true); // normal configuration

// Regression: &INFO must always re-enter the editable native hex prompts,
// never silently return a cached metadata display after a previous &PLAY.
const infoStart=sourceText.indexOf('\nAMP_INFO\n');
const infoEnd=sourceText.indexOf('\nAMP_BACKUP_INPUT\n',infoStart);
if(infoStart<0||infoEnd<infoStart)
 throw Error('Missing AMP_INFO or input backup labels');
const info=sourceText.slice(infoStart,infoEnd);
if(!/AMP_INFO\s+JSR BG_STOP/.test(info) ||
   !/STA BG_REPLAY_READY/.test(info) ||
   !/STA AMP_AUTO_RANGE/.test(info) ||
   !/JSR NATIVE_SETUP/.test(info))
 throw Error('&INFO must stop playback and re-run editable PSID inspection');
if(sourceText.includes('AMP_INFO_CACHED') ||
   sourceText.includes('AMP_DEFAULT_TEXT') ||
   sourceText.includes('DEFAULT SUBTUNE:'))
 throw Error('&INFO must not skip the hex prompts or print default subtune');

// V2.4 console contract: &INFO presents metadata; successful &PLAY is silent.
if(!sourceText.includes("VERSION_TEXT  ASC 'PSID:V2.4'") ||
   !sourceText.includes("SONGS_TEXT    ASC '   TUNES: '"))
 throw Error('Expected PSID:V2.4 and TUNES labels');
if(sourceText.includes('PSID FILE INSPECTION') ||
   sourceText.includes("SUBTUNES: ") ||
   sourceText.includes("ASC 'PLAYING'") ||
   sourceText.includes('READY_TEXT'))
 throw Error('Obsolete inspection heading, subtune label, or PLAYING text remains');
const between=(start,end)=>{
 const a=sourceText.indexOf(start),b=sourceText.indexOf(end,a+start.length);
 if(a<0||b<=a)throw Error('Unable to isolate assembly block: '+start);
 return sourceText.slice(a,b);
};
const setup=between('\nNATIVE_SETUP\n','\nASK_START\n');
if(/JSR PRINT_AX/.test(setup))
 throw Error('NATIVE_SETUP printed an unwanted inspection heading');
const auto=between('\nASK_START\n','\nAMP_ASK_START\n');
if(/JSR (PRINT_AX|AMP_SHOW_RANGE|NEWLINE)/.test(auto))
 throw Error('&PLAY auto-accepted source range must be silent');
const render=between('\nDEFAULT_OK\n','\nAMP_SELECT_SONG\n');
if(!render.includes('LDA AMP_INFO_ONLY') ||
   !render.includes('BEQ AMP_SKIP_METADATA_PRINT') ||
   !render.includes('BEQ AMP_SKIP_TITLE_ECHO') ||
   !render.includes('BEQ AMP_SKIP_TITLE_NEWLINE'))
 throw Error('Metadata/title rendering is not gated behind &INFO');
const play=between('\nAMP_PLAY_FIRST\n','\nAMP_SELECT_RESIDENT\n');
if(/JSR (AMP_SHOW_RANGE|PRINT_AX|NEWLINE)/.test(play) ||
   /JMP AMP_SHOW_RANGE/.test(play))
 throw Error('&PLAY startup still emits text');

if(!/AMP_ASK_START\s+LDA #<START_TEXT[\s\S]*?JSR READ_HEX/.test(sourceText) ||
   !/ASK_LENGTH\s+LDA #<LENGTH_TEXT[\s\S]*?JSR READ_HEX/.test(sourceText))
 throw Error('Expected editable hexadecimal address and length prompts');
// Regression: no header/banner/range/status printing for successful
// &PLAY (including the first invocation before any &INFO).
// STOP is a silent native IRQ teardown, not a status-reporting command.
const nativeStart=sourceText.slice(
 sourceText.indexOf('\nNATIVE_SETUP\n'),
 sourceText.indexOf('\nASK_START\n')
);
const autoRange=sourceText.slice(
 sourceText.indexOf('\nASK_START\n'),
 sourceText.indexOf('\nAMP_ASK_START\n')
);
const playFirst=sourceText.slice(
 sourceText.indexOf('\nAMP_PLAY_FIRST\n'),
 sourceText.indexOf('\nAMP_SELECT_RESIDENT\n')
);
const display=sourceText.slice(
 sourceText.indexOf('\nDEFAULT_OK\n'),
 sourceText.indexOf('\nAMP_SELECT_SONG\n')
);
const stop=sourceText.slice(
 sourceText.indexOf('\nBG_STOP\n'),
 sourceText.indexOf('\nBG_STOP_IDLE\n')
);
if(nativeStart.includes('JSR PRINT_AX') || autoRange.includes('AMP_SHOW_RANGE') ||
   playFirst.includes('AMP_SHOW_RANGE') || playFirst.includes('JSR PRINT_AX') ||
   playFirst.includes('JSR NEWLINE') ||
   sourceText.includes('READY_TEXT') ||
   sourceText.includes('HELLO_TEXT') ||
   sourceText.includes('PSID FILE INSPECTION') ||
   sourceText.includes('SUBTUNES:') ||
   !sourceText.includes("SONGS_TEXT    ASC '   TUNES: '"))
 throw Error('Unexpected console output or incorrect compact &INFO text');
if(!/LDA AMP_INFO_ONLY\s+BEQ AMP_SKIP_METADATA_PRINT/.test(display) ||
   !/LDA AMP_INFO_ONLY\s+BEQ AMP_SKIP_TITLE_ECHO/.test(display) ||
   !/LDA AMP_INFO_ONLY\s+BEQ AMP_SKIP_TITLE_NEWLINE/.test(display) ||
   !/AMP_PLAY_INSTALL[\s\S]*?JMP INSTALL/.test(playFirst))
 throw Error('&PLAY should parse silently, print metadata only for &INFO');
if(stop.includes('JSR PRINT_AX') || stop.includes('JSR NEWLINE'))
 throw Error('&STOP must not print status or a newline');
if(sourceText.includes('AMP_AUTO_TEXT') ||
   sourceText.includes('AMP_LENGTH_TEXT') ||
   /LENGTH_ACCEPTED[\s\S]*?AMP_SHOW_RANGE/.test(sourceText))
 throw Error('Redundant PSID range echo must not be printed');

// Entry opcode must call BG_STOP before performing interactive editing.
if(byteAt(sy.AMP_INFO)!==0x20 ||
   byteAt(sy.AMP_INFO+1)!==(sy.BG_STOP&255) ||
   byteAt(sy.AMP_INFO+2)!==(sy.BG_STOP>>8))
 throw Error('&INFO did not begin with JSR BG_STOP');
console.log(JSON.stringify({
 status:'pass',origin:'$'+ORIGIN.toString(16),end:'$'+last.toString(16),
 length:a.bytes.length,executableBytes:sy.MUSIC_SHADOW_STORAGE-ORIGIN,
 shadowBytes:PRONTODOS-sy.MUSIC_SHADOW_STORAGE,
 hookEntry:'$'+sy.AMP_HANDLER.toString(16),
 firstInfo:'$'+sy.AMP_INFO.toString(16),
 firstPlay:'$'+sy.AMP_PLAY_FIRST.toString(16),
 backup:'$'+sy.AMP_SAVED_LINE.toString(16),
 reservedBackupBytes:256,
 install:'$'+sy.AMP_INSTALL.toString(16),
 replay:'$'+sy.BG_REPLAY.toString(16),
 irq:'$'+sy.IRQ_HANDLER.toString(16),
 state:'$'+sy.BG_OLD_IRQ.toString(16),
 freeBeforeOrigin:ORIGIN-0x8000,
 prontoDOS:'$'+PRONTODOS.toString(16)
},null,2));
