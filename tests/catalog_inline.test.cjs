/*
 * Shared GitHub catalog inline-host regression tests (Pasteboard Script).
 * Run with: node --test tests/catalog_inline.test.cjs
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source=fs.readFileSync(path.resolve(__dirname,"../res/COM_MAIN.js"),"utf8");
const first=source.indexOf("  this.CATALOG = {");
const last=source.indexOf("\n  this.Download = ",first);
assert.ok(first>=0 && last>first,"shared catalog block must be discoverable");

function setup()
{
    const trace=[], html={}, hosts={};
    const inline={
        hidden:true,
        querySelector(sel){
            if(sel==="[data-cat-close='1']") return html.close || (html.close={});
            return null;
        }
    };
    Object.defineProperty(inline,"innerHTML",{
        get(){return html.markup || "";},
        set(markup){html.markup=markup;}
    });
    hosts.embeddedCatalog=inline;
    hosts.sourceCatalog_body={
        contains(){return true;}
    };
    const document={
        getElementById(id){return hosts[id] || null;},
        createElement(tag){
            return {id:"",tagName:tag,hidden:false,style:{},
                querySelector(){return null;}};
        },
        body:{appendChild(el){hosts[el.id]=el;}}
    };
    const oCOM={
        POPUP:{
            title_body_html(title,body,bodyID){
                return '<div class="com_popup_title">'+title+'</div>'+
                    '<div id="'+bodyID+'" class="com_popup_body">'+body+'</div>';
            },
            on(id){trace.push(["popup-on",id]);},
            off(id){trace.push(["popup-off",id]);}
        },
        GetHTTP(url,kind,success){
            trace.push(["http",url,kind]);
            const listing=[
                {name:"sub",path:"scripts/Pasteboard/sub",type:"dir",size:0},
                {name:"boot.js",path:"scripts/Pasteboard/boot.js",type:"file",size:321},
                {name:"hidden.bin",path:"scripts/Pasteboard/hidden.bin",type:"file",size:12}
            ];
            success.call({status:200,responseText:JSON.stringify(listing)});
        }
    };
    const helper={
        escapeHTML(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");},
        cloneJSON(v){return JSON.parse(JSON.stringify(v));}
    };
    const sandbox={document,oCOM,_COM_this:helper};
    vm.runInNewContext(source.slice(first,last),sandbox,{
        filename:"COM_MAIN.js"
    });
    const catalog=sandbox.CATALOG;
    helper.CATALOG=catalog; // Same owning COM instance as the production browser.
    oCOM.CATALOG=catalog;
    return {catalog,inline,trace,html,hosts};
}

test("inline source catalog replaces a provided host, without opening a popup",()=>{
    const h=setup();
    let closed=0, selected=null;
    const cat=h.catalog.create({
        id:"sourceCatalog",containerID:"embeddedCatalog",title:"SOURCE CODE CATALOG",
        owner:"RetroAppleJS",repo:"RetroAppleJS.github.io",ref:"main",
        basepath:"scripts/Pasteboard",path:"scripts/Pasteboard",
        filter(row){return row.type==="dir" || /\.(js|txt)$/i.test(row.name);},
        onFile(arg){selected=arg.path;return true;},
        onClose(){closed++;}
    });
    assert.equal(cat.open(),true);
    assert.equal(h.inline.hidden,false);
    assert.equal(h.trace.filter(x=>x[0]==="popup-on").length,0);
    assert.match(h.html.markup,/SOURCE CODE CATALOG/);
    assert.match(h.html.markup,/boot\.js/);
    assert.match(h.html.markup,/sub/);
    assert.doesNotMatch(h.html.markup,/hidden\.bin/);
    assert.match(h.trace[0][1],/\/contents\/scripts\/Pasteboard\?ref=main$/);
    const arg=h.catalog.pack({path:"scripts/Pasteboard/boot.js"});
    assert.equal(h.catalog.select("sourceCatalog",arg),true);
    assert.equal(selected,"scripts/Pasteboard/boot.js");
    assert.equal(cat.close(),true);
    assert.equal(h.inline.hidden,true);
    assert.equal(closed,1);
    assert.equal(h.trace.filter(x=>x[0]==="popup-off").length,0);
});

test("original shared catalog still uses its separate popup",()=>{
    const h=setup();
    const cat=h.catalog.create({
        id:"legacySource",popupID:"legacySource_popup",
        owner:"RetroAppleJS",repo:"RetroAppleJS.github.io",
        basepath:"asm",path:"asm"
    });
    assert.equal(cat.open(),true);
    assert.ok(h.hosts.legacySource_popup);
    assert.equal(h.trace.some(x=>x[0]==="popup-on" && x[1]==="legacySource_popup"),true);
    assert.equal(cat.close(),true);
    assert.equal(h.trace.some(x=>x[0]==="popup-off" && x[1]==="legacySource_popup"),true);
});
