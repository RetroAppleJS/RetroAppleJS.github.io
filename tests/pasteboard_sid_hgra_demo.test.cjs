/* SID + HGRA Pasteboard demonstration and real DOS 3.3 disk contract.
 * node --test tests/pasteboard_sid_hgra_demo.test.cjs
 */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const disk = fs.readFileSync(path.join(root, "disks/Audio/SID.dsk"));
const source = fs.readFileSync(path.join(root,
    "scripts/Pasteboard/PASTEBOARD_SID_HGRA_Boot_Demo.js"), "utf8");

function sector(t, s) {
    return disk.subarray(t * 4096 + s * 256, t * 4096 + (s + 1) * 256);
}

function dos33Catalog() {
    const vtoc = sector(17, 0), entries = new Map(), visited = new Set();
    let t = vtoc[1], s = vtoc[2];
    while (t && !visited.has(t + ":" + s)) {
        visited.add(t + ":" + s);
        const cat = sector(t, s);
        for (let i = 0; i < 7; i++) {
            const off = 0x0B + i * 35, ft = cat[off], fs = cat[off + 1];
            if (!ft || ft === 0xff) continue;
            const name = [...cat.subarray(off + 3, off + 33)]
                .map(byte => String.fromCharCode(byte & 0x7f)).join("").trim();
            entries.set(name, {track:ft, sector:fs, type:cat[off + 2]});
        }
        t = cat[1]; s = cat[2];
    }
    return entries;
}

function readBinary(entry) {
    const list = sector(entry.track, entry.sector);
    const blocks = [];
    for (let pos = 0x0C; pos < 256; pos += 2) {
        const track = list[pos], sec = list[pos + 1];
        if (!track) break;
        blocks.push(sector(track, sec));
    }
    const raw = Buffer.concat(blocks);
    const address = raw.readUInt16LE(0), length = raw.readUInt16LE(2);
    return {address, length, bytes:raw.subarray(4, length + 4)};
}

test("actual SID.dsk catalog, load addresses and interrupt patch are correct", () => {
    assert.equal(disk.length, 143360);
    const files = dos33Catalog();
    for (const name of ["HGRA_PLAY","MR_OIZO.HGRA","SID_PLAY3","FLAT-BEAT.SID"])
        assert.ok(files.has(name), name + " missing from disk");
    assert.equal(files.has("MR_OIZI.HGRA"), false);
    const hgra = readBinary(files.get("HGRA_PLAY"));
    // Older disk releases started PHP/SEI/CLD; the corrected disk has
    // PHP/CLI/CLD, already allowing IRQ-based SID playback.
    assert.equal(hgra.bytes[0],0x08);
    assert.ok(hgra.bytes[1]===0x78 || hgra.bytes[1]===0x58,
        "Expected SEI (old) or CLI (new) at $8001");
    assert.equal(hgra.bytes[2],0xD8);
    assert.equal(hgra.address, 0x8000);
    assert.ok(hgra.address + hgra.length <= 0x84D1);
    const sid = readBinary(files.get("SID_PLAY3"));
    assert.equal(sid.address, 0x84D1);
    assert.equal(sid.length, 0x112f);
    assert.equal(sid.address + sid.length, 0x9600);
    const animation = readBinary(files.get("MR_OIZO.HGRA"));
    assert.equal(animation.address, 0x2000);
    assert.equal(animation.bytes.subarray(0x2000, 0x2004).toString("ascii"), "HGRA");
    assert.ok(animation.address + animation.length <= 0x6000);
    const tune = readBinary(files.get("FLAT-BEAT.SID"));
    assert.equal(tune.address, 0x6000);
    assert.equal(tune.bytes.subarray(0,4).toString("ascii"), "PSID");
});

function demoFixture(allowPlay = true) {
    const mem = new Uint8Array(65536), events = [], uiSnapshots=[];
    let speed = 100, mode = "canvas";
    const card = code => ({
        id: {PCODE:code},
        readSlotIO:()=>0x53,
        restart:()=>events.push("restart:"+code)
    });
    const io = {
        slots:Array.from({length:9},(_,i)=>({slotTitle:"PR#"+(i-1)})),
        slot_ctx:{peripheral_slots:{}},
        slotsRender(hostId,slots){
            assert.equal(hostId,"peripheral_slots");
            assert.equal(slots,this.slots);
            uiSnapshots.push([this.slots[5]?.peripheral?.id.PCODE||null,
                this.slots[7]?.peripheral?.id.PCODE||null]);
            events.push("slot-manager:refresh");
        },
        refreshDeviceToolboxes(arg){
            assert.equal(arg.id,"devices");
            events.push("device-controls:refresh");
        },
        refreshMountedPeripheralUI(){
            this.slotsRender("peripheral_slots",this.slots);
            this.refreshDeviceToolboxes({id:"devices"});
        },
        SLOT2obj(n){return this.slots[n]?.peripheral||null;},
        scanPeripheralContainers(){return {SID:{PCODE:"SID"},DISKII:{PCODE:"DISKII"}};},
        mount(_config,info,n){
            events.push("mount:"+info.PCODE+"@"+(n-1));
            return {pObj:card(info.PCODE),sInfo:{}};
        },
        provisionPeripheral(p){events.push("attach:"+p.id.PCODE);}
    };
    const hw={io,write:(addr,value)=>{
        mem[addr]=value;events.push("write:"+addr.toString(16));
    }};
    const video={
        getRendererInstance(name){return name==="threejs"?{id:{DCODE:"A2THR"}}:null;},
        setModeByDCODE(){mode="threejs";return true;},
        getRenderMode(){return mode;}
    };
    const apple={
        cpu:{setSpeed:async pct=>{speed=pct;events.push("CPU "+pct);}},
        disk:{
            listOffline:async()=>[{name:"SID.dsk",path:"disks/Audio/SID.dsk",size:143360}],
            loadOffline:async({slot,drive,path})=>{
                assert.equal(slot,6);
                assert.equal(drive,1);
                assert.equal(path,"disks/Audio/SID.dsk");
                events.push("disk:"+path);
                return {slot:6,drive:"D1",path,bytes:143360};
            }
        },
        reboot:async()=>events.push("reboot"),
        text:{
            waitForReady:async()=>true,
            waitForDrain:async()=>true,
            type:async cmd=>{
                events.push(cmd.trim());
                if (cmd==="BLOAD HGRA_PLAY\r") mem.set([0x08,0x78,0xD8],0x8000);
                if (cmd==="BLOAD MR_OIZO.HGRA\r") mem.set([72,71,82,65],0x4000);
                if (cmd==="BRUN SID_PLAY3\r") mem.set([0x4C,0xF3,0x8F],0x03F5);
                if (cmd==="BLOAD FLAT-BEAT.SID\r") mem.set([80,83,73,68],0x6000);
                if (cmd==="&PLAY\r") {
                    mem[0x93EE] = allowPlay ? 1 : 0;
                    mem[0x93F2] = allowPlay ? 1 : 0;
                    mem[0x8E94] = allowPlay ? 0 : 2;
                }
            }
        },
        memory:{
            capture:async(addr,len)=>mem.slice(addr,addr+len),
            read:async addr=>mem[addr]
        },
        script:{hide:async()=>events.push("hide")}
    };
    const globalApi={
        apple2plus:{hwObj:()=>hw},
        oApple2Video:video,
        _CFG_PSLOT:{SID:{},DISKII:{}},
        EMU_system_get:()=>"A2P",
        EMU_mountDiskImage:()=>{throw new Error("Should use embedded disk API, not direct mount");},
        fetch:async()=>{throw new Error("Should not fetch SID.dsk over the network");}
    };
    const make = new Function(
        "apple","console","print","data",
        ...Object.keys(globalApi),
        '"use strict";\n'+source+
        '\nreturn {initialState,states};'
    );
    const data={};
    const config=make(apple,{log(){}},()=>{},data,...Object.values(globalApi));
    return {
        events,mem,data,config,uiSnapshots,
        get speed(){return speed;},
        get mode(){return mode;},
        async run() {
            let state=config.initialState;
            for (let n=0; n<30; n++) {
                const next=await config.states[state]({
                    apple,data,console:{log(){}}
                });
                if (next?.done) return;
                state=next;
            }
            throw new Error("state machine did not complete");
        }
    };
}

test("demo mounts SID/DISKII, boots at 400%, starts music then runs IRQ-enabled HGRA",async()=>{
    const f=demoFixture();
    await f.run();
    assert.equal(f.mode,"threejs");
    assert.equal(f.speed,100);
    assert.equal(f.mem[0x8001],0x58);
    assert.deepEqual(f.uiSnapshots,[["SID",null],["SID","DISKII"]],
        "Slot Manager must reflect each mounted peripheral immediately");
    assert.equal(f.events.filter(e=>e==="device-controls:refresh").length,2);
    assert.deepEqual(f.events.filter(s=>!s.startsWith("attach:") && !s.startsWith("restart:") &&
        !s.startsWith("write:") && !s.endsWith(":refresh")),[
        "mount:SID@4", "CPU 400", "mount:DISKII@6",
        "disk:disks/Audio/SID.dsk", "reboot",
        "BLOAD HGRA_PLAY", "BLOAD MR_OIZO.HGRA", "BRUN SID_PLAY3",
        "BLOAD FLAT-BEAT.SID", "CPU 100", "&PLAY", "hide", "CALL 32768"
    ]);
});

test("demo refuses to launch animation if SID playback failed",async()=>{
    const f=demoFixture(false);
    await assert.rejects(f.run(),/SID playback did not start \(native error 2\)/);
    assert.equal(f.events.includes("CALL 32768"),false);
});
