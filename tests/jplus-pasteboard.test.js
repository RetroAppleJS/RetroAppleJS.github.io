// Run with: node tests/jplus-pasteboard.test.js
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../res/EMU_DEVICE_keyboard.js"), "utf8");
const context = vm.createContext({oEMU:{}, console:{warn:function(){}}});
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
    var ctx={hw:{safe_read:function(a){return a===0x32?mask:(options.badROM?0:monitor[a-0xF800]||0);}},vid:vid};
    function drain() {
        var bytes=[], shifts=[], guard=1000;
        while(k.getInputState().queued && --guard) {
            k.read(0,ctx);
            if(!k.hasLatchedKey()) continue;
            var code=k.lastkey&0x7F;
            bytes.push(code); shifts.push(k.isLatchedShiftPressed());
            // Repeated reads must not consume another FIFO entry.
            assertEq(k.read(0,ctx),code|0x80,"stable latch");
            k.strobe();
            if(code===0x14 && !options.noEcho) mask^=0xC0;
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
    check("ハロー","",{initial:0x7F});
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
const count = runTests();
console.log(count + " J-Plus pasteboard regression tests passed");
