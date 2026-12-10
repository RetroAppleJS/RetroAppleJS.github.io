// Run with: node tests/jplus-pasteboard.test.js
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../res/EMU_DEVICE_keyboard.js"), "utf8");
const warnings = [];
const context = vm.createContext({oEMU:{component:{CPU:{},ROM:{}}}, console:{warn:function(message){warnings.push(message);}}});
vm.runInContext(source, context);
const A2Pkeys = context.A2Pkeys;

function assertEq(actual,expected,label) {
    if(JSON.stringify(actual)!==JSON.stringify(expected))
        throw Error(label+": "+JSON.stringify(actual)+" != "+JSON.stringify(expected));
}
const romSource = fs.readFileSync(path.join(__dirname, "../res/EMU_apple2roms.js"), "utf8");
const romBody = romSource.match(/const A2P_RJ = new Uint8Array\(\[([\s\S]*?)\]\)/);
if (!romBody) throw Error("J-Plus monitor ROM is missing");
const monitor = Array.from(romBody[1].matchAll(/0x([0-9A-Fa-f]{2})\b/g), m => parseInt(m[1],16));
assertEq(monitor.length, 2048, "monitor ROM size");

function fixture(model,initial,options) {
    options=options||{};
    var k=new A2Pkeys(), mask=initial===undefined?0xFF:initial;
    k.setSystemModel(model);
    var vid={state:{annunciator2:true},getCharRomKey:function(){return options.font||"A2_JP";},
        setAnnunciator2:function(v){this.state.annunciator2=v;}};
    // ProDOS may expose arbitrary LC RAM at the monitor addresses.
    var overlay=[0xDC,0xE8,0x00,0xD7,0xD0,0xF6];
    var locations=[0xFBB3,0xFBB4,0xFBB7,0xFBB8,0xFBB9,0xFBBA];
    var banked=options.overlay===true;
    var hw={
        safe_read:function(a){
            if(a===0x32)return mask;
            if(banked && locations.includes(a))return overlay[locations.indexOf(a)];
            return monitor[a-0xF800]||0;
        },
        safe_read_motherboard_rom:function(a){return options.badROM?0:monitor[a-0xF800]||0;}
    };
    var ctx={hw:hw,vid:vid,cpuTick:0};
    var delayedToggle=0;
    function drain() {
        var bytes=[], shifts=[], guard=1000;
        while(k.getInputState().queued && --guard) {
            ctx.cpuTick+=1000;
            k.read(0,ctx);
            if(!k.hasLatchedKey()) {
                if(delayedToggle && --delayedToggle===0) mask^=0xC0;
                continue;
            }
            var code=k.lastkey&0x7F;
            bytes.push(code); shifts.push(k.isLatchedShiftPressed());
            // Repeated reads must not consume another FIFO entry.
            assertEq(k.read(0,ctx),code|0x80,"stable latch");
            k.strobe();
            if(options.alternateBanks) banked=!banked;
            if(code===0x14 && !options.noEcho) {
                if(options.delayedEcho) delayedToggle=options.delayedEcho;
                else mask^=0xC0;
            }
        }
        if(!guard)throw Error("FIFO did not drain");
        return {bytes:bytes,shifts:shifts,mask:mask,an2:vid.state.annunciator2};
    }
    return {k:k,ctx:ctx,drain:drain};
}
function bytes(s){return Array.from(s,function(c){return c.charCodeAt(0);});}
function runTests() {
    var count=0;
    function check(input,expected,opts) {
        opts=opts||{};
        var f=fixture(opts.model||"A2JP",opts.initial,opts);
        f.k.receiveText({data:input});
        var result=f.drain();
        assertEq(result.bytes,bytes(expected),input);
        if(opts.mask!==undefined)assertEq(result.mask,opts.mask,"restored mask");
        if(opts.an2!==undefined)assertEq(result.an2,opts.an2,"AN2");
        count++;
        return result;
    }
    var t="\x14";
    var sample=check("ハロー・ワールド",t+"J)0%*0YD^"+t,{mask:0xFF,an2:false});
    assertEq(sample.shifts,[false,false,true,false,true,true,false,false,false,true,false],"shift flags");
    check("ﾊﾛｰ･ﾜｰﾙﾄﾞ",t+"J)0%*0YD^"+t);
    check("HELLO ハロー WORLD","HELLO "+t+"J)0 "+t+"WORLD");
    check("ハロー", "J)0",{initial:0x3F,mask:0x3F,an2:false});
    check("HELLO", "HELLO",{initial:0x3F,mask:0x3F,an2:true});
    check("hello\r\nworld","HELLO\rWORLD",{an2:true});
    check("ハロー\n",t+"J)0"+t+"\r",{mask:0xFF});
    check("ガギグゲゴ",t+"6^7^8^9^:^"+t);
    check("パピプペポ",t+"J+K+L+M+N+"+t);
    check("ト゛ﾄﾞド",t+"D^D^D^"+t);
    check("。、「」・",t+"!$\"#%"+t);
    check("A/B ハ","A/B "+t+"J"+t);
    check("ハロー","",{model:"A2P",an2:true});
    check("ハロー","",{badROM:true,an2:true});
    check("ハロー","",{font:"A2_US",an2:true});
    check("ハロー",t,{noEcho:true});
    if(!warnings.at(-1).includes("not acknowledged"))throw Error("missing CTRL-T timeout diagnostic");
    check("ハロー",t+"J)0"+t,{delayedEcho:4,mask:0xFF});
    check("ハロー","",{initial:0x7F});
    if(!warnings.at(-1).includes("INVFLG=$7F"))throw Error("missing mask diagnostic");
    check("ハロー","",{badROM:true});
    if(!warnings.at(-1).includes("physical J-Plus monitor ROM signature mismatch"))throw Error("missing ROM diagnostic");
    check("ハロー・ワールド",t+"J)0%*0YD^"+t,{overlay:true,mask:0xFF,an2:false});
    check("ハロー・ワールド",t+"J)0%*0YD^"+t,{alternateBanks:true,mask:0xFF});
    check("ハロー・ワールド","J)0%*0YD^",{overlay:true,initial:0x3F,mask:0x3F});
    check("ハロー",t,{overlay:true,noEcho:true});
    if(!warnings.at(-1).includes("not acknowledged"))throw Error("overlay must not bypass acknowledgement");
    check("ハロー","",{badROM:true,overlay:true});
    if(!warnings.at(-1).includes("mapped ROM/RAM=$DC $E8 $00 $D7 $D0 $F6"))throw Error("missing overlay diagnostic");
    check("ハロー","",{font:"A2_US"});
    if(!warnings.at(-1).includes("font=A2_US"))throw Error("missing font diagnostic");
    var f=fixture("A2JP");
    f.k.receiveText({data:"ハ"}); f.k.receiveText({data:"ロ"});
    assertEq(f.drain().bytes,bytes(t+"J"+t+t+")"+t),"queued batches");
    count++;
    f=fixture("A2JP");
    f.k.receiveText({data:"ハ"});
    f.k.read(0,{...f.ctx,bRO:true});
    assertEq(f.k.hasLatchedKey(),false,"safe read does not dispatch");
    f.k.stop_polling();
    assertEq(f.drain().bytes,[],"cancel");
    count++;
    return count;
}
// Run the actual RetroAppleJS 6502 core with the original Applesoft and
// J-Plus monitor ROMs. The small bus harness drives the production keyboard
// device and AN2 switch; no mock implements the CTRL-T output behaviour.
vm.runInContext(romSource, context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../res/EMU_cpu6502.js"), "utf8"), context);

function applesoftAcceptance() {
    const rom = vm.runInContext('Apple2ROM("A2P_RJ"); apple2Rom', context);
    const mem = new Uint8Array(65536);
    mem.set(rom, 0xD000);
    mem.fill(0xA0, 0x400, 0x800);
    const k = new A2Pkeys();
    k.setSystemModel("A2JP");
    const vid={state:{annunciator2:true},getCharRomKey:function(){return "A2_JP";},
        setAnnunciator2:function(v){this.state.annunciator2=v;}};
    const ctx={hw:{safe_read:a=>mem[a],safe_read_motherboard_rom:a=>rom[a-0xD000]},vid:vid,cpuTick:0};
    const cpu = new context.Cpu6502({
        read(a) {
            if(a===0xC000)return k.read(0,ctx);
            if(a===0xC010){k.strobe();return 0;}
            if(a===0xC05C || a===0xC05D){vid.setAnnunciator2(a===0xC05D);return 0;}
            if(a>=0xC000 && a<0xD000)return 0;
            return mem[a];
        },
        write(a,v) {
            if(a>=0xD000)return;
            if(a===0xC05C || a===0xC05D){vid.setAnnunciator2(a===0xC05D);return;}
            if(a>=0xC000 && a<0xD000)return;
            mem[a]=v;
        }
    });
    function cycle(n){for(let i=0;i<n;i++){ctx.cpuTick++;cpu.cycle();}}
    cpu.setState({pc:mem[0xFFFC]+256*mem[0xFFFD],sp:0xFD,p:0x20});
    cycle(2000000);
    k.receiveText({data:"POKE -16292,0\n"});
    cycle(200000);
    assertEq(vid.state.annunciator2,false,"Applesoft POKE selects Kana bank");
    assertEq(mem[0x32],0xFF,"Applesoft output mask");
    const row=mem[0x25],col=mem[0x24];
    const start=0x400+(row%8)*0x80+Math.floor(row/8)*40+col;
    const warningCount=warnings.length;
    k.receiveText({data:"ハロー・ワールド"});
    cycle(20000);
    assertEq(warnings.length,warningCount,"no paste warning");
    assertEq(Array.from(mem.slice(start,start+9)),
        [0x0A,0x29,0x30,0x25,0x2A,0x30,0x19,0x04,0x1E],"actual Kana screen bytes");
    assertEq(mem[0x32],0xFF,"restored actual output mask");
    assertEq(k.getInputState().queued,0,"actual FIFO drained");
}

const count = runTests();
applesoftAcceptance();
console.log(count + " J-Plus keyboard regression tests and Applesoft ROM acceptance passed");
