/**
 * PASTEBOARD SCRIPT URI and CPU-throttle tests.
 * Run: node --test tests/pasteboard_speed_uri.test.cjs
 */
"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const ROOT=path.resolve(__dirname,"..");
const hostSource=fs.readFileSync(path.join(ROOT,"res/EMU_pasteboard_script.js"),"utf8");
const mainSource=fs.readFileSync(path.join(ROOT,"res/EMU_apple2main.js"),"utf8");
const pako=require(path.join(ROOT,"res/pako.min.js"));

function hostFixture(script="console.log('Hello');",url="https://example.test/index.html") {
    const elements={},copies=[],speedCalls=[];
    let speed=100;
    function node(tag) {
        const item={
            tagName:tag,hidden:false,style:{},children:[],
            value:"",textContent:"",disabled:false,listeners:{},
            addEventListener(kind,handler){this.listeners[kind]=handler;},
            setAttribute(){},focus(){},
            querySelector(){return null;},appendChild(child){this.children.push(child);},
            scrollTop:0
        };
        Object.defineProperty(item,"innerHTML",{
            set(html) {
                const pattern=/\bid="(EMU_pasteboardScript[^"]+)"/g;
                let m;
                while((m=pattern.exec(html))!==null)
                    if(!elements[m[1]])elements[m[1]]=node("button");
            }
        });
        return item;
    }
    elements.EMU_pasteboardScriptToggle=node("button");
    elements.EMU_pasteboardScriptEditor=node("textarea");
    elements.EMU_pasteboardScriptEditor.value=script;
    elements.EMU_pasteboardScriptStatus=node("span");
    elements.EMU_pasteboardScriptRun=node("button");
    elements.EMU_pasteboardScriptStop=node("button");
    elements.EMU_pasteboardScriptConsoleFallback=node("textarea");

    const loc=new URL(url);
    const g={
        document:{
            getElementById(id){return elements[id]||null;},
            createElement:node,
            body:{appendChild(el){elements[el.id]=el;}}
        },
        location:loc,URL,URLSearchParams,pako,TextEncoder,TextDecoder,
        atob,btoa,
        setTimeout,clearTimeout,
        addEventListener(){},
        navigator:{clipboard:{async writeText(text){copies.push(text);}}},
        oEMUI:{
            cpuGetPercent(){return speed;},
            cpuSetPercent(percent){
                if(!Number.isInteger(percent)||percent<0||percent>400)
                    throw new RangeError("CPU speed must be 0..400.");
                speedCalls.push(percent);
                speed=percent;
                return speed;
            }
        }
    };
    vm.runInNewContext(hostSource,{window:g});
    return {
        api:g.EMU_PASTEBOARD_SCRIPT,g,elements,copies,speedCalls,
        currentSpeed(){return speed;}
    };
}

test("CPU slider percent control uses existing CPU scheduler and updates percentage UI", () => {
    const begin=mainSource.indexOf("this.cpuGetPercent = function()");
    const end=mainSource.indexOf("// MODIFY CPU SPEED",begin);
    assert.ok(begin>0 && end>begin);
    const implementation=mainSource.slice(begin,end);
    const attrs={};
    const slider={
        setAttribute(name,value){attrs[name]=value;},
        min:0,max:400,step:10,value:100
    };
    const config={CPU_ClocksTicks_s:1021800,CPU_TargetTicks_s:1021800};
    const multipliers=[];
    const cpu={
        cpuSldPreview(el,id){
            assert.equal(el,slider);
            assert.equal(id,"slider_1v");
        },
        cpuSpd(factor){
            multipliers.push(factor);
            config.CPU_TargetTicks_s=config.CPU_ClocksTicks_s*factor;
        }
    };
    const document={getElementById(id){return id==="myRange"?slider:null;}};
    vm.runInNewContext("(function(){"+implementation+"}).call(cpu);",{
        cpu,document,_o:config
    });
    assert.equal(cpu.cpuSetPercent(400),400);
    assert.equal(cpu.cpuGetPercent(),400);
    assert.equal(slider.value,400);
    assert.equal(attrs["data-speed-mode"],"pct400");
    assert.equal(cpu.cpuSetPercent(100),100);
    assert.deepEqual(multipliers,[4,1]);
    assert.throws(()=>cpu.cpuSetPercent(401),/0% to 400%/);
    assert.throws(()=>cpu.cpuSetPercent(-1),/0% to 400%/);
    assert.throws(()=>cpu.cpuSetPercent(33.5),/integer/);
});

test("macro may accelerate the CPU and restore normal speed", async () => {
    const fixture=hostFixture();
    fixture.elements.EMU_pasteboardScriptEditor.value="const states={start:async ({apple})=>{\n"+[
        "const old=await apple.cpu.getSpeed();",
        "await apple.cpu.setSpeed(400);",
        "await apple.wait(1);",
        "await apple.cpu.setSpeed(100);"
    ].join("\n")+"\nreturn {done:true};}};";
    assert.equal(fixture.api.run(),true);
    fixture.api.onFrame();
    await new Promise(r=>setTimeout(r,35));
    assert.deepEqual(fixture.speedCalls,[400,100]);
    assert.equal(fixture.currentSpeed(),100);
    assert.equal(fixture.elements.EMU_pasteboardScriptStatus.textContent,"ready");
});

test("STOP restores prior CPU speed even when the script's finally cannot await", async () => {
    const fixture=hostFixture();
    fixture.elements.EMU_pasteboardScriptEditor.value="const states={start:async ({apple})=>{\n"+[
        "await apple.cpu.setSpeed(400);",
        "await apple.wait(60000);",
        "await apple.cpu.setSpeed(100);"
    ].join("\n")+"\nreturn {done:true};}};";
    assert.equal(fixture.api.run(),true);
    fixture.api.onFrame();
    await new Promise(r=>setTimeout(r,10));
    assert.equal(fixture.currentSpeed(),400);
    assert.equal(fixture.api.stop(),true);
    assert.equal(fixture.currentSpeed(),100);
    assert.deepEqual(fixture.speedCalls,[400,100]);
});

test("RUN button unlocks speaker audio synchronously within the user gesture", () => {
    const f=hostFixture();
    f.api.ui.open();
    f.elements.EMU_pasteboardScriptCatalog.hidden=true;
    f.elements.EMU_pasteboardScriptEditor.value=
        'const states={start:()=>({done:true})};';
    const calls=[];
    f.g.EMU_audio_event_unlock=()=>{
        // AudioContext.resume must happen before the asynchronous frame.
        calls.push(["unlock",f.api.stateMachine.inspect()]);
    };
    assert.equal(f.elements.EMU_pasteboardScriptRun.onclick(),true);
    assert.deepEqual(calls,[["unlock",null]]);
    assert.equal(f.api.stateMachine.inspect().state,"start");
    assert.equal(f.elements.EMU_pasteboardScriptRun.onclick(),false,
        "Clicking RUN while active must not re-unlock audio");
    assert.equal(calls.length,1);
    assert.equal(f.api.stop(),true);

    // Non-gesture integration calls must not try to unlock WebAudio.
    assert.equal(f.api.run(),true);
    assert.equal(calls.length,1);
    assert.equal(f.api.stop(),true);
});

test("Ctrl/Cmd+Enter uses the same immediate audio unlock and works if unavailable", () => {
    const f=hostFixture();
    f.api.ui.open();
    f.elements.EMU_pasteboardScriptCatalog.hidden=true;
    f.elements.EMU_pasteboardScriptEditor.value=
        'const states={start:()=>({done:true})};';
    const calls=[];
    f.g.EMU_audio_event_unlock=()=>{calls.push("unlock");};
    const ev={ctrlKey:true,metaKey:false,key:"Enter",preventDefault(){calls.push("prevent");}};
    f.elements.EMU_pasteboardScriptEditor.listeners.keydown(ev);
    assert.deepEqual(calls,["prevent","unlock"]);
    assert.equal(f.api.stateMachine.inspect().state,"start");
    f.api.stop();

    delete f.g.EMU_audio_event_unlock;
    assert.equal(f.elements.EMU_pasteboardScriptRun.onclick(),true,
        "Missing audio subsystem must not prevent scripts from running");
    f.api.stop();
});

// Exercise the real audio-unlock implementation with running AudioContexts,
// which can nevertheless belong to a muted Apple II speaker.
function liveAudioFixture({muted=true,enabled=false,paused=false}={}) {
    const calls=[];
    let soundState=muted ? "fa-volume-mute" : "fa-volume-up";
    const speaker={
        audio:{state:"running"},
        enabled,
        async init(action){
            calls.push("speaker:"+action);
            if(action==="audio_on")this.enabled=true;
            if(action==="audio_off")this.enabled=false;
            return true;
        }
    };
    const disk={
        audio:{state:"running"},
        async init(action){calls.push("disk:"+action);return true;}
    };
    const host={
        _o:{EMU_audio:{unlocked:true,trying:false,prepared:true}},
        appleIntervalHandle:paused?null:{},
        EMU_attachedAudioDevices:()=>[],
        EMU_diskIIObjects:()=>[disk],
        EMU_audio_prepare:async()=>{calls.push("prepare");return true;},
        oEMU:{component:{IO:{AppleSpeaker:speaker}}},
        oCOM:{POPUP:{get_state:()=>soundState}},
        oEMUI:{
            muteBtn({override}){
                assert.equal(override,true);
                soundState="fa-volume-up";
                calls.push("UI:unmute");
            }
        },
        console:{warn:message=>calls.push("warn:"+message)}
    };
    const begin=mainSource.indexOf("async function EMU_audio_try_unlock");
    const end=mainSource.indexOf("function loadDisk_fromBuffer",begin);
    assert.ok(begin>0 && end>begin);
    const helperStart=mainSource.indexOf("function EMU_audio_deviceNeedsOn");
    const helperEnd=mainSource.indexOf("var EMU_audio_attaching=",helperStart);
    assert.ok(helperStart>0 && helperEnd>helperStart);
    vm.runInNewContext(mainSource.slice(helperStart,helperEnd)+
        mainSource.slice(begin,end)+
        "\nthis.tryUnlock=EMU_audio_try_unlock;"+
        "\nthis.gestureUnlock=EMU_audio_event_unlock;",host);
    return {
        host,calls,speaker,
        get soundState(){return soundState;},
        tryUnlock:host.tryUnlock,
        gestureUnlock:host.gestureUnlock
    };
}

test("Pasteboard RUN's audio gesture unmutes an already-running speaker and its UI", async()=>{
    const f=liveAudioFixture();
    assert.equal(await f.tryUnlock(true),true);
    assert.equal(f.soundState,"fa-volume-up");
    assert.equal(f.speaker.enabled,true);
    assert.ok(f.calls.includes("UI:unmute"));
    assert.ok(f.calls.includes("speaker:audio_on"));
    assert.ok(f.calls.includes("disk:audio_on"));

    // Repeated RUN gestures must not reinitialize audio when all is ready.
    const count=f.calls.length;
    assert.equal(await f.tryUnlock(true),true);
    assert.equal(f.calls.length,count);
});

test("Even if speaker is already enabled, RUN restores a muted sound-button preference",async()=>{
    const f=liveAudioFixture({enabled:true,muted:true});
    assert.equal(await f.tryUnlock(true),true);
    assert.equal(f.soundState,"fa-volume-up");
    assert.ok(f.calls.includes("UI:unmute"));
});

test("Audio unlock preserves existing no-force and paused-mode mute guards",async()=>{
    const keepMuted=liveAudioFixture();
    assert.equal(await keepMuted.tryUnlock(false),true);
    assert.equal(keepMuted.soundState,"fa-volume-mute");
    assert.equal(keepMuted.speaker.enabled,false);
    assert.deepEqual(keepMuted.calls,[]);

    const paused=liveAudioFixture({paused:true});
    assert.equal(await paused.tryUnlock(true),false);
    assert.equal(paused.soundState,"fa-volume-mute");
    assert.deepEqual(paused.calls,[]);
});

test("Already-running SID context with playbackEnabled=false is not treated as unmuted", async()=>{
    const f=liveAudioFixture({muted:false,enabled:true});
    let playing=false;
    const sid={
        audioDevice:true,audio:{state:"running"},
        getAudioStats(){return {playbackEnabled:playing};},
        async init(action){
            f.calls.push("sid:"+action);
            if(action==="audio_on")playing=true;
        }
    };
    f.host.EMU_attachedAudioDevices=()=>[sid];
    assert.equal(await f.tryUnlock(true),true);
    assert.equal(playing,true,"SID needs its own audio_on command");
    assert.ok(f.calls.includes("sid:audio_on"));
});

test("Dynamically attached SID auto-enables after Pasteboard RUN unmuted earlier", async()=>{
    const f=liveAudioFixture({muted:false,enabled:true});
    const mainStart=mainSource.indexOf("function EMU_audio_deviceNeedsOn");
    const mainEnd=mainSource.indexOf("function EMU_smartportDevice",mainStart);
    assert.ok(mainStart>0 && mainEnd>mainStart);
    vm.runInNewContext(mainSource.slice(mainStart,mainEnd)+
        "\nthis.onAudioAttach=EMU_audio_onDeviceAttached;",f.host);

    const sid={
        audioDevice:true,audio:undefined,playing:false,
        getAudioStats(){return {playbackEnabled:this.playing};},
        async init(action){
            f.calls.push("sid:"+action);
            if(action==="audio_ctx")this.audio={state:"running"};
            if(action==="audio_on")this.playing=true;
        }
    };
    assert.equal(f.host.onAudioAttach(sid),true);
    // Duplicate notifications must not reinitialize or clear SID FIFO.
    assert.equal(f.host.onAudioAttach(sid),false);
    await new Promise(resolve=>setTimeout(resolve,10));
    assert.deepEqual(f.calls,["sid:audio_ctx","sid:audio_on"]);
    assert.equal(sid.playing,true);
    assert.equal(f.host.onAudioAttach(sid),false,
        "An already playing SID should not be restarted");
    // Make sure this wiring remains in the real Apple II attachment path.
    const ioSource=fs.readFileSync(path.join(ROOT,"res/EMU_apple2io.js"),"utf8");
    assert.match(ioSource,/createdInstance\s*&&\s*device\.audioDevice===true\s*&&\s*typeof EMU_audio_onDeviceAttached/);
    assert.match(ioSource,/EMU_audio_onDeviceAttached\(device\)/);
});

test("Real SIDAudio becomes audible after a late PR#4 attachment", async()=>{
    // Use the real SID synth, not a fake playbackEnabled property.
    const sidSource=fs.readFileSync(path.join(ROOT,"res/EMU_DEVICE_SID_audio.js"),"utf8");
    class AudioContext {
        constructor(){
            this.state="running";
            this.currentTime=1;
            this.sampleRate=48000;
            this.destination={};
        }
        createGain(){return {gain:{value:0},connect(){}};}
        async resume(){this.state="running";}
    }
    const sidGlobal={AudioContext};
    vm.runInNewContext(sidSource+"\nthis.SIDAudio=SIDAudio;",sidGlobal);
    const sid=new sidGlobal.SIDAudio();
    sid.bindHost({id:{PCODE:"SID"}});
    sid.bindIO({refreshDeviceHooks(){}});
    assert.equal(sid.getAudioStats().playbackEnabled,false);

    const f=liveAudioFixture({muted:false,enabled:true});
    const start=mainSource.indexOf("function EMU_audio_deviceNeedsOn");
    const end=mainSource.indexOf("function EMU_smartportDevice",start);
    vm.runInNewContext(mainSource.slice(start,end)+
        "\nthis.onAudioAttach=EMU_audio_onDeviceAttached;",f.host);

    assert.equal(f.host.onAudioAttach(sid),true);
    await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(sid.getAudioStats().contextState,"running");
    assert.equal(sid.getAudioStats().playbackEnabled,true);
    assert.equal(sid.isCycleActive(),true);
    assert.equal(f.host.onAudioAttach(sid),false,
        "An already-running SID must retain its playback state");
});

test("Late SID attach obeys mute/pause guards but handles in-progress RUN", async()=>{
    const f=liveAudioFixture({muted:true,enabled:false});
    const mainStart=mainSource.indexOf("function EMU_audio_deviceNeedsOn");
    const mainEnd=mainSource.indexOf("function EMU_smartportDevice",mainStart);
    vm.runInNewContext(mainSource.slice(mainStart,mainEnd)+
        "\nthis.onAudioAttach=EMU_audio_onDeviceAttached;",f.host);
    const sid={
        audioDevice:true,audio:undefined,playing:false,
        async init(action){
            f.calls.push("sid:"+action);
            if(action==="audio_ctx")this.audio={state:"running"};
            if(action==="audio_on")this.playing=true;
        }
    };
    assert.equal(f.host.onAudioAttach(sid),false,
        "A deliberately muted emulator must stay muted on mount");
    f.host._o.EMU_audio.trying=true;
    assert.equal(f.host.onAudioAttach(sid),true,
        "SID mounted while the RUN gesture unlock is in flight must be initialized");
    await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(sid.playing,true);
    f.host.appleIntervalHandle=null;
    const other={audioDevice:true,init:async()=>{}};
    assert.equal(f.host.onAudioAttach(other),false,
        "Pause must not turn on an attached audio device");
});

test("pscript round-trips Unicode and newlines using existing Deflate and Base64URL format", () => {
    const fixture=hostFixture();
    const source='// Café ☕\nconsole.log("Добрый день");\nawait apple.wait(123);\n';
    const encoded=fixture.api.uri.encode(source);
    assert.match(encoded,/^[A-Za-z0-9_-]+$/);
    assert.equal(fixture.api.uri.decode(encoded),source);
    // Also accept standard (padded) Base64 and escaped '+' conventions.
    const standard=encoded.replace(/-/g,"+").replace(/_/g,"/");
    assert.equal(fixture.api.uri.decode(standard),source);
});

test("pscript URL import opens the editor but never auto-executes source", () => {
    const fixture=hostFixture("console.log('old');","https://example.test/index.html?model=A2P#tab1");
    const script="await apple.cpu.setSpeed(400);\nthrow new Error('must not run');";
    fixture.g.location=new URL("https://example.test/index.html?model=A2P&pscript="+
        fixture.api.uri.encode(script)+"#tab1");
    assert.equal(fixture.api.uri.importFromLocation(),true);
    assert.equal(fixture.elements.EMU_pasteboardScriptEditor.value,script);
    assert.equal(fixture.elements.EMU_pasteboardScriptStatus.textContent,"ready");
    assert.deepEqual(fixture.speedCalls,[]);
    assert.equal(fixture.api.uri.importFromLocation(),false,"import is one-shot");
});

test("URL-imported Script popup waits for EMU_init and aligns beside Settings", async () => {
    const f=hostFixture("", "https://example.test/index.html");
    const source='const states={start:()=>({done:true})};';
    f.g.location=new URL("https://example.test/index.html?pscript="+
        f.api.uri.encode(source)+"&pscriptMode=state");

    const rect=(left,top,width,height)=>({
        left,top,width,height,right:left+width,bottom:top+height
    });
    const settings={hidden:true,style:{visibility:""},children:[]};
    settings.children=[
        {id:"systemBox",classList:{contains(x){return x==="toolbox";}},
            getBoundingClientRect(){return settings.hidden?rect(0,0,0,0):rect(0,64,144,100);}},
        {id:"slotsBox",classList:{contains(x){return x==="toolbox";}},
            getBoundingClientRect(){return settings.hidden?rect(0,0,0,0):rect(148,64,488,100);}}
    ];
    f.elements["tab1.1"]=settings;
    f.g.innerWidth=1400;
    f.g.pageXOffset=0;
    f.g.pageYOffset=0;
    f.g.document.documentElement={clientWidth:1400};

    const layoutSource=fs.readFileSync(path.join(ROOT,
        "res/DBG_steptrace_scenario_layout.js"),"utf8");
    vm.runInNewContext(layoutSource,{window:f.g});

    // The Pasteboard onload listener is registered before EMU_init.
    assert.equal(f.api.ui.init(),true);
    assert.equal(f.elements.EMU_pasteboardScriptPopup,undefined,
        "The URL must not open the popup before EMU_init builds its anchor");

    // EMU_init now constructs the CPU debug reference popup. It belongs to
    // Settings, which remains hidden during the Pasteboard URL import.
    const dbg={hidden:true,style:{},
        getBoundingClientRect() {
            if(settings.hidden || this.hidden)return rect(0,0,0,0);
            return rect(640+Number.parseFloat(this.style.left || "0"),64,
                Number.parseFloat(this.style.width || "260"),300);
        }
    };
    f.elements.cpuDbg_popup=dbg;
    await new Promise(resolve=>setTimeout(resolve,15));

    const popup=f.elements.EMU_pasteboardScriptPopup;
    assert.ok(popup,"URL must open Pasteboard Script popup");
    assert.equal(popup.hidden,false);
    assert.equal(popup.style.position,"absolute");
    assert.equal(popup.style.top,"64px");
    assert.equal(popup.style.left,"908px");
    assert.equal(popup.style.width,"460px");
    assert.equal(settings.hidden,true,"Settings must remain hidden");
    assert.equal(dbg.hidden,true,"Debugger must remain hidden");
    assert.equal(f.elements.EMU_pasteboardScriptEditor.value,source);
});

test("Copy URI preserves other query parameters and URL fragment", async () => {
    const fixture=hostFixture("await apple.cpu.setSpeed(200);",
        "https://example.test/index.html?model=A2P#tab1");
    fixture.api.ui.open();
    // A real user edits the source after opening the IDE (which initially
    // populates its bundled starter script).
    fixture.elements.EMU_pasteboardScriptEditor.value="await apple.cpu.setSpeed(200);";
    const uri=fixture.api.uri.current();
    const parsed=new URL(uri);
    assert.equal(parsed.searchParams.get("model"),"A2P");
    assert.equal(parsed.hash,"#tab1");
    assert.equal(parsed.searchParams.get("pscriptMode"),"state");
    assert.equal(fixture.api.uri.decode(parsed.searchParams.get("pscript")),
        fixture.elements.EMU_pasteboardScriptEditor.value);
    fixture.api.uri.importFromLocation(); // marks initial URL as handled
    // The share control is wired when the companion popup is created.
    fixture.api.ui.open();
    await fixture.elements.EMU_pasteboardScriptShareURI.onclick();
    assert.deepEqual(fixture.copies,[uri]);
});

test("pscript rejects malformed Base64 and decompression bombs without execution", () => {
    const fixture=hostFixture();
    assert.throws(()=>fixture.api.uri.decode("***"),/Base64/);
    const oversized=pako.deflate(new TextEncoder().encode("x".repeat(70000)));
    const encoded=btoa(String.fromCharCode(...oversized))
        .replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
    assert.throws(()=>fixture.api.uri.decode(encoded),/exceeds 64 KiB/);
    assert.throws(()=>fixture.api.uri.encode("A".repeat(70000)),/at most 64 KiB/);
});

test("Legacy Worker failure cannot recur: no stale worker invocation remains", () => {
    assert.doesNotMatch(hostSource,/\bif\s*\(\s*worker\s*\)/);
    assert.doesNotMatch(hostSource,/new\s+Worker\s*\(/);
});
