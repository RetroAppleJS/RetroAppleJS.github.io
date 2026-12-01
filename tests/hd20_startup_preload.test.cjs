/*
 * LIRON HD20 startup URL + gzip media regression tests.
 * Run with: node --test tests/hd20_startup_preload.test.cjs
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname,"..");
const source = fs.readFileSync(path.join(root,"res/EMU_apple2main.js"),"utf8");
const deviceStart = source.indexOf("function EMU_smartportDevice(");
const deviceEnd = source.indexOf("function EMU_unidisk35Device(",deviceStart);
const loaderStart = source.indexOf("function EMU_HD20_urlRequest(");
const loaderEnd = source.indexOf("/*\n * D1_DIR startup",loaderStart);
assert.ok(deviceStart>=0 && deviceEnd>deviceStart && loaderStart>=0 && loaderEnd>loaderStart);

const IMAGE_SIZE = 20971520;
const diskBytes = new Uint8Array(IMAGE_SIZE);

function harness({protocol="https:",payload=diskBytes,failFetch=false,
                  failMount=false,reportWrongFilename=false}={})
{
    const trace=[];
    let state={
        mediaLoaded:true,mediaFilename:"",mediaBytes:IMAGE_SIZE
    };
    const hd20={
        id:{DCODE:"HD20"},getUnit(){return 1;},
        getState(){return state;}
    };
    const card={
        id:{PCODE:"LIRON"},devices:[hd20],
        deviceToolSyncMediaControls(unit){trace.push(["sync",unit]);}
    };
    const io={
        SLOT2obj(n){return n===7?card:null;},
        slot2ID(){return 6;},
        refreshDeviceToolboxes(){trace.push(["refresh"]);}
    };
    const context=vm.createContext({
        Uint8Array,
        document:{location:{protocol}},
        apple2plus:{hwObj(){return {io};}},
        fetch:async function(url)
        {
            trace.push(["fetch",url]);
            if(failFetch) throw new TypeError("fetch blocked");
            return {
                ok:true,status:200,
                arrayBuffer:async()=>payload.buffer.slice(payload.byteOffset,payload.byteOffset+payload.byteLength)
            };
        },
        pako:{ungzip(bytes)
        {
            trace.push(["ungzip",bytes.length]);
            return diskBytes;
        }},
        EMU_mountDiskImage:function(bytes,slot,code,name,unit)
        {
            trace.push(["mount",slot,code,name,unit,bytes.length]);
            if(failMount) return false;
            state={
                mediaLoaded:true,
                mediaFilename:reportWrongFilename?"":"BLANK_HD20.po",
                mediaBytes:bytes.length
            };
            return true;
        },
        console:{log(){},warn(){},info(){},error(){}}
    });
    vm.runInContext(source.slice(deviceStart,deviceEnd)+
        "\n"+source.slice(loaderStart,loaderEnd),context,{filename:"EMU_apple2main.js"});
    const request=context.EMU_HD20_urlRequest({
        HD20_DIR:"disks%2FProDos%2FBLANK_HD20.po.gz",
        HD20_SLOT:"6",HD20_UNIT:"1"
    });
    return {context,request,trace,getState:()=>state};
}

test("encoded HD20 URL resolves to physical slot 6, unit 1, exact file",()=>{
    const h=harness();
    assert.equal(h.request.slot,6);
    assert.equal(h.request.unit,1);
    assert.equal(h.request.filename,"ProDos/BLANK_HD20.po.gz");
});

test("served gzip is decompressed, mounted on LIRON unit 1, and UI refreshed",async()=>{
    const h=harness({payload:new Uint8Array([0x1f,0x8b,0x08,0x00])});
    assert.equal(await h.context.EMU_HD20_loadFromURL(h.request),true);
    assert.deepEqual(h.trace[0],["fetch","disks/ProDos/BLANK_HD20.po.gz"]);
    assert.deepEqual(h.trace[1],["ungzip",4]);
    assert.deepEqual(h.trace[2],[
        "mount",7,"HD20","ProDos/BLANK_HD20.po",1,IMAGE_SIZE
    ]);
    assert.ok(h.trace.some(x=>x[0]==="sync"));
    assert.ok(h.trace.some(x=>x[0]==="refresh"));
    assert.equal(h.getState().mediaFilename,"BLANK_HD20.po");
});

test("HTTP Content-Encoding gzip already decoded by browser is not inflated twice",async()=>{
    const h=harness();
    assert.equal(await h.context.EMU_HD20_loadFromURL(h.request),true);
    assert.equal(h.trace.some(x=>x[0]==="ungzip"),false);
    assert.equal(h.trace.some(x=>x[0]==="mount"),true);
});

test("file:// launches load from public HTTPS rather than disallowed sibling file:// fetch",async()=>{
    const h=harness({protocol:"file:"});
    await h.context.EMU_HD20_loadFromURL(h.request);
    assert.deepEqual(h.trace[0],[
        "fetch",
        "https://raw.githubusercontent.com/RetroAppleJS/RetroAppleJS.github.io/main/disks/ProDos/BLANK_HD20.po.gz"
    ]);
});

test("local file bytes can mount directly without any network request",()=>{
    const h=harness({protocol:"file:"});
    assert.equal(h.context.EMU_HD20_mountBytes(diskBytes,{
        filename:"BLANK_HD20.po",slot:6,unit:1
    },"local file picker"),true);
    assert.equal(h.trace.some(x=>x[0]==="fetch"),false);
    assert.equal(h.getState().mediaFilename,"BLANK_HD20.po");
});

test("invalid compressed payload rejects rather than mounting unformatted fallback",async()=>{
    const h=harness({payload:new Uint8Array([1,2,3,4])});
    await assert.rejects(h.context.EMU_HD20_loadFromURL(h.request),/neither gzip nor a decoded/);
    assert.equal(h.trace.some(x=>x[0]==="mount"),false);
});

test("media verification catches missing resident filename even if mount reports true",async()=>{
    const h=harness({reportWrongFilename:true});
    await assert.rejects(h.context.EMU_HD20_loadFromURL(h.request),/mount verification failed/);
    assert.equal(h.trace.some(x=>x[0]==="mount"),true);
});

test("mount errors and blocked file:// network fetch are surfaced",async()=>{
    const h1=harness({failMount:true});
    await assert.rejects(h1.context.EMU_HD20_loadFromURL(h1.request),/rejected by LIRON/);
    const h2=harness({protocol:"file:",failFetch:true});
    await assert.rejects(h2.context.EMU_HD20_loadFromURL(h2.request),/network access/);
});
