/*
 * LIRON URL startup and Pasteboard script regression coverage.
 * Run with: node --test tests/liron_pasteboard_autoboot.test.cjs
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const ioSource = fs.readFileSync(path.join(ROOT,"res/EMU_apple2io.js"),"utf8");
const first = ioSource.indexOf("function EMU_peripheralSupportsSystem(");
const last = ioSource.indexOf("function Apple2IO(",first);
assert.ok(first>=0 && last>first,"slot override functions must remain discoverable");
const slotContext = vm.createContext({});
vm.runInContext(ioSource.slice(first,last),slotContext,{filename:"EMU_apple2io.js"});

function plan(raw)
{
    const operations=[];
    const backing={0:["A2BO"],1:["MS16K"],7:["DISKII"]};
    const slotMap = new Proxy(backing,{
        deleteProperty(target,key)
        {
            operations.push(["unmount-default",String(key)]);
            return Reflect.deleteProperty(target,key);
        },
        set(target,key,value)
        {
            operations.push(["mount",String(key),Array.from(value)]);
            return Reflect.set(target,key,value);
        }
    });
    const slotR={slotMap,slotFit:{6:["DISKII","LIRON"],7:["DISKII","LIRON"]}};
    const catalog={LIRON:{SYScode:"A2P"},DISKII:{SYScode:"A2P"}};
    const discovered={LIRON:{slotLock:false},DISKII:{slotLock:false}};
    const result = slotContext.EMU_applyURLSlotOverrides(
        slotR,raw,catalog,[0,1,2,3,4,5,6,7],discovered,"A2P");
    return {slotMap,operations,result};
}

test("unencoded slot override explicitly removes DISKII before installing LIRON",()=>
{
    const p=plan("6:LIRON");
    assert.equal(p.result.warnings.length,0);
    assert.deepEqual(Array.from(p.slotMap[7]),["LIRON"]);
    assert.deepEqual(p.operations.filter(op=>op[1]==="7"),[
        ["unmount-default","7"],["mount","7",["LIRON"]]
    ]);
});

test("URLSearchParams percent-encoded colon is decoded and mounts LIRON",()=>
{
    const p=plan("6%3ALIRON");
    assert.equal(p.result.warnings.length,0);
    assert.deepEqual(Array.from(p.slotMap[7]),["LIRON"]);
    assert.deepEqual(p.operations.filter(op=>op[1]==="7"),[
        ["unmount-default","7"],["mount","7",["LIRON"]]
    ]);
});

test("encoded comma allows moving DISKII to slot 5 while installing LIRON in slot 6",()=>
{
    const p=plan("5%3ADISKII%2C6%3ALIRON");
    assert.equal(p.result.warnings.length,0);
    assert.deepEqual(Array.from(p.slotMap[6]),["DISKII"]);
    assert.deepEqual(Array.from(p.slotMap[7]),["LIRON"]);
});

test("encoded NONE explicitly removes the default controller",()=>
{
    const p=plan("6%3ANONE");
    assert.equal(p.result.warnings.length,0);
    assert.equal(Object.prototype.hasOwnProperty.call(p.slotMap,7),false);
});

test("invalid encoding must not displace configured DISKII",()=>
{
    for(const input of ["6%ZZLIRON","6%3AUNKNOWN"])
    {
        const p=plan(input);
        assert.equal(p.result.warnings.length,1);
        assert.deepEqual(Array.from(p.slotMap[7]),["DISKII"]);
        assert.equal(p.operations.length,0);
    }
});

const scriptText = fs.readFileSync(
    path.join(ROOT,"scripts/Pasteboard/PASTEBOARD_LIRON_HD20_Autoboot.js"),"utf8");

function runScript(pcode,allowUnmount=true)
{
    const actions=[];
    const slot={peripheral:pcode?{id:{PCODE:pcode}}:null};
    const io={
        slots:Array.from({length:8},(_,n)=>n===7?slot:undefined),
        unmount(n)
        {
            actions.push(["unmount",n]);
            if(!allowUnmount)return false;
            delete slot.peripheral;
            return true;
        }
    };
    const location={
        href:"https://retroapplejs.github.io/index.html?slots=6%3ADISKII&sys=A2P",
        protocol:"https:",
        assign(url){actions.push(["reload",url]);}
    };
    const context=vm.createContext({
        window:{location},
        apple2plus:{hwObj(){return {io};}},
        URL
    });
    const machine=vm.runInContext(scriptText+"\n({initialState,states});",context,{
        filename:"PASTEBOARD_LIRON_HD20_Autoboot.js"
    });
    const data={};
    const report={log(){},warn(){}};
    const invoke=()=>machine.states[machine.initialState]({data,console:report});
    return {actions,data,invoke};
}

test("Pasteboard unmounts live DISKII at internal index 7 before navigating",()=>
{
    const ctx=runScript("DISKII");
    assert.deepEqual(ctx.invoke(),{done:true});
    assert.equal(ctx.data.unmounted,"DISKII");
    assert.deepEqual(ctx.actions[0],["unmount",7]);
    assert.equal(ctx.actions[1][0],"reload");
    const uri=new URL(ctx.actions[1][1]);
    assert.equal(uri.searchParams.get("slots"),"6:LIRON");
    assert.equal(uri.searchParams.get("sys_rom"),"A2P_RL");
    assert.equal(uri.searchParams.get("HD20_SLOT"),"6");
    assert.equal(uri.searchParams.get("HD20_UNIT"),"1");
    assert.equal(uri.searchParams.get("HD20_DIR"),"disks/ProDos/BLANK_HD20.po.gz");
});

test("Pasteboard does not unmount an already installed LIRON",()=>
{
    const ctx=runScript("LIRON");
    assert.deepEqual(ctx.invoke(),{done:true});
    assert.equal(ctx.actions.length,1);
    assert.equal(ctx.actions[0][0],"reload");
});

test("Pasteboard aborts rather than rebooting while DISKII cannot be unmounted",()=>
{
    const ctx=runScript("DISKII",false);
    assert.throws(ctx.invoke,/Cannot unmount DISKII/);
    assert.deepEqual(ctx.actions,[["unmount",7]]);
});
