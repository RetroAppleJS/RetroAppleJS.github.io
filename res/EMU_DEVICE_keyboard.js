//
// Copyright (c) 2025 Freddy Vandriessche.
// notice: https://raw.githubusercontent.com/RetroAppleJS/RetroAppleJS.github.io/main/LICENSE.md
//
// EMU_DEVICE_keyboard.js

// The emulator attaches A2Pkeys as an AppleBoard child device.
// Keep automatic construction only for stand-alone keyboard tools.
if(typeof(oEMU)=="undefined")
    var oEMU = {"component":{"Keyboard":new A2Pkeys()}};
var keycap_over,keycap_out,keycap_click;

// Authentic J-Plus keycap legends from tools/KeyboardJS_katakana.html.
// Index 0/1/2 corresponds to front-left/center/right (keylabel9/10/11).
// Physical Apple II J-Plus arrangement: front-left = Shift character,
// front-right = unshifted character. The original keyboard photograph
// establishes the placement; HTMLmap_A2_US provides the ASCII codes.
// Single-character labels (including ー under 0) are front-center.
// The keys' existing IDs are kept as the input-mapping identity; this table
// also provides the source legends for semantic J-Plus text input.
var A2JP_KEYCAP_LEGENDS = {
    "34D8": ["｡", "/", "ア"],
    "C598": ["「", "/", "イ"],
    "9558": ["」", "/", "ウ"],
    "671B": ["、", "/", "エ"],
    "37DB": ["・", "/", "オ"],
    "8434": ["ヲ", "/", "カ"],
    "965B": ["ァ", "/", "キ"],
    "621E": ["ィ", "/", "ク"],
    "32DE": ["ロ", "/", "ケ"],
    "54BF": [null, "ー", null],
    "C39E": ["ワ", "/", "コ"],
    "3DD1": ["ス", "/", "ュ"],
    "BC7E": [null, "ム", null],
    "BEFE": [null, "ラ", null],
    "B37E": [null, "ナ", null],
    "BD3E": [null, "メ", null],
    "BFBE": [null, "ヤ", null],
    "7A7F": [null, "ル", null],
    "7F7F": [null, "ユ", null],
    "B67E": [null, "ノ", null],
    "B4FE": [null, "マ", null],
    "4C30": ["タ", "/", "ミ"],
    "707F": [null, "チ", null],
    "7DFF": [null, "モ", null],
    "73BF": [null, "ト", null],
    "B23E": [null, "ニ", null],
    "26FC": [null, "ヌ", null],
    "76BF": [null, "ネ", null],
    "B73E": [null, "ハ", null],
    "77FF": [null, "ヒ", null],
    "B5BE": [null, "フ", null],
    "935E": ["゜", "/", "サ"],
    "7B3F": [null, "レ", null],
    "BABE": [null, "リ", null],
    "B1FE": [null, "テ", null],
    "7E3F": [null, "ヨ", null],
    "713F": [null, "ツ", null],
    "E4B9": ["゛", "/", "ホ"],
    "757F": ["ン", "/", "ヘ"],
    "6062": ["シ", "/", "ャ"],
    "85E1": ["セ", "/", "ョ"],
    "9C51": ["ソ", "/", "ッ"]
};

// Build the Unicode inverse lookup from the authentic keycap legends and
// their existing ASCII encoder. No separate keyboard layout to maintain.
function A2JP_kanaInputMap(asciiMap)
{
    var map = Object.create(null);
    function add(label, key, shift)
    {
        if(!label || typeof(key)!=="string" || key.length!==1) return;
        var normalized = label==="゛" ? "\u3099" :
                         label==="゜" ? "\u309A" : label.normalize("NFKC").normalize("NFD");
        map[normalized] = {keyCode:key.charCodeAt(0),shift:shift};
    }
    Object.keys(A2JP_KEYCAP_LEGENDS).forEach(function(id)
    {
        var labels = A2JP_KEYCAP_LEGENDS[id], key = asciiMap[id];
        if(!key) return;
        add(labels[0],key.Shift,true);
        if(labels[1]!=="/") add(labels[1],key.val,false);
        add(labels[2],key.val,false);
    });
    return map;
}

function A2Pkeys()
{
    this.id = {"DCODE":"A2KBD", "hostPCODE":"A2BO", "icon":"fa fa-keyboard"};

    this.ports = {
        "text":{
             "direction":"in"
            ,"mime":["text/plain"]
            ,"handler":"receiveText"
            ,"description":"Apple II keyboard text input"
        }
        ,"hosttext":{
             "direction":"out"
            ,"mime":["text/plain"]
            ,"visibility":"internal"
            ,"description":"Host keyboard semantic Unicode text"
        }
        ,"keyevent":{
             "direction":"in"
            ,"mime":["application/x-retroapple-keyevent"]
            ,"handler":"receiveKeyEvents"
            ,"visibility":"internal"
            ,"description":"Internal raw Apple II keyboard latch input with Shift-wire state"            
        }
    };

    // Both semantic text and translated low-level key events are serialized
    // through the normal Apple II keyboard latch/strobe path.
    this._pipeQueue = [];
    this._pipePos = 0;
    this._pipeShift = false;
    this._latchedShift = false;
    // Observational counters for guest keyboard-poll/consumption detection.
    // These are updated by real CPU I/O only, never by bRO (safe) reads.
    this._guestPollCount = 0;
    this._guestStrobeCount = 0;
    this._guestLastPollMs = 0;
    var pipeIO = null;

    //this.hw = hw;
    this.bDebug = false;
    this.active = true;
    this.keypress_handler = null;
    this.lastkey = 0x00;
    this.o = typeof(_o)=="undefined"?
    {"EMU_keyb_timer":false
    ,"EMU_keyb_active":false
    ,"EMU_keyb_el":null
    ,EMU_kbd_id:"kbdimg"
    ,EMU_key_id:"keybox"
    ,kbd_events:"onmousemove=keys.KbdHover(event); onmouseout=keys.KbdHover(event)"
    ,key_events:"onclick=keys.keystroke(event)"
    ,"KBD_Xoff":-6
    ,"KBD_Yoff":-50   
    }:_o;
    this.o.kbd_map = new Array();
    this.keycapModel = null;

    // Add the lower/front-facing Japanese keycap legends as decorative DOM
    // nodes. They must not alter the original US keyboard's click hash,
    // modifier state, or the Apple II $C000 keyboard latch.
    this.installKatakanaKeycaps = function(root)
    {
        if(!root || typeof(root.querySelectorAll)!="function" ||
           typeof(document)==="undefined") return 0;
        var keycaps=root.querySelectorAll(".keylabels[id]");
        var added=0;
        for(var i=0;i<keycaps.length;i++)
        {
            var labels=keycaps[i];
            var legends=A2JP_KEYCAP_LEGENDS[labels.id];
            if(!legends || labels.querySelector(".a2jp-kana-label")) continue;
            for(var j=0;j<3;j++)
            {
                if(legends[j]===null) continue;
                var outer=document.createElement("div");
                outer.className="keylabel keylabel"+(9+j)+
                    " textsize"+(labels.id==="26FC" ? "5" : "6")+
                    " a2jp-kana-label";
                outer.style.color="#ffffff";
                outer.style.width="36px";
                outer.style.height="36px";
                var text=document.createElement("div");
                text.style.width="36px";
                text.style.maxWidth="36px";
                text.style.height="36px";
                text.textContent=legends[j];
                outer.appendChild(text);
                labels.appendChild(outer);
                added++;
            }
        }
        return added;
    };

    this.setSystemModel = function(code)
    {
        this.keycapModel=code==="A2JP" ? "A2JP" : "A2P";
        if(typeof(document)!="undefined")
        {
            var root=document.getElementById("glyphScroller");
            if(root && root.classList)
                root.classList.toggle("a2jp-keyboard",this.keycapModel==="A2JP");
        }
        return this.keycapModel;
    };
    // basic keystroke event handler without hardwired buttons
    // hardwiring should be done by letting hardware class override this method

    this.init = function(arg)
    {
        if(this.keypress_handler==null)
            this.keypress_handler = this.keystroke.bind(this);

        keycap_over  = this.events({"srcElement":{"id":"keycap"},"type":"over"});    // function overload
        keycap_out   = this.events({"srcElement":{"id":"keycap"},"type":"out"});     // function overload
        keycap_click = this.events({"srcElement":{"id":"keycap"},"type":"click"});   // function overload
    }

    this.isActive = function(bool)
    {
        if(bool!==undefined) this.active = !!bool;
        return this.active;
    }

    /*
     * Apple2IO supplies the live router after attachment. Physical keyboard
     * events occur asynchronously, outside a normal pipe receive context, so
     * this explicit binding lets the host adapter originate semantic text
     * without depending on global router state.
     */
    this.bindIO = function(io)
    {
        pipeIO = io || null;
        return !!pipeIO;
    };

    /*
     * KeyboardEvent.key is already the semantic character produced by the
     * user's active host layout. When VideoTerm owns text input, send that
     * character through the same VIDEXTXT:text mapper used by pasteboard.
     *
     * Pure Control combinations stay on the Apple-II keyboard path. Alt and
     * AltGr are intentionally allowed: many host layouts require them to
     * produce ordinary printable characters.
     */
    this.routeHostText = function(arg)
    {
        if(!pipeIO ||
           typeof(pipeIO.getTextInputTargetAddress)!="function" ||
           typeof(pipeIO.pipeSend)!="function" ||
           !arg ||
           typeof(arg.key)!="string")
            return false;

        if(Array.from(arg.key).length!=1)
            return false;

        if(arg.metaKey===true)
            return false;

        var altGraph =
            typeof(arg.getModifierState)=="function" &&
            arg.getModifierState("AltGraph")===true;

        if(arg.ctrlKey===true &&
           arg.altKey!==true &&
           !altGraph)
            return false;

        var target = pipeIO.getTextInputTargetAddress();

        /*
         * If motherboard A2KBD is the active destination, keep using the real
         * Apple keyboard encoder below. The semantic detour exists only when
         * another text device such as VIDEXTXT owns input.
         */
        if(!target || target=="0:A2KBD:text")
            return false;

        return pipeIO.pipeSend(
            "0:A2KBD:hosttext",
            target,
            {
                 "mime":"text/plain"
                ,"data":arg.key
                ,"meta":{
                     "source":"host-keyboard"
                    ,"code":arg.code || ""
                    ,"altGraph":altGraph
                }
            }
        )===true;
    };

    // Attached-device cycle hook. Keyboard capture is refreshed once per processing cycle.
    this.cycle = function()
    {
        if(typeof(window)=="undefined") return;
        var handler = this.isActive() ? this.keypress_handler : null;
        if(window.onkeypress !== handler) window.onkeypress = handler;
    }

    this.reset = function()
    {
        this._guestPollCount = 0;
        this._guestStrobeCount = 0;
        this._guestLastPollMs = 0;
        this.lastkey = 0x00;
        this._pipeQueue.length = 0;
        this._pipePos = 0;
        this._pipeShift = false;
        this._latchedShift = false;
        this.events_data.metabits = [0,0];  // trigger init of keyboard modifier states (capslock, shift, control...)

        //window.keycap_over  = oEMU.component.Keyboard.events({"srcElement":{"id":"keycap"},"type":"over"});    // function overload
        //window.keycap_out   = oEMU.component.Keyboard.events({"srcElement":{"id":"keycap"},"type":"out"});     // function overload
        //window.keycap_click = oEMU.component.Keyboard.events({"srcElement":{"id":"keycap"},"type":"click"});   // function overload
    }

    this.keystroke = function(data)
    {
        // Host keyboard input is translated by events() on keydown.  A later
        // browser keypress must not overwrite that Apple II-specific result.
        // Pasteboard injection uses a synthetic object with keyCode and no
        // DOM event type, so that path remains available.
        if(data && data.type=="keypress") return;
        if(data && typeof(data.keyCode)=="number")
            this.lastkey = data.keyCode | 0x80;
    }

    this.receiveText = function(message)
    {
        var text =
            message && message.data!==undefined
                ? String(message.data)
                : "";

        // Keep the pipe payload as Unicode up to the destination.  A2KBD owns
        // the Apple II+ keyboard mapping: normalize host line endings, turn
        // lowercase ASCII into the uppercase keys available on the Apple II+
        // keyboard, and reject characters that have no 7-bit keyboard code.
        text = text.replace(/\r\n/g,"\n").replace(/\r/g,"\n");

        if(this._pipePos >= this._pipeQueue.length)
        {
            this._pipeQueue.length = 0;
            this._pipePos = 0;
        }

        var skipped = 0;

        // Only semantic text destined for the J-Plus keyboard is translated.
        // Leave ASCII-only transfers (including explicit controls) untouched.
        var model = typeof(EMU_system_get)==="function" ? EMU_system_get() : this.keycapModel;
        if(model==="A2JP")
        {
            var map = A2JP_kanaInputMap(this.events_data.HTMLmap_A2_US);
            // Normalize only Japanese text: ASCII and unrelated Unicode keep
            // their existing semantics. Spacing voice marks need special
            // treatment because NFKC would introduce a leading space.
            var normalized = text.replace(/[\u3001\u3002\u300C\u300D\u3099-\u30FF\uFF61-\uFF9F]/g,
                function(c)
                {
                    if(c==="\u309B") return "\u3099";
                    if(c==="\u309C") return "\u309A";
                    return c.normalize("NFKC").normalize("NFD");
                });
            var chars = Array.from(normalized);
            if(chars.some(function(c){return !!map[c];}))
            {
                var batch = {initial:null};
                var queue = this._pipeQueue;
                chars.forEach(function(c)
                {
                    var kana = map[c];
                    if(kana)
                    {
                        queue.push({keyCode:kana.keyCode,shift:kana.shift,kanaMode:"kana",batch:batch});
                        return;
                    }
                    var code = c.codePointAt(0);
                    if(code===0x0A)
                    {
                        // Restore the original mode before submitting a line:
                        // the program may change the output mask on RETURN.
                        queue.push({kanaMode:"restore",batch:batch});
                        code=0x0D;
                    }
                    if(code>=0x61 && code<=0x7A) code-=0x20;
                    if(code<=0x7F)
                        queue.push({keyCode:code,kanaMode:code>0x20 && code<0x7F ? "roman" : null,batch:batch});
                    else skipped++;
                });
                queue.push({kanaMode:"restore",batch:batch});
                if(skipped && typeof(console)!=="undefined" && console.warn)
                    console.warn("A2KBD:text skipped "+skipped+" unsupported Unicode character(s)");
                return true;
            }
        }

        for(var i=0;i<text.length;i++)
        {
            var code = text.codePointAt(i);
            if(code>0xFFFF) i++;

            if(code==0x0A) code = 0x0D;               // LF -> RETURN
            if(code>=0x61 && code<=0x7A) code -= 0x20; // a-z -> A-Z

            if(code>=0x00 && code<=0x7F)
                this._pipeQueue.push(code);
            else
                skipped++;
        }

        if(skipped && typeof(console)!="undefined" && console.warn)
            console.warn(
                "A2KBD:text skipped " + skipped +
                " unsupported Unicode character" + (skipped==1 ? "" : "s")
            );

        return true;
    }

    this.receiveKeyEvents = function(message)
    {
        var data = message && message.data!==undefined
            ? message.data
            : [];

        var events = Array.isArray(data) ? data : [data];

        if(this._pipePos >= this._pipeQueue.length)
        {
            this._pipeQueue.length = 0;
            this._pipePos = 0;
        }

        var accepted = 0;

        for(var i=0;i<events.length;i++)
        {
            var event = events[i];
            var code =
                typeof(event)=="number"
                    ? Number(event)
                    : Number(event && event.keyCode);

            if(!Number.isInteger(code) || code<0x00 || code>0x7F)
                continue;

            this._pipeQueue.push({
                 "keyCode":code
                ,"shift":!!(event && typeof(event)=="object" && event.shift===true)
            });
            accepted++;
        }

        return accepted==events.length;
    };

    /*
     * The one-wire Shift-key modification is read by A2GAM at $C063.
     * A translated key keeps its synthetic Shift state asserted for exactly
     * as long as that key remains in the Apple II keyboard latch.
     */
    this.isPipeShiftPressed = function()
    {
        return this._pipeShift===true;
    };

    /*
     * Shift-wire state that belongs to the character currently held in the
     * Apple II keyboard latch.  This is deliberately separate from the live
     * browser/virtual modifier UI state: on non-US host layouts the browser
     * Shift key required to produce a character is not necessarily the Shift
     * state of the equivalent Apple II key.
     */
    this.isLatchedShiftPressed = function() { return this._latchedShift===true; };
    this.hasLatchedKey = function() { return (this.lastkey & 0x80)!==0; };

    // Used by pasteboard automation to distinguish "accepted by port" from
    // "consumed by the emulated program". A queue can accept text during boot
    // even when the guest has not started polling $C000 yet.
    this.getInputState = function()
    {
        return {
             "active":this.isActive()
            ,"pollCount":this._guestPollCount
            ,"strobeCount":this._guestStrobeCount
            ,"lastPollMs":this._guestLastPollMs
            ,"queued":Math.max(0,this._pipeQueue.length-this._pipePos)
            ,"latched":this.hasLatchedKey()
        };
    };

    this.read = function(rel_addr,ctx)
    {
        return ctx && ctx.bRO===true
            ? this.lastkey
            : this.polling(this.lastkey,ctx);
    }

    // CTRL-T is a guest monitor output operation, not a keyboard soft switch.
    // Read the live output mask, but identify the physical J-Plus monitor
    // independently of the CPU mapping: ProDOS frequently overlays it with
    // language-card RAM. The CTRL-T acknowledgement checks actual guest output.
    function kanaState(ctx)
    {
        var hw=ctx && ctx.hw, vid=ctx && ctx.vid;
        if(!hw || typeof(hw.safe_read)!=="function")
            return {error:"hardware memory read unavailable"};
        if(!vid || typeof(vid.getCharRomKey)!=="function" ||
           typeof(vid.setAnnunciator2)!=="function" || !vid.state)
            return {error:"video character-bank interface unavailable"};

        var font=vid.getCharRomKey();
        var mask=hw.safe_read(0x32);
        var cout=hw.safe_read(0x36) | (hw.safe_read(0x37)<<8);
        if(typeof(hw.safe_read_motherboard_rom)!=="function")
            return {error:"physical motherboard ROM inspection unavailable",font:font,mask:mask,cout:cout,an2:vid.state.annunciator2};
        var addresses=[0xFBB3,0xFBB4,0xFBB7,0xFBB8,0xFBB9,0xFBBA];
        var signature=addresses.map(function(a){return hw.safe_read_motherboard_rom(a);});
        var result={
             mode:mask===0xFF ? "roman" : mask===0x3F ? "kana" : null
            ,mask:mask
            ,font:font
            ,cout:cout
            ,signature:signature
            ,an2:vid.state.annunciator2
        };
        if(font!=="A2_JP") result.error="wrong character ROM (expected A2_JP)";
        else if(signature.join(",")!=="201,148,165,50,73,192")
            result.error="physical J-Plus monitor ROM signature mismatch";
        // Only sample the mapped signature for diagnostics, never as a gate.
        // No bank switching or forced monitor mapping is needed.
        if(result.error)
            result.mappedSignature=addresses.map(function(a){return hw.safe_read(a);});
        return result;
    }

    function kanaWarning(reason,state)
    {
        function hex(n,width)
        {
            return Number.isInteger(n) ? "$"+n.toString(16).toUpperCase().padStart(width,"0") : "?";
        }
        if(typeof(console)!=="undefined" && console.warn)
            console.warn("A2KBD:text J-Plus paste stopped: "+reason+
                " [font="+(state.font || "?")+
                ", INVFLG="+hex(state.mask,2)+
                ", COUT="+hex(state.cout,4)+
                ", AN2="+(state.an2===undefined ? "?" : Number(state.an2))+
                ", motherboard ROM="+(state.signature || []).map(function(n){return hex(n,2);}).join(" ")+
                (state.mappedSignature ? ", mapped ROM/RAM="+state.mappedSignature.map(function(n){return hex(n,2);}).join(" ") : "")+"]");
    }

    this.polling = function(key,ctx)
    {
        // Polling is called by a real, side-effecting $C000 CPU read.
        this._guestPollCount++;
        this._guestLastPollMs = Date.now();
        // A physical/host keystroke already in the latch always wins.
        if(key & 0x80) return key;

        while(this._pipePos < this._pipeQueue.length)
        {
            var entry = this._pipeQueue[this._pipePos];
            if(entry && entry.batch && entry.kanaMode)
            {
                var batch=entry.batch;
                var state=kanaState(ctx), mode=state.mode;
                if(batch.initial===null && mode) batch.initial=mode;
                var target=entry.kanaMode==="restore" ? batch.initial : entry.kanaMode;
                var reason=state.error;

                // $C010 means the keyboard latch was cleared, not that the
                // guest has completed its COUT/CTRL-T processing. An unrelated
                // $C000 read may occur before the monitor stores the new mask.
                // Return an empty latch while waiting, without duplicating
                // CTRL-T or consuming the next character.
                if(!reason && entry.toggleSent && mode!==target)
                {
                    var tick=ctx && ctx.cpuTick;
                    // Start the timeout on the first poll after the latch
                    // was cleared, not while the CTRL-T key is still pending.
                    if(!entry.togglePolls) entry.toggleTick=tick;
                    var elapsed=Number.isFinite(tick) && Number.isFinite(entry.toggleTick)
                        ? tick-entry.toggleTick : null;
                    entry.togglePolls=(entry.togglePolls || 0)+1;
                    if(elapsed!==null && elapsed>=0 ? elapsed<250000 : entry.togglePolls<4096)
                        return key;
                    reason="CTRL-T was consumed but "+target+" output mask was not acknowledged";
                }
                if(!reason && !mode) reason="unsupported monitor output mask";
                if(reason)
                {
                    kanaWarning(reason,state);
                    while(this._pipePos<this._pipeQueue.length &&
                          this._pipeQueue[this._pipePos].batch===batch) this._pipePos++;
                    continue;
                }

                // Select the Kana bank only when required. This is equivalent
                // to AN2 OFF ($C05C); keep it selected so existing Kana remains
                // readable even after restoring the Roman output mask.
                if(target==="kana" && ctx.vid.state.annunciator2!==false)
                    ctx.vid.setAnnunciator2(false);

                if(mode!==target)
                {
                    entry.toggleSent=true;
                    entry.togglePolls=0;
                    // Do not dequeue the character yet. The guest consumes
                    // this synthetic CTRL-T normally via $C000/$C010.
                    entry={keyCode:0x14,shift:false};
                }
                else
                {
                    this._pipePos++;
                    if(entry.kanaMode==="restore") continue;
                }
            }
            else this._pipePos++;
            var k =
                typeof(entry)=="number"
                    ? entry
                    : Number(entry.keyCode);

            this._pipeShift =
                !!(entry && typeof(entry)=="object" && entry.shift===true);
            this._latchedShift = this._pipeShift;
            this.keystroke(
                {"charCode":false,"metaKey":false,"altKey":false,"keyCode":k}
            );

            if(this._pipePos >= this._pipeQueue.length)
            {
                this._pipeQueue.length = 0;
                this._pipePos = 0;
            }

            // Preserve the former pasteboard polling timing: keystroke() has
            // armed lastkey with bit 7, while this read returns the raw code.
            return k;
        }

        // A trailing restore marker or an aborted batch may consume the last
        // queue entry without producing a keyboard byte.
        this._pipeQueue.length=0;
        this._pipePos=0;
        return key;
    }

    this.stop_polling = function()
    {
        this._pipeQueue.length = 0;
        this._pipePos = 0;
        this._pipeShift = false;
        return this.lastkey;
    }
    this.strobe = function()
    {
        this._guestStrobeCount++;
        this.lastkey &= 0x7f;
        this._pipeShift = false;
        return 0x00;
    }

    this.KeyCodeHandler = function(arg,to)
    {
        var from = arg.type;
        var val  = arg.key;  if(val===undefined) return null;
        var meta = this.events_data.metabits[0] || 0;
        var control = arg.ctrlKey===true || (meta & this.events_data.metabitsEn["Control"])>0;
        var shift   = arg.shiftKey===true || (meta & this.events_data.metabitsEn["Shift"])>0; 

        if(from=="keydown" && to=="A2_US"  // event -- _CFG_SYSCODE ==> keyfont
           || from=="click" && to=="A2_US")  // event -- _CFG_SYSCODE ==> keyfont
           {
            if(typeof(val)=="number") return val | 0x80;   // control characters are not translated

            if(arg.repeat==true) this.events_data.metabits[0] |= 0b100

            if(val.length==1 && control)
            {
                /*
                 * Host keyboard control combinations are character-oriented,
                 * not physical-key-position-oriented.
                 *
                 * KeyboardEvent.code is tied to the US physical key position;
                 * on AZERTY/QWERTZ layouts a host CTRL-Z can therefore report
                 * code="KeyW"/"KeyY" even though event.key is "z".  Using code
                 * here made CTRL-Z become CTRL-W/CTRL-Y.
                 *
                 * The virtual Apple II keyboard still uses HTMLmap_A2_US and
                 * therefore retains authentic Shift-Control key combinations.
                 * For the host keyboard, ASCII control-character semantics are
                 * both layout-independent and intuitive:
                 *
                 *   CTRL-A .. CTRL-Z -> $01 .. $1A
                 *   CTRL-@           -> $00
                 *   CTRL-[ .. CTRL-_ -> $1B .. $1F
                 */
                return (val.toUpperCase().codePointAt(0) & 0x1F) | 0x80;
            }
            else if(val.length==1 && val.match(/[a-z]/))
                return (val.codePointAt(0)-0x20) | 0x80;
            // Apple II printable ASCII: space through underscore (lowercase handled above).
            else if(val.length==1 && val.codePointAt(0)>=0x20 && val.codePointAt(0)<=0x5F)
                return val.codePointAt(0) | 0x80;
            else
            {
                switch(val)
                {
                    case "Enter":           return 0x0D | 0x80;
                    case "ArrowLeft":       return 0x08 | 0x80;
                    case "ArrowRight":      return 0x15 | 0x80;
                    case "Backspace":       return 0x08 | 0x80;
                    case "Dead":            return 0x5E | 0x80;
                    case "Escape":          return 0x1B | 0x80;
                    case "Reset":           apple2plus.reset(); return null;
                    case "POWER":           EMU_audio_event_unlock();apple2plus.restart(); return null;
                    default: return null;     
                }
            }
        }
    }

    this.KbdCodeHandler = function(data)
    {
        console.warn("KbdCodeHandler() w/o implementation");
    }

    // overridable
    this.onHover_in = function(event) { }
    this.onHover_out = function(event){ }

    this.KbdHover = function(event)
    {
        //var loc = this.KbdButtonLocator(event);
        //document.getElementById(this.o.EMU_key_id).style.width = loc.w+"px";
        this.o.EMU_keyb_el = event.currentTarget;

        switch(event.type)
        {
            case "mousemove":
                this.o.EMU_keyb_el.style.opacity=1;
                this.o.EMU_keyb_active = true;
                this.o.EMU_keyb_timer  = true;
            break;        
            case "mouseout":
                this.o.EMU_keyb_timer = false;
                setTimeout( this.KbdHover_out , 2000, this);
            break;
            //case "touchstart":
            default:
                console.log("uncaptured event",event);
        }
        this.onHover_in(event);
    }

    this.KbdHover_out = function(t)
    {
        if(t.o.EMU_keyb_timer == true) return;
        t.o.EMU_keyb_el.style.opacity=0;
        t.o.EMU_keyb_active = false;
        t.o.EMU_keyb_timer  = false;
        t.onHover_out();
    }

    this.KbdHTML = function(args)
    {
        //this.defaults(args,["kbd_events","key_events","EMU_key_id","KBD_Yoff"]);

        var code = "";
        code += "<style>"
        code += "@import url(https://fonts.googleapis.com/css?family=Fragment+Mono);"
        code += "#glyphScroller { opacity:1 }"
        code += "#glyphScroller .a2jp-kana-label { display:none; font-family:Arial,sans-serif; }"
        code += "#glyphScroller.a2jp-keyboard .a2jp-kana-label { display:block; }"
        code += "#keyboard .keycap .keylabel, #glyphScroller .keylabel { font-family: 'Fragment Mono'; font-weight: 400;}"
        code += "#keyboard .keycap .slightup, #glyphScroller .slightup { font-weight: 600; position: relative; top: -5px;}"
        code += "#keyboard .keycap .altfont,  #glyphScroller .altfont { font-family: 'Arial'; position: relative; top: -3px;}"
        code += this.KbdCSS()
        code += "</style>"
        code += "<div id=\"glyphScroller\" style=\"margin-left:88px;float:left;border:0px solid\" "
        +args.kbd_events+">"
        code +="<div id=\"keyboard\" tabindex=\"0\" ui-keydown=\"{ left:'moveKeys(-moveStep,0,$event)',\n";
        code += "\t right:'moveKeys(moveStep,0,$event)',\n";
        code += "\t up:'moveKeys(0,-moveStep,$event)',\n";
        code += "\t down:'moveKeys(0,moveStep,$event)',\n";
        code += "\t 'shift-left':'sizeKeys(-sizeStep,0,$event)',\n";
        code += "\t 'shift-right':'sizeKeys(sizeStep,0,$event)',\n";
        code += "\t 'shift-up':'sizeKeys(0,-sizeStep,$event)',\n";
        code += "\t 'shift-down':'sizeKeys(0,sizeStep,$event)',\n";
        code += "\t 'pageup':'rotateKeys(-rotateStep,$event)',\n";
        code += "\t 'pagedown':'rotateKeys(rotateStep,$event)',\n";
        code += "\t 'ctrl-left':'moveCenterKeys(-moveStep,0,$event)',\n";
        code += "\t 'ctrl-right':'moveCenterKeys(moveStep,0,$event)',\n";
        code += "\t 'ctrl-up':'moveCenterKeys(0,-moveStep,$event)',\n";
        code += "\t 'ctrl-down':'moveCenterKeys(0,moveStep,$event)',\n";
        code += "\t delete:'deleteKeys()',\n";
        code += "\t insert:'addKey()',\n";
        code += "\t 74: 'prevKey($event)',\n";
        code += "\t 75: 'nextKey($event)',\n";
        code += "\t 'shift-74': 'prevKey($event)',\n";
        code += "\t 'shift-75': 'nextKey($event)',\n";
        code += "\t 113: 'focusEditor()',\n";
        code += "\t esc: 'unselectAll()',\n";
        code += "\t 'ctrl-65': 'selectAll($event)',\n";
        code += "\t 'ctrl-67 ctrl-45': 'copy($event)',\n";
        code += "\t 'ctrl-88 shift-46': 'cut($event)',\n";
        code += "\t 'ctrl-86 shift-45': 'paste($event)',\n";
        code += "\t 'ctrl-90' : 'undo()',\n";
        code += "\t 'ctrl-shift-90' : 'redo()',\n";
        code += "\t 'ctrl-89' : 'redo()' }\"  class=\"ng-binding\">\n";
        code += "\n";
        code += " <div id=\"keyboard-bg\" style=\"height:270px; width:729px; background-color:#F7EBD1; border-radius:6px 6px 12px 12px / 18px 18px 12px 12px; \">\n";
        code += "  \n";
        code +="<!-- ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:27px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:33px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:33px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"34D8\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">!</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">1</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:81px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:87px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:87px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"C598\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">\"</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">2</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:135px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:141px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:141px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"9558\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">#</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">3</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:189px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:195px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:195px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"671B\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">$</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">4</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:243px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:249px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:249px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"37DB\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">%</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">5</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:297px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:303px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:303px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"8434\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">&</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">6</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:351px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:357px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:357px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"965B\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">'</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">7</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:405px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:411px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:411px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"621E\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">(</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">8</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:459px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:465px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:465px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"32DE\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">)</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">9</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:513px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:519px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:519px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"54BF\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">0</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:567px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:573px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:573px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"C39E\">   <div class=\"keylabel keylabel1 textsize7\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">*</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">:</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:621px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:627px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:627px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"3DD1\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">=</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">-</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R1\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:675px;top:0px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:681px;top:4px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:681px;top:4px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"BE4B\">    <div class=\"keylabel keylabel4 textsize2\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">RESET</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:0px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:6px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:6px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"141D\">    <div class=\"keylabel keylabel4 textsize2\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">ESC</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:54px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:60px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:60px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"BC7E\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">Q</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:108px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:114px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:114px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"BEFE\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">W</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:162px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:168px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:168px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"B37E\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">E</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:216px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:222px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:222px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"BD3E\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">R</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:270px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:276px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:276px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"BFBE\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">T</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:324px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:330px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:330px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"7A7F\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">Y</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:378px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:384px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:384px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"7F7F\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">U</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:432px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:438px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:438px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"B67E\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">I</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:486px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:492px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:492px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"B4FE\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">O</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:540px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:546px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:546px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"4C30\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">@</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">P</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:594px;top:54px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:600px;top:58px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:600px;top:58px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"B63C\">    <div class=\"keylabel keylabel4 textsize2\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">REPT</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R2\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:648px;top:54px;width:81px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:654px;top:58px;width:69px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:654px;top:58px;width:69px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"127D\">    <div class=\"keylabel keylabel4 textsize2\" style=\"color:#fffffe; width:63px; height:36px;\"> <div style=\"width:63px; max-width:63px; height:36px;\">RETURN</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:13.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:19.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:19.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"E568\">    <div class=\"keylabel keylabel4 textsize2\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">CTRL</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:67.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:73.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:73.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"707F\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">A</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:121.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:127.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:127.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"7DFF\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">S</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:175.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:181.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:181.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"73BF\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">D</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:229.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:235.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:235.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"B23E\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">F</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:283.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:289.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:289.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"26FC\">    <div class=\"keylabel keylabel4 textsize2\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\"><div class=\"slightup\">BELL</div></div> </div>    <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">G</div> </div>   </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:337.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:343.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:343.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"76BF\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">H</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:391.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:397.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:397.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"B73E\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">J</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:445.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:451.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:451.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"77FF\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">K</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:499.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:505.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:505.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"B5BE\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">L</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:553.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:559.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:559.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"935E\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">+</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">;</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:607.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:613.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:613.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"2C9E\">    <div class=\"keylabel keylabel4 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\"><div class=\"altfont\">←</div></div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R3\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:661.5px;top:108px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:667.5px;top:112px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:667.5px;top:112px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"ED1F\">    <div class=\"keylabel keylabel4 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\"><div class=\"altfont\">→</div></div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:13.5px;top:162px;width:81px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:19.5px;top:166px;width:69px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:19.5px;top:166px;width:69px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"E555\">    <div class=\"keylabel keylabel4 textsize2\" style=\"color:#fffffe; width:63px; height:36px;\"> <div style=\"width:63px; max-width:63px; height:36px;\">SHIFT</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:94.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:100.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:100.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"7B3F\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">Z</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:148.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:154.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:154.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"BABE\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">X</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:202.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:208.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:208.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"B1FE\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">C</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:256.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:262.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:262.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"7E3F\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">V</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:310.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:316.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:316.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"713F\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">B</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:364.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:370.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:370.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"E4B9\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">^</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">N</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:418.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:424.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:424.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"757F\">      <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">M</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:472.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:478.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:478.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"6062\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\"><</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">,</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:526.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:532.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:532.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"85E1\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">></div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">.</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:580.5px;top:162px;width:54px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:586.5px;top:166px;width:42px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:586.5px;top:166px;width:42px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"9C51\">   <div class=\"keylabel keylabel1 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">?</div> </div>     <div class=\"keylabel keylabel7 textsize6\" style=\"color:#fffffe; width:36px; height:36px;\"> <div style=\"width:36px; max-width:36px; height:36px;\">/</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA R4\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:634.5px;top:162px;width:81px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:640.5px;top:166px;width:69px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:640.5px;top:166px;width:69px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"E555\">    <div class=\"keylabel keylabel4 textsize2\" style=\"color:#fffffe; width:63px; height:36px;\"> <div style=\"width:63px; max-width:63px; height:36px;\">SHIFT</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key CHICKLET\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:16.5px;top:219px;width:48px;height:48px;border-width:1px;border-radius:4px;background-color:#ffffff;\" class=\"keyborder\"></div> <div style=\"left:17.5px;top:220px;width:46px;height:44px;border:solid 1px rgba(0,0,0,0.1);background-color:#fffffe;border-radius:4px;\" class=\"keytop\"></div> <div style=\"left:17.5px;top:220px;width:46px;height:44px; padding: 4px;\" class=\"keylabels\" id=\"65F0\">    <div class=\"keylabel keylabel4 textsize2\" style=\"color:#080808; width:38px; height:36px;\"> <div style=\"width:38px; max-width:38px; height:36px;\">POWER</div> </div> </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() --><div class=\"key SA SPACE\"> <div class=\"keycap\" onmouseover=\"keycap_over(this)\" onmouseout=\"keycap_out(this)\" onclick=\"keycap_click(this)\"> <div style=\"left:148.5px;top:216px;width:432px;height:54px;border-width:1px;border-radius:5px;background-color:#8B7B65;\" class=\"keyborder\"></div> <div style=\"left:154.5px;top:220px;width:420px;height:42px;border:solid 1px rgba(0,0,0,0.1);background-color:#a89780;border-radius:5px;\" class=\"keytop\"></div> <div style=\"left:154.5px;top:220px;width:420px;height:42px; padding: 3px;\" class=\"keylabels\" id=\"FFFF\">   </div> </div></div>"
        code +="<!-- end ngRepeat: key in keys() -->"
        code += " </div>\n";
        code += " </div>\n";
        code += "</div>\n";

        if(args.id && document.getElementById(args.id))
            document.getElementById(args.id).innerHTML = code;
        else
            document.write(code);

        this.installKatakanaKeycaps(document.getElementById("glyphScroller"));
        this.setSystemModel(this.keycapModel ||
            (typeof(EMU_system_get)==="function" ? EMU_system_get() : "A2P"));
    }

    this.KbdCSS = function()
    { 
        return `
.cd {
    display: inline-block;
    font: normal normal normal 14px/1 combining-diacritical;
    font-size: inherit;
    text-rendering: auto;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    transform: translate(0, 0);
}
html,
body {
    height: 100%;
    font-family: "Segoe UI", "Arial", "Helvetica", sans-serif;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    -moz-user-select: none;
    -ms-user-select: none;
    user-select: none;
    cursor: default;
}
.body {
    margin: 10px;
}
.nav,
.pagination,
.carousel,
.panel-title a {
cursor: pointer;
}
#wrap {
    min-height: 100%;
    height: auto !important;
    height: 100%;
    margin: 0 auto -70px;
    padding: 0 0 60px;
}
#footer {
    height: 70px;
    background-color: #f5f5f5;
}
#keyboard {
    padding: 4px;
    border-radius: 3px;
    margin-top: 10px;
    margin-bottom: 10px;
    border: dashed 1px rgba(255,255,255,0);
}
#keyboard #keyboard-bg {
    position: inherit;
    border: solid 1px #ddd;
    padding: 9px;
    box-sizing: content-box;
    border-radius: 6px;
    min-width: 56px;
    min-height: 56px;
}
#keyboard-bg div {
    position: absolute;
    border-color: #000;
    box-sizing: border-box;
    background-clip: padding-box;
}
#keyboard .keyborder {
    border-color: #000;
    border-style: solid;
}
#keyboard .hover .keyborder,
#keyboard .hover .decal .keyborder {
    border-color: #008000 !important;
    border-style: solid;
}
#keyboard .selected .keyborder,
#keyboard .selected .decal .keyborder {
    border-color: #f00 !important;
    border-style: solid;
}
#keyboard .ghosted {
    opacity: 0.5;
}
#keyboard .decal .keyborder {
    border-style: none !important;
    background: transparent !important;
}
#keyboard .hover .decal .keyborder,
#keyboard .selected .decal .keyborder {
border-style: dashed !important;
border-width: 1px;
}
    .keylabel > div {
    display: table-cell;
    position: static !important;
}
.keylabel0 > div,
.keylabel1 > div,
.keylabel2 > div {
    vertical-align: top;
}
.keylabel3 > div,
.keylabel4 > div,
.keylabel5 > div {
    vertical-align: middle;
}
.keylabel6 > div,
.keylabel7 > div,
.keylabel8 > div {
    vertical-align: bottom;
}
.keylabel9,
.keylabel10,
.keylabel11 {
    top: 100%;
    margin-top: -1px;
    font-size: 10px !important;
    max-height: 1em !important;
    white-space: nowrap;
    overflow: hidden;
}
.keylabel0 > div,
.keylabel3 > div,
.keylabel6 > div,
.keylabel9 > div {
    text-align: left;
}
.keylabel1 > div,
.keylabel4 > div,
.keylabel7 > div,
.keylabel10 > div {
    text-align: center;
}
.keylabel2 > div,
.keylabel5 > div,
.keylabel8 > div,
.keylabel11 > div {
    text-align: right;
}
.keylabel.textsize1 {
    font-size: 8px;
    line-height: 1em;
}
.keylabel.textsize2 {
    font-size: 10px;
    line-height: 1em;
}
.keylabel.textsize3 {
    font-size: 12px;
    line-height: 1em;
}
.keylabel.textsize4 {
    font-size: 14px;
    line-height: 1em;
}
.keylabel.textsize5 {
    font-size: 16px;
    line-height: 1em;
}
.keylabel.textsize6 {
    font-size: 18px;
    line-height: 1em;
}
.keylabel.textsize7 {
    font-size: 20px;
    line-height: 1em;
}
.keylabel.textsize8 {
    font-size: 22px;
    line-height: 1em;
}
.keylabel.textsize9 {
    font-size: 24px;
    line-height: 1em;
}
.keylabels {
    font-family: "Helvetica", "Arial", sans-serif;
}
.keylabel hr {
    display: inline;
}
.keylabel hr:before {
    position: relative;
    display: block;
    overflow: hidden;
    white-space: nowrap;
    content: "\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500\\2500";
}
.SA .keylabels,
.DSA .keylabels {
    font-family: "engravers_gothic_fsregular";
}
.DSA .keylabel9,
.DSA .keylabel10,
.DSA .keylabel11,
.SA .keylabel9,
.SA .keylabel10,
.SA .keylabel11 {
margin-top: -2px;
font-size: 9px !important;
}
.DCS .keytop,
.OEM .keytop {
    background: linear-gradient(
        to right,
        rgba(0, 0, 0, 0) 0%,
        rgba(0, 0, 0, 0.102) 40%,
        rgba(0, 0, 0, 0.102) 60%,
        rgba(0, 0, 0, 0) 100%
);
background-repeat: no-repeat;
}
.DSA .keytop,
.SA .keytop {
    background: radial-gradient(
        ellipse at center,
        rgba(0, 0, 0, 0.102) 0%,
        rgba(0, 0, 0, 0.102) 10%,
        rgba(0, 0, 0, 0) 100%
);
background-repeat: no-repeat;
}
.DCS.SPACE .keytop,
.OEM.SPACE .keytop,
.DSA.SPACE .keytop,
.SA.SPACE .keytop {
    background: linear-gradient(
        to bottom,
        rgba(0, 0, 0, 0.102) 0%,
        rgba(0, 0, 0, 0) 20%,
        rgba(0, 0, 0, 0) 40%,
        rgba(0, 0, 0, 0.102) 100%
);
background-repeat: no-repeat;
}
.DSA.DISH .keytop,
.DSA.HOMING .keytop,
.SA.HOMING .keytop {
    background: radial-gradient(
        circle,
        rgba(0, 0, 0, 0.11) 50%,
        rgba(0, 0, 0, 0.039) 60%
);
background-repeat: no-repeat;
}
.HOMING .keylabels {
background-image: url("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAACCAYAAABhYU3QAAAAGElEQVQI12P4//+/ODGYAUwwMAThwyA1ACUKJ4H2Fi17AAAAAElFTkSuQmCC");
background-repeat: no-repeat;
background-position: center 90%;
}
.DSA.HOMING .keylabels,
.SA.HOMING .keylabels {
    background-image: none;
}
.FLAT .keytop {
    display: none;
}
.CHICKLET .keylabel9,
.CHICKLET .keylabel10,
.CHICKLET .keylabel11,
.FLAT .keylabel9,
.FLAT .keylabel10,
.FLAT .keylabel11 {
display: none;
}
#swatches,
#glyphs {
list-style-type: none;
margin: 0;
padding: 0;
}
.swatch,
.glyph {
    display: inline-block;
    position: relative;
    width: 16px;
    height: 32px;
    border: solid 1px #888;
    margin-right: -1px;
    margin-bottom: -6px;
    padding: 0;
}
.glyph {
    font-family: "combining-diacritical";
    width: 1.7em;
    text-align: center;
    padding-top: 0;
    font-size: 1.618em;
    border: solid 1px #eee;
    background-color: #fff;
}
.glyph:hover {
    background-color: #eee;
}
.glyph.selected {
    background-color: #eef !important;
}`
    }

    this.metaConvert = function(arg,idx)
    {
        var En = arg.repeat ? "Repeat" : arg.key, ed = this.events_data;
        if(this.events_data.metabitsEn[En]===undefined) return ed.metabits[idx]  // didn't hit a meta key
        if(arg.getModifierState===undefined) return ed.metabits[idx] ^ ed.metabitsEn[En];
        return arg.getModifierState(arg.key) ? ed.metabits[idx] | ed.metabitsEn[En] : ed.metabits[idx] & (~ed.metabitsEn[En]);
    }

    this.getKeyContent = function(el)
    {
        var s = new Array(); if(el === undefined) { console.warn("this.getKeyContent did not receive element") }
        for(const match of el.innerHTML.matchAll(/keylabel (keylabel[0-8])\b/gm))                      // loop through all 'keylabel' (class names) in HTML
            s.push( oCOM.stripHTML(el.getElementsByClassName(match[1])[0].firstElementChild.innerHTML) ); // add enclosed HTML tag content
        return s.join("")  
    }

    this.getKeyHash16 = function(str)
    {
        var crc16 = oCOM.crc16( oCOM.toASCIIarr(str) );  // digest array of ascii codes (numbers)    
        return oCOM.getHexWord(crc16);
    }

    /*
     * Translate the semantic host character back to the Shift state of the
     * equivalent Apple II key.  This keeps the one-wire Shift modification
     * independent of the physical host keyboard layout.
     *
     * Examples on a Belgian/AZERTY host:
     *   host Shift+"0 key" -> event.key == "0" -> Apple II Shift RELEASED
     *   host key producing "@" -> event.key == "@" -> Apple II Shift HELD
     */
    this.appleLogicalShift = function(arg)
    {
        var val = arg && arg.key;
        if(typeof(val)!="string" || val.length!=1)
            return !!(arg && arg.shiftKey===true);

        var c = val.codePointAt(0);

        if(c>=0x61 && c<=0x7A) return false; // a-z
        if(c>=0x41 && c<=0x5A) return true;  // A-Z

        // Unshifted keys on the Apple II keyboard.
        if("0123456789:;,-./ ".indexOf(val)>=0)
            return false;

        // Shifted Apple II key results used by the standard keyboard map.
        if("!\"#$%&'()*+<=>?@]^".indexOf(val)>=0)
            return true;

        return !!(arg && arg.shiftKey===true);
    };

    this.setKey = function(code,meta,idx,latchedShift)
    {
        this.events_data.metabits[idx] = (meta==null || meta===undefined)?0:meta;
        if(code!=null && code!==undefined)
        {
            this.lastkey = code;          // expose key code to emulator
            this._latchedShift =
                latchedShift===undefined
                    ? !!(this.events_data.metabits[idx] & this.events_data.metabitsEn["Shift"])
                    : !!latchedShift;
        }
        return {"code":code,"meta":meta}
    }

    this.events = function(arg)
    {
        var keyboard = this;
        if(this.events_data.metabits[0]==null && arg.getModifierState)     // init metabits (in case program starts while control is pressed or capslock active)
        {
            this.events_data.metabits[0] = 0;
            for(var en in this.events_data.metabitsEn) 
                if(arg.getModifierState(en)) this.events_data.metabits[0] |= this.events_data.metabitsEn[en];
        }
        var id_type = arg.srcElement.id+"_"+arg.type;
        switch(id_type)
        {
            case "applescreen_keydown":
                /*
                 * Printable text is character-oriented, not physical-key-
                 * position-oriented. Let the active semantic text endpoint
                 * decide whether the character exists in its current repertoire.
                 *
                 * For VideoTerm this means:
                 *
                 *   event.key Unicode
                 *      -> VIDEXTXT active-ROM reverse map
                 *      -> VideoTerm-reachable Apple key events
                 *      -> A2KBD latch
                 *
                 * Control/navigation keys fall through to the ordinary Apple
                 * keyboard encoder.
                 */
                var hostMeta = this.metaConvert(arg,0);

                if(this.routeHostText(arg))
                {
                    this.setKey(null,hostMeta,0);

                    if(this.bDebug)
                        console.log(
                            "event('"+id_type+"') semantic text -> active text input",
                            arg.key
                        );

                    arg.preventDefault();
                    break;
                }

                var d = {'key':arg.key,'meta':hostMeta,'code':this.KeyCodeHandler(arg,"A2_US")}

                var latchedShift = this.appleLogicalShift(arg);
                this.setKey(d.code,d.meta,0,latchedShift);
                if(this.bDebug) console.log((d.code!=null?"event":"METAevent")+"('"+id_type+"') = "+JSON.stringify({...d,'BINmeta':"0b"+oCOM.getBinMulti(d.meta,8),'HEXcode':"0x"+oCOM.getHexByte(d.code & (~0x80))}));
                arg.preventDefault();   // prevent browser side-effects while typing in window
                break;
            case "applescreen_keyup":
                var d = {'key':arg.key,'meta':this.metaConvert(arg,0),'code':this.KeyCodeHandler(arg,"A2_US")}
                this.setKey(null,d.meta,0);
                if(this.bDebug) console.log((d.code!=null?"event":"METAevent")+"('"+id_type+"') = "+JSON.stringify({...d,'BINmeta':"0b"+oCOM.getBinMulti(d.meta,8),'HEXcode':"0x"+oCOM.getHexByte(d.code & (~0x80))}));
                break;
            case "keycap_over":
                return function(t){ t.classList.replace("keycap","selected")  };
            case "keycap_out":
                return function(t){  t.classList.replace("selected","keycap") };   // deselect keycap
            case "keycap_click":
                return function(t)
                {
                    var _this  = keyboard;
                    var Hash16 = _this.getKeyHash16(_this.getKeyContent(t));
                    var lookup = _this.events_data.HTMLmap_A2_US[Hash16];
                    if(lookup===undefined) return console.warn("event "+id_type+" no mapping for "+_this.getKeyContent(t)+"("+Hash16+")");
                    var d = {'code':_this.KeyCodeHandler({"srcElement":{"id":"keycap"},"type":"click","key":lookup===undefined?"":lookup.val},"A2_US"),'meta':_this.metaConvert({"key":lookup.val},1),'Hash16':Hash16,'lookup':lookup}

                    var latchedShift =
                        (d.meta & _this.events_data.metabitsEn["Shift"]) ==
                        _this.events_data.metabitsEn["Shift"];

                    // Shift-Control modifier
                    if((d.meta & _this.events_data.metabitsEn["Shift-Control"]) == _this.events_data.metabitsEn["Shift-Control"] && typeof(lookup["Shift-Control"])=="number" )
                        d.code =  _this.KeyCodeHandler({"srcElement":{"id":"keycap"},"type":"click","key":lookup["Shift-Control"]},"A2_US");
                    else
                    {
                        // Shift modifier
                        if((d.meta & _this.events_data.metabitsEn["Shift"]) == _this.events_data.metabitsEn["Shift"] && lookup["Shift"])
                            d.code =  _this.KeyCodeHandler({"srcElement":{"id":"keycap"},"type":"click","key":lookup["Shift"]},"A2_US");
                        // Control modifier
                        if((d.meta & _this.events_data.metabitsEn["Control"]) == _this.events_data.metabitsEn["Control"] && lookup["Control"] )
                            d.code =  _this.KeyCodeHandler({"srcElement":{"id":"keycap"},"type":"click","key":lookup["Control"]},"A2_US");
                    }
                    if(_this.events_data.postEvent.length>0)
                    {
                        for(var i=_this.events_data.postEvent.length-1;i>=0;i--)
                        {
                            var tt = _this.events_data.postEvent[i];
                            var h16 = _this.getKeyHash16(_this.getKeyContent(tt));
                            var lo = _this.events_data.HTMLmap_A2_US[h16];

                            // is meta button ?
                            // don't pop previous radio button if current is also radio button
                            if(_this.events_data.metabitsEn[lo.val]>0 && lookup.act != "radio")
                            {
                                d.meta &= ~(_this.events_data.metabitsEn[lo.val]); // pop out radio button
                                var opacity = "1";
                                var el_arr = document.querySelectorAll('[id="'+tt.lastElementChild.id+'"]');
                                for(var e=0; e<el_arr.length; e++) el_arr[e].parentNode.style.opacity = opacity;  // update all nodes with same id
                                _this.events_data.postEvent.splice(i,1);
                            }
                        }
                    }
                    if(lookup.act == "toggle") 
                    {
                        var opacity = _this.events_data.metabits[1] &  _this.events_data.metabitsEn[lookup.val] ?  "1" : "0.5";  // opacity according to toggle status
                        var el_arr = document.querySelectorAll('[id="'+t.lastElementChild.id+'"]');       // query all elements with same id
                        for(var e=0; e<el_arr.length; e++) el_arr[e].parentNode.style.opacity = opacity;  // update all nodes with same id
                    }
                    if(lookup.act == "radio")
                    { 
                        var opacity = _this.events_data.metabits[1] &  _this.events_data.metabitsEn[lookup.val] ?  "1" : "0.5";  // opacity according to toggle status
                        var el_arr = document.querySelectorAll('[id="'+t.lastElementChild.id+'"]');       // query all elements with same id
                        for(var e=0; e<el_arr.length; e++) el_arr[e].parentNode.style.opacity = opacity;  // update all nodes with same id
                        _this.events_data.postEvent.push(t);        // push in postevent queue for popping the radio button at next action
                    }
                    _this.setKey(d.code,d.meta,1);
                    _this.setKey(d.code,d.meta,1,latchedShift);
                    if(_this.bDebug) console.log("event('"+id_type+"') = "+JSON.stringify({...d,'BINmeta':"0b"+oCOM.getBinMulti(d.meta,8),'HEXcode':"0x"+oCOM.getHexByte(d.code & (~0x80))}));    
                }
        }
    }

    this.events_data = 
    { 
         "postEvent": []
        ,"metabits": [0,0]
        ,"metabits_en":{"kbd":0b00000000,"vir":0b00000000}  // TODO USE ENUMERATION INSTEAD OF INDEXED
        ,"metabitsEn": {"Shift":0b00001,"CapsLock":0b00010,"Control":0b00100,"Shift-Control":0b00101,"Repeat":0b01000,"POWER":0b10000}
        ,"HTMLmap_A2_US":
        {
          "E568":{"val":"Control","act":"radio"}
         ,"127D":{"val":"Enter"}
         ,"141D":{"val":"Escape"}
         ,"B63C":{"val":"Repeat"}
         ,"2C9E":{"val":"ArrowLeft"}
         ,"ED1F":{"val":"ArrowRight"}
         ,"E555":{"val":"Shift","act":"radio"}
         ,"BE4B":{"val":"Reset"}
         ,"65F0":{"val":"POWER","act":"toggle"}
        
        ,"34D8":{"val":"1","Shift":"!"}
        ,"C598":{"val":"2","Shift":"\""}
        ,"9558":{"val":"3","Shift":"#"}
        ,"671B":{"val":"4","Shift":"$"}
        ,"37DB":{"val":"5","Shift":"%"}
        ,"8434":{"val":"6","Shift":"&"}
        ,"965B":{"val":"7","Shift":"'"}
        ,"621E":{"val":"8","Shift":"("}
        ,"32DE":{"val":"9","Shift":")"}
        ,"54BF":{"val":"0"}

        ,"BC7E":{"val":"Q","Control":0x11}
        ,"BEFE":{"val":"W","Control":0x17}
        ,"B37E":{"val":"E","Control":0x05}
        ,"BD3E":{"val":"R","Control":0x12}
        ,"BFBE":{"val":"T","Control":0x14}
        ,"7A7F":{"val":"Y","Control":0x19}
        ,"7F7F":{"val":"U","Control":0x15}
        ,"B67E":{"val":"I","Control":0x09}
        ,"B4FE":{"val":"O","Control":0x0F}
        ,"4C30":{"val":"P","Shift":"@","Control":0x10,"Shift-Control":0x00}
        ,"707F":{"val":"A","Control":0x01}
        ,"7DFF":{"val":"S","Control":0x13}
        ,"73BF":{"val":"D","Control":0x04}
        ,"B23E":{"val":"F","Control":0x06}
        ,"26FC":{"val":"G","Control":0x07}
        ,"76BF":{"val":"H","Control":0x08}
        ,"B73E":{"val":"J","Control":0x0A}
        ,"77FF":{"val":"K","Control":0x0B}
        ,"B5BE":{"val":"L","Control":0x0C}
        ,"7B3F":{"val":"Z","Control":0x1A}
        ,"BABE":{"val":"X","Control":0x18}
        ,"B1FE":{"val":"C","Control":0x03}
        ,"7E3F":{"val":"V","Control":0x16}
        ,"713F":{"val":"B","Control":0x02}
        ,"E4B9":{"val":"N","Shift":"^","Control":0x0E,"Shift-Control":0x1E}
        ,"757F":{"val":"M","Shift":"]","Control":0x0D,"Shift-Control":0x1D}
 
        ,"935E":{"val":";","Shift":"+"}
        ,"6062":{"val":",","Shift":"<"}
        ,"85E1":{"val":".","Shift":">"}
        ,"9C51":{"val":"/","Shift":"?"}
        ,"C39E":{"val":":","Shift":"*"}
        ,"3DD1":{"val":"-","Shift":"="}
        ,"FFFF":{"val":" "}}
    }
    // https://retrocomputing.stackexchange.com/questions/12510/on-what-apple-ii-and-ii-keyboards-can-the-character-be-generated
    // http://absurdengineering.org/library/MASTER%20Tech%20Info%20Library/Apple%20II%20Hardware/Hardware%20Specifications/TIL01298%20-%20Apple%20II,%20II+,%20IIe,%20IIc%20-%20ASCII%20characters,%20values%20&%20keystrokes.pdf
}
