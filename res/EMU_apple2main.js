// 2022 adaptations by Freddy Vandriessche.
// notice: https://raw.githubusercontent.com/RetroAppleJS/RetroAppleJS.github.io/main/LICENSE.md
//
// Thanks to Thomas Skibo - Copyright (c) 2014.
// apple2main.js 


//   ________                       __          _                   
//  |_   __  |                     [  |        / |_                 
//    | |_ \_| _ .--..--.  __   _   | |  ,--. `| |-' .--.   _ .--.  
//    |  _| _ [ `.-. .-. |[  | | |  | | `'_\ : | | / .'`\ \[ `/'`\] 
//   _| |__/ | | | | | | | | \_/ |, | | // | |,| |,| \__. | | |     
//  |________|[___||__||__]'.__.'_/[___]\'-;__/\__/ '.__.' [___]    
//   __        _          __              _                  _      
//  [  |  _   (_)        [  |  _         / |_               / |_    
//   | | / ]  __   .---.  | | / ]  .--. `| |-',--.   _ .--.`| |-'   
//   | '' <  [  | / /'`\] | '' <  ( (`\] | | `'_\ : [ `/'`\]| |     
//   | |`\ \  | | | \__.  | |`\ \  `'.'. | |,// | |, | |    | |,    
//  [__|  \_][___]'.___.'[__|  \_][\__) )\__/\'-;__/[___]   \__/ 

oCOM.addToEventStack("onload",EMU_init); // EMULATOR KICKSTART

var oEMUI = new EMUI();

// global data initializations
const _o = {"tools":{}
        ,"sys":{}
        ,"EMU_keyb_timer":false
        ,"EMU_keyb_active":false
        ,"EMU_kbd_id":"kbdimg"
        ,"EMU_key_id":"keybox"
        ,"EMU_legacyJS":false
        ,"EMU_vid_mode":"canvas"
        ,"EMU_disk_cat":false
        ,"KBD_Xoff":-6
        ,"KBD_Yoff":0       
        ,"EMU_Updates_s":10                 // Processing frames per second 
        ,"EMU_DashboardRefresh_s":2         // Dashboard updates per second      
        //,"CPU_ClocksTicks_s":1000000      // CPU clocksTicks per second
        ,"CPU_ClocksTicks_s":1021800        // CPU clocksTicks per second
        ,"EMU_audio":{ "prepared": false, "unlocked": false, "trying": false}
    };

    // At the default 10 fps, roughly 100 000 CPU cycles are processed per frame
    // ideally 102273 intervals for NTSC (derived from 14.31818Mhz / 14)
    // ideally 101700 intervals for PAL  (derived from 14.238MHz / 14)

    // 102273 / 17030 cycles per video frame = 6.005 >> closest to 6
    // 101700 / 17030 cycles per video frame = 5.972 >> closest to 6

    // 6 * 17030 = 102180 intervals to ideally to remain in step with video frames 
    // extrapolated to CPU clockTicks per second: 1021800

var oEMU =
{
     "system":{}
    ,"component":
    {
         "CPU":{}
        ,"Hardware":{}
        ,"Video":{}
        //,"Keyboard":{}
        ,"RAM":{}
        ,"ROM":{}
        ,"IO":{}
    }
    ,"stats":{}
}


_o.CPU_TargetTicks_s = _o.CPU_ClocksTicks_s
_o.EMU_IntervalTime_ms = 1000/_o.EMU_Updates_s                  // Emulator Intervals per milisecond
_o.CPU_ClockTicks = _o.CPU_TargetTicks_s / _o.EMU_Updates_s      // CPU clockTicks per Interval
oEMU.stats.EMU_DashboardRefresh_cy = Math.round(_o.EMU_Updates_s / _o.EMU_DashboardRefresh_s) // Dashboard refreshes per Cycle
oEMU.component.CPU["dutycycle_time"] = 0;
oEMU.component.CPU["dutycycle_idx"] = 0;

console.log("CPU clock : "+_o.CPU_ClockTicks+" ticks in "+_o.EMU_IntervalTime_ms/1000+" s = "+(1000*_o.CPU_ClockTicks/_o.EMU_IntervalTime_ms)+" ticks/s")
//oCOM = new COM();

var appleIntervalHandle,apple2plus,KeyboardFocus,keys;

// Browser intervals are wake-up requests, not the emulated machine clock.
// Keep processing/sound frames fixed; make up late timer delivery with a
// bounded number of complete frames rather than silently losing CPU time.
var systemScheduler = {
    previousWake_ms:null,
    accumulated_ms:0,
    maximumCatchUpFrames:4,
    maximumStall_ms:250
};

function EMU_systemSchedulerReset()
{
    systemScheduler.previousWake_ms = null;
    systemScheduler.accumulated_ms = 0;
}

function EMU_systemSchedulerWake()
{
    var now=performance.now();
    var frameMs=Number(_o.EMU_IntervalTime_ms);
    if(!Number.isFinite(frameMs) || frameMs<=0) return;

    if(systemScheduler.previousWake_ms===null)
    {
        systemScheduler.previousWake_ms=now;
        // First callback executes a full processing frame.
        systemScheduler.accumulated_ms=frameMs;
    }
    else
    {
        var elapsed=now-systemScheduler.previousWake_ms;
        systemScheduler.previousWake_ms=now;
        if(!Number.isFinite(elapsed) || elapsed<0 || elapsed>systemScheduler.maximumStall_ms)
            systemScheduler.accumulated_ms=frameMs;
        else
            systemScheduler.accumulated_ms+=elapsed;
    }

    var executed=0;
    while(systemScheduler.accumulated_ms+1e-7>=frameMs
        && executed<systemScheduler.maximumCatchUpFrames)
    {
        // Each frame retains its own IO/audio-cycle boundary.
        apple2plus.cycle(_o.CPU_ClockTicks);
        // Optional Pasteboard state machines subscribe to the *existing*
        // SYSTEM processing-frame cadence, never a second timer. The hook
        // is called once per completed slice, including catch-up frames;
        // its own runner prevents overlapping asynchronous state handlers.
        if(window.EMU_PASTEBOARD_SCRIPT &&
           typeof window.EMU_PASTEBOARD_SCRIPT.onFrame==="function")
            window.EMU_PASTEBOARD_SCRIPT.onFrame();
        systemScheduler.accumulated_ms-=frameMs;
        executed++;
    }

    // Do not try to replay seconds of CPU history after browser suspension.
    if(systemScheduler.accumulated_ms>=frameMs)
        systemScheduler.accumulated_ms=systemScheduler.accumulated_ms%frameMs;
}

function EMU_systemSchedulerStart()
{
    EMU_systemSchedulerReset();
    var wakeMs=Math.max(4,Math.min(_o.EMU_IntervalTime_ms/2,16));
    return window.setInterval(EMU_systemSchedulerWake,wakeMs);
}

function EMU_slotPeripheral(slotN,PCODE)
{
    if(typeof(apple2plus)!="object" || !apple2plus) return null;

    var peripheral = apple2plus.hwObj().io.SLOT2obj(slotN);
    return peripheral && peripheral.id?.PCODE == PCODE
        ? peripheral
        : null;
}

function EMU_defaultDiskIISlot()
{
    if(typeof(apple2plus)!="object" || !apple2plus) return null;

    var device = apple2plus.hwObj().io.deviceID2obj("D1");
    return device ? device.slotN : null;
}

function EMU_diskIIObjects()
{
    if(typeof(apple2plus)!="object" || !apple2plus) return [];

    var io = apple2plus.hwObj().io;
    var disks = [];

    for(var slotN=0;slotN<io.slots.length;slotN++)
    {
        var disk2 = io.SLOT2obj(slotN);
        if(disk2 && disk2.id?.PCODE == "DISKII")
            disks.push(disk2);
    }

    return disks;
}

function EMU_attachedAudioDevices()
{
    if(typeof(apple2plus)!="object" || !apple2plus) return [];

    var io=apple2plus.hwObj().io;
    var attachments=io && io.attachments ? io.attachments : {};
    var devices=[];

    for(var key in attachments)
    {
        var device=attachments[key] && attachments[key].device;
        if(device && device.audioDevice===true && typeof(device.init)==="function")
            devices.push(device);
    }
    return devices;
}

// A running AudioContext is not proof of audible SID/Mockingboard playback.
// Their own audio_on flag can remain false if the card was attached after
// the last global audio-unlock gesture.
function EMU_audio_deviceNeedsOn(device)
{
    if(!device.audio || device.audio.state!=="running") return true;
    var stats=null;
    try
    {
        if(typeof(device.getAudioStats)==="function")
            stats=device.getAudioStats();
        else if(typeof(device.getStats)==="function")
            stats=device.getStats();
    }
    catch(e) { return true; }
    return !!(stats && stats.playbackEnabled===false);
}

// Dynamically mounted SID/Mockingboard devices can appear AFTER Pasteboard
// RUN has already unlocked the AppleSpeaker and Disk II. Synchronize just
// the new endpoint; do not require a second sound-button click.
// Call immediately after attaching, so audio_ctx begins as early as possible.
// A muted/paused emulator must not activate newly mounted audio hardware.
var EMU_audio_attaching=new WeakSet();
function EMU_audio_onDeviceAttached(device)
{
    if(!device || device.audioDevice!==true ||
       typeof(device.init)!=="function" ||
       appleIntervalHandle==null || !_o.EMU_audio ||
       (!_o.EMU_audio.unlocked && !_o.EMU_audio.trying))
        return false;

    var muted=oCOM && oCOM.POPUP &&
        typeof(oCOM.POPUP.get_state)==="function" &&
        oCOM.POPUP.get_state("mutebutton")==="fa-volume-mute";
    if(muted && !_o.EMU_audio.trying) return false;
    if(EMU_audio_attaching.has(device) || !EMU_audio_deviceNeedsOn(device))
        return false;
    EMU_audio_attaching.add(device);

    // init("audio_ctx") starts synchronously, before the returned Promise
    // resumes; SIDAudio creates its WebAudio context here.
    var prepare;
    try { prepare=device.init("audio_ctx"); }
    catch(e)
    {
        EMU_audio_attaching.delete(device);
        console.warn("Audio device attach initialization failed",e);
        return false;
    }
    Promise.resolve(prepare).then(function()
    {
        // Respect a pause or manual mute that occurred during preparation.
        if(appleIntervalHandle==null ||
           (oCOM && oCOM.POPUP &&
            typeof(oCOM.POPUP.get_state)==="function" &&
            oCOM.POPUP.get_state("mutebutton")==="fa-volume-mute" &&
            !_o.EMU_audio.trying))
            return;
        return device.init("audio_on");
    }).catch(function(e)
    {
        console.warn("Attached audio device could not be enabled",e);
    }).finally(function() { EMU_audio_attaching.delete(device); });
    return true;
}

function EMU_smartportDevice(slotN,unit,deviceID)
{
    if(typeof(apple2plus)!="object" || !apple2plus) return null;
    var io=apple2plus.hwObj().io;
    if(!io) return null;

    var dcode=String(deviceID || "").toUpperCase();
    if(!dcode) return null;

    var hasUnit=unit!==undefined && unit!==null && unit!=="";
    var requestedUnit=Number(unit);
    if(hasUnit && (!Number.isInteger(requestedUnit) || requestedUnit<1 || requestedUnit>8))
        return null;

    function deviceUnit(device)
    {
        if(device && typeof(device.getUnit)==="function")
            return Number(device.getUnit());
        return Number(device && device.id ? device.id.deviceN : NaN);
    }

    function matches(device)
    {
        return device && device.id?.DCODE===dcode &&
            (!hasUnit || deviceUnit(device)===requestedUnit);
    }

    if(slotN!==undefined && slotN!==null && Number.isInteger(Number(slotN)))
    {
        var owner=io.SLOT2obj(Number(slotN));
        if(owner && owner.id?.PCODE==="LIRON" && Array.isArray(owner.devices))
        {
            var slotMatches=owner.devices.filter(matches);
            return slotMatches.length===1 ? slotMatches[0] : null;
        }
        return null;
    }

    var devices=typeof(io.DCODE2obj)==="function"
        ? io.DCODE2obj(dcode,"LIRON")
        : [];
    if(hasUnit) devices=devices.filter(matches);
    return devices.length===1 ? devices[0] : null;
}

function EMU_unidisk35Device(slotN,unit)
{
    if(typeof(apple2plus)!="object" || !apple2plus) return null;
    var io=apple2plus.hwObj().io;
    if(!io) return null;

    var hasUnit=unit!==undefined && unit!==null && unit!=="";
    var requestedUnit=Number(unit);
    if(hasUnit && (!Number.isInteger(requestedUnit) || requestedUnit<1 || requestedUnit>8))
        return null;

    function deviceUnit(device)
    {
        if(device && typeof(device.getUnit)==="function")
            return Number(device.getUnit());
        return Number(device && device.id ? device.id.deviceN : NaN);
    }

    function matchesUnit(device)
    {
        return !hasUnit || deviceUnit(device)===requestedUnit;
    }

    if(slotN!==undefined && slotN!==null && Number.isInteger(Number(slotN)))
    {
        var owner=io.SLOT2obj(Number(slotN));
        if(owner && owner.id?.PCODE==="LIRON" && Array.isArray(owner.devices))
        {
            var slotMatches=[];
            for(var i=0;i<owner.devices.length;i++)
                if(owner.devices[i]?.id?.DCODE==="UNIDISK" && matchesUnit(owner.devices[i]))
                    slotMatches.push(owner.devices[i]);
            return slotMatches.length===1 ? slotMatches[0] : null;
        }
        return null;
    }

    var disks=typeof(io.DCODE2obj)==="function"
        ? io.DCODE2obj("UNIDISK","LIRON")
        : [];
    if(hasUnit) disks=disks.filter(matchesUnit);
    return disks.length===1 ? disks[0] : null;
}

function EMU_mountDiskImage(arr_buffer,slotN,deviceID,filepath,unit)
{
    var bytes=arr_buffer instanceof Uint8Array
        ? arr_buffer
        : new Uint8Array(arr_buffer || []);
    var targetCode=String(deviceID||"").toUpperCase();
    var smartport=null;

    if(targetCode==="HD20")
    {
        smartport={
             "code":"HD20"
            ,"label":"Apple Hard Disk 20"
            ,"expectedBytes":20971520
            ,"device":EMU_smartportDevice(slotN,unit,"HD20")
        };
    }
    else if(targetCode==="UNIDISK" || bytes.length===819200)
    {
        smartport={
             "code":"UNIDISK"
            ,"label":"UniDisk 3.5"
            ,"expectedBytes":819200
            ,"device":EMU_unidisk35Device(slotN,unit)
        };
    }

    if(smartport)
    {
        var details={"slotN":slotN,"unit":unit,"filename":filepath || "","bytes":bytes.length};
        if(bytes.length!==smartport.expectedBytes)
        {
            console.error(smartport.label+" mount failed: invalid image size",{
                 "slotN":slotN
                ,"unit":unit
                ,"filename":filepath || ""
                ,"expected":smartport.expectedBytes
                ,"actual":bytes.length
            });
            return false;
        }

        var target=smartport.device;
        if(!target)
        {
            console.error(smartport.label+" mount failed: target device not found",details);
            return false;
        }
        if(typeof(target.loadImage)!=="function")
        {
            console.error(smartport.label+" mount failed: target device cannot load images",details);
            return false;
        }
        try { target.loadImage(bytes,{"filename":filepath || ""}); }
        catch(err)
        {
            console.error(smartport.label+" mount failed: device load exception",details,err);
            throw err;
        }
        console.log(smartport.label+" mount succeeded",details);

        // Compare the browser-router object with the exact SmartPort resident.
        try
        {
            var io=typeof(apple2plus)==="object" && apple2plus
                ? apple2plus.hwObj().io
                : null;
            var liron=io && Number.isInteger(Number(slotN))
                ? io.SLOT2obj(Number(slotN))
                : null;
            var lironUnitDevice=null;
            if(liron && liron.id?.PCODE==="LIRON" && typeof(liron.getBus)==="function")
            {
                var lironBus=liron.getBus();
                if(lironBus && typeof(lironBus.getDevice)==="function")
                    lironUnitDevice=lironBus.getDevice(Number(unit));
            }

            var routerState=typeof(target.getState)==="function"
                ? target.getState() || {}
                : {};
            var lironUnitState=lironUnitDevice && typeof(lironUnitDevice.getState)==="function"
                ? lironUnitDevice.getState() || {}
                : {};

            console.log(smartport.label+" identity trace",{
                 "slotN":slotN
                ,"unit":unit
                ,"sameObject":target===lironUnitDevice
                ,"routerDevice":target
                ,"lironUnitDevice":lironUnitDevice
                ,"routerState":{
                     "mediaLoaded":!!routerState.mediaLoaded
                    ,"mediaFilename":routerState.mediaFilename || ""
                }
                ,"lironUnitState":{
                     "mediaLoaded":!!lironUnitState.mediaLoaded
                    ,"mediaFilename":lironUnitState.mediaFilename || ""
                }
            });
        }
        catch(traceErr)
        {
            console.warn(smartport.label+" identity trace failed",traceErr);
        }
        return true;
    }

    var disk2=EMU_slotPeripheral(slotN,"DISKII");
    if(!disk2 || disk2.getState().active==false) return false;

    var diskBytes=Array.from(bytes);
    // Let Disk II determine whether a 140K sector image is DOS-order
    // (.dsk) or ProDOS-order (.po) and perform the appropriate conversion.
    if(diskBytes.length===143360)
    {
        disk2.setDiskData(diskBytes,deviceID,filepath);
    }
    else
    {
        if(apple2plus.loadDisk(diskBytes,deviceID,slotN)===false)
            return false;
        if(typeof(disk2.setDiskName)==="function")
            disk2.setDiskName(deviceID,filepath);
    }

    // The file picker cannot be assigned a remote URL for security reasons.
    // Display the mounted image name next to a functional Choose File label.
    // The name is also retained in diskName for subsequent toolbox re-renders.
    if(typeof(disk2.setDriveCatalogFile)==="function")
        disk2.setDriveCatalogFile(deviceID,
            typeof(disk2.getDiskName)==="function"
                ? disk2.getDiskName(deviceID) : filepath);
    return true;
}

/*
 * Browser-facing handler used by the RAM64K file input created by
 * EMU_CARD_ramcard.js.  Keep this function at top level because the input
 * uses an inline onchange="EMU_loadRAM64KFile(this)" handler.
 */
function EMU_loadRAM64KFile(input)
{
    var file = input && input.files && input.files[0];
    if(!file) return;

    function clearInput()
    {
        // Allow the same file to be selected again after either success or
        // failure; otherwise many browsers do not fire change a second time.
        try { input.value = ""; } catch(e) {}
    }

    if(file.size != 0x10000)
    {
        alert("64K RAM image must contain exactly 65536 bytes; selected file contains " + file.size + " bytes.");
        clearInput();
        return;
    }

    var reader = new FileReader();

    reader.onload = function(ev)
    {
        try
        {
            if(typeof(apple2plus)!="object" || !apple2plus)
                throw new Error("Apple II emulator is not initialized.");

            var hw = apple2plus.hwObj();
            if(!hw || typeof(hw.load_ram64k)!="function")
                throw new Error("This emulator build does not provide load_ram64k().");

            var bytes = new Uint8Array(ev.target.result);
            if(bytes.length != 0x10000)
                throw new Error("64K RAM image must contain exactly 65536 bytes.");

            var result = hw.load_ram64k(bytes);

            /*
             * The imported image may replace text/lores/hires display memory.
             * Ask the currently active renderer to repaint immediately instead
             * of waiting for subsequent CPU/video activity to make the change
             * visible.  Do not reset the video subsystem: that would also reset
             * the current graphics/mixed/page/hires state.
             */
            var video = typeof(apple2plus.vidObj)=="function" ? apple2plus.vidObj() : null;
            var renderer = video && typeof(video.getActiveRenderer)=="function" ? video.getActiveRenderer() : video;
            if(renderer && typeof(renderer.redraw)=="function") renderer.redraw();

            console.log(
                "RAM64K import: loaded " + result.loadedBytes +
                " bytes into $" + oCOM.getHexWord(result.from) +
                "-$" + oCOM.getHexWord(result.to) +
                "; ignored $" + oCOM.getHexWord(result.ignoredFrom) +
                "-$" + oCOM.getHexWord(result.ignoredTo)
            );
        }
        catch(err)
        {
            console.error("RAM64K import failed",err);
            alert("RAM64K import failed: " + (err && err.message ? err.message : err));
        }
        finally
        {
            clearInput();
        }
    };

    reader.onerror = function()
    {
        var msg = reader.error && reader.error.message ? reader.error.message : "Unable to read file.";
        console.error("RAM64K import failed: " + msg);
        alert("RAM64K import failed: " + msg);
        clearInput();
    };

    reader.readAsArrayBuffer(file);
}

/*
 * Optional startup HD20 image (URL-driven).
 *
 * Example:
 * ?sys=A2P&sys_rom=A2P_RL&slots=6:LIRON
 * &HD20_SLOT=6&HD20_UNIT=1&HD20_DIR=ProDos/BLANK_HD20.po.gz
 *
 * Slot numbers in the URL are PHYSICAL PR# numbers (0..7); Apple2IO uses
 * internal slotN=physical+1. LIRON automatically attaches its first HD20
 * as SmartPort unit 1. Mount after Apple2Plus.restart() attaches devices,
 * but before starting the emulated CPU scheduler (deterministic autoboot).
 */
function EMU_HD20_urlRequest(uri)
{
    if(!uri || uri.HD20_DIR===undefined) return null;
    // COM_MAIN.URL.parse() intentionally leaves percent-encoding intact.
    var filename=decodeURIComponent(String(uri.HD20_DIR || "").trim());
    if(filename.indexOf("disks/")===0) filename=filename.slice(6);
    var parts=filename.split("/");
    if(!/\.po(?:\.gz)?$/i.test(filename) ||
       parts.some(function(part){ return !part || part==="." || part===".."; }) ||
       /[\\:?#%]/.test(filename))
        throw new Error("HD20_DIR must be a relative .po or .po.gz file under disks/");

    var slot=uri.HD20_SLOT===undefined || uri.HD20_SLOT===""
        ? null : Number(uri.HD20_SLOT);
    if(slot!==null && (!Number.isInteger(slot) || slot<1 || slot>7))
        throw new Error("HD20_SLOT must be a physical Apple II slot (1-7)");

    var unit=uri.HD20_UNIT===undefined || uri.HD20_UNIT===""
        ? 1 : Number(uri.HD20_UNIT);
    if(unit!==1)
        throw new Error("HD20_UNIT currently must be 1 (LIRON's auto-attached HD20)");

    return {filename:filename,slot:slot,unit:unit};
}

function EMU_HD20_targetSlot(request)
{
    if(typeof(apple2plus)!=="object" || !apple2plus)
        throw new Error("Apple II has not been initialized");
    var io=apple2plus.hwObj().io;
    var matches=[];
    for(var physical=1;physical<=7;physical++)
    {
        if(request.slot!==null && request.slot!==physical) continue;
        var internal=physical+1;
        var owner=io.SLOT2obj(internal);
        if(owner && owner.id?.PCODE==="LIRON")
            matches.push(internal);
    }
    if(matches.length!==1)
        throw new Error("HD20_DIR requires exactly one LIRON card"+
            (request.slot!==null ? " in slot "+request.slot : "")+
            "; use slots=6:LIRON and optionally HD20_SLOT=6");

    if(!EMU_smartportDevice(matches[0],request.unit,"HD20"))
        throw new Error("LIRON slot "+(matches[0]-1)+
            " has no HD20 device attached at SmartPort unit "+request.unit);
    return matches[0];
}

async function EMU_HD20_loadFromURL(request)
{
    // Resolve only within the repository's disks/ tree. A file:// launch
    // cannot fetch sibling file:// assets in Chromium/Safari due to browser
    // origin rules; use the corresponding published repository asset instead.
    // HTTP(S) branch previews always use their own deployment, not main.
    var diskPath="disks/"+request.filename.split("/").map(encodeURIComponent).join("/");
    var localFile=typeof(document)!=="undefined" && document.location &&
        document.location.protocol==="file:";
    var url=localFile
        ? "https://raw.githubusercontent.com/RetroAppleJS/RetroAppleJS.github.io/main/"+diskPath
        : diskPath;
    // Validate the target before initiating any network transfer.
    EMU_HD20_targetSlot(request);

    var response;
    try { response=await fetch(url); }
    catch(error)
    {
        throw new Error("Cannot fetch HD20 image "+url+
            (localFile ? " (a file:// launch needs network access to the published repository)" : "")+
            ": "+(error && error.message || error));
    }
    if(!response.ok) throw new Error("HD20 image HTTP "+response.status+": "+url);
    var bytes=new Uint8Array(await response.arrayBuffer());

    return EMU_HD20_mountBytes(bytes,request,url);
}

// Shared by URL fetches and user-selected local files. A file picker is
// necessary for offline file:// launches: browsers disallow direct JS
// reads of arbitrary sibling files without user consent.
function EMU_HD20_mountBytes(bytes,request,source)
{
    var slotN=EMU_HD20_targetSlot(request);
    if(/\.gz$/i.test(request.filename))
    {
        // Some static servers set Content-Encoding:gzip and fetch() already
        // returns the 20 MiB decompressed entity body. Avoid inflating twice.
        var gzipMagic=bytes.length>=2 && bytes[0]===0x1F && bytes[1]===0x8B;
        if(bytes.length===20971520)
            console.info("HD20 gzip was already decoded by the browser: "+source);
        else if(gzipMagic)
        {
            if(typeof(pako)==="undefined" || typeof(pako.ungzip)!=="function")
                throw new Error("HD20 gzip support is unavailable");
            try { bytes=pako.ungzip(bytes); }
            catch(err) { throw new Error("HD20 gzip decompression failed: "+(err.message || err)); }
        }
        else
            throw new Error("HD20 .po.gz response is neither gzip nor a decoded 20 MiB image: "+source);
    }

    if(bytes.length!==20971520)
        throw new Error("HD20 image is "+bytes.length+" bytes; expected 20971520");
    var imageName=request.filename.replace(/\.gz$/i,"");
    if(EMU_mountDiskImage(bytes,slotN,"HD20",imageName,request.unit)!==true)
        throw new Error("HD20 image rejected by LIRON unit "+request.unit);

    // Check the *resident SmartPort device*, not just the download success.
    // An unformatted placeholder would otherwise be mistaken for a mount.
    var target=EMU_smartportDevice(slotN,request.unit,"HD20");
    var state=target && typeof(target.getState)==="function" ? target.getState() : null;
    var expectedName=imageName.split("/").pop();
    if(!state || !state.mediaLoaded || state.mediaFilename!==expectedName)
        throw new Error("HD20 mount verification failed for "+expectedName+
            "; current device reports "+(state ? (state.mediaFilename || "UNFORMATTED-HD20.po") : "no device"));

    // Match the refresh used for the interactive LIRON file picker, so the
    // unit's label changes from UNFORMATTED-HD20.po immediately. UI failures
    // must not turn a successfully mounted disk into a reported boot failure.
    try
    {
        var io=apple2plus.hwObj().io, liron=io.SLOT2obj(slotN);
        if(liron && typeof(liron.deviceToolSyncMediaControls)==="function")
            liron.deviceToolSyncMediaControls(request.unit);
        if(io && typeof(io.refreshDeviceToolboxes)==="function")
            io.refreshDeviceToolboxes({
                "id":"devices",
                "default_slot":typeof(io.slot2ID)==="function" ? io.slot2ID(slotN) : undefined
            });
    }
    catch(uiError) { console.warn("HD20 media mounted, but device controls could not refresh",uiError); }

    console.log("HD20 startup preload verified; slot "+(slotN-1)+
        ", unit "+request.unit+": "+expectedName+
        " ("+source+")");
    return true;
}

/*
 * A required HD20 image is not an optional cosmetic preference. Do not start
 * the 6502 against the auto-attached unformatted placeholder on load failure.
 * Keep the boot stopped and offer a retry or an explicit opt-in to continue.
 */
function EMU_HD20_preloadFailure(error,request,startCPU)
{
    var message="HD20 preload failed: "+(error && error.message || error);
    console.error(message,error);

    var previous=document.getElementById("EMU_hd20_preload_error");
    if(previous) previous.remove();

    var panel=document.createElement("section");
    panel.id="EMU_hd20_preload_error";
    panel.setAttribute("role","alert");
    panel.style.cssText="position:fixed;top:20px;left:50%;transform:translateX(-50%);"+
        "z-index:2500;box-sizing:border-box;width:min(600px,calc(100vw - 32px));"+
        "padding:12px;background:#fff3e1;color:#282828;border:2px solid #bc6900;"+
        "box-shadow:0 6px 24px rgba(0,0,0,.4);font:13px/1.5 Arial,sans-serif";

    var heading=document.createElement("strong");
    heading.textContent="LIRON HD20 — startup halted";
    var detail=document.createElement("p");
    detail.textContent=message;
    var hint=document.createElement("p");
    hint.textContent="The requested image is not mounted. The CPU has not started, "+
        "so it will not boot the default UNFORMATTED-HD20.po unless you explicitly continue. "+
        "Retry the download or select the local .po/.po.gz file.";
    var actions=document.createElement("div");
    actions.style.cssText="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap";
    var retry=document.createElement("button");
    retry.textContent="Retry HD20 load";
    retry.type="button";
    retry.disabled=!request;
    retry.onclick=async function()
    {
        retry.disabled=true;
        detail.textContent="Loading HD20 image...";
        try
        {
            await EMU_HD20_loadFromURL(request);
            panel.remove();
            startCPU();
        }
        catch(err)
        {
            detail.textContent="HD20 preload failed: "+(err && err.message || err);
            console.error(detail.textContent,err);
            retry.disabled=false;
        }
    };
    var skip=document.createElement("button");
    skip.type="button";
    skip.textContent="Continue without requested image";
    skip.onclick=function()
    {
        panel.remove();
        startCPU();
    };
    // Local file selection also works offline for file:// users.
    var picker=document.createElement("input");
    picker.type="file";
    picker.accept=".po,.gz,.po.gz";
    picker.setAttribute("aria-label","Choose local HD20 .po or .po.gz image");
    picker.disabled=!request;
    picker.onchange=async function()
    {
        var file=picker.files && picker.files[0];
        if(!file || !request) return;
        picker.disabled=true;
        retry.disabled=true;
        detail.textContent="Mounting local HD20 image "+file.name+"...";
        try
        {
            var bytes=new Uint8Array(await file.arrayBuffer());
            var selected={
                filename:file.name,
                slot:request.slot,
                unit:request.unit
            };
            EMU_HD20_mountBytes(bytes,selected,"local file picker");
            panel.remove();
            startCPU();
        }
        catch(err)
        {
            detail.textContent="Local HD20 image failed: "+(err && err.message || err);
            console.error(detail.textContent,err);
            picker.disabled=false;
            retry.disabled=false;
            picker.value="";
        }
    };
    actions.appendChild(retry);
    actions.appendChild(picker);
    actions.appendChild(skip);
    panel.appendChild(heading);
    panel.appendChild(detail);
    panel.appendChild(hint);
    panel.appendChild(actions);
    document.body.appendChild(panel);
    return panel;
}

/*
 * D1_DIR startup uses the same embedded disk table as the software catalog.
 * file:// browsers can report navigator.onLine=true without a network, so
 * known images must not trigger any GitHub HTTP request at all.
 */
function EMU_D1_DIR_load(fileName)
{
    if(!fileName) return false;
    var filename;
    try { filename = decodeURIComponent(String(fileName)); }
    catch(error) { filename = String(fileName); }

    var path = filename.startsWith("disks/") ? filename : "disks/" + filename;
    var slotN = EMU_defaultDiskIISlot();
    var disk2 = EMU_slotPeripheral(slotN,"DISKII");

    function mountStartup(bytes,source)
    {
        if(!bytes || bytes.length!==143360)
            throw new Error("Invalid DISKII image size for "+path+": "+
                (bytes ? bytes.length : "no bytes"));
        _o.D1_buffer = new Uint8Array(bytes);
        _o.D1_filename = filename.split("/").pop();

        if(oCOM.URL.uri["boot"])
        {
            // The onrestart hook mounts this pending D1 buffer before CPU
            // execution, matching the existing remote D1_DIR boot sequence.
            apple2plus.restart();
        }
        else
        {
            if(!loadDisk_fromBuffer(_o.D1_buffer,slotN,"D1",_o.D1_filename))
                throw new Error("Unable to mount "+path+" in DISKII D1.");
            delete _o.D1_buffer;
            delete _o.D1_filename;
        }
        console.info("Loaded D1_DIR image from "+source+": "+path);
        return true;
    }

    try
    {
        if(disk2 && typeof disk2.getOfflineDisks==="function" &&
           typeof disk2.getOfflineDiskBytes==="function" &&
           disk2.getOfflineDisks().some(function(item){return item.path===path;}))
        {
            // Local-first regardless of navigator.onLine or GitHub reachability.
            return mountStartup(disk2.getOfflineDiskBytes({path:path},null),"embedded");
        }
    }
    catch(error)
    {
        console.error("Embedded D1_DIR load failed: "+path,error);
        return false; // A corrupted embedded image must be reported explicitly.
    }

    if(oCOM.CATALOG && oCOM.CATALOG.isOffline())
    {
        console.error("D1_DIR image unavailable offline (not embedded): "+path);
        return false;
    }

    var uri = oCOM.CATALOG && oCOM.CATALOG.githubRawURL
        ? oCOM.CATALOG.githubRawURL({
            owner:"RetroAppleJS",repo:"RetroAppleJS.github.io",
            ref:"main",path:path
        })
        : "https://raw.githubusercontent.com/RetroAppleJS/RetroAppleJS.github.io/main/"+
            path.split("/").map(encodeURIComponent).join("/");

    oCOM.GetHTTP(uri,"arraybuffer",function()
    {
        try
        {
            var bytes=this.response && this.response.byteLength!==undefined
                ? new Uint8Array(this.response) : null;
            if(this.status<200 || this.status>=300 || !bytes || bytes.length<100)
            {
                console.error("ERROR LOADING DISK "+uri+": HTTP "+this.status+
                    " (verify the case-sensitive disk path)");
                return;
            }
            mountStartup(bytes,"GitHub");
        }
        catch(error)
        {
            console.error("ERROR LOADING DISK "+uri+" during mount:",error);
        }
    },null,function()
    {
        console.error("ERROR LOADING DISK "+uri+": network error or request timeout");
    });
    return true;
}

function EMU_init()
{
    document.getElementById("LEDS").innerHTML =
     '<div class="appdskLED" id="LED1" style=""></div>'
     +'<div class="appdskLED" id="LED2" style=""></div>'

    // LOAD ANY CONFIGURATION VIA URI
    oCOM.URL.parse(document.location.toString());

    var def_sys = _TABS.tab1.DEF_SYS;
    //var bBoot = false;

    for(var uri in oCOM.URL.uri)
    {
        switch(uri)
        {
            case "sys":
                // Never enable entries marked unavailable in COM_CONFIG.js.
                if(!EMU_system_applyModel(oCOM.URL.uri[uri]))
                    console.warn("Unsupported Apple II model: "+oCOM.URL.uri[uri]);
            break;
            case "disp":
                // TODO select graphics mode (gpu, wave, threejs, canvas)
                _o.EMU_vid_mode = String(oCOM.URL.uri[uri] || "").trim();
            break;
            case "addr":
                oCOM.URL.addr = oCOM.URL.uri[uri];
            break;
            case "paste":
                if(typeof(oCOM.URL.addr)!="undefined" && oCOM.URL.uri[uri].length>0)
                {
                    var db = oCOM.base64ToArray(oCOM.URL.uri[uri]);
                    if(db!=null)
                    {
                        const inflator = new pako.Inflate();
                        inflator.push(db);
                        var bin = inflator.result;
                        if(typeof(bin)!="undefined")
                        {
                            var s = [...bin].map((v)=>""+oCOM.getHexByte(v)).join(" ");
                            s = oCOM.DumpTxt(s,3*8,'\n');
                            var arr = s.split("\n").map(function (str,idx){return oCOM.getHexWord(Number(oCOM.URL.addr) + idx*8)+": "+ str})

                            EMUboard.boardText.value = "CALL-151\n"+arr.join("\n")+"\n";
                        }
                    }   
                }
            break;
            case "mute":
            case "boot":    // boot must force mute since audioworklet does not cold-start (security)

                try
                {
                    oEMU.system[uri] = oCOM.URL.uri[uri]!="0" && oCOM.URL.uri[uri]!="false";

                    // TODO: check why this fails on older browsers
                    //oEMUI.muteBtn({id:'mutebutton',class1:'fa-volume-up',class2:'fa-volume-mute',override:oEMU.system[uri]==false}).muteAct();
                    //oCOM.POPUP.html("boot+mute OK");
    
                    var db = oCOM.base64ToArray(disk2DOS);
                    const infla = new pako.Inflate();
                    infla.push(db);            
                    var dd = infla.result;

                    //oCOM.POPUP.html("boot 1.0 success: "+dd.length);

                    if(typeof(dd)!="undefined")
                        _o["D1_buffer"] = dd;
                }
                catch({ name, message })
                {
                    //oCOM.POPUP.html("restart 1.0 failed: "+name+" "+message);
                }

            break;
            case "CAT":
                _o.EMU_disk_cat = String(oCOM.URL.uri[uri] || "").trim().toLowerCase() == "true";
            break;
            case "D1":
                var dsk = oCOM.URL.uri["D1"];
                if(typeof(dsk)!="undefined" && dsk.length!=0)
                {
                    var db = oCOM.base64ToArray(dsk);
                    if(db!=null)
                    {
                        const inflator = new pako.Inflate();
                        inflator.push(db);
                        var dd = inflator.result;
                        if(typeof(dd)!="undefined")
                        {
                            _o["D1_buffer"] = dd;
                            oCOM.POPUP.set_class(document.getElementById("restartbutton"),"appbut","appbut_flash",false);
                        }
                    }
                }
            break;
            case "D1_DIR":
                // Defer until Disk II has been mounted by the first restart:
                // its embedded disk table does not exist during URI parsing.
                _o.D1_DIR_filename = oCOM.URL.uri["D1_DIR"];
            break;
        }
    }
        
    //console.log(JSON.stringify(oEMU,null,"  "));

    // Resolve selected system and any ?sys_rom / ?sys_keyfont overrides
    // before the motherboard ROM or the video MUX is instantiated.
    EMU_system_configStartup();

    // INITIALISE APPLE II+ EMULATOR
    var vidContext = document.getElementById('applescreen');
    if(typeof(apple2plus)!="object")
        apple2plus     = new Apple2Plus(vidContext); // allow instantiating other systems

    
    if(_o.EMU_legacyJS)
    {
        if(_o.D1_buffer===undefined); 
        else
        {
            loadDisk_fromBuffer(
                 _o.D1_buffer
                ,EMU_defaultDiskIISlot()
                ,"D1"
                ,_o.D1_filename
            );
            delete _o.D1_buffer;
            delete _o.D1_filename;
            //oCOM.POPUP.html("loadDisk success");
        }
    }
    else
    {
        // overload restart initialisers (like loading disk)
        apple2plus.onrestart = function()
        {        
            try
            {               
                oCOM.POPUP.set_class(document.getElementById("restartbutton"),"appbut_flash","appbut",false);
                if(_o.D1_buffer===undefined) return;        
                loadDisk_fromBuffer(
                     _o.D1_buffer
                    ,EMU_defaultDiskIISlot()
                    ,"D1"
                    ,_o.D1_filename
                );
                delete _o.D1_buffer;
                delete _o.D1_filename;
            }
            catch(e)
            {
                alert("error in apple2plus.onrestart() "+e);
            }
        }
    }

    // A LIRON + HD20 startup must not execute the first 6502 instruction
    // until the compressed 20 MiB hard disk has been fetched and installed.
    var hd20Startup=null, hd20StartupError=null;
    try { hd20Startup=EMU_HD20_urlRequest(oCOM.URL.uri); }
    catch(err) { hd20StartupError=err; console.error("HD20 startup URL rejected:",err); }

    apple2plus.restart(); // mounts LIRON and its auto-attached HD20 unit 1

    if(_o.D1_DIR_filename)
    {
        EMU_D1_DIR_load(_o.D1_DIR_filename);
        delete _o.D1_DIR_filename;
    }

    if(hd20Startup || hd20StartupError)
    {
        var startAfterHD20=function()
        {
            appleIntervalHandle=EMU_systemSchedulerStart();
        };
        if(hd20StartupError)
            // Even malformed HD20_DIR must not boot the unformatted placeholder.
            Promise.resolve().then(function()
            {
                EMU_HD20_preloadFailure(hd20StartupError,null,startAfterHD20);
            });
        else
            EMU_HD20_loadFromURL(hd20Startup).then(
                startAfterHD20,
                function(err)
                {
                    EMU_HD20_preloadFailure(err,hd20Startup,startAfterHD20);
                }
            );
    }
    else appleIntervalHandle=EMU_systemSchedulerStart();

    // Display every initial compatibility rejection in one acknowledgement
    // dialog after the first mount pass.  Never interrupt mount() per card.
    if(apple2plus.hwObj()?.io?.showStartupMountWarnings)
        apple2plus.hwObj().io.showStartupMountWarnings();




    //if(slot_count>0)
    //{
        apple2plus.hwObj().io.slotsRender("peripheral_slots");
        apple2plus.hwObj().io.deviceBtn({"id":"devices","init":true,"default_slot":6});
    //}


    

    var diskSlotN = EMU_defaultDiskIISlot();
    var disk2 = EMU_slotPeripheral(diskSlotN,"DISKII");
    if(!disk2) console.info("No Disk II controller mounted (LIRON-only setup is supported)");

    if(_o.EMU_disk_cat === true && disk2 && typeof(disk2.diskMenu_detail) == "function")
    {
        disk2.diskMenu_detail({id:"softwareCat"});
    }

    keys = apple2plus.keysObj();
    if(!keys)
    {
        console.error("A2KBD device is not attached to A2BO");
        return;
    }
    keys.init();

    // override keyboard hover callbacks
    keys.onHover_in = function()
    {
        //console.log("keys.onHover_in");
        if(disk2) disk2.GUI_update('kbd');
    }

    keys.onHover_out = function()
    {
        //console.log("keys.onHover_out");
        if(disk2) disk2.GUI_update('kbd');
    }

    keys.KbdHTML({id:"kbd",path:"res/"
                ,kbd_events:"onmousemove=keys.KbdHover(event); onmouseout=keys.KbdHover(event);"
                ,key_events:"onclick=keys.keystroke(event)"});

    // OVERRIDE SEVERAL OBJECTS TO INTERACT WITH SPECIFIC GUI OBJECTS
    apple2plus.CPU_monitoring = function()
    {
        var el = document.getElementById("cpu_pct");
        if(!el) return;

        el.textContent =
            Math.round(
                oEMU.component.CPU.dutycycle_time /
                oEMU.stats.EMU_DashboardRefresh_cy /
                _o.EMU_IntervalTime_ms * 100
            ) + "%";
    }

    // The common UI refresh cycle samples and displays requested-versus-real pace.
    apple2plus.CPU_pace_monitoring = function()
    {
        oEMUI.cpuPaceIndicator(apple2plus.CPU_pace_sample());
    }

    /*
     * Disk II and UniDisk share the same recurring surface-map dashboard event.
     * Each controller decides whether its own popup/sync state requires an update.
     */
    apple2plus.surfaceMap_monitoring = function()
    {
        var io = this.hwObj().io;
        var diskControllers = EMU_diskIIObjects();
        var context = diskControllers.length>0
            && typeof(diskControllers[0].getSurfaceMapContext)=="function"
                ? diskControllers[0].getSurfaceMapContext()
                : null;
        var popup = document.getElementById("surfaceMap_popup");
        var monitor = document.getElementById("surfaceMap_monitoring");

        if(context && popup && popup.hidden===false && monitor
            && oCOM.POPUP.get_class(monitor,1)=="fa-stop-circle")
        {
            var target = io.SLOT2obj(context.slotN);
            if(target && typeof(target.surfaceMap_update)=="function")
                target.surfaceMap_update("surfaceMap_popup");
        }

        for(var slotN=1;slotN<=7;slotN++)
        {
            var liron = io.SLOT2obj(slotN);
            if(liron && liron.id?.PCODE=="LIRON"
                && typeof(liron.deviceToolSurfaceMapMonitoring)=="function")
                liron.deviceToolSurfaceMapMonitoring();
        }
    }

    EMU_diskIIObjects().forEach(function(disk2)
    {
        disk2.dN_speed_update = function(pct)  // override
        {
            pct = Number(pct);

            // STEP TRACE uses cpuSpd(0) to suspend the SYSTEM CPU owner while
            // fixed-IPS live execution continues. Zero is therefore a scheduler
            // state, not a meaningful Disk II audio pitch. Math.log2(0) would
            // otherwise store -Infinity and Web Audio rejects that detune value.
            if(!Number.isFinite(this.dNd.detune)) this.dNd.detune = 0;
            if(!Number.isFinite(pct) || pct<=0) return;

            var cent = 1200 * Math.log2(pct/100);
            if(Number.isFinite(cent)) this.dNd.detune = cent;
            //console.log("pct="+pct+" cent="+cent);
        };
    });

    if(disk2) disk2.GUI_update = function(cmd)  // optional: LIRON may replace Disk II completely
    {
        // CATCH CHANGES ONLY
        var state = this.getState();
        if(this.Pstate 
            && this.Pstate[0].motor == state.hw[0].motor
            && this.Pstate[1].motor == state.hw[1].motor
            && this.Pstate[0].b_diskData == (state.diskData[0]!=null)
            && this.Pstate[1].b_diskData == (state.diskData[1]!=null
            //|| cmd == "kbd"
            )) return;

        if(typeof this.syncDriveVisuals == "function")
            this.syncDriveVisuals();

        this.Pstate = [{"motor":state.hw[0].motor,"b_diskData":state.diskData[0]!=null}
                    ,{"motor":state.hw[1].motor,"b_diskData":state.diskData[1]!=null}
                    ,{"keyb_active":_o.EMU_keyb_active}
                    ];
    }


    
    // overrides function that defines conditions for having an active emulator keyboard
    // (should stop capture emulator keyboard events when focused on tabs other than the emulator)

    keys.isActive = function(bool)
    {
        if(bool!==undefined) this.active = !!bool;
        return this.active && document.getElementById("tab1").checked;
    }

    oCOM.addRefreshEvent(apple2plus.CPU_monitoring,"CPU_monitoring",false);
    oCOM.addRefreshEvent(apple2plus.CPU_pace_monitoring,"CPU_pace_monitoring",true);
    oCOM.addRefreshEvent(apple2plus.hwObj().MEM_monitoring,"MEM_monitoring",false);
    oCOM.addRefreshEvent(
        function(){ apple2plus.surfaceMap_monitoring(); },
        "surfaceMap_refresh",
        true
    );
    //oCOM.addRefreshEvent(oEMUI.MEM_monitoring,"MEM_monitoring",false);
    
    // The default dashboard explicitly monitors the configured Disk II slot.
    oCOM.addRefreshEvent(
        function(){ apple2plus.DSK_monitoring(diskSlotN); },
        "DSK_monitoring",
        true
    );

    //oCOM.addRefreshEvent(apple2plus.SND_monitoring,"SND_monitoring",false);
  
    var bBOOTmon = false;
    if(bBOOTmon)
    {
        document.getElementById("COM_popup").hidden = false;    // show COM popup
        document.getElementById("settings").hidden = false;     // show settings tab
        oCOM.POPUP.toggle_class(document.getElementById('MEM_monitoring'),'fa-stop-circle','fa-sync-alt'); // activate monitoring
        oCOM.toggleRefreshEvent('MEM_monitoring');  // immediately refresh memory map
    }

    //oCOM.POPUP.html(JSON.stringify(oEMU,null," "));

    /*
    // LOAD DISK IMAGE VIA URI PARAMETER (if any)
    var dir_filename = oCOM.URL.uri["D1_DIR"];
    if(typeof(dir_filename)!="undefined" && dir_filename!=0)
    {
        var dir = "https://raw.githubusercontent.com/RetroAppleJS/RetroAppleJS.github.io/main/disks/"
        dir += dir_filename;

        oCOM.GetHTTP(dir,"arraybuffer",
        function()
        {
            var arraybuffer = this.response;
            var ui8 = new Uint8Array(arraybuffer);
            if(arraybuffer.byteLength<100)
            {
                var enc = new TextDecoder("utf-8");
                console.warn("ERROR LOADING DISK: "+enc.decode(ui8));
            }
            else loadDisk_fromBuffer(ui8,"D1");
        })
    }
    */ 

    // PREP FEATURE POPUP HTML CONTENT
    document.getElementById("feature_box").innerHTML += 
        "<div class=appbox  id=\"cpuDbg_popup\"     hidden=\"\">"+oEMU.component.CPU.Apple2Debug.html("cpuDbg_body","cpuDbg_popup")+"</div>\n\n"
        +"<div class=appbox id=\"cpuWasm_popup\" hidden=\"\">"+oEMU.component.CPU.WASM6502.html("cpuWasm_body","cpuWasm_popup")+"</div>\n"
        +"<div class=appbox id=\"slotConfig_popup\" hidden=\"\"></div>\n"
    // all other slots are configured in EMU_apple2io.js --> this.mount()
    
    if(window.DBG_STEPTRACE_SCENARIO &&
    window.DBG_STEPTRACE_SCENARIO.ui &&
    typeof window.DBG_STEPTRACE_SCENARIO.ui.init === "function")
        window.DBG_STEPTRACE_SCENARIO.ui.init();

}

function EMU_system_get()
{
    for(var o in oEMU.system)
        if(oEMU.system[o].active==true) return o;
}

function EMUI()
{
    // 20-position turbo scale. The 256 -> 1K jump is intentional.
    var CPU_SLD_FACTORS = [
         0 ,1 ,4 ,8 ,12
        ,16,20,24,28,32
        ,36,40,44,48,52
        ,56,60,64,68,72
    ];

/*
         0 ,1.5,2 ,3 ,4
        ,6 ,8  ,12,16,24
        ,32,40 ,48,56,64
        ,96,128,192 ,255
*/

    /*
             0,2,4,8,16,32,64,128,256
        ,1024,2048,4096,8192,16384,32768,65536
        ,131072,262144,524288,1048576
    */

    var CPU_SLD_MODES =
    {
         "pct400":{"min":0,"max":400,"step":10,"next":"factor","nextName":"factor range"}
        ,"factor":{"min":0,"max":CPU_SLD_FACTORS.length-1,"step":1,"next":"pct400","nextName":"0-400%"}
    };

    function cpuSldMode(el)
    {
        var mode = el.getAttribute("data-speed-mode");
        if(CPU_SLD_MODES[mode]===undefined)
            mode = "pct400";
        return mode;
    }

    function cpuSldMultiplier(el,mode)
    {
        var value = Number(el.value);
        if(!Number.isFinite(value)) return null;

        var multiplier = mode=="factor"
            ? CPU_SLD_FACTORS[value]
            : value/100;

        return Number.isFinite(multiplier) ? multiplier : null;
    }

    function cpuSldFactorText(factor)
    {
        if(factor>=1048576) return (factor/1048576)+"M";
        if(factor>=1024) return (factor/1024)+"K";
        return String(factor);
    }

    function cpuPaceMultiplierText(multiplier)
    {
        multiplier = Math.max(0,Number(multiplier)||0);

        var scaled = multiplier;
        var suffix = "";
        if(multiplier>=1048576)
        {
            scaled = multiplier/1048576;
            suffix = "M";
        }
        else if(multiplier>=1024)
        {
            scaled = multiplier/1024;
            suffix = "K";
        }

        if(scaled>=10) scaled = Math.round(scaled);
        else if(scaled>=1) scaled = Math.round(scaled*10)/10;
        else scaled = Math.round(scaled*100)/100;

        return "x"+scaled+suffix;
    }

    function cpuPaceRatioText(ratio)
    {
        var pct = Math.max(0,Math.min(100,(Number(ratio)||0)*100));

        if(pct>=10) return Math.round(pct)+"%";
        if(pct>=1) return pct.toFixed(1)+"%";
        if(pct>=0.01) return pct.toFixed(2)+"%";
        return pct.toExponential(1)+"%";
    }

    this.cpuPaceIndicator = function(pace)
    {
        var indicator = document.getElementById("slider_1v");
        if(!indicator) return;

        var baseTitle = indicator.getAttribute("data-speed-title");
        if(!baseTitle)
        {
            baseTitle = indicator.title || "CPU speed";
            indicator.setAttribute("data-speed-title",baseTitle);
        }

        indicator.style.backgroundColor = "";
        indicator.style.color = "";
        indicator.style.borderColor = "";
        indicator.removeAttribute("data-speed-unattainable");

        if(!pace)
        {
            indicator.title = baseTitle+" Measuring host pace.";
            indicator.setAttribute("aria-label",indicator.title);
            return;
        }

        var baseTicks = Number(_o.CPU_ClocksTicks_s)||1;
        var actualMultiplier = pace.actual_ticks_s/baseTicks;
        var status = pace.achievable
            ? "Host is keeping pace"
            : "Host cannot keep pace";

        if(!pace.achievable)
        {
            indicator.style.backgroundColor = "#b00020";
            indicator.style.color = "#ffffff";
            indicator.style.borderColor = "#ff6b81";
            indicator.setAttribute("data-speed-unattainable","true");
        }

        var wallRatio = Number(pace.wall_ratio);
        if(!Number.isFinite(wallRatio))
            wallRatio = Number(pace.ratio);

        indicator.title = baseTitle+" "+status+": completed "
            +cpuPaceRatioText(pace.ratio)
            +" of scheduled CPU work; wall pace "
            +cpuPaceRatioText(wallRatio)
            +" of selected rate; about "
            +cpuPaceMultiplierText(actualMultiplier)+" achieved.";

        indicator.setAttribute("aria-label",indicator.title);
    }

    function cpuSldFactorIndex(multiplier)
    {
        if(multiplier<=0) return 0;

        var bestIdx = 1;
        var bestDistance = Infinity;

        for(var idx=1;idx<CPU_SLD_FACTORS.length;idx++)
        {
            var distance = Math.abs(Math.log(multiplier/CPU_SLD_FACTORS[idx]));
            if(distance<bestDistance)
            {
                bestIdx = idx;
                bestDistance = distance;
            }
        }
        return bestIdx;
    }

    function cpuSldValue(mode,multiplier)
    {
        var cfg = CPU_SLD_MODES[mode];

        if(mode=="factor")
            return cpuSldFactorIndex(multiplier);

        return Math.max(cfg.min,Math.min(cfg.max,
            Math.round(multiplier*100/cfg.step)*cfg.step));
    }

    // CPU SPEED SLIDER: preview on input; commit the CPU clock on change.
    // This keeps the speed readout responsive without restarting the scheduler
    // for every intermediate position while the user drags the thumb.
    this.cpuSldPreview = function(el,id)
    {
        var mode = cpuSldMode(el);
        var multiplier = cpuSldMultiplier(el,mode);
        if(multiplier===null) return null;

        var label = mode=="factor"
            ? "x"+cpuSldFactorText(multiplier)
            : Math.round(Number(el.value))+"%";

        var indicator = document.getElementById(id);
        if(indicator)
        {
            indicator.innerHTML = label;
            if(multiplier==0)
                indicator.innerHTML += " <i class='fa fa-bug' title='Step trace'></i>";
            else if(mode=="factor" && Number(el.value)==CPU_SLD_MODES.factor.max)
                indicator.innerHTML += " <i class='fa fa-fighter-jet' title='WASM accelerator'></i>";

            var baseTitle = "CPU speed: "+label+". Click to switch to "
                +CPU_SLD_MODES[mode].nextName+".";
            indicator.setAttribute("data-speed-title",baseTitle);
            indicator.title = baseTitle;
            indicator.setAttribute("aria-label",indicator.title);
        }

        return multiplier;
    }

    this.cpuSld = function(el,id)
    {
        var multiplier = this.cpuSldPreview(el,id);
        if(multiplier===null) return;
        this.cpuSpd(multiplier);
    }

    // CLICKABLE CPU PERCENTAGE / RANGE TOGGLE
    this.cpuSldIndicator = function(event,indicator,sliderId,debugId)
    {
        if(event && event.target && event.target.classList)
        {
            if(event.target.classList.contains("fa-bug"))
            {
                this.cpuDbg(debugId);
                return;
            }
            if(event.target.classList.contains("fa-fighter-jet"))
            {
                this.cpuWasm(debugId);
                return;
            }
        }
        this.cpuSldRange(indicator,sliderId);
    }

    // CYCLE 0-400%/10% AND THE 20-POSITION FACTOR SCALE
    this.cpuSldRange = function(indicator,sliderId)
    {
        var el = document.getElementById(sliderId);
        if(!el || !indicator) return;

        var mode = cpuSldMode(el);
        var multiplier = cpuSldMultiplier(el,mode);
        if(multiplier===null) return;

        var nextMode = CPU_SLD_MODES[mode].next;
        var cfg = CPU_SLD_MODES[nextMode];

        el.setAttribute("data-speed-mode",nextMode);
        el.min = cfg.min;
        el.max = cfg.max;
        el.step = cfg.step;
        el.value = cpuSldValue(nextMode,multiplier);

        this.cpuSld(el,indicator.id);       
    }

    // PROCESSING FRAME RATE SLIDER
    this.fpsSld = function(el,id)
    {
        if(typeof(oApple2Video)!="undefined" && oApple2Video && oApple2Video.frameTiming==="vblank") return;
        var fps = Math.round(Number(el.value));
        document.getElementById(id).innerHTML = fps+"fps";
        this.fpsSpd(fps);
    }

    // The SYSTEM indicator switches presentation modes, retaining the user's
    // timer cadence. CPU clocks/second remain owned by the CPU speed control.
    var timerFrameRate = null;
    this.toggleFrameTiming = function()
    {
        var video=typeof(oApple2Video)!="undefined" ? oApple2Video : null;
        if(!video || typeof(video.setFrameTiming)!=="function") return false;
        var lock=video.frameTiming!=="vblank";
        if(lock) timerFrameRate=_o.EMU_Updates_s;
        video.setFrameTiming(lock ? "vblank" : "timer");
        // Small SYSTEM slices let the browser present VBL frames promptly;
        // this is processing cadence, not a wall-time video frame trigger.
        this.fpsSpd(lock ? _o.CPU_ClocksTicks_s/17030 : (timerFrameRate || 10));
        var slider=document.getElementById("fpsRange"), label=document.getElementById("slider_fps_v");
        if(slider) { slider.disabled=lock; if(!lock) slider.value=_o.EMU_Updates_s; }
        if(label)
        {
            label.innerHTML=lock ? '<i class="fa fa-lock" aria-hidden="true"></i>' : _o.EMU_Updates_s+"fps";
            label.setAttribute("aria-pressed",lock ? "true" : "false");
            label.setAttribute("aria-label",lock ? "Vertical blank locked; click to unlock" : "Video frame rate; click to lock to vertical blank");
            label.title=lock ? "Vertical blank locked — click to restore timer FPS" : "Click to lock video frames to vertical blank";
        }
        return lock;
    };

    // MODIFY PROCESSING FRAME RATE WITHOUT CHANGING CPU CLOCKS PER SECOND
    this.fpsSpd = function(fps)
    {
        fps = Math.round(Number(fps));
        if(!Number.isFinite(fps) || fps < 1) return;

        _o.EMU_Updates_s = fps;
        _o.EMU_IntervalTime_ms = 1000 / fps;
        _o.CPU_ClockTicks = Math.round(_o.CPU_TargetTicks_s / fps);
        oEMU.stats.EMU_DashboardRefresh_cy = Math.round(fps / _o.EMU_DashboardRefresh_s);

        var speaker = oEMU.component.IO.AppleSpeaker;
        if(speaker && typeof(speaker.setFrameRate) == "function")
            speaker.setFrameRate(fps);

        if(appleIntervalHandle != null)
        {
            window.clearInterval(appleIntervalHandle); EMU_systemSchedulerReset();
            appleIntervalHandle = EMU_systemSchedulerStart();
        }

        if(typeof(apple2plus)=="object" && apple2plus
            && typeof(apple2plus.CPU_pace_reset)=="function")
            apple2plus.CPU_pace_reset();
        this.cpuPaceIndicator(null);

        console.log("CPU clock : "+_o.CPU_ClockTicks+" ticks in "+_o.EMU_IntervalTime_ms/1000+" s = "+(1000*_o.CPU_ClockTicks/_o.EMU_IntervalTime_ms)+" ticks/s");
    }

    // Public percentage API shared by the CPU slider and Pasteboard Script.
    // Keep the CPU scheduler, disk speed, pace indicator and slider in sync.
    this.cpuGetPercent = function()
    {
        return Math.round(100 * _o.CPU_TargetTicks_s / _o.CPU_ClocksTicks_s);
    };
    this.cpuSetPercent = function(percent)
    {
        if(!Number.isInteger(percent) || percent<0 || percent>400)
            throw new RangeError("CPU speed must be an integer from 0% to 400%.");

        var slider = document.getElementById("myRange");
        if(slider)
        {
            slider.setAttribute("data-speed-mode","pct400");
            slider.min = 0;
            slider.max = 400;
            // Allow scripts to set any integer percentage while preserving
            // the full 0–400% mode and its ordinary UI change handlers.
            slider.step = 1;
            slider.value = percent;
            this.cpuSldPreview(slider,"slider_1v");
        }
        this.cpuSpd(percent/100);
        return this.cpuGetPercent();
    };

    // MODIFY CPU SPEED
    this.cpuSpd = function(pct)
    {
        _o.CPU_TargetTicks_s = _o.CPU_ClocksTicks_s * pct;
        _o.CPU_ClockTicks = Math.round( _o.CPU_TargetTicks_s / _o.EMU_Updates_s );
        window.clearInterval(appleIntervalHandle); EMU_systemSchedulerReset();
        appleIntervalHandle = EMU_systemSchedulerStart();
        
        if(typeof(apple2plus)=="object" && apple2plus
            && typeof(apple2plus.CPU_pace_reset)=="function")
            apple2plus.CPU_pace_reset();
        this.cpuPaceIndicator(null);        
        
        EMU_diskIIObjects().forEach(function(disk2)
        {
            disk2.dN_speed_update(pct*100);
        });
        console.log("CPU clock : "+_o.CPU_ClockTicks+" ticks in "+_o.EMU_IntervalTime_ms/1000+" s = "+(1000*_o.CPU_ClockTicks/_o.EMU_IntervalTime_ms)+" ticks/s");       
    }

    // STEP TRACE owns its instruction-row viewport.  EMUI no longer constructs
    // the legacy byte-coordinate TextScroll for the debugger.
    this.cpuDbg = function(id)
    {
        var dbg = oEMU.component.CPU.Apple2Debug;
        var popup = document.getElementById("cpuDbg_popup");
        if(!dbg || !popup) return;

        oCOM.POPUP.toggle("cpuDbg_popup");
        if(popup.hidden===false)
        {
            if(typeof(dbg.open)=="function") dbg.open();
        }
        else if(typeof(dbg.close)=="function")
            dbg.close();
    }

    this.cpuWasm = function(id)
    {
        var accel = oEMU.component.CPU.WASM6502;
        var popup = document.getElementById("cpuWasm_popup");
        if(!accel || !popup) return;

        if(popup.hidden===false)
        {
            accel.cancel();
            return;
        }

        oCOM.POPUP.toggle("cpuWasm_popup");
        accel.open();
    }

    this.muteBtn = function(arg)
    {
        this.muteArg = arg;
        if((arg.disabled===undefined)==false)
            document.getElementById(arg.id).parentElement.disabled = !arg.disabled;

        if(arg.override===undefined || arg.override==null)
            oCOM.POPUP.toggle_class(document.getElementById(arg.id),arg.class1,arg.class2);
        else    // override = true = unmute
            oCOM.POPUP.set_class(document.getElementById(arg.id),arg.class1,arg.class2,arg.override)
        return this
    }

    this.muteAct = function(arg)
    {
        if(arg===undefined) arg = this.muteArg;

        var disks = EMU_diskIIObjects();
        var audioDevices = EMU_attachedAudioDevices();
        var b = arg.override===undefined?(oCOM.POPUP.states[arg.id]==arg.class1):arg.override

        if(b)
        {
            oEMU.component.IO.AppleSpeaker.init("audio_ctx")
                .then(()=>{  oEMU.component.IO.AppleSpeaker.init("audio_on")  });

            audioDevices.forEach(function(audioDevice)
            {
                audioDevice.init("audio_ctx")
                    .then(function(){ return audioDevice.init("audio_on"); });
            });

            disks.forEach(function(disk2)
            {
                disk2.init("audio_ctx")
                    .then(function(){ return disk2.init("audio_buffer"); })
                    .then(function(){ return disk2.init("audio_on"); });
            });
        }
        else
        {
            oEMU.component.IO.AppleSpeaker.init("audio_off").then(()=>{});
            audioDevices.forEach(function(audioDevice)
            {
                audioDevice.init("audio_off").then(()=>{});
            });
            disks.forEach(function(disk2)
            {
                disk2.init("audio_off").then(()=>{});
            });
        }
    }

    this.pauseBtn = function(arg)
    {
        var bPause = arg.pause===undefined ? appleIntervalHandle != null : arg.pause;
        if(bPause == (appleIntervalHandle == null)) return;     // do not toggle unnecessarily

        if (bPause) {
            if(keys) keys.isActive(false);
            window.clearInterval(appleIntervalHandle); EMU_systemSchedulerReset(); appleIntervalHandle = null;
            document.getElementById(arg.id).value = 'Pause ';
            document.getElementById(arg.id).innerHTML = '<i class="fa '+arg.class2+'"></i>';
        } else {
            if(keys) keys.isActive(true);
            appleIntervalHandle = EMU_systemSchedulerStart();
            document.getElementById(arg.id).value = 'Resume';
            document.getElementById(arg.id).innerHTML = '<i class="fa '+arg.class1+'"></i>';
        }

        // Hardware is frozen as soon as Pause takes effect. Apply an
        // immediate disk-noise gain gate, independent of async AudioContext
        // suspend/resume and any in-flight browser audio-unlock callback.
        EMU_diskIIObjects().forEach(function(disk2)
        {
            if(typeof(disk2.dN_setEmulatorPaused)=="function")
                disk2.dN_setEmulatorPaused(bPause);
        });

        if(typeof(apple2plus.CPU_pace_reset)=="function")
            apple2plus.CPU_pace_reset();
        this.cpuPaceIndicator(null);

        var bMuted = oCOM.POPUP.get_state("mutebutton")=="fa-volume-mute";
        if (bPause) {
            // Pause must actually turn sound off, while remembering the user's
            // mute preference so Resume cannot unexpectedly enable sound.
            this.audioMutedBeforePause = bMuted;
            var o = oEMUI.muteBtn({id:'mutebutton',class1:'fa-volume-up',class2:'fa-volume-mute',override:false,disabled:false});
            if(!bMuted) o.muteAct();
        } else {
            // Resume restores sound only if it was enabled before Pause.
            var restoreAudio = this.audioMutedBeforePause === false;
            var o = oEMUI.muteBtn({id:'mutebutton',class1:'fa-volume-up',class2:'fa-volume-mute',override:restoreAudio,disabled:true});
            this.audioMutedBeforePause = undefined;
            if(restoreAudio) o.muteAct();
        }
    }


    this.restartHold = {
        timer: null,
        armed: false,
        longPress: false,
        threshold_ms: 500
    };

    this.restartBtnGlyph = function(iconClass)
    {
        var el = document.getElementById("restartbutton");
        if(!el) return;
        el.innerHTML = '<i class="fa ' + iconClass + '"></i>';
    }

    this.restartBtnDown = function()
    {
        var o = this.restartHold;

        // ignore re-entry while already armed
        if(o.armed) return false;

        o.armed = true;
        o.longPress = false;

        // show warm-reset glyph first
        this.restartBtnGlyph("fa-undo-alt");

        o.timer = window.setTimeout(() =>
        {
            o.longPress = true;

            // long press reached: switch back to cold-restart glyph
            this.restartBtnGlyph("fa-power-off");
        }, o.threshold_ms);

        return false;
    }

    this.restartBtnUp = function()
    {
        var o = this.restartHold;

        if(!o.armed) return false;

        if(o.timer !== null)
        {
            window.clearTimeout(o.timer);
            o.timer = null;
        }

        var bLong = o.longPress;

        o.armed = false;
        o.longPress = false;

        // restore default glyph
        this.restartBtnGlyph("fa-power-off");

        if(bLong) this.restartBtn();
        else      this.resetBtn();

        return false;
    }

    this.restartBtnCancel = function()
    {
        var o = this.restartHold;

        if(o.timer !== null)
        {
            window.clearTimeout(o.timer);
            o.timer = null;
        }

        o.armed = false;
        o.longPress = false;

        // restore default glyph without triggering an action
        this.restartBtnGlyph("fa-power-off");

        return false;
    }

    this.resetBtn = function() { apple2plus.reset() }
    this.restartBtn = function() { apple2plus.restart() }
}



function loadDisk_fromFile(file_obj,slotN,deviceID)
{
    var io = apple2plus.hwObj().io;
    var disk2 = io.SLOT2obj(slotN);

    if(!disk2 || disk2.id?.PCODE != "DISKII")
    {
        oCOM.POPUP.html("loadDisk_fromFile failed: no DISKII peripheral in slotN=" + slotN);
        return;
    }

    if(file_obj==null || disk2.getState().active==false)
    { 
        var drv = io.deviceID2N(deviceID,disk2.id.PCODE,slotN);
        disk2.getState().diskData[ drv ] = [];
        return;
    }

    var file = file_obj.files[0];
    if (!file) return;

    oCOM.POPUP.set_class(document.getElementById("restartbutton"),"appbut","appbut_flash",false);
    highlight_appbut(file_obj,true);

    var fread1 = new FileReader();
    fread1.readAsArrayBuffer(file);
    const filepath = file_obj.value;

    function onloadHandler(filepath, slotN, deviceID)
    {
        return function(levent)
        {
            const data = new DataView(levent.target.result);
            const size = levent.target.result.byteLength;

            const bytes = new Uint8Array(size);
            for (let i = 0; i < size; i++)
                bytes[i] = data.getUint8(i);

            if(!EMU_mountDiskImage(bytes,slotN,deviceID,filepath))
                console.warn("disk was not loaded: unsupported disk size ("+size+" bytes)")
        };
    }
    fread1.onload = onloadHandler(filepath, slotN, deviceID);

}

async function EMU_audio_prepare()
{
    try
    {
        if (!_o.EMU_audio.prepared)
        {
            // Create base contexts early. This may still leave them suspended.
            await oEMU.component.IO.AppleSpeaker.init("audio_ctx");

            await Promise.all(
                EMU_diskIIObjects().map(function(disk2)
                {
                    return disk2.init("audio_ctx");
                })
            );
        }

        // Attached audio devices may be provisioned after global preparation.
        // audio_ctx is idempotent, so synchronize the currently attached set.
        await Promise.all(
            EMU_attachedAudioDevices().map(function(audioDevice)
            {
                return audioDevice.init("audio_ctx");
            })
        );

        _o.EMU_audio.prepared = true;
        return true;
    }
    catch(e)
    {
        console.warn("EMU_audio_prepare failed", e);
        return false;
    }
}

async function EMU_audio_try_unlock(forceButtonState)
{
    // User gestures while paused (for example loading a disk) must not
    // silently re-enable audio or alter the sound-button preference.
    if (appleIntervalHandle == null) return false;
    if (_o.EMU_audio.trying) return _o.EMU_audio.unlocked;

    // The cached global "unlocked" flag is not sufficient: browsers may
    // suspend/close a context, and a reattached Mockingboard may still own a
    // valid AudioContext object while playbackEnabled is false.
    // Without this check the early return makes the sound button report
    // success while audio cannot be resumed (often until a browser restart).
    var pendingAudioDevice = EMU_attachedAudioDevices().some(EMU_audio_deviceNeedsOn);
    var speakerReady=!!(oEMU.component.IO.AppleSpeaker.audio &&
        oEMU.component.IO.AppleSpeaker.audio.state==="running");
    var disksReady=EMU_diskIIObjects().every(function(disk2)
    {
        return !!(disk2.audio && disk2.audio.state==="running");
    });
    // An AudioContext can be running while the emulator is still muted:
    // AppleSpeaker.enabled may be false and the sound button may still show
    // fa-volume-mute. RUN's user-gesture unlock must restore BOTH the audio
    // contexts and the emulator's audible/unmuted state. In particular, do
    // not take the cached-unlocked shortcut for an explicit unmute request.
    var soundButtonMuted=false;
    if (forceButtonState!==false && typeof oCOM!=="undefined" &&
        oCOM.POPUP && typeof oCOM.POPUP.get_state==="function")
        soundButtonMuted=oCOM.POPUP.get_state("mutebutton")==="fa-volume-mute";
    var mustUnmute=forceButtonState!==false &&
        (oEMU.component.IO.AppleSpeaker.enabled===false || soundButtonMuted);

    // Skip audio restoration only when contexts AND the requested mute state
    // are already correct. This keeps repeated clicks idempotent.
    if (_o.EMU_audio.unlocked && speakerReady && disksReady &&
        !pendingAudioDevice && !mustUnmute) return true;

    _o.EMU_audio.trying = true;

    try
    {
        await EMU_audio_prepare();

        const spk = oEMU.component.IO.AppleSpeaker;
        var disks = EMU_diskIIObjects();
        var audioDevices = EMU_attachedAudioDevices();

        const spkRunning = spk.audio && spk.audio.state === "running";
        const dskRunning = disks.every(function(disk2)
        {
            return disk2.audio && disk2.audio.state === "running";
        });

        // If all audio contexts are already running, cold-start worked.
        if (spkRunning && dskRunning)
        {
            _o.EMU_audio.unlocked = true;
        }
        else
        {
            // Try to resume from inside the current user gesture.
            if (spk.audio && spk.audio.state !== "running")
                await spk.audio.resume();

            await Promise.all(disks.map(async function(disk2)
            {
                if(disk2.audio && disk2.audio.state !== "running")
                    await disk2.audio.resume();

                if(disk2.init)
                    await disk2.init("audio_buffer");
            }));

            _o.EMU_audio.unlocked =
                spk.audio && spk.audio.state === "running" &&
                disks.every(function(disk2)
                {
                    return disk2.audio && disk2.audio.state === "running";
                });
        }

        if (_o.EMU_audio.unlocked)
        {
            // Put the sound button in the enabled/unmuted state once.
            if (forceButtonState !== false)
            {
                oEMUI.muteBtn({
                    id:'mutebutton',
                    class1:'fa-volume-up',
                    class2:'fa-volume-mute',
                    override:true
                });
            }

            // Ensure normal sound-on logic is active.
            await oEMU.component.IO.AppleSpeaker.init("audio_on");
            await Promise.all(disks.map(async function(disk2)
            {
                await disk2.init("audio_buffer");
                await disk2.init("audio_on");
            }));
            await Promise.all(audioDevices.map(function(audioDevice)
            {
                return audioDevice.init("audio_on");
            }));
        }

        return _o.EMU_audio.unlocked;
    }
    catch(e)
    {
        console.warn("EMU_audio_try_unlock failed", e);
        return false;
    }
    finally
    {
        _o.EMU_audio.trying = false;
    }
}

function EMU_audio_event_unlock()
{
    // Fire and forget from a trusted event.
    EMU_audio_try_unlock(true);
}

function loadDisk_fromBuffer(arr_buffer,slotN,deviceID,filepath)
{
    try
    {
        if(!EMU_mountDiskImage(arr_buffer,slotN,deviceID,filepath)) return false;

        var size=arr_buffer && (arr_buffer.byteLength!==undefined ? arr_buffer.byteLength : arr_buffer.length);
        if(Number(size)!==819200 && String(deviceID||"").toUpperCase()!=="UNIDISK")
        {
            var disk2 = EMU_slotPeripheral(slotN,"DISKII");
            var input = disk2 && typeof(disk2.diskInputEl)==="function" ? disk2.diskInputEl(deviceID) : null;
            if(input) highlight_appbut(input,true);
        }
        return true;
    }
    catch({ name, message })
    {
        //oCOM.POPUP.html("loadDisk_fromBuffer 1.0 failed: "+name+" "+message);
        return false;
    }
}

function ejectDisk(el,slotN,deviceID)
{
  var io = apple2plus.hwObj().io;
  const oDevice = io.deviceID2obj(deviceID,slotN);
  if(!oDevice) return;

  oCOM.POPUP.set_class(document.getElementById("restartbutton"),"appbut_flash","appbut",false);

  var o = io.SLOT2obj(slotN);
  if(
      !o ||
      o.id?.PCODE != "DISKII" ||
      typeof(o.getState)!="function"
  )
      return;

  var fe = o.diskInputEl(oDevice.DCODE);
  if(fe) fe.value = "";

  var st = o.getState();
  if(st.diskData && oDevice.deviceN !== undefined)
      st.diskData[oDevice.deviceN] = null;
  if(st.diskName && oDevice.deviceN !== undefined)
      st.diskName[oDevice.deviceN] = null;

  if(typeof(o.GUI_update)=="function")
      o.GUI_update();

  if(typeof(o.restoreDriveFileInput)=="function")
      o.restoreDriveFileInput(oDevice.DCODE);

  var d = oCOM.URL.uri[oDevice.DCODE];
  if(d)
  {
    // URI is filled
    el.type='submit';
    el.submit();
  }
  else
  {
    highlight_appbut(el,false);
    el.type='button';
  }
}


function highlight_appbut(el,bool)
{
    el.parentElement.style.backgroundColor = bool?"rgb(255,255,255,0.95)":""
}
