/*
 * ProntoDOS SID + HGRA demo — Pasteboard State Machine.
 *
 * Source disk: embedded disks/Audio/SID.dsk (DOS 3.3, PR#6, D1).
 * SID: PR#4, CPU: 400% through boot/loading, 100% for music/animation.
 * Display: threejs. Launch order mirrors the requested DOS commands.
 *
 * Catalog correction: the repository disk has MR_OIZO.HGRA (letter O),
 * not MR_OIZI.HGRA. The source stream is staged at $2000/$4000.
 *
 * IRQ compatibility: older disks may have PHP / SEI / CLD at $8000.
 * If $8001 is SEI ($78), replace only that byte with CLI ($58) IN RAM.
 * Updated disks already contain CLI and need no patch. No disk writes.
 *
 * The current SID_PLAY3 on this disk loads at $84D1 and ends at $95FF.
 * It is compatible with HGRA_PLAY at $8000 and the HGRA data at $2000.
 */

const initialState = "configure";
const stateTimeoutMs = 120000;
const traceFrames = false;

const DISK_PATH = "disks/Audio/SID.dsk";
const HGRA_FILENAME = "MR_OIZO.HGRA";  // Actual file in this disk's catalog.

function ioBus() {
    const io = (typeof apple2plus !== "undefined" && apple2plus?.hwObj)
        ? apple2plus.hwObj()?.io : null;
    if (!io || !Array.isArray(io.slots))
        throw new Error("Apple II I/O bus is not initialized.");
    return io;
}

// Keep the Slot Manager and peripheral control toolbox in sync with live
// io.slots, including mounts performed directly by this Pasteboard script.
// The fallback also works in emulator builds preceding refreshMountedPeripheralUI.
function refreshMountedUI() {
    const io = ioBus();
    if (typeof io.refreshMountedPeripheralUI === "function") {
        io.refreshMountedPeripheralUI();
        return;
    }
    if (typeof io.slotsRender === "function")
        for (const id of Object.keys(io.slot_ctx || {}))
            io.slotsRender(id, io.slots);
    if (typeof io.refreshDeviceToolboxes === "function")
        io.refreshDeviceToolboxes({id:"devices"});
}

function ensureSIDSlot4() {
    const io = ioBus();
    const slot = io.slots[5]; // Internal +1 numbering: physical PR#4.
    if (!slot) throw new Error("PR#4 is not available.");

    if (slot.peripheral?.id?.PCODE !== "SID") {
        if (slot.peripheral) {
            if (slot.lock || !io.unmount(5))
                throw new Error("Cannot replace the peripheral occupying PR#4.");
        }

        const info = io.scanPeripheralContainers?.().SID;
        const config = typeof _CFG_PSLOT !== "undefined" ? _CFG_PSLOT.SID : null;
        if (!info || !config)
            throw new Error("SID peripheral is unavailable or incompatible with this Apple II model.");

        const result = io.mount(config, info, 5);
        if (!result?.pObj)
            throw new Error("SID peripheral could not be mounted in PR#4.");
        Object.assign(slot, result.sInfo);
        slot.peripheral = result.pObj;
        const model = typeof EMU_system_get === "function" ? EMU_system_get() : "A2P";
        io.provisionPeripheral(result.pObj, model);
        if (typeof result.pObj.restart === "function") result.pObj.restart();
    }

    const sid = io.SLOT2obj(5);
    if (sid?.id?.PCODE !== "SID" ||
        typeof sid.readSlotIO !== "function" ||
        sid.readSlotIO(0xC0C0, {bRO:true}) !== 0x53)
        throw new Error("SID signature $53 is missing at slot-4 $C0C0.");
    return sid;
}

function setThreeJS() {
    if (typeof oApple2Video === "undefined" || !oApple2Video)
        throw new Error("Apple II video multiplexer is unavailable.");
    const renderer = oApple2Video.getRendererInstance?.("threejs", true);
    if (!renderer?.id?.DCODE ||
        !oApple2Video.setModeByDCODE?.(renderer.id.DCODE, null, false) ||
        oApple2Video.getRenderMode?.() !== "threejs")
        throw new Error("Cannot select the threejs screen renderer.");
}

function ensureDiskII() {
    const io = ioBus();
    const slot = io.slots[7]; // Physical PR#6.
    if (!slot) throw new Error("PR#6 is not available.");
    if (slot.peripheral?.id?.PCODE === "DISKII") return;

    if (slot.peripheral && (slot.lock || !io.unmount(7)))
        throw new Error("Cannot replace the peripheral occupying PR#6.");
    const info = io.scanPeripheralContainers?.().DISKII;
    const config = typeof _CFG_PSLOT !== "undefined" ? _CFG_PSLOT.DISKII : null;
    if (!info || !config)
        throw new Error("DISKII peripheral is unavailable on this Apple II model.");
    const result = io.mount(config, info, 7);
    if (!result?.pObj)
        throw new Error("DISKII could not be mounted in PR#6.");
    Object.assign(slot, result.sInfo);
    slot.peripheral = result.pObj;
    const model = typeof EMU_system_get === "function" ? EMU_system_get() : "A2P";
    io.provisionPeripheral(result.pObj, model);
    if (typeof result.pObj.restart === "function") result.pObj.restart();
}

async function mountDisk(apple) {
    ensureDiskII();

    // SID.dsk is now a zlib-compressed embedded Disk II asset in
    // EMU_CARD_appledisk2.js. Avoid fetch(): it fails for file:// pages
    // and in other environments where the repo path isn't served.
    const offline = await apple.disk.listOffline(6);
    if (!offline.some(d => d.path === DISK_PATH))
        throw new Error("This RetroAppleJS build does not embed " + DISK_PATH +
            ". Update the emulator to the SID/HGRA Pasteboard version.");

    const mounted = await apple.disk.loadOffline({
        slot:6, drive:1, path:DISK_PATH
    });
    if (mounted?.bytes !== 143360 || mounted?.slot !== 6)
        throw new Error("Embedded SID.dsk was not mounted correctly in S6,D1.");
}

// Wait until DOS has finished the command AND returned to keyboard polling.
// A successful Pasteboard send alone does not mean the guest consumed it.
async function dosCommand(apple, cmd) {
    await apple.text.waitForReady({timeout:60000, stableMs:200, minPolls:3});
    await apple.text.type(cmd + "\r");
    await apple.text.waitForDrain({timeout:60000});
    await apple.text.waitForReady({timeout:60000, stableMs:200, minPolls:3});
}

const states = {
    configure: async ({apple, console, data}) => {
        data.steps = [];
        ensureSIDSlot4();
        refreshMountedUI();
        data.steps.push("SID mounted in PR#4");
        await apple.cpu.setSpeed(400);
        data.steps.push("CPU 400%");
        setThreeJS();
        data.steps.push("threejs renderer");
        console.log("SID PR#4, CPU 400%, threejs selected.");
        return "insertDisk";
    },

    insertDisk: async ({apple, console, data}) => {
        await mountDisk(apple);
        refreshMountedUI();
        data.steps.push("SID.dsk in PR#6,D1");
        console.log("Mounted " + DISK_PATH);
        return "bootDisk";
    },

    bootDisk: async ({apple, console}) => {
        await apple.reboot();
        console.log("Rebooting from SID.dsk at 400%...");
        return "waitForDos";
    },

    waitForDos: async ({apple, data, console}) => {
        // ProntoDOS / Applesoft ] prompt. Do not send commands during boot.
        await apple.text.waitForReady({
            prompt:/(?:^|\n)\s*]/, timeout:90000
        });
        ensureSIDSlot4(); // The mounted SID must survive reboot.
        data.steps.push("ProntoDOS booted");
        console.log("ProntoDOS ready.");
        return "loadHGRAPlayer";
    },

    loadHGRAPlayer: async ({apple, data, console}) => {
        await dosCommand(apple, "BLOAD HGRA_PLAY");
        const bytes = await apple.memory.capture(0x8000, 3);
        if (bytes[0] !== 0x08 || bytes[2] !== 0xD8 ||
            (bytes[1] !== 0x78 && bytes[1] !== 0x58))
            throw new Error("HGRA_PLAY has an unexpected entry at $8000.");
        data.steps.push("BLOAD HGRA_PLAY");
        console.log("HGRA_PLAY loaded at $8000.");
        return "enableAnimationIRQ";
    },

    enableAnimationIRQ: async ({apple, data, console}) => {
        // Patch the old disk binary IN RAM only; do not touch the disk.
        const opcode = await apple.memory.read(0x8001);
        if (opcode === 0x78) {
            const hw = apple2plus.hwObj();
            if (typeof hw.write !== "function")
                throw new Error("Cannot patch the HGRA player in RAM.");
            hw.write(0x8001, 0x58);  // CLI instead of SEI.
            data.steps.push("patched HGRA $8001 SEI -> CLI");
            console.log("Enabled SID timer IRQs during animation ($8001=CLI).");
        } else if (opcode !== 0x58) {
            throw new Error("Unexpected HGRA interrupt opcode at $8001.");
        }
        if (await apple.memory.read(0x8001) !== 0x58)
            throw new Error("HGRA interrupt enable did not persist.");
        return "loadAnimation";
    },

    loadAnimation: async ({apple, data, console}) => {
        await dosCommand(apple, "BLOAD " + HGRA_FILENAME);
        const magic = await apple.memory.capture(0x4000, 4);
        if (String.fromCharCode(...magic) !== "HGRA")
            throw new Error("Animation stream has no HGRA header at $4000.");
        data.steps.push("BLOAD " + HGRA_FILENAME);
        console.log(HGRA_FILENAME + " loaded.");
        return "installSIDPlayer";
    },

    installSIDPlayer: async ({apple, data, console}) => {
        await dosCommand(apple, "BRUN SID_PLAY3");
        const hook = await apple.memory.capture(0x03F5, 3);
        if (hook[0] !== 0x4C ||
            (hook[1] | (hook[2] << 8)) !== 0x8FF3)
            throw new Error("SID_PLAY3 did not install its Applesoft & hook.");
        data.steps.push("BRUN SID_PLAY3");
        console.log("SID ampersand commands installed.");
        return "loadSong";
    },

    loadSong: async ({apple, data, console}) => {
        await dosCommand(apple, "BLOAD FLAT-BEAT.SID");
        const signature = await apple.memory.capture(0x6000, 4);
        if (String.fromCharCode(...signature) !== "PSID")
            throw new Error("FLAT-BEAT.SID was not staged at $6000.");
        data.steps.push("BLOAD FLAT-BEAT.SID");
        console.log("FLAT-BEAT.SID staged at $6000.");
        return "normalSpeed";
    },

    normalSpeed: async ({apple, data, console}) => {
        await apple.cpu.setSpeed(100);
        data.steps.push("CPU 100%");
        console.log("Restored normal 100% speed.");
        return "startMusic";
    },

    startMusic: async ({apple, data, console}) => {
        await dosCommand(apple, "&PLAY");
        const active = await apple.memory.read(0x93EE);
        const ready = await apple.memory.read(0x93F2);
        if (active !== 1 || ready !== 1) {
            const error = await apple.memory.read(0x8E94);
            throw new Error("SID playback did not start (native error " + error + ").");
        }
        data.steps.push("&PLAY");
        console.log("SID music IRQ playback active.");
        return "startAnimation";
    },

    startAnimation: async ({apple, data, console}) => {
        // Hide the IDE so the threejs display remains unobstructed.
        await apple.script.hide();
        await apple.text.type("CALL 32768\r");
        await apple.text.waitForDrain({timeout:45000});
        data.steps.push("CALL 32768");
        console.log("SID music + HGRA animation running.", data.steps);
        // The animation loops; do not wait for another Applesoft prompt.
        return {done:true};
    }
};
