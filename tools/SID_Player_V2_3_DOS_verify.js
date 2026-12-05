'use strict';
// Compiles the actual DOS-native ampersand player through ASM_core.js.
// A 3,896-byte relocated player plus two 256-byte runtime shadow buffers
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
console.log('Pre-alignment size:',JSON.stringify({
 origin:a.bytes[0].pc.toString(16),
 last:a.bytes[a.bytes.length-1].pc.toString(16),
 count:a.bytes.length,
 coreBytes:a.symtab.MUSIC_SHADOW_STORAGE-a.bytes[0].pc,
 himem:a.symtab.AMP_RESERVE_HIMEM?.toString(16)
}));
const ORIGIN=0x84c8, PRONTODOS=0x9600;
let last=ORIGIN-1;
for(const b of a.bytes){
 if(b.pc!==last+1)throw Error('Gap / overlap / out-of-order assembly at $'+b.pc.toString(16));
 if(b.pc<ORIGIN||b.pc>=PRONTODOS)
  throw Error('Player byte outside permitted $84C8-$95FF: $'+b.pc.toString(16));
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

// BRUN must reserve the entire relocated image from Applesoft strings
// and transfer to the documented DOS warm start, not return via RTS after
// printing through DOS-hooked ROM COUT. These are execution-critical.
const install=sourceText.slice(
 sourceText.indexOf('\nAMP_INSTALL\n'),
 sourceText.indexOf('\nAMP_HANDLER\n'));
const help=sourceText.slice(
 sourceText.indexOf('\nAMP_HELP\n'),
 sourceText.indexOf('\nAMP_RESERVE_HIMEM\n'));
const himem=sourceText.slice(
 sourceText.indexOf('\nAMP_RESERVE_HIMEM\n'),
 sourceText.indexOf('\nAMP_HANDLER\n'));
if(!/AMP_INSTALL\s+JSR AMP_RESERVE_HIMEM/.test(install) ||
   !/JSR PRINT_AX\s+JMP \$03D0/.test(help) ||
   /JSR PRINT_AX\s+RTS/.test(help) ||
   !/STA \$73\s+STA \$6F/.test(himem) ||
   !/STA \$74\s+STA \$70/.test(himem))
 throw Error('BRUN must reserve HIMEM and exit through DOS warmstart');
if(byteAt(sy.AMP_INSTALL)!==0x20 ||
   byteAt(sy.AMP_INSTALL+1)!==(sy.AMP_RESERVE_HIMEM&255) ||
   byteAt(sy.AMP_INSTALL+2)!==(sy.AMP_RESERVE_HIMEM>>8))
 throw Error('BRUN installer must reserve HIMEM before DOS output');
if(!/ERROR_TEXT\s+ASC 'SID 2B1 ERROR '/.test(sourceText) ||
   !/BAD_DONE\s+[\s\S]*?LDA ERRORCD/.test(sourceText))
 throw Error('SID errors must include their numeric diagnostic code');

// Run the actual emulated 6502 through the BRUN startup path with
// ROM COUT reduced to an RTS. This executes JSR, JMP, MEMSIZ/FRETOP
// and the installed & vector (not just assembly-source regex checks).
vm.runInContext(fs.readFileSync(path.join(root,'res/EMU_cpu6502.js'),'utf8'),context,
                {filename:'res/EMU_cpu6502.js'});
function checkBoot(initialHimem,expectedHimem){
 const memory=new Uint8Array(65536);
 for(const byte of a.bytes) memory[byte.pc]=byte.val;
 memory[0x03f5]=0x60; memory[0x03f6]=0xea; memory[0x03f7]=0xea;
 memory[0x73]=initialHimem&0xff; memory[0x74]=initialHimem>>8;
 memory[0x6f]=initialHimem&0xff; memory[0x70]=initialHimem>>8;
 memory[0xfded]=0x60; // output stub; real COUT is DOS-hooked
 const hw={read:(addr)=>memory[addr],write:(addr,val)=>{memory[addr]=val;}};
 const cpu=new context.Cpu6502(hw);
 cpu.setState({pc:ORIGIN,sp:0xff,p:0x24});
 let steps=0;
 while(cpu.watch().pc!==0x03d0&&steps++<60000)cpu.cycle();
 if(cpu.watch().pc!==0x03d0)throw Error('BRUN did not reach DOS warmstart');
 const himem=memory[0x73]|(memory[0x74]<<8),
       freetop=memory[0x6f]|(memory[0x70]<<8);
 if(himem!==expectedHimem||freetop!==expectedHimem)
  throw Error('BRUN HIMEM/FRETOP incorrect: 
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
+himem.toString(16)+
              '/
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
+freetop.toString(16));
 if(memory[0x03f5]!==0x4c||
    (memory[0x03f6]|(memory[0x03f7]<<8))!==sy.AMP_HANDLER)
  throw Error('BRUN did not install the ampersand vector');
}
checkBoot(0x9600,ORIGIN);
checkBoot(0x8000,0x8000);

// Execute native PSID2 header validation, SID discovery (slot 4),
// executable checksum/copy, INIT RTS and IRQ installation on the real
// 6502 emulator. This covers the reported generic "SID 2B1 ERROR"
// regression after BLOAD, rather than relying solely on static layout.
function checkFirstPlay(){
 const memory=new Uint8Array(65536);
 for(const byte of a.bytes) memory[byte.pc]=byte.val;
 let outputCalls=0;
 memory[0xfded]=0x60; memory[0xfd8e]=0x60;
 memory[0x03f5]=0x60; memory[0x03f6]=0xea; memory[0x03f7]=0xea;
 memory[0x73]=0x00; memory[0x74]=0x96;
 memory[0x6f]=0x00; memory[0x70]=0x96;
 const hw={
  read:(addr)=>{if(addr===0xfded||addr===0xfd8e)outputCalls++;return memory[addr];},
  write:(addr,val)=>{memory[addr]=val;}
 };
 const cpu=new context.Cpu6502(hw);
 cpu.setState({pc:ORIGIN,sp:0xff,p:0x24});
 let steps=0;
 while(cpu.watch().pc!==0x03d0 && steps++<20000)cpu.cycle();
 if(cpu.watch().pc!==0x03d0)throw Error('BRUN never returned to DOS');
 outputCalls=0;

 const base=0x6000;
 const pairs=[
  [0,0x50],[1,0x53],[2,0x49],[3,0x44], // PSID
  [4,0],[5,2],                            // PSID v2
  [6,0],[7,0x7c],                         // data offset
  [8,0x10],[9,0],                         // load $1000
  [10,0x10],[11,0],                       // init $1000
  [12,0x10],[13,1],                       // play $1001
  [14,0],[15,1],[16,0],[17,1],           // one tune, default 1
  [0x7c,0x60],[0x7d,0x60]                 // RTS; RTS
 ];
 for(const [off,val] of pairs)memory[base+off]=val;
 const title='TEST';
 for(let i=0;i<title.length;i++) memory[base+0x16+i]=title.charCodeAt(i);
 memory[0xaa72]=0; memory[0xaa73]=0x60; // BLOAD address
 memory[0xaa60]=0x7e; memory[0xaa61]=0; // 126 bytes
 memory[0xc0c0]=0x53;                  // SID card in slot 4
 memory[0x01fe]=0xff; memory[0x01ff]=0x04; // RTS -> sentinel $0500
 cpu.setState({pc:sy.AMP_PLAY_FIRST,sp:0xfd,p:0x24});
 let playSteps=0;
 while(cpu.watch().pc!==0x0500 && playSteps++<120000)cpu.cycle();
 if(cpu.watch().pc!==0x0500)
  throw Error('Native first &PLAY did not return to caller');
 if(memory[sy.ERRORCD]!==0 ||
    memory[sy.BG_REPLAY_READY]!==1 ||
    memory[sy.ACTIVE]!==1 ||
    memory[0x1000]!==0x60 ||
    memory[sy.BG_SELECTED]!==0)
  throw Error('Native first &PLAY failed PSID install; error code '+
              memory[sy.ERRORCD]);
 if(outputCalls!==0)
  throw Error('Successful &PLAY must print nothing');
}
checkFirstPlay();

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
