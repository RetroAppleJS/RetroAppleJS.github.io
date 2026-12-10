// Real browser acceptance: reproduce the ProDOS BASIC session reported by the user.
import assert from "node:assert/strict";
import {chromium} from "playwright";

const browser=await chromium.launch({headless:true,args:["--autoplay-policy=no-user-gesture-required"]});
const page=await browser.newPage({viewport:{width:1600,height:1000}});
const warnings=[];
page.on("console",m=>{if(m.text().includes("J-Plus paste stopped"))warnings.push(m.text());});
const root=(process.env.RETROAPPLE_URL||"http://127.0.0.1:8000").replace(/\/$/,"");
try {
    await page.goto(root+"/index.html?sys=A2JP&disp=canvas&D1_DIR=ProDos/ProDOS_8_JPlus.dsk&boot=1",{waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>{
        if(typeof apple2plus==="undefined" || !apple2plus || !apple2plus.hwObj)return false;
        const hw=apple2plus.hwObj();
        const screen=hw.safe_dump(0x400,0x7ff);
        const text=Array.from(screen,v=>String.fromCharCode(v&0x7f)).join("");
        const k=apple2plus.keysObj();
        return /PRODOS BASIC/.test(text) && k && k.getInputState().pollCount>0;
    },null,{timeout:120000});
    const paste=async text=>{
        const accepted=await page.evaluate(text=>{
            document.getElementById("EMUboardText").value=text;
            return onBoardPaste();
        },text);
        assert.notEqual(accepted,false,"pasteboard accepted text");
    };
    await paste("POKE -16292,0\n");
    await page.waitForFunction(()=>{
        const hw=apple2plus.hwObj(),k=apple2plus.keysObj();
        const s=k.getInputState();
        return !s.queued && !s.latched && apple2plus.vidObj().state.annunciator2===false &&
            hw.safe_read(0x32)===0xff;
    },null,{timeout:30000});
    const before=await page.evaluate(()=>{
        const hw=apple2plus.hwObj();
        const addrs=[0xFBB3,0xFBB4,0xFBB7,0xFBB8,0xFBB9,0xFBBA];
        return {physical:addrs.map(a=>hw.safe_read_motherboard_rom(a)),
            mapped:addrs.map(a=>hw.safe_read(a))};
    });
    assert.deepEqual(before.physical,[0xc9,0x94,0xa5,0x32,0x49,0xc0]);
    console.log("ProDOS physical/mapped signatures",before);
    await paste("ハロー・ワールド");
    await page.waitForFunction(()=>{
        const hw=apple2plus.hwObj(),k=apple2plus.keysObj(),s=k.getInputState();
        if(s.queued || s.latched || hw.safe_read(0x32)!==0xff)return false;
        const needle=[0x0a,0x29,0x30,0x25,0x2a,0x30,0x19,0x04,0x1e];
        for(let row=0;row<24;row++){
            const start=0x400+(row%8)*0x80+Math.floor(row/8)*40;
            const cells=Array.from(hw.safe_dump(start,start+39));
            if(cells.some((_,i)=>needle.every((v,j)=>cells[i+j]===v)))return true;
        }
        return false;
    },null,{timeout:30000});
    assert.deepEqual(warnings,[],"no J-Plus rejection");
    console.log("ProDOS BASIC Katakana paste verified in browser");
} finally {
    if(warnings.length)console.error(warnings.join("\n"));
    await browser.close();
}
