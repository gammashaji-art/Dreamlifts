/* DreamLifts Ops: login + online database (Firebase).
   Gives the app the same window.claude.use("db" | "user" | "downloads") interface it uses on claude.ai,
   backed by your own Firebase project. Settings come from firebase-config.js. */
(function(){
  "use strict";
  var CFG = window.DL_FIREBASE || null;
  var OWNER = String(window.DL_OWNER || "").trim().toLowerCase();
  var COLLS = ["jobs","expenses","customers","expenseTypes","operators","machines","orders","equipment","offers","leads","counters","jobLog","tasks","config","customerFollowups","customerFeedback"];
  var fs = null, auth = null, me = null;
  var ROLES = {owner:"Owner", supervisor:"Supervisor", operator:"Operator", technician:"Technician", customer:"Customer"};
  var resolveReady, ready = new Promise(function(r){ resolveReady = r; });

  // ---------- small DOM helpers ----------
  function el(tag, attrs, kids){
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs){ if (k==="text") n.textContent = attrs[k]; else if (k.slice(0,2)==="on") n.addEventListener(k.slice(2), attrs[k]); else n.setAttribute(k, attrs[k]); }
    (kids||[]).forEach(function(c){ if (c) n.appendChild(typeof c==="string" ? document.createTextNode(c) : c); });
    return n;
  }
  var css = [
    "#dlAuth{position:fixed;inset:0;z-index:100;background:var(--bg,#f6f7f9);font-family:var(--f-body,system-ui);display:flex;align-items:center;justify-content:center;padding:24px 16px;overflow:auto;font-family:inherit}",
    "#dlAuth .ver{position:fixed;left:0;right:0;bottom:calc(14px + env(safe-area-inset-bottom,0px));text-align:center;font-size:12px;color:var(--muted,#5b6775);opacity:.85;pointer-events:none}",
    "#dlAuth .card{width:100%;max-width:380px;background:var(--surface,#fff);border:1px solid var(--line,#e3e6ea);border-radius:18px;padding:28px 22px;box-shadow:0 10px 40px rgba(1,37,83,.10)}",
    "#dlAuth .logo{display:block;margin:0 auto 14px;width:84px;height:84px;border-radius:20px;background:#fff;object-fit:contain;padding:6px;box-sizing:border-box;border:1px solid var(--line,#e3e6ea)}",
    "#dlAuth h2{margin:0 0 4px;text-align:center;font-size:22px;color:var(--fg,#0d1b2a)}",
    "#dlAuth p.sub{margin:0 0 20px;text-align:center;color:var(--muted,#5b6775);font-size:14px}",
    "#dlAuth label{display:block;font-size:13px;font-weight:600;color:var(--muted,#5b6775);margin:12px 0 5px}",
    "#dlAuth input{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:12px;border-radius:10px;border:1px solid var(--line,#cfd5dc);background:var(--bg,#fff);color:var(--fg,#0d1b2a)}",
    "#dlAuth button.go{width:100%;margin-top:18px;padding:13px;border:0;border-radius:12px;font:inherit;font-size:16px;font-weight:700;background:var(--accent,#f5ab00);color:var(--accent-ink,#012553);cursor:pointer}",
    "#dlAuth button.go[disabled]{opacity:.6}",
    "#dlAuth .links{display:flex;justify-content:space-between;gap:10px;margin-top:16px;flex-wrap:wrap}",
    "#dlAuth .links button{background:none;border:0;padding:4px 0;font:inherit;font-size:14px;color:var(--accent-strong,#a86f00);cursor:pointer;font-weight:600}",
    "#dlAuth .msg{margin-top:14px;font-size:14px;color:var(--fg,#0d1b2a);background:var(--accent-soft,#fff5d6);border-radius:10px;padding:10px 12px}",
    "#dlAuth .msg.err{background:var(--bad-soft,#fde8e8);color:var(--bad,#8a1c1c)}",
    "#dlAuth .spin{text-align:center;color:var(--muted,#5b6775);font-size:15px}",
    "#dlAcct{position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}",
    "@media(min-width:700px){#dlAcct{align-items:center}}",
    "#dlAcct .card{width:100%;max-width:460px;max-height:88vh;overflow:auto;background:var(--surface,#fff);color:var(--fg,#0d1b2a);border-radius:18px 18px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom,0px))}",
    "@media(min-width:700px){#dlAcct .card{border-radius:18px}}",
    "#dlAcct h3{margin:0 0 2px;font-size:18px}#dlAcct h4{margin:22px 0 6px;font-size:15px}",
    "#dlAcct .who{color:var(--muted,#5b6775);font-size:14px;word-break:break-all}",
    "#dlAcct .row{display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line,#e3e6ea);font-size:14px}",
    "#dlAcct .row span.e{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}",
    "#dlAcct .row span.e .pill{display:inline-block;margin-top:4px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:top}",
    "#dlAcct .row span.e b{display:block;font-size:15px}#dlAcct .row span.e small{display:block;color:var(--muted,#5b6775);font-size:12.5px;overflow:hidden;text-overflow:ellipsis}",
    "#dlAcct .row span.e i{font-style:normal;color:#c0392b;font-weight:600}",
    "#dlAcct .pill{font-size:12px;font-weight:700;padding:2px 8px;border-radius:10px;background:var(--accent-soft,#fff5d6);color:var(--accent-ink,#012553)}",
    "#dlAcct input,#dlAcct select{font:inherit;font-size:15px;padding:9px;border-radius:9px;border:1px solid var(--line,#cfd5dc);background:var(--bg,#fff);color:var(--fg,#0d1b2a);min-width:0}",
    "#dlAcct form{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}#dlAcct form input{flex:1 1 180px}",
    "#dlAcct button{font:inherit;font-size:14px;font-weight:600;padding:9px 14px;border-radius:10px;border:1px solid var(--line,#cfd5dc);background:var(--surface,#fff);color:var(--fg,#0d1b2a);cursor:pointer}",
    "#dlAcct button.pri{background:var(--accent,#f5ab00);border-color:transparent;color:var(--accent-ink,#012553)}",
    "#dlAcct button.x{padding:4px 10px;font-size:13px}",
    "#dlAcct .btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}",
    "#dlAcct .note{font-size:13px;color:var(--muted,#5b6775);margin:6px 0 0}",
    "#dlToast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:120;background:#0d1b2a;color:#fff;padding:10px 16px;border-radius:12px;font-size:14px;max-width:90vw;box-shadow:0 6px 20px rgba(0,0,0,.25)}",
    ".brand{cursor:pointer}",
    "#dlHello{position:fixed;inset:0;z-index:150;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;color:#fff;background:radial-gradient(120% 80% at 80% 0%,#1d6b4a 0%,transparent 55%),linear-gradient(160deg,#0f5e63,#06292c);transition:opacity .5s ease;cursor:pointer}",
    "#dlHello.out{opacity:0;pointer-events:none}",
    "#dlHello img{width:96px;height:96px;border-radius:24px;box-shadow:0 10px 30px rgba(0,0,0,.25);animation:dlPop .6s ease both}",
    "#dlHello .hi{font-size:15px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:#c6f432;animation:dlUp .6s .15s ease both}",
    "#dlHello .tag{font-size:30px;line-height:1.2;font-weight:800;max-width:320px;animation:dlUp .6s .3s ease both}",
    "#dlHello .tag span{color:#c6f432}",
    "@keyframes dlPop{from{opacity:0;transform:scale(.8)}to{opacity:1;transform:none}}",
    "@keyframes dlUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}",
    "@media(prefers-reduced-motion:reduce){#dlHello *{animation:none!important}}"
  ].join("\n");

  // Welcome screen for the team (not customers), shown for a moment each time the app opens
  function hello(role, name){
    if (role==="customer") return;
    var first = String(name||"").trim().split(/\s+/)[0];
    var h = el("div", {id:"dlHello", role:"status"});
    var src = logoSrc(); if (src) h.appendChild(el("img", {src:src, alt:""}));
    h.appendChild(el("div", {"class":"hi", text: first ? "Welcome, " + first : "Welcome"}));
    var t = el("div", {"class":"tag"}); t.appendChild(document.createTextNode("DreamLifts grows, ")); t.appendChild(el("span", {text:"you grow."})); h.appendChild(t);
    document.body.appendChild(h);
    var gone = false, go = function(){ if (gone) return; gone = true; h.className = "out"; setTimeout(function(){ h.remove(); }, 550); };
    h.addEventListener("click", go); setTimeout(go, 2200);
  }

  function toast(msg){
    var t = document.getElementById("dlToast"); if (t) t.remove();
    t = el("div", {id:"dlToast", role:"status", text:msg}); document.body.appendChild(t);
    setTimeout(function(){ t.remove(); }, 4000);
  }
  function logoSrc(){
    var pal = document.documentElement.dataset.pal, svg = pal && document.querySelector(".mark .lg-" + pal);
    if (svg) return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.outerHTML);
    var i = document.querySelector(".mark img"); return i ? i.src : "";
  }

  // ---------- login screen ----------
  var box;
  function screen(build){
    if (!box){ box = el("div", {id:"dlAuth"}); document.body.appendChild(box); }
    box.hidden = false; box.innerHTML = "";
    var card = el("div", {"class":"card"});
    var src = logoSrc(); if (src) card.appendChild(el("img", {"class":"logo", src:src, alt:""}));
    build(card); box.appendChild(card);
    if (verText()) box.appendChild(el("div", {"class":"ver", text:"DreamLifts · " + verText()}));
  }
  function hideScreen(){ if (box) box.hidden = true; }
  function waiting(text){ screen(function(c){ c.appendChild(el("h2", {text:"DreamLifts"})); c.appendChild(el("p", {"class":"spin", text:text})); }); }
  function problem(title, text, retry){
    screen(function(c){
      c.appendChild(el("h2", {text:title}));
      c.appendChild(el("p", {"class":"sub", text:text}));
      if (retry) c.appendChild(el("button", {"class":"go", type:"button", text:"Try again", onclick:function(){ location.reload(); }}));
    });
  }
  function authErr(e){
    var c = (e && e.code) || "";
    if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return "Email or password is wrong.";
    if (/invalid-email/.test(c)) return "That email address doesn't look right.";
    if (/email-already-in-use/.test(c)) return "This email already has a login. Sign in instead.";
    if (/weak-password/.test(c)) return "Use a password of at least 6 characters.";
    if (/network-request-failed/.test(c)) return "No internet connection. Check it and try again.";
    if (/too-many-requests/.test(c)) return "Too many tries. Wait a few minutes, then try again.";
    if (/operation-not-allowed/.test(c)) return "Email login isn't switched on in Firebase yet (Authentication > Sign-in method).";
    return "Couldn't sign in. Try again.";
  }
  function verText(){ return window.DL_VERSION ? "Version " + window.DL_VERSION + (window.DL_BUILT ? " · Updated " + window.DL_BUILT : "") : ""; }
  function loginForm(mode, note){
    // mode: "in" (sign in) | "new" (operator creates a password) | "reset"
    screen(function(c){
      c.appendChild(el("h2", {text: mode==="new" ? "Set up your login" : mode==="reset" ? "Reset password" : "DreamLifts"}));
      c.appendChild(el("p", {"class":"sub", text: mode==="new" ? "Use the email DreamLifts added for you." : mode==="reset" ? "We'll email you a link to choose a new password." : "Sign in to continue"}));
      var f = el("form", {novalidate:""});
      var em = el("input", {type:"email", autocomplete:"username", inputmode:"email", required:"", id:"dlEm"});
      f.appendChild(el("label", {"for":"dlEm", text:"Email"})); f.appendChild(em);
      var pw = null;
      if (mode!=="reset"){
        pw = el("input", {type:"password", autocomplete: mode==="new" ? "new-password" : "current-password", required:"", id:"dlPw", minlength:"6"});
        f.appendChild(el("label", {"for":"dlPw", text: mode==="new" ? "Choose a password (6+ characters)" : "Password"})); f.appendChild(pw);
      }
      var go = el("button", {"class":"go", type:"submit", text: mode==="new" ? "Create login" : mode==="reset" ? "Send reset link" : "Sign in"});
      f.appendChild(go);
      var msg = el("div", {"class":"msg", role:"alert"}); msg.hidden = !note; if (note) msg.textContent = note;
      f.appendChild(msg);
      f.addEventListener("submit", function(ev){
        ev.preventDefault();
        var e = em.value.trim(), p = pw ? pw.value : "";
        if (!e || (pw && !p)){ msg.hidden=false; msg.className="msg err"; msg.textContent="Enter your email" + (pw ? " and password." : "."); return; }
        go.disabled = true; msg.hidden = true;
        var job = mode==="new" ? auth.createUserWithEmailAndPassword(e, p) : mode==="reset" ? auth.sendPasswordResetEmail(e) : auth.signInWithEmailAndPassword(e, p);
        job.then(function(){
          if (mode==="reset"){ loginForm("in", "Reset link sent to " + e + ". Check your inbox (and spam)."); }
        }).catch(function(err){ go.disabled = false; msg.hidden = false; msg.className = "msg err"; msg.textContent = authErr(err); });
      });
      c.appendChild(f);
      var links = el("div", {"class":"links"});
      if (mode==="in"){
        links.appendChild(el("button", {type:"button", text:"Forgot password?", onclick:function(){ loginForm("reset"); }}));
        links.appendChild(el("button", {type:"button", text:"New here? Set up login", onclick:function(){ loginForm("new"); }}));
      } else links.appendChild(el("button", {type:"button", text:"Back to sign in", onclick:function(){ loginForm("in"); }}));
      c.appendChild(links);
      setTimeout(function(){ try{ em.focus(); }catch(_){} }, 50);
    });
  }

  // ---------- who is signed in ----------
  // Returns {role, customer, name} or null. Roles: owner, operator, technician, customer (a customer login is tied to one company).
  function roleFor(user){
    var email = String(user.email||"").toLowerCase();
    if (OWNER && email===OWNER) return Promise.resolve({role:"owner"});
    var key = "dl_role2_" + email;
    return fs.collection("members").doc(email).get().then(function(s){
      var r = null;
      if (s.exists){
        var d = s.data(); r = {role: ROLES[d.role] ? d.role : "operator", customer: d.customer || "", name: d.name || ""};
        if (r.role==="customer" && !r.customer) r = null;
      }
      try{ if (r) localStorage.setItem(key, JSON.stringify(r)); else localStorage.removeItem(key); }catch(_){}
      return r;
    }).catch(function(e){
      var r = null; try{ r = JSON.parse(localStorage.getItem(key)||"null"); }catch(_){}
      if (r) return r;
      if (e && e.code==="permission-denied") return null;
      throw e;
    });
  }

  // ---------- database adapter (same calls the app makes on claude.ai) ----------
  function settle(p){
    // Offline, Firestore keeps the change on the phone and sends it later; don't leave the form hanging.
    if (navigator.onLine === false){
      p.catch(function(e){ toast(e && e.code==="permission-denied" ? "A change was refused: your login isn't allowed to make it." : "A change couldn't be saved."); });
      return Promise.resolve();
    }
    return p;
  }
  function wrapRef(ref){
    return {
      id: ref.id,
      set: function(d){ return settle(ref.set(d)); },
      update: function(d){ return settle(ref.update(d)); },
      "delete": function(){ return settle(ref["delete"]()); },
      get: function(){ return ref.get(); },
      onSnapshot: function(a, b){ return ref.onSnapshot({includeMetadataChanges:true}, a, b); }
    };
  }
  function wrapQuery(q){
    return {
      where: function(f, op, v){ return wrapQuery(q.where(f, op, v)); },
      get: function(){ return q.get(); },
      // includeMetadataChanges: also tell the app when the phone's saved copy is confirmed by the server,
      // even if nothing changed (otherwise "records can't be reached" never clears)
      onSnapshot: function(a, b){ return q.onSnapshot({includeMetadataChanges:true}, a, b); }
    };
  }
  function adapter(){
    return {
      collection: function(c){
        var col = fs.collection(c), w = wrapQuery(col);
        w.doc = function(id){ return wrapRef(id ? col.doc(id) : col.doc()); };
        return w;
      },
      doc: function(path){ return wrapRef(fs.doc(path)); },
      // Safely hands out the next number from a shared counter doc (used for invoice numbers)
      // Customer Intelligence: run reads and writes together so a task and its first event are saved as one
      transact: function(fn){
        return fs.runTransaction(function(t){
          return fn({
            get: function(path){ return t.get(fs.doc(path)).then(function(s){ return {id:s.id, exists:s.exists, data:function(){ return s.data(); }}; }); },
            set: function(path, d){ t.set(fs.doc(path), d); },
            update: function(path, d){ t.update(fs.doc(path), d); }
          });
        });
      },
      serverTime: function(){ return firebase.firestore.FieldValue.serverTimestamp(); },
      uid: function(){ var u = auth && auth.currentUser; return u ? u.uid : ""; },
      nextCounter: function(path, atLeast){
        var ref = fs.doc(path);
        return fs.runTransaction(function(t){
          return t.get(ref).then(function(d){
            var cur = d.exists ? Number(d.data().n) || 0 : 0, nx = Math.max(cur, Number(atLeast) || 0) + 1;
            t.set(ref, {n:nx, at:new Date().toISOString()}); return nx;
          });
        });
      }
    };
  }

  // ---------- downloads (APK: Downloads/DreamLifts; browser: normal download) ----------
  var downloads = { save: function(o){
    var isBlob = (typeof Blob!=="undefined") && (o.data instanceof Blob);
    if (window.AndroidBridge && isBlob && window.AndroidBridge.saveBase64){
      return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ window.AndroidBridge.saveBase64(o.filename, String(r.result).split(",")[1]); res({status:"saved"}); }; r.onerror = rej; r.readAsDataURL(o.data); });
    }
    if (window.AndroidBridge && window.AndroidBridge.saveFile){ window.AndroidBridge.saveFile(o.filename, String(o.data)); return Promise.resolve({status:"saved"}); }
    var a = document.createElement("a"); a.href = URL.createObjectURL(isBlob ? o.data : new Blob([o.data], {type:"text/plain"})); a.download = o.filename;
    document.body.appendChild(a); a.click(); a.remove(); return Promise.resolve({status:"saved"});
  } };

  window.claude = { use: function(name){
    if (name==="downloads") return Promise.resolve(downloads);
    if (name==="db") return ready.then(function(){ return adapter(); });
    if (name==="user") return ready.then(function(){ return { can: function(){ return Promise.resolve(true); }, isOwner: function(){ return Promise.resolve(me.role==="owner"); } }; });
    return Promise.resolve(null);
  } };

  // ---------- account sheet (tap the logo / name in the header) ----------
  function closeAcct(){ var s = document.getElementById("dlAcct"); if (s) s.remove(); }
  function openAcct(){
    if (!me) return;
    closeAcct();
    var card = el("div", {"class":"card", role:"dialog", "aria-modal":"true", "aria-label":"Account"});
    var sheet = el("div", {id:"dlAcct", onclick:function(e){ if (e.target===sheet) closeAcct(); }}, [card]);
    card.appendChild(el("h3", {text:"Account"}));
    card.appendChild(el("div", {"class":"who", text: (me.name ? me.name + " · " : "") + me.email + " · " + ROLES[me.role] + (me.customer ? " · " + me.customer : "")}));
    if (verText()) card.appendChild(el("div", {"class":"note", style:"margin:6px 0 10px;font-size:12.5px", text:"DreamLifts · " + verText()}));
    var mine = (window.dlMyCard && window.dlMyCard.available()) ? el("button", {type:"button", text:"My Visiting Card", onclick:function(){ closeAcct(); window.dlMyCard.open(); }}) : null;
    card.appendChild(el("div", {"class":"btns"}, [
      mine,
      el("button", {type:"button", text:"Sign out", onclick:function(){ auth.signOut().then(function(){ location.reload(); }); }}),
      el("button", {type:"button", text:"Change password", onclick:function(){ auth.sendPasswordResetEmail(me.email).then(function(){ toast("Password link sent to " + me.email); }, function(e){ toast(authErr(e)); }); }}),
      el("button", {type:"button", text:"Close", onclick:closeAcct})
    ]));
    if (me.role==="owner"){
      card.appendChild(el("h4", {text:"Team logins"}));
      card.appendChild(el("p", {"class":"note", text:"Add each person's name, email and role here (the name is what shows when you assign jobs). Tap Edit to change someone. Then they tap “New here? Set up login” on the sign-in screen. Operators see their own jobs and leads. Supervisors also handle service requests and assign technicians. Technicians see the service jobs. Customers see only their own company: requests, bookings, machines and invoices."}));
      var list = el("div"); card.appendChild(list);
      var unsub = fs.collection("members").onSnapshot(function(s){
        list.innerHTML = "";
        var mine = null; s.docs.forEach(function(d){ if (d.id===me.email) mine = d; });
        var mx = el("button", {"class":"x", type:"button", text:"Edit"});
        mx.addEventListener("click", function(){ fill(me.email, mine ? mine.data() : {role:"owner", name:me.name}); });
        list.appendChild(el("div", {"class":"row"}, [who(me.email, (mine && mine.data().name) || me.name, false, "Owner (you)"), mx]));
        s.docs.forEach(function(d){
          if (d.id===me.email) return;
          var dd = d.data(), r = (ROLES[dd.role] || "Operator") + (dd.role==="customer" && dd.customer ? " · " + dd.customer : "");
          var ed = el("button", {"class":"x", type:"button", text:"Edit"});
          ed.addEventListener("click", function(){ fill(d.id, dd); });
          var x = el("button", {"class":"x", type:"button", text:"Remove"});
          x.addEventListener("click", function(){
            if (!x.dataset.armed){ x.dataset.armed="1"; x.textContent="Tap again"; setTimeout(function(){ delete x.dataset.armed; x.textContent="Remove"; }, 3000); return; }
            fs.collection("members").doc(d.id)["delete"]().then(function(){ toast("Removed " + d.id); }, function(){ toast("Couldn't remove."); });
          });
          list.appendChild(el("div", {"class":"row"}, [who(d.id, dd.name, dd.role!=="customer", r), ed, x]));
        });
      }, function(){ list.textContent = "Couldn't load the team list."; });
      function who(email, name, need, role){
        var sp = el("span", {"class":"e"});
        if (name) sp.appendChild(el("b", {text:name})); else if (need) sp.appendChild(el("i", {text:"No name yet · tap Edit"}));
        sp.appendChild(el("small", {text:email})); sp.appendChild(el("span", {"class":"pill", text:role})); return sp;
      }
      var nm = el("input", {type:"text", placeholder:"Full name (e.g. Rajeev)", "aria-label":"Name", list:"dlOpList", autocomplete:"off"});
      var ph = el("input", {type:"tel", placeholder:"WhatsApp number (optional)", "aria-label":"WhatsApp number"});
      var opl = el("datalist", {id:"dlOpList"}), opPhones = {}, opNames = {};
      fs.collection("operators").get().then(function(s){ s.docs.forEach(function(d){ var o = d.data(); if (o.name){ opNames[o.name] = 1; opl.appendChild(el("option", {value:o.name})); if (o.phone) opPhones[o.name.toLowerCase()] = o.phone; } }); }).catch(function(){});
      nm.addEventListener("change", function(){ var p = opPhones[nm.value.trim().toLowerCase()]; if (p && !ph.value) ph.value = p; });
      var em = el("input", {type:"email", placeholder:"name@email.com", "aria-label":"Email", required:""});
      var rl = el("select", {"aria-label":"Role"}, [el("option", {value:"operator", text:"Operator"}), el("option", {value:"supervisor", text:"Supervisor"}), el("option", {value:"technician", text:"Technician"}), el("option", {value:"customer", text:"Customer"}), el("option", {value:"owner", text:"Owner"})]);
      var dl = el("datalist", {id:"dlCustList"});
      var co = el("input", {type:"text", placeholder:"Customer company (as in Customers)", "aria-label":"Customer company", list:"dlCustList"}); co.hidden = true;
      rl.addEventListener("change", function(){ co.hidden = rl.value!=="customer"; if (!co.hidden) co.focus(); });
      fs.collection("customers").get().then(function(s){ s.docs.forEach(function(d){ var n = d.data().name; if (n) dl.appendChild(el("option", {value:n})); }); }).catch(function(){});
      var addB = el("button", {"class":"pri", type:"submit", text:"Add"});
      var cancelB = el("button", {type:"button", text:"Cancel", hidden:""});
      var f = el("form", null, [nm, em, ph, rl, co, dl, opl, addB, cancelB]);
      function reset(){ f.reset(); em.disabled = false; co.hidden = true; addB.textContent = "Add"; cancelB.hidden = true; }
      cancelB.addEventListener("click", reset);
      function fill(email, d){
        d = d || {}; em.value = email; em.disabled = true; nm.value = d.name || ""; ph.value = d.phone || "";
        rl.value = d.role || "operator"; co.value = d.customer || ""; co.hidden = rl.value!=="customer";
        addB.textContent = "Save"; cancelB.hidden = false; f.scrollIntoView({block:"center", behavior:"smooth"}); nm.focus();
      }
      f.addEventListener("submit", function(ev){
        ev.preventDefault();
        var e = em.value.trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)){ toast("Enter a full email address."); return; }
        var name = nm.value.trim();
        if (!name && rl.value!=="customer"){ toast("Type the person's name. It shows when you assign jobs."); nm.focus(); return; }
        var editing = em.disabled;
        if ((rl.value==="operator" || rl.value==="supervisor") && Object.keys(opNames).length && !opNames[name]){
          if (!f.dataset.warned){ f.dataset.warned = "1"; toast("“" + name + "” isn't in your Team list. Jobs are matched by exact name, so pick it from the list. Tap Save again to keep it anyway."); return; }
        }
        delete f.dataset.warned;
        var rec = {role:rl.value, name:name, phone:ph.value.trim()};
        if (!editing){ rec.addedAt = new Date().toISOString(); rec.addedBy = me.email; }
        if (rl.value==="customer"){ rec.customer = co.value.trim(); if (!rec.customer){ toast("Type the customer's company name, exactly as in Customers."); return; } }
        if (editing && e===me.email) rec.role = "owner";
        fs.collection("members").doc(e).set(rec, {merge:true}).then(function(){ toast((editing ? "Saved " : "Added ") + (name || e)); if (e===me.email){ me.name = name; window.DL_NAME = name; } reset(); }, function(){ toast("Couldn't add. Check your connection."); });
      });
      card.appendChild(f);

      card.appendChild(el("h4", {text:"Backup"}));
      card.appendChild(el("p", {"class":"note", text:"Download a copy of every record as one file. Keep it on your computer or Google Drive. You can load it back here."}));
      var imp = el("input", {type:"file", accept:".json,application/json"}); imp.hidden = true;
      imp.addEventListener("change", function(){ if (imp.files && imp.files[0]) importFile(imp.files[0]); imp.value=""; });
      card.appendChild(imp);
      card.appendChild(el("div", {"class":"btns"}, [
        el("button", {"class":"pri", type:"button", text:"Download backup", onclick:backup}),
        el("button", {type:"button", text:"Load data file", onclick:function(){ imp.click(); }})
      ]));
      var obs = new MutationObserver(function(){ if (!document.body.contains(sheet)){ unsub(); obs.disconnect(); } });
      obs.observe(document.body, {childList:true});
    }
    document.body.appendChild(sheet);
  }

  function backup(){
    Promise.all(COLLS.map(function(c){ return fs.collection(c).get(); })).then(function(snaps){
      var out = {};
      snaps.forEach(function(s, i){ var o = {}; s.docs.forEach(function(d){ o[d.id] = d.data(); }); out[COLLS[i]] = o; });
      var d = new Date(), stamp = d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
      return downloads.save({filename:"DreamLifts-backup-" + stamp + ".json", data:new Blob([JSON.stringify(out, null, 1)], {type:"application/json"})});
    }).then(function(){ toast("Backup saved"); }, function(){ toast("Backup failed. Check your connection."); });
  }
  function importFile(file){
    var r = new FileReader();
    r.onload = function(){
      var data; try { data = JSON.parse(r.result); } catch(_){ toast("That file isn't a DreamLifts data file."); return; }
      var writes = [];
      COLLS.forEach(function(c){ if (c==="customerFollowups" || c==="customerFeedback") return; /* permanent records: never overwritten by an import */ var o = data && data[c]; if (o && typeof o==="object") Object.keys(o).forEach(function(id){ if (o[id] && typeof o[id]==="object") writes.push([c, id, o[id]]); }); });
      if (!writes.length){ toast("No DreamLifts records found in that file."); return; }
      if (!confirmImport(writes.length)) return;
      var chunks = [], i;
      for (i = 0; i < writes.length; i += 400) chunks.push(writes.slice(i, i+400));
      chunks.reduce(function(p, ch){ return p.then(function(){ var b = fs.batch(); ch.forEach(function(w){ b.set(fs.collection(w[0]).doc(w[1]), w[2]); }); return b.commit(); }); }, Promise.resolve())
        .then(function(){ toast("Loaded " + writes.length + " records"); closeAcct(); }, function(e){ toast(e && e.code==="permission-denied" ? "Only the owner can load data." : "Loading stopped. Check your connection and load the file again."); });
    };
    r.readAsText(file);
  }
  function confirmImport(n){
    // Records with the same id are replaced; nothing else is deleted.
    return window.confirm("Load " + n + " records from this file? Records with the same id will be replaced. Nothing else is deleted.");
  }

  // ---------- start ----------
  function start(){
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    if (!CFG || !CFG.apiKey || /PASTE/.test(CFG.apiKey)){ problem("Setup needed", "firebase-config.js doesn't have your Firebase settings yet."); return; }
    if (typeof firebase==="undefined"){ problem("No internet", "DreamLifts needs the internet the first time it opens. Connect and try again.", true); return; }
    waiting("Loading…");
    firebase.initializeApp(CFG);
    auth = firebase.auth(); fs = firebase.firestore();
    try { fs.settings({ignoreUndefinedProperties:true, merge:true}); } catch(_){}
    fs.enablePersistence({synchronizeTabs:true}).catch(function(){ /* another tab or private mode: works online only */ });
    var started = false;
    auth.onAuthStateChanged(function(u){
      if (!u){ if (started){ location.reload(); return; } loginForm("in"); return; }
      if (started) return;
      waiting("Signing in…");
      roleFor(u).then(function(info){
        var role = info && info.role;
        if (!role){
          auth.signOut();
          loginForm("in", (u.email||"This email") + " isn't set up on DreamLifts yet. Ask DreamLifts to add it, then sign in again.");
          return;
        }
        started = true;
        me = {email:String(u.email).toLowerCase(), role:role, uid:u.uid, customer:info.customer||"", name:info.name||""};
        window.DL_ROLE = role;
        window.DL_CUSTOMER = me.customer;
        window.DL_NAME = me.name;
        window.DL_AUTH = {email:me.email, role:role, customer:me.customer, name:me.name, open:openAcct, signOut:function(){ return auth.signOut(); }};
        hideScreen();
        try { hello(role, me.name); } catch(_){}
        var b = document.querySelector(".brand");
        if (b){ b.setAttribute("role","button"); b.setAttribute("tabindex","0"); b.setAttribute("title","Account: " + me.email); b.addEventListener("click", openAcct); b.addEventListener("keydown", function(e){ if (e.key==="Enter"||e.key===" "){ e.preventDefault(); openAcct(); } }); }
        resolveReady();
      }).catch(function(){ problem("Can't reach the database", "Check your internet connection and try again.", true); });
    });
  }
  if (document.readyState==="loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
