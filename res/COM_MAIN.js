function COM()
{
  // v1.06 - PANE namespace + floating find navigation focus fix
  /*
  this.debugMe = function()
  {
    var o = apple2plus.DiskObj();
    oCOM.Download('dump.nib',o.diskBytes[0])
  }
    */


  const hexLookupTable = new Array(256);
  for (let i = 0; i < 256; i++) {
    hexLookupTable[i] = i.toString(16).padStart(2, '0');
  }

  const hex2tab=[
    "00","01","02","03","04","05","06","07","08","09","0A","0B","0C","0D","0E","0F","10","11","12","13","14","15","16","17","18","19","1A","1B","1C","1D","1E","1F",
    "20","21","22","23","24","25","26","27","28","29","2A","2B","2C","2D","2E","2F","30","31","32","33","34","35","36","37","38","39","3A","3B","3C","3D","3E","3F",
    "40","41","42","43","44","45","46","47","48","49","4A","4B","4C","4D","4E","4F","50","51","52","53","54","55","56","57","58","59","5A","5B","5C","5D","5E","5F",
    "60","61","62","63","64","65","66","67","68","69","6A","6B","6C","6D","6E","6F","70","71","72","73","74","75","76","77","78","79","7A","7B","7C","7D","7E","7F",
    "80","81","82","83","84","85","86","87","88","89","8A","8B","8C","8D","8E","8F","90","91","92","93","94","95","96","97","98","99","9A","9B","9C","9D","9E","9F",
    "A0","A1","A2","A3","A4","A5","A6","A7","A8","A9","AA","AB","AC","AD","AE","AF","B0","B1","B2","B3","B4","B5","B6","B7","B8","B9","BA","BB","BC","BD","BE","BF",
    "C0","C1","C2","C3","C4","C5","C6","C7","C8","C9","CA","CB","CC","CD","CE","CF","D0","D1","D2","D3","D4","D5","D6","D7","D8","D9","DA","DB","DC","DD","DE","DF",
    "E0","E1","E2","E3","E4","E5","E6","E7","E8","E9","EA","EB","EC","ED","EE","EF","F0","F1","F2","F3","F4","F5","F6","F7","F8","F9","FA","FB","FC","FD","FE","FF"];
  
  this.hextab= ['0','1','2','3','4','5','6','7','8','9','A','B','C','D','E','F']; // TODO: remove from entire codebase
  this.getHexByte    = function(v)   { return hex2tab[v&0xFF] }
  this.getHexWord    = function(v)   { return hex2tab[v>>8] + hex2tab[v&0xFF] }
  this.getHexMulti = function(v,m)
  {
      if(m === 2) return hex2tab[v & 0xFF];
      if(m === 4) return hex2tab[(v >> 8) & 0xFF] + hex2tab[v & 0xFF];
      return v.toString(16).padStart(m,"0").slice(-m).toUpperCase();
  }
  this.getBinMulti   = function(v,m) { return ("0".repeat(m)+v.toString(2)).slice(-m).toUpperCase() }

  // Shared 6502 register/status formatter used by debugger views.
  // Returns HTML because the status-register flag names are rendered as subscripts.
  this.formatCpuStatusHTML = function(p)
  {
      p = Number(p) & 0xFF;
      const names = ["n","v","-","b","d","i","z","c"];
      let out = "SR=";
      for(let bit=7; bit>=0; bit--)
          out += "<sub>"+names[7-bit]+"</sub>"+((p>>bit)&1);
      return out;
  }

  this.formatCpuRegistersHTML = function(state,options)
  {
      state = state || {};
      options = options || {};
      const fields = [];
      const hexByte = this.getHexByte.bind(this);
      const hexWord = this.getHexWord.bind(this);
      const dollar = options.dollarPrefix ? "$" : "";

      if(options.includePC && state.pc !== undefined)
          fields.push("PC="+dollar+hexWord(Number(state.pc)&0xFFFF));
      if(state.a !== undefined)  fields.push("A="+dollar+hexByte(Number(state.a)&0xFF));
      if(state.x !== undefined)  fields.push("X="+dollar+hexByte(Number(state.x)&0xFF));
      if(state.y !== undefined)  fields.push("Y="+dollar+hexByte(Number(state.y)&0xFF));
      if(state.sp !== undefined) fields.push("SP="+dollar+hexByte(Number(state.sp)&0xFF));
      if(state.p !== undefined)  fields.push(this.formatCpuStatusHTML(state.p));
      return fields.join(" ");
  }
  //this.getNumByteArr = function(v)   { let y= Math.floor(v/2**32); return [y,(y<<8),(y<<16),(y<<24), v,(v<<8),(v<<16),(v<<24)].map(z=> z>>>24) } // convert JS number to byte array
  this.getNumByteArr = function(v)   { let y= Math.floor(v/2**32); return [(v<<24),(v<<16),(v<<8),v,(y<<24),(y<<16),(y<<8),y].map(z=> z>>>24) } // convert JS number to byte array
  this.getByteArrNum = function(arr) { return arr.reduce((a,c,i)=> a+c*2**(56-i*8),0) } // convert byte array to JS number

  this.HEX2RGB       = function(hex)   { var n=parseInt(hex.slice(1),16); return [(n>>16)&0xFF,(n>>8)&0xFF,n&0xFF] }
  this.RGB2HEX       = function(color) { return [hex2tab[color[0]&0xFF],hex2tab[color[1]&0xFF],hex2tab[color[2]&0xFF]] }

  this.RGB2IDX       = function(color,sig_bits)
  {
      const msk = (1<<sig_bits)-1, scl = (8-sig_bits);
      return (((color[2]>>scl)&msk)<<sig_bits<<sig_bits) | (((color[1]>>scl)&msk)<<sig_bits) | ((color[0]>>scl)&msk)
  }

  this.IDX2RGB       = function(idx,sig_bits)
  {
      const msk = (1<<sig_bits)-1, scl = (8-sig_bits);
      return [(idx & msk)<<scl,((idx>>sig_bits) & msk)<<scl,((idx>>sig_bits>>sig_bits) & msk)<<scl];
  }

  this.expandRngExpr = function(spec, modifiers = {})
  {
    return this.expandRng(this.parseRngExpr(spec, modifiers));
  };

  this.parseRngExpr = function(spec, modifiers = {})
  {
    const locate = modifiers._locate_ || ["<sub>", "</sub>"];
    const vars = { ...modifiers };
    delete vars._locate_;

    const [rangePart, stepPart] = splitOutsideTags(spec, "/", locate);
    const [fromPart, toPart]    = splitOutsideTags(rangePart, "-", locate);
    const base = vars.base || 0;

    var ret = {};
    ret.from = parseRngToken(fromPart.trim(), vars, locate) - base;
    if (toPart == null) return ret;       // single value expression
    ret.to = parseRngToken(toPart.trim(), vars, locate) - base;
    if(stepPart != null) ret.step = parseRngToken(stepPart.trim(), vars, locate);
    return ret;
  };
                        
  this.expandRng = function(a, b, c)
  {
    let from, to, step;

    if (typeof a === "object" && a !== null) {
      from = a.from;
      to   = a.to;
      step = (a.step === undefined) ? 1 : a.step;
    } else {
      from = a;
      to   = b;
      step = (c === undefined) ? 1 : c;
    }

    if (!Number.isInteger(from) || !Number.isInteger(to) || !Number.isInteger(step) || step === 0) {
      throw new Error("expandRng expects integer from/to and a non-zero integer step");
    }

    if (from > to && step > 0) step = -step;
    if (from < to && step < 0) step = -step;

    const out = [];
    if (step > 0) {
      for (let n = from; n <= to; n += step) out.push(n);
    } else {
      for (let n = from; n >= to; n += step) out.push(n);
    }
    return out;
  };

  this.arrayRng = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

  this.asHex = function(arr)
  {
    if (typeof arr === "number") arr = [arr];
    return arr.map(function(n) {
      return "0x" + n.toString(16).toUpperCase();
    });
  };

  function parseRngToken(token, vars = {}, locate = ["<sub>", "</sub>"])
  {
    let s = String(token).replace(/\s+/g, "");
    const isHex = s.startsWith("$");
    if (isHex) s = s.slice(1);

    const base = isHex ? 16 : 10;
    const [openTag, closeTag] = locate;
    const digitRe = isHex ? /[0-9A-Fa-f]/ : /[0-9]/;

    let skeleton = "";
    const terms = [];

    for (let i = 0; i < s.length;) {
      if (s.startsWith(openTag, i)) {
        const end = s.indexOf(closeTag, i + openTag.length);
        if (end < 0) throw new Error("Missing closing tag");

        const expr = s.slice(i + openTag.length, end).trim();
        if (!expr) throw new Error("Empty tagged expression");

        terms.push({ expr: expr, pos: skeleton.length });
        skeleton += "0";   // one digit slot placeholder
        i = end + closeTag.length;
        continue;
      }

      if (!digitRe.test(s[i])) {
        throw new Error("Invalid digit '" + s[i] + "' in token: " + token);
      }

      skeleton += s[i];
      i++;
    }

    if (!skeleton.length) throw new Error("Empty numeric token");

    const baseValue = parseInt(skeleton, base);
    let value = baseValue;

    for (let i = 0; i < terms.length; i++) {
      const digitsRight = skeleton.length - terms[i].pos - 1;
      value += evalExpr(terms[i].expr, vars) * (base ** digitsRight);
    }

    return value;
  }

  function evalExpr(expr, vars)
  {
    const jsExpr = expr.replace(/\$/g, "0x");
    const names = Object.keys(vars);
    const vals  = names.map(function(k) { return vars[k]; });

    const ret = Function(...names, `"use strict"; return (${jsExpr});`)(...vals);

    if (!Number.isFinite(ret) || !Number.isInteger(ret))
      throw new Error("Expression must evaluate to an integer: " + expr);

    return ret;
  }

  function splitOutsideTags(str, sep, locate)
  {
    const [openTag, closeTag] = locate;
    let depth = 0;

    for (let i = 0; i < str.length; i++) {
      if (str.startsWith(openTag, i)) {
        depth++;
        i += openTag.length - 1;
        continue;
      }
      if (depth > 0 && str.startsWith(closeTag, i)) {
        depth--;
        i += closeTag.length - 1;
        continue;
      }
      if (depth === 0 && str[i] === sep) {
        return [str.slice(0, i), str.slice(i + 1)];
      }
    }

    return [str, null];
  }

  this.base64ToArray = function(base64)
  {
      try{ var binary_string = window.atob(base64); } catch(e) { return null }
      var len = binary_string.length;
      var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) {
          bytes[i] = binary_string.charCodeAt(i);
      }
      return bytes;
  }

  /*
   * Shared embedded-data decoder.
   *
   * Offline catalogs use the same record shape for binary and text assets:
   *   {encoding:"zlib-base64",data:"..."}
   *   {encoding:"base64",data:"..."}
   *
   * A bare string remains a shorthand for zlib-base64.
   * output is "bytes" (default) or "text".
   */
  this.decodeDataRecord = function(rec,output)
  {
      if(rec==null) return null;
      if(typeof rec=="string")
          rec = {encoding:"zlib-base64",data:rec};

      var encoding = String(rec.encoding || "base64").toLowerCase();
      var bytes = this.base64ToArray(String(rec.data || ""));

      if(bytes==null)
          throw new Error("Invalid base64 payload");

      if(encoding=="zlib-base64")
      {
          if(typeof pako=="undefined" || typeof pako.inflate!="function")
              throw new Error("zlib-base64 payload requires pako.inflate");
          bytes = pako.inflate(bytes);
      }
      else if(encoding!="base64")
          throw new Error("Unsupported data encoding: " + encoding);

      if(output=="text")
      {
          if(typeof TextDecoder!="function")
              throw new Error("TextDecoder is not available");
          return new TextDecoder(rec.charset || "utf-8").decode(bytes);
      }

      return bytes;
  }

  this.ArrayBufferTobase64 = function(buffer) 
  {
      //return btoa(String.fromCharCode.apply(null, new Uint8Array(bytes)));

      var binary = '';
      var bytes = new Uint8Array( buffer );
      var len = buffer.byteLength;
      for (var i = 0; i < len; i++) {
          binary += String.fromCharCode( bytes[ i ] );
      }
      return window.btoa( binary );
  }

  this.b64EncodeUnicode = function(str)
  {
    // first we use encodeURIComponent to get percent-encoded Unicode,
    // then we convert the percent encodings into raw bytes which
    // can be fed into btoa.
    return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g,
        function toSolidBytes(match, p1) {
            return String.fromCharCode('0x' + p1);
    }))
  }

  this.b64DecodeUnicode = function(str)
  {
    // Going backwards: from bytestream, to percent-encoding, to original string.
    return decodeURIComponent(atob(str).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''))
  }

  this.Uint8ArrayFromBase64 = function(base64)
  {
    return Uint8Array.from(window.atob(base64), (v) => v.charCodeAt(0));
  }

  this.Uint8ArrayToBase64 = function(a)
  {
    // 1. Preprocess Uint8Array into String
    // (TODO: fix RAM usage from intermediate array creation)
    var a_s = Array.prototype.map.call(a, c => String.fromCharCode(c)).join(String());
    // 2. Call btoa()
    return btoa(a_s);
  }

  this.DumpBase64 = function(b64body,maxlen,lf)
  {
    var lf = lf===undefined ? "\n" : lf;
    var maxlen = maxlen===undefined ? 1024 : maxlen;
    var re = RegExp(".{1,"+maxlen+"}","g");
    return "var b64 ="+lf+" \""+b64body.match(re).join('"'+lf+'+"')+"\";"+lf
  }

  this.DumpTxt = function(txt,maxlen,lf)
  {
    var lf = lf===undefined ? "\n" : lf;
    var maxlen = maxlen===undefined ? 1024 : maxlen;
    var re = RegExp(".{1,"+maxlen+"}","g");
    return txt.match(re).join(lf);
  }

  this.base_convert = function (str, fromBase, toBase)
  {
    if(typeof(fromBase)=='object') { this.fromSymbols = fromBase[0] }
    if(typeof(toBase)  =='object') { this.toSymbols = toBase[0] }
    fromBase = this.fromSymbols.length; toBase = this.toSymbols.length;

    // PARSE INPUT DIGITS ARRAY
    for(var _a = [0], str = str.split(''); str.length > 0 && _a[_a.push(this.fromSymbols.indexOf(str.pop())) - 1] >= 0;);
    var _d = _a.shift() + _a[_a.length-1]>=0 ? _a : null; if (_d === null) return null;

    // BASE CONVERSION
    for (var _n = 0,_a = [],_p = [1]; _n < _d.length; _n++) { _a = add(_a, mul(_d[_n], _p, toBase), toBase); _p = mul(fromBase, _p, toBase) }

    // PARSE OUTPUT DIGITS ARRAY
    for (var _n = _a.length - 1, _o = ''; _n >= 0; _o += this.toSymbols[_a[_n--]]);

    function add(x, y, base) {
        var _m = Math.max(x.length, y.length);
        for(var _c = 0,_n = 0,_r = [],_z; _n < _m || _c; _c = Math.floor(_z / base)) {
          var _z = _c + (_n < x.length ? x[_n] : 0) + (_n < y.length ? y[_n] : 0);
          var _n =  _r.push(_z % base);
        }
        return _r;
    }

    function mul (x, pow, base) {
        for(var _r = x < 0 ? null : []; x > 0; x = x >> 1) {
          if(x & 1) _r = add(_r, pow, base);
          pow = add(pow, pow, base);
        }
        return _r;
    }

    return _o.length==0?this.toSymbols[0]:_o;
  }

  this.symbols = 
  {
    32:function(){return this.base32hex},
    45:function(){return this["qr-alnum"]},
    58:function(){return this.Bitcoin},
    60:function(){return this.appleII},
  "low hex":   ["[0-9][a-f]"],															 // base 16
  "qr-alnum":  ["[0-9][A-Z] $%*+-./:"],                      // base 45
  "Bitcoin":   ["[1-9][A-H]JKLMN[P-Z][a-k][m-z]"],           // base 58
  "appleII":   ["[0-9][A-Z]![#-/][:-@]]^ "],                 // base 60
  "Base64":    ["[A-Z][a-z][0-9]+/"],												 // base 64
  "GUID64":    ["[A-Z][a-z][0-9]-_"]                        // base 64
  }

  this.getsymbols = function(base) {
    if(typeof(base)=="undefined") return "";
    if(typeof(this.symbols[base])=="undefined")
      this.symbols[base] = base<95?
        (this.rng(base<64?"[0-9][A-Z][a-z]+":"[A-Z][a-z][0-9][!-/][:-@][[-`][{-~]").substring(0,base))
      :(this.symbols[base] = base<216?
        this.rng("[\x20-\x7e]\x80[\x82-\x8c]\x8e[\x91-\x9c]\x9e\x9f[\xa1-\xac][\xae-\xff]").substring(0,base)
        :this.rng("[\x00-\xff]").substring(256-base,256));
    if(typeof(this.symbols[base])=="function")  this.symbols[base] = this.symbols[base]();             // process references
    if(typeof(this.symbols[base])=="object")    this.symbols[base] = this.rng(this.symbols[base][0]);  // process range_replace
    return this.symbols[base];
  }

  this.rng = function(recipe) {
    var _a = recipe.match(/\[.-.\]/); if(_a==null) return recipe; else { _a=[_a[0].charCodeAt(1),_a[0].charCodeAt(3)];
    return this.rng(recipe.replace(RegExp("\\[(\\x"+("0"+_a[0].toString(16)).slice(-2)+"-\\x"+_a[1].toString(16)+")\\]","g"),
    String.fromCharCode(..." ".repeat(_a[1]-_a[0]+1).split("").map((_e,_i)=>_i+_a[0])) )) }
  }

  this.ltrim = function(s) { return s.replace(/^ */,"") }
  this.rtrim = function(s) { return s.replace(/ *$/,"") }
  this.trim  = function(s) { return this.rtrim(this.ltrim(s)) }
  this.stripHTML = function(s) { return s.replace(/(&nbsp;|<([^>]+)>)/ig,"") }
 
  this.padding = function(word_arr, padding_arr) 
  {
    let result = [], lim_word;
    for (let i = 0; i < word_arr.length; i++)
    {
      word_arr[i] = this.unescapeHTML(word_arr[i]);
      lim_word = word_arr[i].length > padding_arr[i] ? word_arr[i].substring(0, padding_arr[i]) : word_arr[i];  // Limit the word to its padding width if it exceeds the available space
      if (i > 0) result.push('&nbsp;'.repeat(Math.max(0, padding_arr[i-1] - result[result.length-1].length ))); // Calculate padding and ensure it's non-negative (no negative space)
      result.push(lim_word);                                                                                    // Add the word to the result array
    }
    return result.join('');                                                                                     // Join the array into a single string
  }

  /*
  //+ Carlos R. L. Rodrigues
  //@ http://jsfromhell.com/classes/math-parser [rev. #3]

  this.MathParser = function()
  {
      var o = this, p = o.operator = {};
      p["+"] = function(n, m){return n + m;}
      p["-"] = function(n, m){return n - m;}
      p["*"] = function(n, m){return n * m;}
      p["/"] = function(m, n){return n / m;}
      p["%"] = function(m, n){return n % m;}
      p["^"] = function(m, n){return Math.pow(n, m);}
      p["~"] = function(m, n){return Math.sqrt(n, m);}
      o.custom = {}
    p.f = function(s, n)
    {
          if(Math[s]) return Math[s](n);
          else if(o.custom[s]) return o.custom[s].apply(o, n);
          else throw new Error("Function \"" + s + "\" not defined.");
      }
    o.add = function(n, f){this.custom[n] = f;}
  }

  this.MathParser.prototype.eval = function(e, ig)
  {
      var v = [], p = [], i, _, a, c = 0, s = 0, x, t = !ig ? e.indexOf("^") : -1, d = null;
      var cp = e, e = e.split(""), n = "0123456789.", o = "+-/*^%~", f = this.operator;
      if(t + 1)
          do{
              for(a = "", _ = t - 1;  _ && o.indexOf(e[_]) < 0; a += e[_], e[_--] = ""); a += "^";
              for(_ = t + 1, i = e.length; _ < i && o.indexOf(e[_]) < 0; a += e[_], e[_++] = "");
              e = e.slice(0, t).concat((this.eval(a, 1) + "").split("")).concat(e.slice(t + 1));
          }
          while(t = cp.indexOf("^", ++t) + 1);
      for(i = 0, l = e.length; i < l; i++){
          if(o.indexOf(e[i]) > -1)
              e[i] == "-" && (s > 1 || d === null) && ++s, !s && d !== null && (p.push(e[i]), s = 2), "+-".indexOf(e[i]) < (d = null) && (c = 1);
          else if(a = n.indexOf(e[i]) + 1 ? e[i++] : "")
      {
              while(n.indexOf(e[i]) + 1) a += e[i++];
              v.push(d = (s & 1 ? -1 : 1) * a), c && v.push(f[p.pop()](v.pop(), v.pop())) && (c = 0), --i, s = 0;
          }
      }
      for(c = v[0], i = 0, l = p.length; l--; c = f[p[i]](c, v[++i]));
      return c;
  }

  this.MathParser.prototype.parse = function(e)
  {
    var p = [], f = [], ag, n, c, a, o = this, v = "0123456789.+-*"+"/^%~(, )";
    for(var x, i = 0, l = e.length; i < l; i++){
      if(v.indexOf(c = e.charAt(i)) < 0) { for(a = c; v.indexOf(c = e.charAt(++i)) < 0; a += c); f.push((--i, a)) }
      else if(!(c == "(" && p.push(i)) && c == ")")
      {
        if(a = e.slice(0, (n = p.pop()) - (x = v.indexOf(e.charAt(n - 1)) < 0 ? y = (c = f.pop()).length : 0)), x)
          for(var j = (ag = e.slice(n, ++i).split(",")).length; j--; ag[j] = o.eval(ag[j]));
        l = (e = a + (x ? o.operator.f(c, ag) : o.eval(e.slice(n, ++i))) + e.slice(i)).length, i -= i - n + c.length;
      }
    }
    return o.eval(e);
  }
  */


  this.MathParser = function()
  {
      p = this.operator = {};
      p["+"] = function(n, m){return n + m}
      p["-"] = function(n, m){return n - m}
      p["*"] = function(n, m){return n * m}
      p["/"] = function(m, n){return n / m}
      p["%"] = function(m, n){return n % m}
      p["^"] = function(m, n){return Math.pow(n, m)}
      p["~"] = function(m, n){return Math.sqrt(n, m)}
      p["&"] = function(m, n){return n & m}
      p["|"] = function(m, n){return n | m}
      p["x"] = function(m, n){return Number("0x"+m)}
      this.custom = {}
    p.f = function(s, n)
    {
      if(Math[s]) return Math[s](n);
      else if(this.custom[s]) return this.custom[s].apply(this, n);
      else throw new Error("Function \"" + s + "\" not defined.");
    }
    this.add = function(n, f){this.custom[n] = f;}

    this.eval = function(e, ig)
    {
      var v = [], p = [], i, _, a, c = 0, s = 0, x, t = !ig ? e.indexOf("^") : -1, d = null;
      var cp = e, e = e.split(""), n = "0123456789ABCDEF.", o = "+-/*^%~&|x", f = this.operator;
      if(t + 1)
        do
        {
          for(a = "", _ = t - 1;  _ && o.indexOf(e[_]) < 0; a += e[_], e[_--] = ""); a += "^";
          for(_ = t + 1, i = e.length; _ < i && o.indexOf(e[_]) < 0; a += e[_], e[_++] = "");
          e = e.slice(0, t).concat((this.eval(a, 1) + "").split("")).concat(e.slice(t + 1));
        }
        while(t = cp.indexOf("^", ++t) + 1);
      for(i = 0, l = e.length; i < l; i++)
      {
        if(o.indexOf(e[i]) > -1)
          e[i] == "-" && (s > 1 || d === null) && ++s, !s && d !== null && (p.push(e[i]), s = 2), "+-".indexOf(e[i]) < (d = null) && (c = 1);
        else if(a = n.indexOf(e[i]) + 1 ? e[i++] : "")
        {
          while(n.indexOf(e[i]) + 1) a += e[i++];
          v.push(d = (s & 1 ? -1 : 1) * a), c && v.push(f[p.pop()](v.pop(), v.pop())) && (c = 0), --i, s = 0;
        }
      }
      for(c = v[0], i = 0, l = p.length; l--; c = f[p[i]](c, v[++i]));
      return c;
    }

    this.parse = function(e)
    {
      var p = [], f = [], ag, n, c, a, o = this, v = "0123456789ABCDEF.+-*/^%~&|x(, )";
      for(var x, i = 0, l = e.length; i < l; i++)
      {
        if(v.indexOf(c = e.charAt(i)) < 0) { for(a = c; v.indexOf(c = e.charAt(++i)) < 0; a += c); f.push((--i, a)) }
        else if(!(c == "(" && p.push(i)) && c == ")")
        {
          if(a = e.slice(0, (n = p.pop()) - (x = v.indexOf(e.charAt(n - 1)) < 0 ? y = (c = f.pop()).length : 0)), x)
            for(var j = (ag = e.slice(n, ++i).split(",")).length; j--; ag[j] = this.eval(ag[j]));
          l = (e = a + (x ? o.operator.f(c, ag) : this.eval(e.slice(n, ++i))) + e.slice(i)).length, i -= i - n + c.length;
        }
      }
      return this.eval(e);
    }

    this.format = function(str,substitutes)
    {
      var pos = str.lastIndexOf(",");
      var out = str.substring(pos+1,str.length);
      var str2 = str.substring(0,pos);

      if(substitutes)
        for(var ii in substitutes)
          out = out.replace(RegExp(ii,"g"),substitutes[ii]);      // substitute all variables

      var arr = String(this.parse(out)).split();
      var i = -1;
      function callback(exp, p0, p1, p2, p3, p4)
      {
        if (exp=='%%') return '%';
        if (arr[++i]===undefined) return undefined;
        exp  = p2 ? parseInt(p2.substr(1)) : undefined;
        var base = p3 ? parseInt(p3.substr(1)) : undefined;
        var val;
        switch (p4)
        {
          case 's': val = arr[i]; break;
          case 'c': val = arr[i][0]; break;
          case 'f': val = parseFloat(arr[i]).toFixed(exp); break;
          case 'p': val = parseFloat(arr[i]).toPrecision(exp); break;
          case 'e': val = parseFloat(arr[i]).toExponential(exp); break;
          case 'x': val = parseInt(arr[i]).toString(base?base:16); break;
          case 'X': val = parseInt(arr[i]).toString(base?base:16).toUpperCase(); break;
          case 'd': val = parseFloat(parseInt(arr[i], base?base:10).toPrecision(exp)).toFixed(0); break;
        }
        val = typeof(val)=='object' ? JSON.stringify(val) : val.toString(base);
        var sz = parseInt(p1);                                          // padding size
        var ch = p1 && p1[0]=='0' ? '0' : ' ';                          // isnull? 
        while (val.length<sz) val = p0 !== undefined ? val+ch : ch+val; // isminus?
        return val;
      }
      var regex = /%(-)?(0?[0-9]+)?([.][0-9]+)?([#][0-9]+)?([scfpexXd%])/g;
      return str2.replace(regex, callback);
    }

  }

  // https://stackoverflow.com/questions/1293147/how-to-parse-csv-data
  this.CSVParser =
  {
    parse:
      function(csv)
      {
        var arr = csv.match( /\s*(\"[^"]*\"|'[^']*'|[^,]*)\s*(,|$)/g ).map( 
          function (csv)
          {
            let m;
            if (m = csv.match(/^\s*,?$/)) return null; // null value
            if (m = csv.match(/^\s*\"([^"]*)\"\s*,?$/)) return "\""+m[1]+"\""; // Double Quoted Text
            if (m = csv.match(/^\s*'([^']*)'\s*,?$/)) return "'"+m[1]+"'"; // Single Quoted Text
            if (m = csv.match(/^\s*(true|false)\s*,?$/)) return m[1] === "true"; // Boolean
            if (m = csv.match(/^\s*((?:\+|\-)?\d+)\s*,?$/)) return parseInt(m[1]); // Integer Number
            if (m = csv.match(/^\s*((?:\+|\-)?\d*\.\d*)\s*,?$/)) return parseFloat(m[1]); // Floating Number
            if (m = csv.match(/^\s*(.*?)\s*,?$/)) return m[1]; // Unquoted Text
          }
        )
        if(arr[arr.length-1]==null) arr.pop();
        return arr;
      }
    ,
    stringify:
      function(table, replacer)
      {
          replacer = replacer || function(r, c, v) { return v; };
          var csv = '', c, cc, r, rr = table.length, cell;
          for (r = 0; r < rr; ++r)
          {
              if (r) csv += '\r\n';
              for (c = 0, cc = table[r].length; c < cc; ++c)
              {
                if (c) csv += ',';
                cell = replacer(r, c, table[r][c]);
                if (/[,\r\n"]/.test(cell))
                  cell = '"' + cell.replace(/"/g, '""') + '"';
                csv += (cell || 0 === cell) ? cell : '';
              }
          }
          return csv;
      }
  }

  // Display literal text without interpreting markup or decoding entities.
  // options: append (default false), lineBreaks (default false).
  this.writeText = function(element,value,options)
  {
    if(!element || element.nodeType!==1)
      throw new TypeError("writeText requires a DOM element");

    options = options || {};
    var text = value==null ? "" : String(value);
    var doc = element.ownerDocument;

    if(!options.lineBreaks)
    {
      if(options.append) element.appendChild(doc.createTextNode(text));
      else element.textContent = text;
    }
    else
    {
      var fragment = doc.createDocumentFragment();
      var lines = text.split(/\r\n|\r|\n/);
      for(var i=0;i<lines.length;i++)
      {
        if(i>0) fragment.appendChild(doc.createElement("br"));
        fragment.appendChild(doc.createTextNode(lines[i]));
      }
      if(options.append) element.appendChild(fragment);
      else element.replaceChildren(fragment);
    }
    return element;
  };

  this.escapeHTML = function(str) 
  {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll("&lt;b&gt;", "<b>")
      .replaceAll("&lt;/b&gt;", "</b>")
      .replaceAll("&lt;u&gt;", "<u>")
      .replaceAll("&lt;/u&gt;", "</u>")
      .replaceAll("&lt;i&gt;", "<i>")
      .replaceAll("&lt;/i&gt;", "</i>")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;")
      .replaceAll("\n","<br>")
      .replaceAll(" ", "&nbsp;");
  }

  this.unescapeHTML = function(str)
  {
    return String(str)
    .replace(/&nbsp;/g, " ")
    .replace(/<br>/g,   "\n")
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g,   ">")
    .replace(/&lt;/g,   "<")
    .replace(/&amp;/g,  "&");
  }
/*
  this.unescapeHTML = function(str)
  {
    return str
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, '\u00A0')
    .replace(/&amp;/g, '&');
  }
*/
  this.escapeREGEXP = function(str)
  {
    return str
    .replace(/([\.\^\$\*\+\-\?\(\)\[\]\{\}\\\|])/g, "\\$1")
  }

  this.uuid = function()  // UUID v4
  {
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
      (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)
    );
  }

  this.default = function(src_obj,default_obj,message)  // create default object when main object is missing
  {
    try
    {
      var cn = this.default.caller.name;
      //if(cn!="EMU_init")
      //oCOM.POPUP.html("default["+cn+"] typeof(src_obj)="+typeof(src_obj)+" Object.keys(src_obj).length="+Object.keys(src_obj).length+" = "+(typeof(src_obj)=="undefined" || Object.keys(src_obj).length==0 ? "default override" : "main"));

      if(typeof(src_obj)=="undefined" || Object.keys(src_obj).length==0) { console.warn(cn+" : proceeding without "+message); return default_obj }
      return src_obj;
    }
    catch({ name, message })
    {
        //oCOM.POPUP.html("error in oCOM.default ["+cn+"]: "+name+" "+message);
    }
  }

 this.instance_of = function(V, F)
 {
    var O = F.prototype;
    V = V.__proto__;
    while (true)
    {
      if (V === null)
        return false;
      if (O === V)
        return true;
      V = V.__proto__;
    }
  }

  this.toASCIIarr = function(str){for(var a=[],i=0;i<str.length;i++)a.push(str.charCodeAt(i));return a;}  // convert string into array of ascii codes (numbers)

  this.crc16 = function(r){var crc=0xFFFF;var odd; for(var i=0;i<r.length;i++) { crc = crc ^ r[i]; for (var j = 0; j < 8; j++) { odd = crc & 0x0001; crc = crc >> 1; if (odd) { crc = crc ^ 0xA001 }}} return crc };
  this.crc32 = function(r){for(var a,o=[],c=0;c<256;c++){a=c;for(var f=0;f<8;f++)a=1&a?3988292384^a>>>1:a>>>1;o[c]=a}for(var n=-1,t=0;t<r.length;t++)n=n>>>8^o[255&(n^r[t])];return(-1^n)>>>0};

  /*
   * General-purpose fixed-capacity ring buffer.
   *
   * _type is optional:
   *   undefined/null : normal Array, accepts objects
   *   8              : Uint8Array
   *   16             : Uint16Array
   *   32             : Uint32Array
   *
   * This replaces the older RingBuffer implementation while keeping the same
   * high-level API: push/pop/shift/unshift/front/back/clear/slice/debug plus resize/fromArray/forEach.
   */
  var _COM_this = this;

  this.buffer = function(_capacity,_type)
  {
    _capacity = Number(_capacity) | 0;
    if(_capacity < 1) _capacity = 1;

    var _typed = false;
    var _buffer;

    function _newBuffer(capacity)
    {
      switch(Number(_type))
      {
        case 8:  _typed = true; return new Uint8Array(capacity);
        case 16: _typed = true; return new Uint16Array(capacity);
        case 32: _typed = true; return new Uint32Array(capacity);
        default: _typed = false; return new Array(capacity);
      }
    }

    _buffer = _newBuffer(_capacity);

    var _first  = 0;
    var _length = 0;

    function _wrap(index)
    {
      index = index % _capacity;
      return index < 0 ? index + _capacity : index;
    }

    function _last()
    {
      return _wrap(_first + _length - 1);
    }

    function _clearIndex(index)
    {
      _buffer[index] = _typed ? 0 : undefined;
    }

    function _toArray()
    {
      var out = [];
      for(var i = 0; i < _length; i++)
        out.push(_buffer[_wrap(_first + i)]);
      return out;
    }

    var api = 
    {
      get length()   { return _length; },
      get capacity() { return _capacity; },
      get first()    { return _first; },

      // Backward-compatible debug fields.  Code should prefer length, capacity and first, but these keep the old RingBuffer shape readable.
      get _first()   { return _first; },
      set _first(v)  { _first = _wrap(Number(v) | 0); },
      get _length()  { return _length; },
      set _length(v) { _length = Math.max(0,Math.min(_capacity,Number(v) | 0)); },
      get _capacity(){ return _capacity; },

      debug: function()
      {
        return JSON.stringify({
          buffer: _typed ? Array.from(_buffer) : _buffer.slice(),
          first: _first,
          length: _length,
          capacity: _capacity,
          typed: _typed,
          type: _type || 0
        });
      },

      clear: function()
      {
        for(var i = 0; i < _capacity; i++) _clearIndex(i);
        _first = 0;
        _length = 0;
        return this;
      },
      empty: function() { return _length === 0; },
      full:  function() { return _length === _capacity; },
      front: function() { if(_length === 0) return undefined; else return _buffer[_first]; },
      back: function() { if(_length === 0) return undefined; else return _buffer[_last()]; },
      at: function(index) { index = Number(index) | 0; if(index < 0) index = _length + index; if(index < 0 || index >= _length) return undefined; else return _buffer[_wrap(_first + index)]; },
      push: function(value) { if(_length === _capacity) this.shift(); _buffer[_wrap(_first + _length)] = value; _length++; return _length; },
      pop: function() { if(_length === 0) return undefined; else { var index = _last(); var value = _buffer[index]; _clearIndex(index); _length--; return value; } },
      shift: function() { if(_length === 0) return undefined; else { var value = _buffer[_first]; _clearIndex(_first); _first = _wrap(_first + 1); _length--; return value;} },
      unshift: function(value) { if(_length === _capacity) this.pop(); _first = _wrap(_first - 1); _buffer[_first] = value; _length++; return _length; },

      // Historical helper used as a delay line: insert newest value at the front and discard the oldest value when the buffer is full.
      delay: function(value) { return this.unshift(value); },
      resize: function(newCapacity)
      {
        newCapacity = Number(newCapacity) | 0;
        if(newCapacity < 1) newCapacity = 1;
        if(newCapacity === _capacity) return this;

        var values = _toArray();

        _capacity = newCapacity;
        _buffer = _newBuffer(_capacity);
        _first = 0;
        _length = 0;

        return this.fromArray(values);
      },
      fromArray: function(records)
      {
        this.clear();

        if(!records) return this;
        if(typeof records.length != "number") return this;

        var start = Math.max(0,records.length - _capacity);
        for(var i = start; i < records.length; i++)
          this.push(records[i]);

        return this;
      },
      forEach: function(callback,thisArg)
      {
        if(typeof callback != "function") return this;

        for(var i = 0; i < _length; i++)
          callback.call(thisArg,_buffer[_wrap(_first + i)],i,this);

        return this;
      },
      slice: function(pos1,pos2) { return _toArray().slice(pos1,pos2); },
      toArray: function() { return _toArray(); },
      _last: function()   { if(_length === 0) return undefined; else return _last(); },
      _right: function()  { _first = _wrap(_first + 1); return _first; },
      _left: function()   { _first = _wrap(_first - 1); return _first; }
    };

    return api;
  }

  this.FIFO = function(length)
  {
    var pointer = 0, buffer = []; 
  
    return {
      get  : function(key)
      {
        if (key < 0) return buffer[pointer+key];
        else if (key === false) return buffer[pointer - 1];
        else return buffer[key];
      },
      push : function(item)
      {
        buffer[pointer] = item;
        pointer = (pointer + 1) % length;
        return item;
      },
      prev : function()
      {
        var tmp_pointer = (pointer - 1) % length;
        if (buffer[tmp_pointer]) { pointer = tmp_pointer; return buffer[pointer]; }
      },
      next : function()
      {
        if (buffer[pointer]) { pointer = (pointer + 1) % length; return buffer[pointer]; }
      }
    };
  };

  this.cloneJSON = function(obj)
  {
      return JSON.parse(JSON.stringify(obj));
  }


//   ██████  ██    ██ ██     ███████ ██    ██ ███    ██  ██████ ████████ ██  ██████  ███    ██ ███████ 
//  ██       ██    ██ ██     ██      ██    ██ ████   ██ ██         ██    ██ ██    ██ ████   ██ ██      
//  ██   ███ ██    ██ ██     █████   ██    ██ ██ ██  ██ ██         ██    ██ ██    ██ ██ ██  ██ ███████ 
//  ██    ██ ██    ██ ██     ██      ██    ██ ██  ██ ██ ██         ██    ██ ██    ██ ██  ██ ██      ██ 
//   ██████   ██████  ██     ██       ██████  ██   ████  ██████    ██    ██  ██████  ██   ████ ███████ 

  /////////////////////////////////
  // FIXED-COLUMN TEXT RENDERER  //
  /////////////////////////////////

  this.parseColumnSpec = function(spec, defaults)
  {
    defaults = defaults || {};
    var out = {};

    function put(k, v)
    {
      v = Number(v);
      if (!Number.isFinite(v)) return;
      out[String(k)] = v | 0;
    }

    for (var k in defaults) put(k, defaults[k]);

    if (spec == null || spec === "") return out;

    if (typeof spec === "object")
    {
      for (var kk in spec) put(kk, spec[kk]);
      return out;
    }

    var text = String(spec).trim();
    if (!text) return out;

    try
    {
      var jsonish = text;
      // Accept both JSON and compact object notation like {adr:0,code:6,lbl:16}.
      if (jsonish.charAt(0) === "{" && jsonish.indexOf('"') < 0)
        jsonish = jsonish.replace(/([A-Za-z_$][A-Za-z0-9_$-]*)\s*:/g, '"$1":');
      var obj = JSON.parse(jsonish);
      for (var j in obj) put(j, obj[j]);
      return out;
    }
    catch (_ignore) {}

    var re = /([A-Za-z_$][A-Za-z0-9_$-]*)\s*[:=]\s*(-?\d+)/g, m;
    while ((m = re.exec(text))) put(m[1], m[2]);
    return out;
  };

  this.textTableClip = function(text, width, ellipsis)
  {
    text = String(text == null ? "" : text);
    ellipsis = ellipsis || "…";
    if (width == null || !Number.isFinite(Number(width)) || Number(width) < 0) return text;
    width = Number(width) | 0;
    if (width === 0) return "";
    if (text.length <= width) return text;
    if (width <= ellipsis.length) return ellipsis.substring(0, width);
    return text.substring(0, width - ellipsis.length) + ellipsis;
  };

  this.renderTextTableRows = function(rows, columnSpec, options)
  {
    options = options || {};
    rows = rows || [];
    var ellipsis = options.ellipsis || "…";
    var trimRight = options.trimRight !== false;
    var singleColumnRaw = options.singleColumnRaw !== false;
    var defaults = options.defaults || {};
    var spec = this.parseColumnSpec(columnSpec, defaults);
    var order = (options.order || Object.keys(spec)).slice();

    // Keep only configured keys and sort them by their start column. Ties keep order[] priority.
    order = order.filter(function(k) { return spec[k] != null; });
    order.sort(function(a, b) {
      var d = spec[a] - spec[b];
      return d || ((options.order || []).indexOf(a) - (options.order || []).indexOf(b));
    });

    function rowToLine(row)
    {
      row = row || {};
      var nonEmpty = [];
      for (var i = 0; i < order.length; i++)
      {
        var key = order[i];
        var val = row[key];
        if (val != null && String(val) !== "") nonEmpty.push(key);
      }

      // UX rule for comment-only or otherwise single-field rows: print at column 0.
      if (singleColumnRaw && nonEmpty.length === 1)
        return String(row[nonEmpty[0]]);

      var line = "";
      for (var c = 0; c < order.length; c++)
      {
        var key = order[c];
        var text = row[key];
        if (text == null || String(text) === "") continue;
        var col = Number(spec[key]) | 0;
        var nextKey = null;
        for (var n = c + 1; n < order.length; n++)
        {
          if (spec[order[n]] > col) { nextKey = order[n]; break; }
        }
        var width = nextKey == null ? undefined : (Number(spec[nextKey]) - col);
        text = this.textTableClip(text, width, ellipsis);
        if (line.length < col) line = line + " ".repeat(col - line.length);
        if (line.length > col)
        {
          // Preserve an already-written overflowing field; move this field just after it.
          // Properly configured columns should not hit this path because clipping happens above.
          line += " ";
        }
        line += text;
      }
      return trimRight ? line.replace(/\s+$/, "") : line;
    }

    var out = [];
    for (var r = 0; r < rows.length; r++) out.push(rowToLine.call(this, rows[r]));
    return out;
  };

  this.renderTextTable = function(rows, columnSpec, options)
  {
    return this.renderTextTableRows(rows, columnSpec, options).join((options && options.lineBreak) || "\n");
  };


// Interactive JSON pretty printer, adapted from the JSON.prettify pattern used in AsciiCAD_CMD.js.
this.JSONprettify = function makeInteractiveJson(mountEl, boundaryStyles, indent)
{
    if (!mountEl) throw new Error("mountEl is required");
    indent = indent || 2;
    var jsonStr = mountEl.textContent;

    var styleMap = Array.isArray(boundaryStyles)
        ? Object.fromEntries(boundaryStyles)
        : (boundaryStyles || {});

    var openToKey = {};
    var closeToKey = {};
    Object.keys(styleMap).forEach(function (pairKey) {
        if (typeof pairKey !== "string" || pairKey.length !== 2) return;
        openToKey[pairKey.charAt(0)] = pairKey;
        closeToKey[pairKey.charAt(1)] = pairKey;
    });

    var pretty;
    try {
        pretty = prettyJsonAllman(JSON.parse(jsonStr), indent);
    } catch (e) {
        var fallback = document.createElement("pre");
        fallback.className = "json-view";
        fallback.textContent = jsonStr;
        mountEl.replaceChildren(fallback);
        return fallback;
    }

    var root = document.createElement("pre");
    root.className = "json-view";
    var stacks = {};
    var nextPairId = 1;
    var frag = document.createDocumentFragment();

    function appendText(text) {
        if (text) frag.appendChild(document.createTextNode(text));
    }

    function appendBoundarySpan(ch, pairKey, pairId) {
        var sp = document.createElement("span");
        sp.className = "json-boundary";
        sp.textContent = ch;
        sp.dataset.pair = String(pairId);
        if (styleMap[pairKey]) sp.setAttribute("style", styleMap[pairKey]);
        frag.appendChild(sp);
        return sp;
    }

    var i = 0;
    while (i < pretty.length) {
        var ch = pretty.charAt(i);

        if (openToKey[ch]) {
            var openPairKey = openToKey[ch];
            var pairId = nextPairId++;
            appendBoundarySpan(ch, openPairKey, pairId);
            if (!stacks[openPairKey]) stacks[openPairKey] = [];
            stacks[openPairKey].push(pairId);
            i++;
            continue;
        }

        if (closeToKey[ch]) {
            var closePairKey = closeToKey[ch];
            var stack = stacks[closePairKey];
            if (stack && stack.length) appendBoundarySpan(ch, closePairKey, stack.pop());
            else appendText(ch);
            i++;
            continue;
        }

        // Light token coloring on top of the boundary-pair highlighting.
        var rest = pretty.substring(i);
        var m;
        if ((m = rest.match(/^\s+|^[:,]/))) {
            appendText(m[0]);
            i += m[0].length;
            continue;
        }
        if ((m = rest.match(/^"(?:\\.|[^"\\])*"(?=\s*:)/))) {
            appendClassed(m[0], "json-key");
            i += m[0].length;
            continue;
        }
        if ((m = rest.match(/^"(?:\\.|[^"\\])*"/))) {
            appendClassed(m[0], "json-string");
            i += m[0].length;
            continue;
        }
        if ((m = rest.match(/^-?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?/))) {
            appendClassed(m[0], "json-number");
            i += m[0].length;
            continue;
        }
        if ((m = rest.match(/^(true|false)\b/))) {
            appendClassed(m[0], "json-boolean");
            i += m[0].length;
            continue;
        }
        if ((m = rest.match(/^null\b/))) {
            appendClassed(m[0], "json-null");
            i += m[0].length;
            continue;
        }

        appendText(ch);
        i++;
    }

    function appendClassed(text, className) {
        var sp = document.createElement("span");
        sp.className = className;
        sp.textContent = text;
        frag.appendChild(sp);
    }

    root.appendChild(frag);
    mountEl.replaceChildren(root);

    var activePair = null;
    function cssEscape(s) {
        if (window.CSS && typeof window.CSS.escape === "function") return window.CSS.escape(String(s));
        return String(s).replace(/[^a-zA-Z0-9_-]/g, "\\$&");
    }
    function setActive(pairId) {
        if (activePair === pairId) return;
        clearActive();
        activePair = pairId;
        root.querySelectorAll('.json-boundary[data-pair="' + cssEscape(pairId) + '"]').forEach(function (el) {
            el.classList.add("active");
        });
    }
    function clearActive() {
        if (activePair == null) return;
        root.querySelectorAll('.json-boundary[data-pair="' + cssEscape(activePair) + '"]').forEach(function (el) {
            el.classList.remove("active");
        });
        activePair = null;
    }

    root.addEventListener("mousemove", function (e) {
        var b = e.target.closest(".json-boundary");
        if (!b || !root.contains(b)) { clearActive(); return; }
        setActive(b.dataset.pair);
    });
    root.addEventListener("mouseleave", clearActive);
    return root;
};

function prettyJsonAllman(value, indent) {
    indent = indent || 2;
    var obj = (typeof value === "string") ? JSON.parse(value) : value;
    var s = JSON.stringify(obj, null, indent);
    s = s.replace(/^(\s*)"([^"]+)"\s*:\s*([\{\[])([\}\]])?\s*(,?)\s*$/gm,
        function (_m, ws, key, open, maybeClose, comma) {
            // Keep empty arrays/objects compact: "tag": [] and "sym": {}.
            if (maybeClose) return ws + '"' + key + '": ' + open + maybeClose + comma;
            // For non-empty object/array values, keep the existing Allman-style key break.
            return ws + '"' + key + '":\n' + ws + open;
        }
    );
    return s;
}

  ///////////////////////////////////
  // ASCII / UTF-8 TEXT GRID       //
  ///////////////////////////////////

  this.ASCII_GRID = function(cols,rows,fill)
  {
    const COLS = Math.max(1,Number(cols) || 1);
    const ROWS = Math.max(1,Number(rows) || 1);
    const FILL = (fill == null ? " " : String(fill)).charAt(0) || " ";
    const ascii = [];
 
    this.cols = COLS;
    this.rows = ROWS;

    this.BOX_SINGLE = { tl:"┌", tr:"┐", bl:"└", br:"┘", h:"─", v:"│" };
    this.BOX_FAT    = { tl:"┏", tr:"┓", bl:"┗", br:"┛", h:"━", v:"┃" };
    this.BOX_DOUBLE = { tl:"╔", tr:"╗", bl:"╚", br:"╝", h:"═", v:"║" };
    this._currentStroke = [];
    this.undoStack = [];

    for(var r=0;r<ROWS;r++)
    {
      var row = [];
      for(var c=0;c<COLS;c++) row.push(FILL);
      ascii.push(row);
    }

    this.clear = function(ch)
    {
      ch = (ch == null ? FILL : String(ch).charAt(0)) || " ";

      this._currentStroke = [];
      for(var c=0;c<COLS;c++)
        for(var r=0;r<ROWS;r++)
        {
          if(ascii[r][c]!=ch)
          {
            const cell = {"r":r,"c":c};
            const op   = {"ch":ch,"type":"place"};
            this.applyOpAtCell?.( cell , op ) ?? {};           // display character on grid & build undo buffer
          }
        }
      this.pushStrokeIfNonEmpty?.(this._currentStroke) ?? {};   // commit undo buffer


      return this;
    };

    this.getCharAtCell  = function(r, c) { return ascii[r][c] }
    this.drawCharAtCell = function(r, c, ch) { ascii[r][c] = ch; }

    /*
     * Visual-layer adapter for RetroAppleJS.
     * This is the hook AsciiCAD uses to update the grid and build undo data.
     */
    this.applyOpAtCell = function(cell,op)
     {
        if(!cell || cell.r < 0 || cell.r >= ROWS || cell.c < 0 || cell.c >= COLS) return;
      const prev = ascii[cell.r][cell.c];
      const next = (op.type === "place") ? op.ch : FILL;
      if (prev === next) return;

      this._currentStroke.push({ r: cell.r, c: cell.c, prev, next });
      ascii[cell.r][cell.c] = next;
    }

    this.pushStrokeIfNonEmpty = function(stroke)
    {
      if(stroke && stroke.length) this.undoStack.push(stroke.slice());
    }

    this.draw = function()
    {
      /* no-op: RetroAppleJS renders this text grid into a readonly textarea */
    }

    /*
     * AsciiCAD-compatible text placement.
     * Original API: cell(<c>,<r>,<string>)
     */
    this.cell = function(c, r, str)
    {
      if(r===undefined || c===undefined || str===undefined) return;  // safe escape if no arguments provided
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS)
        throw new Error("Position out of bounds. Valid: col[0-" + (COLS - 1) + "], row[0-" + (ROWS - 1) + "]");
 
      this._currentStroke = [];
      for(var i=0,dx=0;i<str.length;i++,dx++)
      {
        var op = {};
        op.ch    = str.charAt(i);  if(op.ch=="\n") { dx=-1; r++; continue; }
        op.type  = "place";
        var cell = {"r":r,"c":c+dx}
        if(cell.c < COLS)
          this.applyOpAtCell(cell,op);                   // display character on grid & push coordinate to currentStroke
      }
      this.pushStrokeIfNonEmpty(this._currentStroke);     // feed undo buffer
      return this;
    }

    /*
     * AsciiCAD-compatible box.
     * Original API: box(<c0>,<r0>,<c1>,<r1>, {kind:[boxStyle]})
     */
    this.box = function(c0,r0,c1,r1, modifiers)
    {
      //console.log("this.box("+c0+","+r0+","+c1+","+r1+","+JSON.stringify(modifiers)+")");

      if(c0===undefined || r0===undefined || c1===undefined || r1===undefined) return;  // safe escape if no arguments provided
      if(modifiers===undefined) var modifiers = {kind:{ h:'─', v:'│', tl:'┌', tr:'┐', bl:'└', br:'┘' }};
      const path = this.buildBoxPath( {"c":c0,"r":r0} , {"c":c1,"r":r1} , modifiers);

      // De-dup (corners overwrite edges)
      const m = new Map();
      for (const p of path)
      {
        if (p.r < 0 || p.r >= ROWS || p.c < 0 || p.c >= COLS) continue;
        m.set(p.r + ',' + p.c, p.ch);
      }

      this._currentStroke = [];
      for (const [key, ch] of m) 
      {
        const [r, c] = key.split(',').map(Number);
        const cell = {"r":r,"c":c};
        const op = {"ch":ch,"type":"place"};
        this.applyOpAtCell( cell , op );                     // display character on grid & build undo buffer
      }
      this.pushStrokeIfNonEmpty(this._currentStroke);   // commit undo buffer 
    }

    this.buildBoxPath = function(start, end, modifiers)
    {
      const style = modifiers.kind;
      const r0 = start.r, c0 = start.c;
      const r1 = end.r, c1 = end.c;

      const top   = Math.min(r0, r1);
      const bot   = Math.max(r0, r1);
      const left  = Math.min(c0, c1);
      const right = Math.max(c0, c1);

      const out = [];

      // Degenerate: a line or a point — we still draw something useful
      if (top === bot && left === right) {
        out.push({ r: top, c: left, ch: style.tl }); // or '+'; your call
        return out;
      }

      // Top edge
      for (let c = left + 1; c <= right - 1; c++) out.push({ r: top, c, ch: style.h });
      // Bottom edge
      if (bot !== top) {
        for (let c = left + 1; c <= right - 1; c++) out.push({ r: bot, c, ch: style.h });
      }

      // Left edge
      for (let r = top + 1; r <= bot - 1; r++) out.push({ r, c: left, ch: style.v });
      // Right edge
      if (right !== left) {
        for (let r = top + 1; r <= bot - 1; r++) out.push({ r, c: right, ch: style.v });
      }

      // Corners (only if box has width/height)
      out.push({ r: top, c: left, ch: style.tl });
      if (right !== left) out.push({ r: top, c: right, ch: style.tr });
      if (bot !== top) out.push({ r: bot, c: left, ch: style.bl });
      if (bot !== top && right !== left) out.push({ r: bot, c: right, ch: style.br });

      return out;
    }

    this.line = function(arg)
    {
      arg = arg || {};
      var path = arg.path || [];
      var k = arg.wire || this.BOX_SINGLE;

      function step(a,b) { return a < b ? 1 : (a > b ? -1 : 0); }

      var stroke = [];
      for(var i=1;i<path.length;i++)
      {
        var c0 = Number(path[i-1][0]), r0 = Number(path[i-1][1]);
        var c1 = Number(path[i][0]),   r1 = Number(path[i][1]);

        var dc = step(c0,c1);
        while(c0 != c1)
        {
          this.applyOpAtCell({c:c0,r:r0},{ch:k.h,type:"place"});
          c0 += dc;
        }

        var dr = step(r0,r1);
        while(r0 != r1)
        {
          this.applyOpAtCell({c:c0,r:r0},{ch:k.v,type:"place"});
          r0 += dr;
        }

        this.applyOpAtCell({c:c1,r:r1},{ch:(c0 == c1 ? k.v : k.h),type:"place"});
      }
      this.pushStrokeIfNonEmpty(this._currentStroke);

      return this;
    };

    this.toString = function()
    {
      return ascii.map(function(row){ return row.join("").replace(/\s+$/,""); }).join("\n");
    };
  };

  this.textGrid = function(cols,rows,fill)
  {
    return new this.ASCII_GRID(cols,rows,fill);
  };


  /////////////////////////////////
  // TAB SWITCHING / ANIMATION   //
  /////////////////////////////////

  this.TAB_TWEEN = function()
  {
    this.jobs = new WeakMap();

    this.ease = function(t)
    {
      /*
       * Small approximation of GSAP's default power1.out easing:
       * fast at the beginning, smooth near the end.
       */
      return 1 - Math.pow(1 - t,2);
    };

    this.to = function(el,duration,vars)
    {
      if(!el) return;

      duration = Math.max(0,Number(duration) || 0);
      vars = vars || {};

      var previous = this.jobs.get(el);
      if(previous) cancelAnimationFrame(previous);

      var start = performance.now();
      var from = {};
      var to = {};

      for(var prop in vars)
      {
        if(prop == "duration") continue;
        from[prop] = parseFloat(getComputedStyle(el)[prop]) || 0;
        to[prop] = parseFloat(vars[prop]) || 0;
      }

      var self = this;

      function step(now)
      {
        var t = duration <= 0 ? 1 : Math.min(1,(now - start) / (duration * 1000));
        var e = self.ease(t);

        for(var prop in to)
          el.style[prop] = (from[prop] + (to[prop] - from[prop]) * e) + "px";

        if(t < 1) self.jobs.set(el,requestAnimationFrame(step));
        else self.jobs.delete(el);
      }

      step(start);
    };
  }

  this.TAB_SWITCHER = function(arg)
  {
    arg = arg || {};

    this.menuID       = arg.menuID       || "#app ul";
    this.contentCL    = arg.contentCL    || ".tabs";
    this.defID        = arg.defID        || "";
    this.animDuration = arg.animDuration == null ? 0.1 : arg.animDuration;
    this.groups       = [];
    this.animator     = arg.animator || new _COM_this.TAB_TWEEN();
    this.readhash     = arg.readhash || function(event) {
      if(typeof event == "string") return event;
      if(event && typeof event.node == "string") return event.node;
      return location.hash.slice(1);
    };

    this.init = function()
    {
      this.initGroupsOnly();
      this.bindClicks();
      this.switchTab();
      return this;
    };

    this.initGroupsOnly = function()
    {
      var menus = document.querySelectorAll(this.menuID);
      this.groups = [];

      for(var i = 0; i < menus.length; i++)
      {
        var group = this.createGroup(menus[i],i);
        if(group) this.groups.push(group);
      }
    };

    this.createGroup = function(menuEl,index)
    {
      var links = [];

      for(var i = 0; i < menuEl.childNodes.length; i++)
        if(menuEl.childNodes[i].tagName == "A" && menuEl.childNodes[i].href !== undefined)
          links.push(menuEl.childNodes[i]);

      if(!links.length) return null;

      var focusEl = menuEl.querySelector(".tab_div_end") || menuEl.querySelector(".focus-el");
      var contentEl = this.findContentForMenu(menuEl);

      if(!focusEl || !contentEl) return null;

      menuEl.style.setProperty("--tab-count",String(links.length));

      /*
       * Keep the old second-slider markup inert.  The v42 implementation uses
       * one focus element per menu and moves it directly to the active link.
       */
      var focusEls = menuEl.querySelectorAll(".tab_div_end,.focus-el");
      for(var f = 0; f < focusEls.length; f++)
        if(focusEls[f] !== focusEl)
          focusEls[f].style.display = "none";

      var defaultLink = null;
      for(var d = 0; d < links.length; d++)
        if(this.defID && links[d].id == this.defID)
          defaultLink = links[d];

      if(!defaultLink) defaultLink = links[0];

      return {
        index: index,
        menuEl: menuEl,
        focusEl: focusEl,
        contentEl: contentEl,
        links: links,
        defaultLink: defaultLink
      };
    };

    this.findContentForMenu = function(menuEl)
    {
      var wrapper = menuEl.parentElement;
      var node = wrapper ? wrapper.nextElementSibling : null;

      while(node)
      {
        if(node.classList && node.classList.contains("tabs"))
          return node;
        node = node.nextElementSibling;
      }

      var parent = wrapper ? wrapper.parentElement : null;
      while(parent)
      {
        for(var i = 0; i < parent.children.length; i++)
          if(parent.children[i].classList && parent.children[i].classList.contains("tabs"))
            return parent.children[i];

        parent = parent.parentElement;
      }

      return null;
    };

    this.bindClicks = function()
    {
      var self = this;

      for(var i = 0; i < this.groups.length; i++)
      {
        for(var j = 0; j < this.groups[i].links.length; j++)
        {
          this.groups[i].links[j].onclick = function()
          {
            /*
             * The browser updates location.hash after this click.
             * setTimeout also handles clicks on the already-selected hash.
             */
            window.setTimeout(function(){ self.switchTab(); },0);
          };
        }
      }
    };

    this.cleanTabId = function(id)
    {
      id = String(id || "").replace(/^#/,"");
      if(id.indexOf("_") > 0) id = id.split("_")[0];
      return id;
    };

    this.linkTarget = function(link)
    {
      return link.hash ? link.hash.split("#")[1] : "";
    };

    this.findTargetLink = function(group,target)
    {
      if(target)
      {
        for(var i = 0; i < group.links.length; i++)
          if(this.linkTarget(group.links[i]) == target)
            return group.links[i];

        /*
         * Prefix match handles parent tabs when the hash points deeper:
         * #tab2-1 activates #tab2 in the parent group.
         */
        for(var j = 0; j < group.links.length; j++)
        {
          var linkId = this.linkTarget(group.links[j]);
          if(target.indexOf(linkId + "-") == 0)
            return group.links[j];
        }
      }

      return group.defaultLink;
    };

    this.switchTab = function(event)
    {
      if(!this.groups.length) this.initGroupsOnly();

      var target = this.cleanTabId(this.readhash(event));

      for(var i = 0; i < this.groups.length; i++)
      {
        var group = this.groups[i];
        var link = this.findTargetLink(group,target);

        if(link)
        {
          this.switchTabHeader(group,link);
          this.switchTabContent(group,this.linkTarget(link));
        }
      }
      if(_COM_this.POPUP && typeof(_COM_this.POPUP.syncScopes) == "function")
        _COM_this.POPUP.syncScopes();

      return true;
    };

    this.switchTabHeader = function(group,link)
    {
      var menuRect = group.menuEl.getBoundingClientRect();
      var linkRect = link.getBoundingClientRect();

      this.animator.to(group.focusEl,this.animDuration,{
        left:  linkRect.left - menuRect.left,
        width: linkRect.width
      });
    };

    this.switchTabContent = function(group,sel_id)
    {
      var node = group.contentEl.childNodes;

      for(var i = 0; i < node.length; i++)
      {
        if(!node[i].id || !node[i].classList) continue;
        if(node[i].id == sel_id) node[i].classList.add("active");
        else                     node[i].classList.remove("active");
      }
    };
  }

  this.tabSwitch = function(arg)
  {
    return new this.TAB_SWITCHER(arg || {});
  }


  /////// GUI FUNCTIONS ////////////////////////////////////////////////////////////////////////////////////////


  /////////////////////////////////////
  // WRITE VALUES TO ANY TAG ELEMENT //
  /////////////////////////////////////

  this.writeDisplay = function(n,v,f)
	{
		// n = el, v = value, f = extra HTML
		var obj,tagname,bAppend = typeof(f)!="undefined";
		if(document.getElementById) { obj=document.getElementById(n); tagname = obj.tagName.toUpperCase() }
		else if (document.all) { obj=document.all[n] }
		if(!obj) return;
    
		switch(tagname)
		{
			case "INPUT":
				switch(f)
				{
					case "beforebegin":obj.value += v; break; 				    // less common
					case "afterbegin": obj.value = v + obj.value; break;	// less common
					case "afterend":   obj.value = v + obj.value; break;
					case "beforeend":  obj.value += v; break;
					default:  		   obj.value = v;
				}
			break;
			default:
				if(bAppend) obj.insertAdjacentHTML(f,v);
				else obj.innerHTML=v;
		}
	}

  this.POPUP = {
    create: function(target_id) 
    { 
      var obj = Object.create(this);
      obj.target_id = target_id;
      obj.id="";
      obj.states={};
      obj.rules={};
      obj.scopes={};
      this.el(obj.target_id.dest).innerHTML = obj.target_html();
      return obj 
    },
    id:"",
    states:{},
    rules:{},
    scopes:{},
    target_id:{"html":"COM_popup","html_txt":"COM_popup_text","class":"appbut","float":false},
    target_html:function(){return "<div class=appbox id=\""+this.target_id.html+"\" style=\""+(this.target_id.float?"position: absolute; z-index: 3; left: 0px; top: 120px;":"")+"\" hidden=\"\"><div id=\""+this.target_id.html_txt+"\"></div></div>"},
    target_btn:function(arg){return "<div class=\"appbut\" onclick=\"oCOM.POPUP.toggle('"+this.target_id.html+"');document.getElementById('"+this.target_id.html_txt+"').innerHTML='';"+(arg===undefined?"":arg.onclick)+"\" style=\"text-align:center;float:right;\">x</div>"},
    el: function(id) { return document.getElementById(id) },
    addRule: function(id,function_obj) { this.rules[id] = function_obj },
    runRule: function(id) { this.id = id; this.rules[id](this) },
    set_state: function(id,val) { this.states[id] = val; this.syncScope(id); },    
    get_state: function(id){ return this.states[id]===undefined?this.el(id).classList.item(1):this.states[id]},
    update_state: function(id,el){ this.states[id] = el.hidden },

    addScope: function(id,owner_id)
    {
      this.scopes[id] = owner_id;

      var el = this.el(id);
      if(el && this.states[id]===undefined)
        this.states[id] = !!el.hidden;

      this.syncScope(id);
    },
    scopeActive: function(owner_id)
    {
      var owner = this.el(owner_id);
      if(!owner || owner.hidden) return false;

      /*
       * A popupHost can be visible itself while its top-level tab is inactive.
       * Find the direct child of a .tabs container and require its active class.
       */
      var node = owner;
      while(node && node.parentElement)
      {
        if(node.hidden) return false;
        if(node.parentElement.classList &&
           node.parentElement.classList.contains("tabs"))
          return node.classList.contains("active");

        node = node.parentElement;
      }

      return true;
    },
    syncScope: function(id)
    {
      var owner_id = this.scopes[id];
      if(owner_id===undefined) return this.el(id);

      var el = this.el(id);
      if(!el) return null;

      if(this.states[id]===undefined)
        this.states[id] = !!el.hidden;

      /*
       * states[id] is the user's requested state.
       * el.hidden may additionally be forced while the owner toolbox/tab is
       * inactive, without overwriting that requested state.
       */
      el.hidden = !!this.states[id] || !this.scopeActive(owner_id);
      return el;
    },
    syncScopes: function()
    {
      for(var id in this.scopes)
        if(Object.prototype.hasOwnProperty.call(this.scopes,id))
          this.syncScope(id);
    },
    on: function(id)
    { var el = this.el(id);
      if(!el) return null;
      this.states[id] = false; el.hidden = false; this.syncScopes(); return el;
    },
    off: function(id)
    { var el = this.el(id);
      if(!el) return null;
      this.states[id] = true; el.hidden = true; this.syncScopes(); return el;
    },
    toggle: function(id)
    {
      var el = this.el(id);
      if(!el) return null;

      /*
       * A scoped popup may be physically hidden because its owner is inactive
       * while remaining logically open. Toggle that logical state.
       */
      var hidden = this.scopes[id]!==undefined && this.states[id]!==undefined
          ? !!this.states[id]
          : !!el.hidden;

      this.states[id] = !hidden;
      el.hidden = this.states[id];
      this.syncScopes();
      return el;
    },

    title_body_html: function(title_html, body_html, body_id, body_class)
    {
        return ""
            +"<div class='com_popup_title'>"
                +title_html
            +"</div>"
            +"<div"
                +(body_id ? " id='"+body_id+"'" : "")
                +" class='"+(body_class || "com_popup_body com_scroll_xy")+"'"
            +">"
                +body_html
            +"</div>";
    },
    get_class: function(el,idx) { return el.classList.item(idx===undefined?0:idx) },
    set_class: function(el,class1,class2,bool)
    {
      el.hidden = bool;
      if(bool) {el.classList.replace(class2,class1);this.states[el.id]=class1}
      else {el.classList.replace(class1,class2);this.states[el.id]=class2}
      //if(bool) {el.classList.remove(class2);el.classList.add(class1);this.states[el.id]=class1}
      //else {el.classList.remove(class1);el.classList.add(class2);this.states[el.id]=class2}
    },
    toggle_class: function(el,class1,class2)
    {
      this.toggle(el.id);
      this.set_class(el,class1,class2,el.hidden);
    },
    wipe: function()
    {
       document.getElementById(this.target_id.html_txt).innerHTML = "";
    },
    html: function(html,ttl)
    {
      var e = oCOM.POPUP.toggle(this.target_id.html);
      if(e==null) return null;
      if(html==null) e.hidden = true;
      if(ttl) { setTimeout( COM_PopupHTML,ttl*1000 ); e.hidden = false };
      document.getElementById(this.target_id.html_txt).innerHTML += !e.hidden?(html+"<br>"):"";
    }
  }
 
  this.GetHTTP = function(url,responsetype,callback_function,arg,error_callback)
  {
    // random value (workaround to avoid caching)
    var r = ""; //"?"+btoa(Math.round(Math.random(1)*6*6*6)+"").replace(new RegExp("=","g"),"");
    const xhttp = new XMLHttpRequest();
    xhttp.responseType = responsetype;    // check: https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest/responseType
    xhttp["arg"] = arg;
    xhttp.onload = callback_function;
    if(typeof error_callback=="function")
    {
      xhttp.onerror = error_callback;
      xhttp.ontimeout = error_callback;
    }
    xhttp.open("GET", url+r);
    xhttp.send();
  }


  /*
   * Shared GitHub-backed catalog browser.
   *
   * Consumers provide only the repository/path plus adapter callbacks.  The
   * directory request/cache, parent navigation and Name/Size rendering live
   * here so Disk II, Assembler and future catalog users do not duplicate it.
   */
  this.CATALOG = {
    cache:{},
    instances:{},

    create:function(cfg)
    {
      cfg = Object.assign({
         id:"catalog"
        ,popupID:null
        ,containerID:null // Optional inline host; default remains a popup.
        ,title:"CATALOG"
        ,owner:""
        ,repo:""
        ,ref:"main"
        ,basepath:""
        ,path:""
        ,fileIcon:"fa fa-file"
        ,popupStyle:"position:absolute;z-index:3;left:800px;top:32px;width:450px;height:450px;text-align:left;padding:0px;margin:0px"
      },cfg || {});

      cfg.popupID = cfg.popupID || (cfg.id + "_popup");

      var inst = {
         id:cfg.id
        ,cfg:cfg
        ,arg:{
             id:cfg.id
            ,owner:cfg.owner
            ,repo:cfg.repo
            ,ref:cfg.ref
            ,basepath:cfg.basepath
            ,path:cfg.path || cfg.basepath
         }
      };

      inst.open = function(arg) { return _COM_this.CATALOG.open(inst.id,arg); };
      inst.render = function(arg) { return _COM_this.CATALOG.render(inst.id,arg); };
      inst.close = function() { return _COM_this.CATALOG.close(inst.id); };

      this.instances[inst.id] = inst;
      return inst;
    },

    ensurePopup:function(popupID,cssText)
    {
      var popup = document.getElementById(popupID);
      if(popup) return popup;

      popup = document.createElement("div");
      popup.id = popupID;
      popup.hidden = true;
      popup.className = "appbox com_popup_frame";
      popup.style.cssText = cssText ||
        "position:absolute;z-index:3;left:800px;top:32px;width:450px;height:450px;text-align:left;padding:0px;margin:0px";
      document.body.appendChild(popup);
      return popup;
    },

    githubContentsURL:function(arg)
    {
      arg = arg || {};
      var ref = arg.ref || "main";
      var path = arg.path || "";
      return "https://api.github.com/repos/"
        + arg.owner + "/" + arg.repo + "/contents/" + path
        + "?ref=" + encodeURIComponent(ref);
    },

    githubRawURL:function(arg)
    {
      arg = arg || {};
      var ref = arg.ref || "main";
      var rawPath = String(arg.path || "")
        .split("/")
        .map(function(p){ return encodeURIComponent(p); })
        .join("/");

      return "https://raw.githubusercontent.com/"
        + arg.owner + "/" + arg.repo + "/"
        + encodeURIComponent(ref) + "/" + rawPath;
    },

    isRateLimitResponse:function(xhr)
    {
      if(!xhr) return false;

      var status = Number(xhr.status);
      var remaining = "", retryAfter = "";
      try
      {
        remaining = xhr.getResponseHeader("x-ratelimit-remaining") || "";
        retryAfter = xhr.getResponseHeader("retry-after") || "";
      }
      catch(e) {}

      if(remaining == "0") return true;
      if(status != 403 && status != 429) return false;

      var message = String(xhr.responseText || xhr.response || "");
      try
      {
        var json = JSON.parse(message);
        if(json && json.message) message = json.message;
      }
      catch(e) {}

      return retryAfter != "" || /rate\s+limit/i.test(message);
    },

    isOffline:function()
    {
      return typeof navigator != "undefined" && navigator.onLine === false;
    },

    offlineDirectory:function(table,url)
    {
      if(!table) return null;

      var entry = table[url];
      if(entry === undefined) return null;

      if(Array.isArray(entry))
        return {list:_COM_this.cloneJSON(entry)};

      return {
         list:_COM_this.cloneJSON(entry.list || [])
        ,arg:entry.arg === undefined ? undefined : _COM_this.cloneJSON(entry.arg)
      };
    },

    offlineData:function(table,arg,fullPath,output)
    {
      if(!table) return null;

      arg = arg || {};
      var rec = table[arg.path] || table[arg.name] || table[fullPath];
      if(rec === undefined) return null;

      return _COM_this.decodeDataRecord(rec,output);
    },

    pack:function(arg)
    {
      return encodeURIComponent(JSON.stringify(arg || {}));
    },

    unpack:function(txt)
    {
      try { return JSON.parse(decodeURIComponent(String(txt || ""))); }
      catch(e) { return {}; }
    },

    open:function(id,arg)
    {
      var inst = this.instances[id];
      if(!inst) return false;
      if(inst.cfg.containerID)
      {
        var host=document.getElementById(inst.cfg.containerID);
        if(!host) return false;
        host.hidden=false;
      }
      else
      {
        this.ensurePopup(inst.cfg.popupID,inst.cfg.popupStyle);
        oCOM.POPUP.on(inst.cfg.popupID);
      }
      return this.render(id,arg);
    },

    close:function(id)
    {
      var inst = this.instances[id];
      if(!inst) return false;
      if(inst.cfg.containerID)
      {
        var host=document.getElementById(inst.cfg.containerID);
        if(host) host.hidden=true;
      }
      else oCOM.POPUP.off(inst.cfg.popupID);
      if(typeof inst.cfg.onClose==="function") inst.cfg.onClose(inst);
      return true;
    },

    navigate:function(id,packedArg)
    {
      return this.render(id,this.unpack(packedArg));
    },

    select:function(id,packedArg)
    {
      var inst = this.instances[id];
      if(!inst) return false;
      var arg = this.unpack(packedArg);
      if(typeof inst.cfg.onFile == "function") return inst.cfg.onFile(arg,inst);
      return false;
    },

    render:function(id,arg)
    {
      var inst = this.instances[id];
      if(!inst) return false;

      arg = Object.assign({},inst.arg,arg || {});
      arg.id = inst.id;
      arg.owner = arg.owner || inst.cfg.owner;
      arg.repo = arg.repo || inst.cfg.repo;
      arg.ref = arg.ref || inst.cfg.ref || "main";
      arg.basepath = arg.basepath || inst.cfg.basepath || "";
      arg.path = arg.path || arg.basepath;
      inst.arg = Object.assign({},arg);

      if(inst.cfg.containerID)
      {
        if(!document.getElementById(inst.cfg.containerID)) return false;
      }
      else this.ensurePopup(inst.cfg.popupID,inst.cfg.popupStyle);
      if(typeof inst.cfg.onNavigate == "function") inst.cfg.onNavigate(Object.assign({},arg),inst);

      var self = this;
      return this.list(inst,arg,function(err,list,resolvedArg)
      {
        if(err)
        {
          if(typeof inst.cfg.onError == "function") inst.cfg.onError(err,inst);
          else console.warn("Catalog directory listing failed",err);
          return false;
        }
        self.renderList(inst,list,resolvedArg);
      });
    },

    list:function(inst,arg,callback)
    {
      var self = this;
      var url = this.githubContentsURL(arg);

      function useFallback(reason)
      {
        if(typeof inst.cfg.offlineProvider != "function") return false;
        delete self.cache[url];
        var offline = inst.cfg.offlineProvider(url,Object.assign({},arg),reason);
        if(!offline) return false;
        callback(null,offline.list || offline,offline.arg || arg);
        return true;
      }

      // Cards with embedded catalogs can opt in to a network-free default.
      // navigator.onLine is unreliable (notably under file://), so the
      // local catalog must be selected before even creating an XHR.
      if(inst.cfg.offlineFirst===true && arg.source!=="github")
      {
        if(useFallback("embedded catalog preferred")) return true;
      }

      if(this.isOffline())
      {
        if(useFallback("navigator.onLine=false")) return true;
        callback({
           status:0
          ,message:"Offline: no embedded catalog data for " + String(arg.path || "")
          ,url:url
        });
        return false;
      }

      if(this.cache[url] !== undefined)
      {
        var cached = this.cache[url];
        callback(null,cached.list,Object.assign({},arg));
        return true;
      }

      oCOM.GetHTTP(url,"text",function()
      {
        if(this.status != 200)
        {
          if(Number(this.status)==0 && useFallback("network error (HTTP 0)")) return;
          if(self.isRateLimitResponse(this) && useFallback("GitHub API rate limit (HTTP " + this.status + ")")) return;
          callback({status:this.status,message:this.responseText || this.response,url:url});
          return;
        }

        try
        {
          var json = JSON.parse(this.responseText || this.response);
          if(!Array.isArray(json)) throw new Error("GitHub contents response is not a directory listing");

          var list = json.map(function(e)
          {
            return {
               name:e.name
              ,path:e.path
              ,type:e.type
              ,size:e.size
              ,download_url:e.download_url
              ,html_url:e.html_url
            };
          });

          self.cache[url] = {list:list};
          callback(null,list,Object.assign({},arg));
        }
        catch(e)
        {
          callback({status:this.status,message:e.message,url:url});
        }
      },null,function()
      {
        if(useFallback("network error")) return;
        callback({
           status:this.status || 0
          ,message:"Network error"
          ,url:url
        });


      });

      return true;
    },

    renderList:function(inst,list,arg)
    {
      var cfg = inst.cfg;
      if(typeof cfg.filter == "function") list = list.filter(cfg.filter);

      var dirs = list.filter(function(e){ return e.type == "dir"; });
      var files = list.filter(function(e){ return e.type == "file"; });
      var rows = dirs.concat(files);
      var html = "";

      if(arg.path != arg.basepath)
      {
        var parentArg = Object.assign({},arg);
        var parent = String(arg.path || "").split("/");
        parent.pop();
        parentArg.path = parent.join("/") || arg.basepath;
        if(arg.basepath && parentArg.path.indexOf(arg.basepath) !== 0) parentArg.path = arg.basepath;

        // Keep the parent action and path display in the same directory header.
        // Strip only the first repository root directory (e.g. disks), preserving
        // the complete user-facing path: Experiments ← Vaporlock.
        var pathParts = String(arg.path || "").split("/").filter(Boolean);
        var visibleParts = pathParts.slice(1);
        var breadcrumb = visibleParts.map(function(part)
        {
          return _COM_this.escapeHTML(part);
        }).join(' <i class="fa fa-arrow-left" aria-hidden="true" style="font-size:0.8em;margin:0 5px;"></i> ');

        html += '<div style="display:flex;align-items:center;gap:8px;min-width:0;">'
          + '<div class="appbut" style="width:25px;flex:0 0 25px;cursor:pointer" title="Parent directory"'
          + ' data-cat-action="navigate" data-cat-arg="' + this.pack(parentArg) + '">'
          + '<i class="fa fa-arrow-alt-circle-up"></i></div>'
          + '<div style="min-width:0;overflow-wrap:anywhere;color:black;" title="' 
          + _COM_this.escapeHTML(visibleParts.join(" / ")) + '">'
          + breadcrumb + '</div></div>';
      }

      html += '<div style="margin-top:6px;"><table style="width:100%;border-collapse:collapse;font-size:11px;">'
        + '<tr><th style="text-align:left;padding:2px 4px;">Name</th>'
        + '<th style="text-align:left;padding:2px 4px;">Size</th></tr>';

      for(var i=0;i<rows.length;i++)
      {
        var row = rows[i];
        var isDir = row.type == "dir";
        var nextArg = Object.assign({},arg,row,{path:row.path});
        var packed = this.pack(nextArg);
        var icon = isDir ? "fa fa-folder" : cfg.fileIcon;
        var action = isDir ? "navigate" : "select";

        html += '<tr>'
          + '<td style="text-align:left;vertical-align:top;border-top:1px solid #888;padding:2px 4px;">'
          + '<div style="cursor:pointer" data-cat-action="' + action + '" data-cat-arg="' + packed + '">'
          + '<i class="' + icon + '"></i> ' + _COM_this.escapeHTML(row.name) + '</div></td>'
          + '<td style="text-align:left;vertical-align:top;border-top:1px solid #888;padding:2px 4px;">'
          + _COM_this.escapeHTML(isDir ? "-" : row.size) + '</td></tr>';
      }
      html += '</table></div>';

      var title = typeof cfg.titleHTML == "function"
        ? cfg.titleHTML(inst,arg)
        : "<span>" + _COM_this.escapeHTML(cfg.title || "CATALOG") + "</span>";

      title = '<div style="display:flex;align-items:center;gap:6px;width:100%;min-width:0;">'
        + title
        + '<span style="flex:1 1 auto;"></span>'
        + '<div class="appbut" data-cat-close="1"'
        + ' style="text-align:center;flex:0 0 auto;">x</div>'
        + '</div>';

      var popup = cfg.containerID
        ? document.getElementById(cfg.containerID)
        : this.ensurePopup(cfg.popupID,cfg.popupStyle);
      if(!popup) return false;
      popup.innerHTML = oCOM.POPUP.title_body_html(
         title
        ,html
        ,inst.id + "_body"
        ,"com_popup_body com_scroll_xy"
      );

      var body = document.getElementById(inst.id + "_body");
      if(body)
      {
        body.onclick = function(ev)
        {
          var el = ev.target && ev.target.closest ? ev.target.closest("[data-cat-action]") : null;
          if(!el || !body.contains(el)) return;
          var action = el.getAttribute("data-cat-action");
          var packedArg = el.getAttribute("data-cat-arg") || "";
          if(action == "navigate") oCOM.CATALOG.navigate(inst.id,packedArg);
          else if(action == "select") oCOM.CATALOG.select(inst.id,packedArg);
        };
      }

      var close = popup.querySelector("[data-cat-close='1']");
      if(close) close.onclick = function(ev){ ev.stopPropagation(); oCOM.CATALOG.close(inst.id); };
      return true;
    }
  };

  this.Download = function(fileName, data)
  {
    if(data.length===undefined) return;

    var ui8 = new Uint8Array(data.length);
    for(var i=0;i<data.length;i++)
      ui8[i] = data[i];
    var url, mimeType = 'application/octet-stream';
    var blob = new Blob([ui8], {type: mimeType});
    var url = window.URL.createObjectURL(blob);

    console.log("downloadURL('"+url+"', '"+fileName+"')")
    downloadURL(url, fileName);
    setTimeout(function() {
      return window.URL.revokeObjectURL(url);
    }, 2000);
  }

  function downloadURL(data, fileName) {
    var a;
    a = document.createElement('a');
    a.href = data;
    a.download = fileName;
    document.body.appendChild(a);
    a.style = 'display: none';
    a.click();
    a.remove();
  };

  this.UploadData = new Array();
  this.Upload = function(elementId,callback)
  {
      this.UploadData = [];
      var file = document.getElementById(elementId).files[0];
      if (!file) return;
      oCOM.UploadName = file.name;

      this.fread = new FileReader();
      this.fread.readAsArrayBuffer(file);
      if(typeof(callback)!="function") callback = function() { alert("test") }; // override if needed
      else this.callback = callback;

      function handleEvent(obj)
      {
          return function(levent)
          {
            var data = new DataView(levent.target.result);
            var size = levent.target.result.byteLength;
            this.UploadData = Array(size);
            for (var i = 0; i < size; i++)
              obj.UploadData[i] = data.getUint8(i);
            obj.callback(obj.UploadData);
          }
      }
      this.fread.addEventListener('load',handleEvent(this));

  }
  


  this.roughSizeOfObject = function(object) 
  {
    const stack = [object];
    const seen  = new WeakSet();
    let bytes = 0;

    while (stack.length) 
    {
      const value = stack.pop();
      switch (typeof value) 
      {
        case 'boolean': bytes += 4; break;
        case 'string':  bytes += value.length * 2; break; // UTF-16 assumption
        case 'number':  bytes += 8; break;   // IEEE-754 double
        case 'bigint':  bytes += 8; break;   // very rough
        case 'symbol':
        case 'function':
        case 'undefined': break;
        case 'object':
            if (value === null) break;
            if (seen.has(value)) break;
            seen.add(value);
            bytes += 16;              // Count object overhead – completely engine-dependent

            // Handle Maps, Sets, etc.
            if (value instanceof Map)         { stack.push(...value.keys(), ...value.values()); break; }
            if (value instanceof Set)         { stack.push(...value.values()); break; }
            if (ArrayBuffer.isView(value))    { bytes += value.byteLength; break; }
            if (value instanceof ArrayBuffer) { bytes += value.byteLength; break; }

            // Walk own keys (including non-enumerable & symbols)
            for (const key of Reflect.ownKeys(value)) { bytes += key.toString().length * 2;  stack.push(value[key]);}
            break;
      }
    }
    return bytes;
  }


  this.SystemSelect = function(id,tab)
  {
    var def = _TABS[tab]["SYS"];
    var s = "<select onchange=\"document.getElementById('"+id+"').innerHTML=oCOM.onSystemSelect(this.value,'"+tab+"')\">";
    for(var i in _CFG_SYSCODE)
      if(i.charAt(0)!=="-")
        s+= "<option value='"+i+"' "+(i==def?"selected":"")+">"+_CFG_SYSCODE[i].Model+"</option>";
    return(s+"</select>");
  }

  this.onSystemSelect = function(val,tab)
  {
    _TABS[tab].SYS = val;

    var s = "";
    for(var i in _CFG_SYSCODE[val])
    {
      if(i!="Model" && i!="ROMS")
      {
        if(_CFG_SYSCODE[val][i] && _CFG_SYSCODE[val][i].split(",").length>1)
        {
          this.onSysOptionSelect(i,tab,0);
          var name = tab+"_"+i
          s+="<div style=display:flex;>"
          +i+":"
          +"<button onclick=oCOM.onSysOptionSelect('"+i+"','"+tab+"',-1)><i class='fa fa-arrow-alt-circle-left'></i></button>"
          +"<input name='"+name+"' value='"+_CFG_SYSCODE[val][i].split(",")[0]+"' size=7>"  // TODO NAVIGATE THROUGH OPTIONS
          +"<button onclick=oCOM.onSysOptionSelect('"+i+"','"+tab+"',1)><i class='fa fa-arrow-alt-circle-right'></i></button>"
          +"</div>"
        }
        else
          s+= i+":"+_CFG_SYSCODE[val][i]+"<br>";
      }
    }
    return s;
  }

  this.onSysOptionSelect = function(option,tab,up_dn)
  {
    var sys = _TABS[tab]["SYS"];
    var arr = _CFG_SYSCODE[sys][option].split(",");
    var idx = 0;
    if(typeof(_TABS[tab][option])!="undefined")
    {
      for(var i=0;i<arr.length;i++)
        if(arr[i]==_TABS[tab][option]) idx=i;
      idx += up_dn;
      if(idx<0) idx=arr.length-1;
      if(idx==arr.length) idx=0;
    }
    _TABS[tab][option] = arr[idx];
    var name = tab+"_"+option;
    var el = document.getElementsByName(name);
    if(el.length>0)
      el[0].value = arr[idx];

    //var el = el[0];
    //el.value = arr[idx]
    //.val.value = arr[idx];
    //alert("_TABS['"+tab+"']['"+option+"'] = '"+arr[idx]+"'");
  }

    /////////////////////
    // URL PARSER      //
    /////////////////////

  this.URL =
  {
    url:"",
    name:"",
    uri:{},
    hash:"",
    merge: function (_uri1,_uri2)
    {
      var _o = new Array();
      for(_i in _uri1)
        _o[_i] = _uri1[_i];
      for(_i in _uri2)
        _o[_i] = _uri2[_i]; 
      return _o[_i];
    },
    addURI: function (_uri2)
    {
      for(_i in _uri2)
        if(_uri2[_i])
          this.uri[_i] = _uri2[_i]; // add or override
        else
          delete this.uri[_i];
    },
    getURI: function ()
    {
      var _str = ""
      for(_i in this.uri)
      {
        if(this.uri[_i])
          _str += (_str?"&":"?") + _i + "=" + this.uri[_i];
      }
      return _str;
    },
    parse: function (_url)
    {
      var _ppos = _url.lastIndexOf("#");
      if(_ppos>0) { _url = _url.substring(0,_ppos); this.hash = _url.hash }
      var _urlarr = _url?_url.split("?"):new Array("","");
      var _urlargs = _urlarr[1]?_urlarr[1].split("&"):new Array(_urlarr[0],"");
      this.url = _urlarr[0];
      // Keep the original URL for existing callers and expose its filename separately.
      // Query arguments and fragments have already been removed above.
      this.name = this.url.substring(this.url.lastIndexOf("/") + 1);
  
      this.uri = {};
      for(var _i=0;_i<_urlargs.length;_i++)
      {
        if(!(_urlargs[_i]===undefined))
        {
          var a = _urlargs[_i].split("=");
          this.uri[ a[0] ] = a[1];
        }
      }
    }
  }

  /////////////////////
  // EVENT SEQUENCER //
  /////////////////////

  this.addToEventStack = function(event,func)
  {
    console.log("addToEventStack("+event+" "+func.name+")");
    if(o_event==null) var o_event = {};
    o_event[event] = window[event];
    if (typeof window[event] != "function") window[event] = func;
    else { window[event] = function() { if (o_event[event]) o_event[event](); func() } };
  }

    
  /////////////////////////////////
  // DASHBOARD REFRESH SEQUENCER //
  /////////////////////////////////

  // array of functions is called at the pace of EMU_DashboardRefresh_s = Dashboard updates per second   
  this.RefreshEvent_arr = {};
  this.bRefreshEvent = false;

  this.addRefreshEvent = function(func,name,active)
  {
    if(!this.RefreshEvent_arr[ name ]) console.log("addRefreshEvent("+name+")");
    else console.log("addRefreshEvent("+name+") -> already exists (no problem)");
    this.RefreshEvent_arr[ name ] = {"func":func,"active":active}
    this.checkActiveRefreshEvents();
  }

  this.toggleRefreshEvent = function(name)
  {
    if(!this.RefreshEvent_arr[name]) return false;
    this.RefreshEvent_arr[ name ].active = !this.RefreshEvent_arr[ name ].active;
    this.checkActiveRefreshEvents();
    return this.RefreshEvent_arr[ name ].active;
  }

  this.checkActiveRefreshEvents = function()
  {
    var bActive = false;      // if any of the events is active, keep bRefreshEvent = true 
    for(var _o in this.RefreshEvent_arr)
      if(this.RefreshEvent_arr[_o].active) bActive = true;
    this.bRefreshEvent = bActive;
  }

  this.enableRefreshEvent = function(name, active)
  {
    if(!this.RefreshEvent_arr[name]) return false;
    this.RefreshEvent_arr[name].active = !!active;
    this.checkActiveRefreshEvents();
    return this.RefreshEvent_arr[name].active;
  }
}

oCOM = new COM();

var oMEMGRID = new function()
{
  if(typeof(this.bDebug)=="undefined") this.bDebug = false;
  this.oCOM = new COM();

  const mem_gran = 8;  // block granularity in bits
  this.mem_gran = mem_gran;

  function grid_gran(cnf) { return cnf && cnf.mem_gran!==undefined ? cnf.mem_gran : mem_gran; }

  this.build_mem_map = function(layout,cnf)
  {
    var gran = grid_gran(cnf);
    var pages = cnf && cnf.mem_gran!==undefined
        ? (cnf.mem_pg || (cnf.mem_pg = {})) : this.mem_pg;
    for(var i in layout)
    {
      var a = i.split("-"); var b = [parseInt(a[0],16),parseInt(a[1],16),a[0].length];
      for(var addr=b[0],s="";addr<b[1];addr+=1<<gran)
      { 
        pages[addr>>gran] = layout[i][2];
        if(this.bDebug) console.log("mem_pg["+(addr>>gran)+"] = "+layout[i][2]);
        s += (addr>>gran)+"="+layout[i][2]+" ";
      }
      //console.log(a[0]+"-"+a[1]+" ("+s+")");
    }
  }

  this.mem_pg = new Array(0x10000>>mem_gran);

  this.line = function(start,len,step,digits)
  {
    var end = start+len*step;
    for(var j=start,a=[],ii=0;j<end;j+=step) a[ii++] = this.oCOM.getHexMulti(j,digits);
    return a;
  }

  this.conf_grid = {id_prefix:"m",digits:4};
  this.build_grid = function(start,len,step,cnf)
  {
    if(cnf===undefined) var cnf = this.conf_grid;
    var table_id = cnf.table_id===undefined ? cnf.id_prefix : cnf.table_id;
    var s = "<table class=gtable style='display:inline-block;' id='gtable_"+table_id+"'>\n";
    var end = start+len*step;
    for(var i=start;i!=end;i+=step)
      s += "<tr><td>"+this.oCOM.getHexMulti(i,cnf.digits)+"</td>"
              +"<td id='"+cnf.id_prefix+this.line(i,16,1<<grid_gran(cnf),cnf.digits).join("'></td><td id='"+cnf.id_prefix)+"'></td></tr>\n";
    return s+"</table>"
  }

  this.relabel_grid_rows = function(table_id, labels)
  {
    var tbl = document.getElementById("gtable_"+table_id);
    if(tbl==null) return;
    var rows = tbl.getElementsByTagName("tr");
    for(var i=0;i<rows.length && i<labels.length;i++)
      if(rows[i].cells.length>0)
        rows[i].cells[0].textContent = labels[i];
  }  

  this.paint_grid = function(layout,cnf)
  {
    var fix = this.conf_grid.id_prefix;
    if(cnf===undefined) cnf = this.conf_grid;
    fix = cnf.id_prefix;
    var gran = grid_gran(cnf);
    this.build_mem_map(layout,cnf);  // keep custom-resolution lookup local to this grid

    // PREPARE DISPLAY DATA
    var blk_col = {}, blk_txt = {} //, c = ""
    for(var i in layout)
    {
      var a = i.split("-"); var b = [parseInt(a[0],16),parseInt(a[1],16),a[0].length];
      for(var j=b[0];j<b[1];j+=1<<gran) // iterate through layout address range
      { //c += ("0000"+j.toString(16)).slice(-4).toUpperCase()+" "+blk[i][0]+"<br>";
        //var idx = ("0000"+j.toString(16)).slice(-4).toUpperCase();
        var idx = this.oCOM.getHexMulti(j,b[2]); // address index
        blk_col[idx] = layout[i][0];             // populate background colors (indexed by address)
        blk_txt[idx] = "$"+idx+" "+layout[i][1]; // populate popup texts (indexed by address)
        if(this.bDebug) console.log("blk_col["+idx+"] = "+layout[i][0]);
        if(this.bDebug) console.log("blk_txt["+idx+"] = $"+idx+" "+layout[i][1]);
      }
    }

    // PAINT GRID
    for(var i in layout)
    {
      var a = i.split("-");
      if(a.length==2)
      {
        var b = [parseInt(a[0],16),parseInt(a[1],16),a[0].length];
        for(var j=b[0];j<b[1];j+=1<<gran)
        {
          //var idx = ("000"+j.toString(16)).slice(-4).toUpperCase();
          var idx = this.oCOM.getHexMulti(j,b[2]);
          var el = document.getElementById(fix+idx);
          if(el!=null)
          {
            if(blk_col[idx].charAt(0)=="#" || blk_col[idx].substring(0,5)=="rgba(")
              el.style.backgroundColor = blk_col[idx];
            el.innerHTML = "<span class=gt>"+blk_txt[idx]+"</span>"
          }
        }
      }
    }
  }

  this.update_grid = function(mem_mon,cnf,bgcolor)
  {
    if(mem_mon===undefined || mem_mon==null) return;
    if(cnf===undefined) cnf = this.conf_grid;
    if(bgcolor===undefined) bgcolor = "#FFFFFF";

    var fix = cnf.id_prefix;
    var digits = cnf.digits===undefined ? this.conf_grid.digits : cnf.digits;

    for(var i in mem_mon)
    {
      if(!mem_mon[i]) continue;

      var addr = Number(i) << grid_gran(cnf);
      var idx = this.oCOM.getHexMulti(addr,digits);
      var el = document.getElementById(fix + idx);
      if(el!=null) el.style.backgroundColor = bgcolor;
    }
  }

}(COM)












//     _______                        
//    |_   __ \                       
//      | |__) |,--.   _ .--.  .---.  
//      |  ___/`'_\ : [ `.-. |/ /__\\ 
//     _| |_   // | |, | | | || \__., 
//    |_____|  \'-;__/[___||__]'.__.' 


function PANE()
{
     this.rootClass = "com-pane";
     this.titleClass = "com-pane-title";
     this.titleEqualizedClass = "com-pane-title-equalized";

    /*
     * Common pane skin owned by PANE().
     * Page files should not define pane/header/body fonts, colors, dark-mode
     * foreground/background, or pane background patterns.  They should only
     * provide layout constraints, content, ids, and callbacks.
     */
    this.dotMatrixImage = 'url("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAkkAAAA0AgMAAADjzUSRAAAAAXNSR0IB2cksfwAAAAlwSFlzAAAewgAAHsIBbtB1PgAAAAxQTFRF9PT04PDr2NrX4uXjoOJ1gwAAARpJREFUeJzt2CEOwjAUxvGG59cLETgFdr3KLvE8egqN2Y6CxyAJIZR9jGWtgNS9T/SvOvcLJS97c25KepLcmgxDZOiVmDZj5wjyTfJQTT+rprLoTTJ0Vo40n84C6TsrR1qTzky+u9sdiUzb+RjvPCY5jzgJk8nHE04SI5PpghOVaR9vOHGanjzzyc8mN5lo5vhi8iPP3Ukcvw88prVq+lk1lZW/01nvmkuZabBeN9Ejf6fTA0GhqaaSqqksepMwmnq19qA2/06n1h4U8u90au1BId+D1dqDYLrOJuycau1BAftd9/kzcZnW/U6tPShgv7sQmpbfiWcWpHuwWntQm+7BPHe37JzYg9XagzCfIu8cr6Y/VVNZgXgPfgPwisbf2JoIlwAAAABJRU5ErkJggg==")';

    this.paneCSS = function()
    {
        return ''
        + '.com-pane-host{display:grid;grid-template-columns:repeat(var(--com-pane-visible-count,1),minmax(0,1fr));gap:10px;width:100%;align-items:start;}'
        + '.com-pane-host>.com-pane[hidden]{display:none!important;}'
        + '.com-pane{min-width:0;max-width:100%;display:flex;flex-direction:column;gap:2px;border-radius:10px;overflow:visible;'
            + '--com-pane-light-header-bg:rgba(244,244,244,.88);--com-pane-light-header-fg:#000;--com-pane-light-header-border:rgba(0,0,0,.18);'
            + '--com-pane-light-body-bg:#f4f4f4;--com-pane-light-body-fg:#000;--com-pane-light-body-border:rgba(0,0,0,.12);'
            + '--com-pane-dark-header-bg:#111820;--com-pane-dark-header-fg:#e6edf3;--com-pane-dark-header-border:#30363d;'
            + '--com-pane-dark-body-bg:#000;--com-pane-dark-body-fg:#e6edf3;--com-pane-dark-body-border:#30363d;'
            + '--com-pane-body-font:500 12px/21px courier,monospace;--com-pane-title-font:12px/20px arial,sans-serif;'
            + '--com-pane-pattern-image:' + this.dotMatrixImage + ';--com-pane-pattern-size:585px 42px;}'
        + '.com-pane-title{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:34px;margin:0 0 2px 0;padding:4px 8px;'
            + 'border-radius:10px;border:1px solid var(--com-pane-light-header-border);background:var(--com-pane-light-header-bg);color:var(--com-pane-light-header-fg);'
            + 'font:var(--com-pane-title-font);box-sizing:border-box;overflow:visible;position:relative;}'
        + '.com-pane-title-left{display:flex;align-items:center;gap:8px;min-width:0;white-space:nowrap;}'
        + '.com-pane-title-right{display:inline-flex;align-items:center;justify-content:flex-end;gap:4px;flex-wrap:nowrap;margin-left:auto;}'
        + '.com-pane-title strong{color:inherit;font-size:13px;font-weight:700;}'
        + '.com-pane-info{color:rgba(0,0,0,.70);font:11px/1.2 arial,sans-serif;white-space:nowrap;}'
        + '.com-pane-action{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:2px;margin:0;border:0;border-radius:3px;'
            + 'background:rgba(255,255,255,.4);color:inherit;cursor:pointer;font:13px/1 arial,sans-serif;}'
        + '.com-pane-action:hover{background:rgba(255,255,255,.75);}'
        + '.com-pane-body{width:100%;max-width:100%;min-height:var(--com-pane-body-min-height,420px);height:var(--com-pane-body-height,auto);'
            + 'padding:0 30px;border:1px solid var(--com-pane-light-body-border);border-radius:10px;box-sizing:border-box;'
            + 'background-color:var(--com-pane-light-body-bg);color:var(--com-pane-light-body-fg);font:var(--com-pane-body-font);tab-size:4;white-space:pre;'
            + 'overflow-x:auto;overflow-y:var(--com-pane-body-overflow-y,hidden);resize:none;}'
        + '.com-pane-body-pattern{background-image:var(--com-pane-pattern-image);background-size:var(--com-pane-pattern-size);background-attachment:local;background-repeat:repeat;}'
        + '.com-pane-body-plain{background-image:none;}'
        + '.com-pane-body-auto-grow{height:auto;overflow-y:hidden;}'
        + '.com-pane-body-scroll{overflow-y:auto;}'
        + '.com-pane-theme-dark .com-pane-title{border-color:var(--com-pane-dark-header-border);background:var(--com-pane-dark-header-bg);color:var(--com-pane-dark-header-fg);}'
        + '.com-pane-theme-dark .com-pane-info{color:rgba(230,237,243,.72);}'
        + '.com-pane-theme-dark .com-pane-action{background:rgba(255,255,255,.08);color:var(--com-pane-dark-header-fg);}'
        + '.com-pane-theme-dark .com-pane-action:hover{background:rgba(255,255,255,.16);}'
        + '.com-pane-theme-dark .com-pane-body{border-color:var(--com-pane-dark-body-border);background-color:var(--com-pane-dark-body-bg);background-image:var(--com-pane-dark-body-image,none);color:var(--com-pane-dark-body-fg);caret-color:var(--com-pane-dark-body-fg);}'
        + '.com-pane-theme-dark .com-pane-body *{color:var(--com-pane-dark-body-fg);}'
        + '.com-pane-theme-dark .com-pane-highlight-current{background:rgba(255,214,64,.62)!important;color:#000!important;}'
        + '.com-pane-theme-dark .com-pane-highlight-current *{color:#000!important;}';
    };

    this.injectPaneCSS = function()
    {
        if(document.getElementById("com_pane_core_css")) return;
        var style = document.createElement("style");
        style.id = "com_pane_core_css";
        style.textContent = this.paneCSS();
        document.head.appendChild(style);
    };

    this.setTheme = function(root, theme)
    {
        if(typeof root == "string") root = document.getElementById(root);
        if(!root) return false;
        var dark = (theme === true || theme === "dark");
        root.classList.toggle("com-pane-theme-dark", dark);
        root.classList.toggle("com-pane-theme-light", !dark);
        return dark;
    };

    this.toggleTheme = function(root)
    {
        if(typeof root == "string") root = document.getElementById(root);
        if(!root) return false;
        return this.setTheme(root, !root.classList.contains("com-pane-theme-dark"));
    };

    this.syncVisiblePanes = function(host)
    {
        if(typeof host == "string") host = document.getElementById(host);
        if(!host) return 0;
        var panes = Array.prototype.slice.call(host.children).filter(function(el){
            return el.classList && el.classList.contains("com-pane") && !el.hidden && getComputedStyle(el).display !== "none";
        });
        host.style.setProperty("--com-pane-visible-count", Math.max(1, panes.length));
        return panes.length;
    };

    this.actionButtonHTML = function(action)
    {
        action = action || {};
        return '<button type="button" class="com-pane-action ' + this.escapeHTML(action.class || "") + '"'
            + (action.id ? ' id="' + this.escapeHTML(action.id) + '"' : '')
            + (action.act ? ' data-pane-default-act="' + this.escapeHTML(action.act) + '"' : '')
            + (action.onclick ? ' onclick="' + this.escapeHTML(action.onclick) + '"' : '')
            + (action.title ? ' title="' + this.escapeHTML(action.title) + '"' : '')
            + '>' + (action.html || (action.icon ? '<i class="' + this.escapeHTML(action.icon) + '"></i>' : this.escapeHTML(action.text || ""))) + '</button>';
    };

    this.headerHTML = function(header)
    {
        header = header || {};
        var left = header.leftHTML || ('<strong>' + this.escapeHTML(header.title || "") + '</strong>'
            + (header.info ? '<span class="com-pane-info"' + (header.infoId ? ' id="' + this.escapeHTML(header.infoId) + '"' : '') + '>' + this.escapeHTML(header.info) + '</span>' : '')
            + (header.inputHTML || ""));
        var actions = (header.actions || []).map(this.actionButtonHTML.bind(this)).join("");
        var right = header.rightHTML || actions;
        return '<div class="com-pane-title ' + this.escapeHTML(header.class || "") + '">'
            + '<div class="com-pane-title-left">' + left + '</div>'
            + '<div class="com-pane-title-right">' + right + '</div>'
            + '</div>';
    };

    this.bodyClass = function(body)
    {
        body = body || {};
        return this.classHTML(
            "com-pane-body",
            body.pattern === false ? "com-pane-body-plain" : "com-pane-body-pattern",
            body.grow ? "com-pane-body-auto-grow" : "",
            body.scroll ? "com-pane-body-scroll" : "",
            body.class || ""
        );
    };

    this.getHTML = function(txt, cfg)
     {
        this.injectPaneCSS();
        cfg = cfg || {};
        var header = cfg.header || {};
        var body   = cfg.body || {};

        var sectionClass = this.classHTML(this.rootClass, cfg.class || "");
        var bodyClass = this.bodyClass(body);       

        return ''
            + '<section'
            + (cfg.id ? ' id="' + this.escapeHTML(cfg.id) + '"' : '')
            + ' class="' + this.escapeHTML(sectionClass) + '">'
            + (header.html || this.headerHTML(header))
            + '<' + btag
            + (body.id ? ' id="' + this.escapeHTML(body.id) + '"' : '')
            + ' class="' + this.escapeHTML(bodyClass) + '"'
            + (body.style ? ' style="' + this.escapeHTML(this.styleHTML(body.style)) + '"' : '')
            + this.attrHTML(body.attr)
            + '>'
            + this.escapeHTML(content || "")
            + '</' + btag + '>'
            + '</section>';
    };

    /*
     * Visual-Studio-style Find / Replace for textarea panes.
     *
     * Usage:
     *   oPANE.bindFindReplace("sourcePane", {
     *       barWidth:"400px",
     *       debounce_ms:500,
     *       onChange:function(target){ ... }
     *   });
     *
     * Notes:
     *   - This replaces the older pane-searchbar/bindSearch UI.
     *   - The target textarea is wrapped in an overlay container so matches and
     *     persistent "find in selection" can remain visible while focus is in
     *     the Find input.
     *   - Regex replacement supports \n, \r, \t, \\, $&, $$, $1..$99.
     */
    this.findReplaceCSS = function()
    {
        return ''
        + '.com-pane-fr-wrap{position:relative;width:100%;height:100%;min-height:0;overflow:hidden;}'
        + '.com-pane-fr-wrap>textarea,.com-pane-fr-overlay{position:absolute;inset:0;width:100%;height:100%;margin:0;border:0;outline:0;'
            + 'padding:14px;font:13px/1.45 ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono",monospace;'
            + 'tab-size:4;white-space:pre;overflow:auto;}'

        + '.com-pane-fr-overlay{pointer-events:none;color:inherit;background:transparent;}'
        + '.com-pane-fr-wrap>textarea{resize:none;background:transparent!important;color:transparent!important;caret-color:currentColor;}'
        + '.com-pane-fr-wrap>textarea::selection{background:rgba(197,139,27,.65);color:transparent;}'
        + '.com-pane-fr-selection{background:rgba(190,190,190,.35);}'
        + '.com-pane-fr-match{background:rgba(255,210,70,.28);}'
        + '.com-pane-fr-current{background:rgba(255,185,45,.85);color:#000;}'
        + '.pane-title.com-pane-title-equalized{height:var(--com-pane-title-height,auto);min-height:var(--com-pane-title-height,auto);}'
        + '.com-pane-findreplace{z-index:2000;display:none;'        
            + 'grid-template-columns:auto minmax(150px,392px) auto auto auto auto auto;grid-template-rows:24px;'
            + 'align-items:center;gap:4px;padding:2px 4px;border:1px solid var(--com-pane-fr-border,#d2d2d2);'
            + 'border-radius:4px;background:var(--com-pane-fr-bg,#f3f3f3);box-shadow:0 2px 12px rgba(0,0,0,.18);'
            + 'color:var(--com-pane-fr-text,#5f5f5f);}'
        + '.com-pane-findreplace.com-pane-fr-inline{position:relative;top:auto;left:auto;right:auto;box-shadow:none;}'
        + '.com-pane-findreplace.com-pane-fr-overlay-expand.expanded{position:absolute;right:8px;top:2px;transform:none;box-shadow:0 2px 12px rgba(0,0,0,.35);}'
        + '.com-pane-findreplace.open{display:grid;}'
        + '.com-pane-findreplace.expanded{grid-template-rows:24px 24px;}'
        + '.com-pane-header-widget-host{display:flex;align-items:center;justify-content:flex-end;margin-left:auto;min-width:0;position:relative;}'
        + '.com-pane-header-widget{display:none;}'
        + '.com-pane-header-widget.active{display:flex;}'
        + '.com-pane-findreplace.com-pane-header-widget.active{display:grid;}'
        + '.com-pane-header-default-widget{align-items:center;gap:4px;}'
        + '.com-pane-header-default-widget .com-pane-fr-btn{display:inline-flex;}'
        + '.com-pane-fr-expander,.com-pane-fr-btn{display:inline-flex;align-items:center;justify-content:center;flex:0 0 20px;'
            + 'width:20px;min-width:20px;height:20px;padding:0;margin:0;border:1px solid transparent;border-radius:3px;'
            + 'background:transparent;color:var(--com-pane-fr-muted,#9a9a9a);cursor:pointer;font:14px/1 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;'
            + 'text-align:center;vertical-align:middle;}'
        + '.com-pane-fr-expander{color:var(--com-pane-fr-expander,#333);}'
        + '.com-pane-fr-expander:hover,.com-pane-fr-expander.active,.com-pane-fr-btn.active{border-color:var(--com-pane-fr-active,#0078d4);background:var(--com-pane-fr-active-bg,#e9f4ff);color:var(--com-pane-fr-active-text,#111);}'
        + '.com-pane-fr-btn:hover{color:var(--com-pane-fr-hover-text,#555);background:var(--com-pane-fr-hover-bg,#ececec);}'
        + '.com-pane-fr-btn:disabled{opacity:.35;cursor:default;pointer-events:none;}'
        + '.com-pane-fr-expander .chev{display:inline-flex;align-items:center;justify-content:center;line-height:1;transform:rotate(0deg);}'
        + '.com-pane-findreplace.expanded .com-pane-fr-expander .chev{transform:rotate(90deg);}'
        + '.com-pane-fr-field{display:flex;height:20px;border-radius:3px;background:var(--com-pane-fr-field-bg,#fff);overflow:hidden;}'
        + '.com-pane-fr-field input{min-width:0;flex:1;padding:0 2px;border:0;outline:0;font:10px/1 sans-serif;overflow:hidden;color:var(--com-pane-fr-field-text,#5f5f5f);background:var(--com-pane-fr-field-bg,#fff);}'        
        + '.com-pane-fr-field-buttons{display:flex;height:100%;align-items:center;padding-right:8px;gap:2px;}'
        + '.com-pane-fr-under{display:inline-flex;align-items:center;justify-content:center;line-height:1;text-decoration:underline;text-underline-offset:3px;}'
        + '.com-pane-fr-results{font-size:10px;min-width:70px;white-space:nowrap;}'
        + '.com-pane-fr-nav,.com-pane-fr-close,.com-pane-fr-selection-btn{font-size:14px;}'
        + '.com-pane-fr-replace-spacer{grid-column:1;}'
        + '.com-pane-fr-replace-field{grid-column:2;grid-row:2;}'
        + '.com-pane-fr-actions{grid-column:3 / span 3;grid-row:2;display:flex;align-items:center;gap:10px;}'
        + '.com-pane-fr-floating{position:fixed;left:10px;top:10px;z-index:3000;display:none;align-items:center;gap:4px;'
            + 'padding:4px;border:1px solid var(--com-pane-fr-border,#d2d2d2);border-radius:6px;'
            + 'background:var(--com-pane-fr-bg,#f3f3f3);box-shadow:0 2px 12px rgba(0,0,0,.22);color:var(--com-pane-fr-text,#5f5f5f);}'
        + '.com-pane-fr-floating.open{display:flex;}'
        + '.com-pane-fr-floating .com-pane-fr-btn{flex:0 0 24px;width:24px;min-width:24px;height:24px;}'
        + '.com-pane-fr-hidden-row{display:none;}'
        + '.com-pane-findreplace.expanded .com-pane-fr-hidden-row{display:flex;}';
    };

    this.injectFindReplaceCSS = function()
    {
        this.injectPaneCSS();
        if(document.getElementById("com_pane_findreplace_css")) return;
        var style = document.createElement("style");
        style.id = "com_pane_findreplace_css";
        style.textContent = this.findReplaceCSS();
        document.head.appendChild(style);
    };

    this.findReplaceHTML = function(id, cfg)
    {
        cfg = cfg || {};
        var w = cfg.barWidth || "400px";
        return ''
        + '<div id="' + this.escapeHTML(id) + '" style="width:' + this.escapeHTML(w) + '" class="com-pane-findreplace" aria-label="Find and replace">'
        +   '<button type="button" class="com-pane-fr-expander" data-fr-act="expand" title="Expand / collapse replace"><span class="chev">›</span></button>'
        +   '<div class="com-pane-fr-field">'
        +     '<input class="com-pane-fr-find" placeholder="Find" autocomplete="off" spellcheck="false">'
        +     '<span class="com-pane-fr-field-buttons">'
        +       '<button type="button" class="com-pane-fr-btn com-pane-fr-case active" title="Match case">Aa</button>'
        +       '<button type="button" class="com-pane-fr-btn com-pane-fr-word" title="Match whole word"><span class="com-pane-fr-under">ab</span></button>'
        +       '<button type="button" class="com-pane-fr-btn com-pane-fr-regex" title="Use regular expression">.*</button>'
        +     '</span>'
        +   '</div>'
        +   '<div class="com-pane-fr-results">No results</div>'
        +   '<button type="button" class="com-pane-fr-btn com-pane-fr-nav com-pane-fr-prev" title="Previous match">↑</button>'
        +   '<button type="button" class="com-pane-fr-btn com-pane-fr-nav com-pane-fr-next" title="Next match">↓</button>'
        +   '<button type="button" class="com-pane-fr-btn com-pane-fr-selection-btn" title="Find in selection">☰</button>'
        +   '<button type="button" class="com-pane-fr-btn com-pane-fr-close" title="Close">×</button>'
        +   '<div class="com-pane-fr-replace-spacer com-pane-fr-hidden-row"></div>'
        +   '<div class="com-pane-fr-field com-pane-fr-replace-field com-pane-fr-hidden-row">'
        +     '<input class="com-pane-fr-replace" placeholder="Replace" autocomplete="off" spellcheck="false">'
        +     '<span class="com-pane-fr-field-buttons"><button type="button" class="com-pane-fr-btn com-pane-fr-preserve" title="Preserve case">AB</button></span>'
        +   '</div>'
        +   '<div class="com-pane-fr-actions com-pane-fr-hidden-row">'
        +     '<button type="button" class="com-pane-fr-btn com-pane-fr-replace-one" title="Replace selected match">c</button>'
        +     '<button type="button" class="com-pane-fr-btn com-pane-fr-replace-all" title="Replace all">ac</button>'
        +   '</div>'
        + '</div>';
    };

    this.findReplaceFloatingNavHTML = function(id)
    {
        return ''
        + '<div id="' + this.escapeHTML(id) + '" class="com-pane-fr-floating" aria-label="Find navigation">'
        +   '<button type="button" class="com-pane-fr-btn com-pane-fr-nav com-pane-fr-float-prev" title="Previous match">↑</button>'
        +   '<button type="button" class="com-pane-fr-btn com-pane-fr-nav com-pane-fr-float-next" title="Next match">↓</button>'
        +   '<button type="button" class="com-pane-fr-btn com-pane-fr-float-top" title="Back to top"><i class="fa fa-angle-double-up"></i></button>'
        +   '<button type="button" class="com-pane-fr-btn com-pane-fr-close com-pane-fr-float-close" title="Close">×</button>'
        + '</div>';
    };

    this.bindFindReplace = function(target, cfg)
    {
        cfg = cfg || {};
        this.injectFindReplaceCSS();

        if(typeof target == "string") target = document.getElementById(target);
        if(!target || target.tagName.toUpperCase() != "TEXTAREA") return null;

        var uid = cfg.id || target.getAttribute("data-com-pane-findreplace-id");
        if(!uid)
        {
            this.findReplaceAutoId = (this.findReplaceAutoId || 0) + 1;
            uid = "com_pane_findreplace_" + (target.id || ("auto_" + this.findReplaceAutoId));
            target.setAttribute("data-com-pane-findreplace-id", uid);
        }
        
        var bar = document.getElementById(uid);
        if(!bar)
        {
            var mount = cfg.mount;
            if(typeof mount == "string") mount = document.getElementById(mount);
            if(mount) mount.insertAdjacentHTML("beforeend", this.findReplaceHTML(uid, cfg));
            else document.body.insertAdjacentHTML("beforeend", this.findReplaceHTML(uid, cfg));        
            bar = document.getElementById(uid);
        }

        if(cfg.inline !== false) bar.classList.add("com-pane-fr-inline");
        if(cfg.overlayExpand) bar.classList.add("com-pane-fr-overlay-expand");

        var floatingNav = null;
        if(cfg.floatingNav) {
            var floatingId = uid + "_floating";
            floatingNav = document.getElementById(floatingId);
            if(!floatingNav) {
                document.body.insertAdjacentHTML("beforeend", this.findReplaceFloatingNavHTML(floatingId));
                floatingNav = document.getElementById(floatingId);
            }
        }

        if(cfg.scheme) {
            for(var k in cfg.scheme) {
                bar.style.setProperty("--com-pane-fr-" + k, cfg.scheme[k]);
                if(floatingNav) floatingNav.style.setProperty("--com-pane-fr-" + k, cfg.scheme[k]);
            }
        }
        if(cfg.manager && typeof cfg.manager.add == "function")
            cfg.manager.add(uid, bar, false);

        var wrap = target.parentNode;
        var overlay;
        if(!wrap.classList || !wrap.classList.contains("com-pane-fr-wrap")) {
            wrap = document.createElement("div");
            wrap.className = "com-pane-fr-wrap";
            target.parentNode.insertBefore(wrap, target);
            overlay = document.createElement("pre");
            overlay.className = "com-pane-fr-overlay";
            overlay.setAttribute("aria-hidden", "true");
            wrap.appendChild(overlay);
            wrap.appendChild(target);
        } else {
            overlay = wrap.querySelector(".com-pane-fr-overlay");
        }

        var findInput    = bar.querySelector(".com-pane-fr-find");
        var replaceInput = bar.querySelector(".com-pane-fr-replace");
        var resultInfo   = bar.querySelector(".com-pane-fr-results");
        var prevBtn      = bar.querySelector(".com-pane-fr-prev");
        var nextBtn      = bar.querySelector(".com-pane-fr-next");
        var caseBtn      = bar.querySelector(".com-pane-fr-case");
        var wordBtn      = bar.querySelector(".com-pane-fr-word");
        var regexBtn     = bar.querySelector(".com-pane-fr-regex");
        var preserveBtn  = bar.querySelector(".com-pane-fr-preserve");
        var selectionBtn = bar.querySelector(".com-pane-fr-selection-btn");
        var floatPrevBtn = floatingNav ? floatingNav.querySelector(".com-pane-fr-float-prev") : null;
        var floatNextBtn = floatingNav ? floatingNav.querySelector(".com-pane-fr-float-next") : null;
        var floatTopBtn  = floatingNav ? floatingNav.querySelector(".com-pane-fr-float-top") : null;
        var floatCloseBtn = floatingNav ? floatingNav.querySelector(".com-pane-fr-float-close") : null;

        var state = {
            matches: [],
            current: -1,
            selectionRange: null,
            lastEditorSelection: null,
            timer: null,
            debounce_ms: cfg.debounce_ms == null ? 500 : cfg.debounce_ms
        };

        function esc(s) {
            return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
        }

        function renderOverlay() {
            var text = target.value;
            var ranges = [];
            var visibleSelection = state.selectionRange || state.lastEditorSelection;
            if(visibleSelection && visibleSelection.end > visibleSelection.start)
                ranges.push({start:visibleSelection.start,end:visibleSelection.end,cls:"com-pane-fr-selection",priority:1});

            for(var i=0;i<state.matches.length;i++)
                ranges.push({start:state.matches[i].start,end:state.matches[i].end,cls:i==state.current?"com-pane-fr-current":"com-pane-fr-match",priority:i==state.current?3:2});

            ranges = ranges.filter(function(r){return r.end>r.start}).sort(function(a,b){return a.start-b.start || b.priority-a.priority});
            var out = "", pos = 0;
            for(var r=0;r<ranges.length;r++) {
                if(ranges[r].end <= pos) continue;
                var start = Math.max(ranges[r].start, pos);
                if(start > pos) out += esc(text.slice(pos,start));
                out += '<span class="'+ranges[r].cls+'">'+esc(text.slice(start,ranges[r].end))+'</span>';
                pos = ranges[r].end;
            }
            if(pos < text.length) out += esc(text.slice(pos));
            overlay.innerHTML = out || " ";
            syncOverlayScroll();
        }

        function syncOverlayScroll() {
            overlay.scrollTop = target.scrollTop;
            overlay.scrollLeft = target.scrollLeft;
        }

        function rememberEditorSelection() {
            if(target.selectionStart !== target.selectionEnd)
                state.lastEditorSelection = {start:target.selectionStart,end:target.selectionEnd};
            updateSelectionButtonState();
        }

        function hasUsableEditorSelection() {
            return !!(state.lastEditorSelection && state.lastEditorSelection.end > state.lastEditorSelection.start);
        }

        function updateSelectionButtonState() {
            var active = selectionBtn.classList.contains("active");
            selectionBtn.disabled = !active && !hasUsableEditorSelection();
        }


        function updateNavButtons()
        {
            var enabled = state.matches.length > 0;
            prevBtn.disabled = !enabled;
            nextBtn.disabled = !enabled;
            if(floatPrevBtn) floatPrevBtn.disabled = !enabled;
            if(floatNextBtn) floatNextBtn.disabled = !enabled;
        }

        function openSearch(expanded) {
            var expandedState = !!expanded;
            rememberEditorSelection();
            if(cfg.manager && typeof cfg.manager.activate == "function") cfg.manager.activate(uid);
            bar.classList.add("open");
            bar.classList.toggle("expanded", expandedState);
            if(floatingNav) floatingNav.classList.add("open");
            setTimeout(function(){ findInput.focus(); findInput.select(); }, 0);
            scheduleFind();
        }

        function closeSearch() 
        {
            bar.classList.remove("open");
            bar.classList.remove("expanded");
            if(floatingNav) floatingNav.classList.remove("open");
            if(cfg.manager && typeof cfg.manager.activateDefault == "function") cfg.manager.activateDefault();
            target.focus();
        }

        function toggleSearch(expanded) {
            if(bar.classList.contains("open")) closeSearch();
            else openSearch(expanded);
        }        

        function escapeRegex(s) {
            return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        }

        function flags(global) {
            return (global ? "g" : "") + (caseBtn.classList.contains("active") ? "" : "i");
        }

        function buildRegex(global) {
            var q = findInput.value;
            if(!q) return null;
            if(!regexBtn.classList.contains("active")) q = escapeRegex(q);
            if(wordBtn.classList.contains("active")) q = "\\b(?:" + q + ")\\b";
            try { return new RegExp(q, flags(global)); }
            catch(e) { return null; }
        }

        function findScope() {
            var txt = target.value;
            if(selectionBtn.classList.contains("active") && state.selectionRange)
                return {text:txt.slice(state.selectionRange.start,state.selectionRange.end),offset:state.selectionRange.start};
            return {text:txt,offset:0};
        }

        function scheduleFind() {
            clearTimeout(state.timer);
            state.matches = [];
            state.current = -1;
            resultInfo.textContent = findInput.value ? "..." : "No results";
            updateNavButtons();
            renderOverlay();
            state.timer = setTimeout(function(){ updateMatches({selectFirst:true, keepFindFocus:true}); }, state.debounce_ms);
        }

        function updateMatches(options) {
            options = options || {};
            var re = buildRegex(true), scope = findScope();
            state.matches = [];
            state.current = -1;

            if(re) {
                var m;
                while((m = re.exec(scope.text)) !== null) {
                    state.matches.push({start:scope.offset + m.index,end:scope.offset + m.index + m[0].length,text:m[0]});
                    if(m[0].length === 0) re.lastIndex++;
                }
            }

            if(state.matches.length) state.current = 0;
            resultInfo.textContent = state.matches.length ? "1 of " + state.matches.length : "No results";
            updateNavButtons();

            if(state.matches.length && options.selectFirst) selectCurrent({keepFindFocus:!!options.keepFindFocus});
            else renderOverlay();
        }

        function scrollCurrentMatchIntoPage() {
            if(!cfg.pageScrollOnMatch) return;

            requestAnimationFrame(function() {
                var current = overlay ? overlay.querySelector(".com-pane-fr-current") : null;
                if(current && typeof current.getBoundingClientRect == "function") {
                    var rect = current.getBoundingClientRect();
                    var currentY = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
                    var targetY = Math.max(0, currentY + rect.top - (cfg.pageScrollOffset == null ? 72 : cfg.pageScrollOffset));
                    try { window.scrollTo({ top: targetY, left: 0, behavior: cfg.pageScrollBehavior || "smooth" }); }
                    catch (_ignore) { window.scrollTo(0, targetY); }
                }
            });
        }

        function selectCurrent(mode) {
            if(state.current < 0 || !state.matches[state.current]) { renderOverlay(); return; }
            mode = mode || {};
            var m = state.matches[state.current];
            target.setSelectionRange(m.start, m.end);
            resultInfo.textContent = (state.current + 1) + " of " + state.matches.length;
            renderOverlay();
            scrollCurrentMatchIntoPage();
            if(mode.focusEditor) target.focus();
            else if(mode.keepFindFocus) findInput.focus();
        }

        function nextMatch(dir, selectMode) {
            clearTimeout(state.timer);
            if(!state.matches.length) { updateNavButtons(); renderOverlay(); return; }
            state.current = (state.current + dir + state.matches.length) % state.matches.length;
            selectCurrent(selectMode || {keepFindFocus:true});
        }

        function preserveCase(replacement, found) {
            if(!preserveBtn.classList.contains("active")) return replacement;
            if(found.toUpperCase() === found) return replacement.toUpperCase();
            if(found.toLowerCase() === found) return replacement.toLowerCase();
            if(found[0] && found[0].toUpperCase() === found[0])
                return replacement.charAt(0).toUpperCase() + replacement.slice(1).toLowerCase();
            return replacement;
        }

        function regexReplacementText(template, found, groups) {
            if(!regexBtn.classList.contains("active")) return template;
            return String(template).replace(/\\(n|r|t|\\)|\$(\$|&|`|'|\d{1,2})/g, function(token, esc, dollar) {
                if(esc === "n") return "\n";
                if(esc === "r") return "\r";
                if(esc === "t") return "\t";
                if(esc === "\\") return "\\";
                if(dollar === "$") return "$";
                if(dollar === "&") return found;
                if(/^\d+$/.test(dollar)) return groups[Number(dollar)-1] || "";
                if(dollar === "`" || dollar === "'") return "";
                return token;
            });
        }

        function replacementForMatch(template, found, groups) {
            return preserveCase(regexReplacementText(template, found, groups || []), found);
        }

        function replaceCurrent() {
            clearTimeout(state.timer);
            if(state.current < 0 || !state.matches[state.current]) return;
            var m = state.matches[state.current];
            var singleRe = buildRegex(false);
            var singleMatch = singleRe ? singleRe.exec(m.text) : null;
            var groups = singleMatch ? Array.prototype.slice.call(singleMatch, 1) : [];
            var rep = replacementForMatch(replaceInput.value, m.text, groups);
            target.value = target.value.slice(0,m.start) + rep + target.value.slice(m.end);

            if(state.selectionRange && m.start >= state.selectionRange.start && m.end <= state.selectionRange.end) {
                state.selectionRange.end += rep.length - (m.end - m.start);
                state.lastEditorSelection = {start:state.selectionRange.start,end:state.selectionRange.end};
            }
            if(typeof cfg.onChange == "function") cfg.onChange(target);
            updateMatches({selectFirst:true, keepFindFocus:true});
        }

        function replaceAll() {
            clearTimeout(state.timer);
            var re = buildRegex(true);
            if(!re) return;
            var scope = findScope();
            var replaced = scope.text.replace(re, function() {
                var found = arguments[0];
                var groups = Array.prototype.slice.call(arguments, 1, -2);
                return replacementForMatch(replaceInput.value, found, groups);
            });
            target.value = target.value.slice(0,scope.offset) + replaced + target.value.slice(scope.offset + scope.text.length);
            if(state.selectionRange) {
                state.selectionRange.end = state.selectionRange.start + replaced.length;
                state.lastEditorSelection = {start:state.selectionRange.start,end:state.selectionRange.end};
            }
            if(typeof cfg.onChange == "function") cfg.onChange(target);
            updateMatches({selectFirst:true, keepFindFocus:true});
        }

        document.addEventListener("keydown", function(ev) 
        {
            var mod = ev.ctrlKey || ev.metaKey;
            if((document.activeElement === target || document.activeElement === findInput || document.activeElement === replaceInput) && mod && ev.key.toLowerCase() === "f") {
                ev.preventDefault(); toggleSearch(false);
            }
            if((document.activeElement === target || document.activeElement === findInput || document.activeElement === replaceInput) && mod && ev.key.toLowerCase() === "h") {
                ev.preventDefault(); toggleSearch(true);
            }
            if(ev.key === "Escape" && bar.classList.contains("open")) {
                ev.preventDefault(); closeSearch();
            }
        });

        target.addEventListener("mousedown", function() 
        {
            if(!selectionBtn.classList.contains("active")) {
                state.lastEditorSelection = null;
                renderOverlay();
                updateSelectionButtonState();
            }
        });

        ["mouseup","keyup","select"].forEach(function(name) 
        {
            target.addEventListener(name, function(){ rememberEditorSelection(); renderOverlay(); });
        });

        target.addEventListener("input", function() 
        {
            rememberEditorSelection();
            if(selectionBtn.classList.contains("active")) {
                selectionBtn.classList.remove("active");
                state.selectionRange = null;
            }
            if(typeof cfg.onChange == "function") cfg.onChange(target);
            scheduleFind();
        });

        target.addEventListener("scroll", syncOverlayScroll);
        findInput.addEventListener("input", scheduleFind);
        findInput.addEventListener("keydown", function(ev) 
        {
            if(ev.key === "Enter") {
                ev.preventDefault();
                clearTimeout(state.timer);
                if(!state.matches.length) updateMatches({selectFirst:true, keepFindFocus:true});
                else nextMatch(ev.shiftKey ? -1 : 1);
            }
        });
        replaceInput.addEventListener("keydown", function(ev) {
            if(ev.key === "Enter") { ev.preventDefault(); replaceCurrent(); }
        });

        bar.querySelector('[data-fr-act="expand"]').onclick = function(){ bar.classList.toggle("expanded"); };
        prevBtn.onclick = function(){ nextMatch(-1); };
        nextBtn.onclick = function(){ nextMatch(1); };
        bar.querySelector(".com-pane-fr-replace-one").onclick = replaceCurrent;
        bar.querySelector(".com-pane-fr-replace-all").onclick = replaceAll;
        bar.querySelector(".com-pane-fr-close").onclick = closeSearch;
        if(floatPrevBtn) floatPrevBtn.onclick = function(ev)
        {
            if(ev) ev.preventDefault();
            nextMatch(-1, {});
        };
        if(floatNextBtn) floatNextBtn.onclick = function(ev){
            if(ev) ev.preventDefault();
            nextMatch(1, {});
        };
        if(floatTopBtn) floatTopBtn.onclick = function(ev){
            if(ev) ev.preventDefault();
            try { window.scrollTo({ top: 0, left: 0, behavior: "smooth" }); }
            catch (_ignore) { window.scrollTo(0, 0); }
        };
        if(floatCloseBtn) floatCloseBtn.onclick = function(ev){
            if(ev) ev.preventDefault();
            closeSearch();
        };
        caseBtn.onclick = function(){ caseBtn.classList.toggle("active"); scheduleFind(); };
        wordBtn.onclick = function(){ wordBtn.classList.toggle("active"); scheduleFind(); };
        regexBtn.onclick = function(){ regexBtn.classList.toggle("active"); scheduleFind(); };
        preserveBtn.onclick = function(){ preserveBtn.classList.toggle("active"); };
        selectionBtn.onclick = function() 
        {
            if(selectionBtn.disabled) return;
            if(selectionBtn.classList.contains("active")) {
                selectionBtn.classList.remove("active");
                state.selectionRange = null;
                scheduleFind();
                return;
            }
            if(!hasUsableEditorSelection()) return;
            state.selectionRange = {start:state.lastEditorSelection.start,end:state.lastEditorSelection.end};
            selectionBtn.classList.add("active");
            updateSelectionButtonState();
            scheduleFind();
            findInput.focus();
        };

        renderOverlay();
        updateSelectionButtonState();
        updateNavButtons();
        return { open:openSearch, close:closeSearch, toggle:toggleSearch, update:updateMatches, render:renderOverlay, floatingNav:floatingNav };
    };

    this.createPaneHeaderWidgetManager = function(host, cfg)
    {
        cfg = cfg || {};
        if(typeof host == "string") host = document.getElementById(host);
        if(!host) return null;

        host.classList.add("com-pane-header-widget-host");

        var widgets = {};
        var activeId = "";
        var defaultId = cfg.defaultId || "default";

        function setVisible(id)
        {
            activeId = id;
            for(var k in widgets) {
                if(widgets[k])
                    widgets[k].classList.toggle("active", k == id);
            }
            if(typeof cfg.onChange == "function") cfg.onChange(id);
        }

        function add(id, el, isDefault)
        {
            if(typeof el == "string") {
                host.insertAdjacentHTML("beforeend", el);
                el = host.lastElementChild;
            }
            if(!el) return null;

            el.classList.add("com-pane-header-widget");
            if(isDefault) {
                defaultId = id;
                el.classList.add("com-pane-header-default-widget");
            }
            widgets[id] = el;
            if(!el.parentNode) host.appendChild(el);

            /*
             * If a non-default widget is registered after the default widget
             * has already been activated, keep it hidden until activate(id)
             * is called.  This is the one-line header toggle contract:
             * exactly one registered widget is visible at a time.
             */
            el.classList.toggle("active", activeId == id);

            return el;
        }

        function activate(id)
        {
            if(!widgets[id]) return;
            setVisible(id);
        }

        function activateDefault()
        {
            if(widgets[defaultId]) setVisible(defaultId);
        }

        function current()
        {
            return activeId;
        }

        var api = {
            host:host,
            widgets:widgets,
            add:add,
            activate:activate,
            activateDefault:activateDefault,
            current:current
        };

        if(cfg.defaultHTML) add(defaultId, cfg.defaultHTML, true);
        activateDefault();
        return api;
    };

    this.equalizePaneHeaderHeights = function(selector)
    {
        selector = selector || ".com-pane-title";
        requestAnimationFrame(function() {
            var headers = Array.prototype.slice.call(document.querySelectorAll(selector));
            var h = 0;
            headers.forEach(function(el) {
                el.classList.remove("com-pane-title-equalized");
                el.style.removeProperty("height");
                h = Math.max(h, Math.ceil(el.getBoundingClientRect().height));
            });
            if(h <= 0) return;
            document.documentElement.style.setProperty("--com-pane-title-height", h + "px");
            headers.forEach(function(el) { el.classList.add("com-pane-title-equalized"); });
        });
    };


    this.bindSearch = function(wrapper, target, callback)
    {
      return this.bindFindReplace(target, { onChange:callback });
    };

    this.escapeHTML = function(str) 
    {
      return String(str)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll("&lt;b&gt;", "<b>")
        .replaceAll("&lt;/b&gt;", "</b>")
        .replaceAll("&lt;u&gt;", "<u>")
        .replaceAll("&lt;/u&gt;", "</u>")
        .replaceAll("&lt;i&gt;", "<i>")
        .replaceAll("&lt;/i&gt;", "</i>")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;")
        .replaceAll("\n","<br>")
        .replaceAll(" ", "&nbsp;");
    }
}