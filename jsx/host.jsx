// Jisr - free, open-source bridge from Photoshop & Illustrator to After Effects
// Made by JKey Motion (jkeymotion.com) - MIT License
// host.jsx - بيشتغل جوه الإلستريتور وجوه الفوتوشوب (نفس الملف)
// ملحوظة: الدوال اللي بتتبعت للبرنامج التاني (aeImport, aeImportImage, aePSImport)
// لازم تفضل self-contained والتعليقات جواها بالإنجليزي بس.

// ======================================================================
// مشترك
// ======================================================================

function ser(v) {
    if (v === null || v === undefined) return "null";
    var t = typeof v;
    if (t === "number") return String(Math.round(v * 10000) / 10000);
    if (t === "boolean") return v ? "true" : "false";
    if (t === "string") {
        var plain = true;
        for (var c = 0; c < v.length; c++) {
            var code = v.charCodeAt(c);
            if (code < 32 || code > 126) { plain = false; break; }
        }
        if (plain) {
            return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
        }
        // أي نص فيه حروف غير ASCII (عربي مثلًا) بيتبعت كأكواد، عشان مفيش Escape بيتلخبط
        var codes = [];
        for (var d = 0; d < v.length; d++) codes.push(v.charCodeAt(d));
        return "String.fromCharCode(" + codes.join(",") + ")";
    }
    if (v instanceof Array) {
        var a = [];
        for (var i = 0; i < v.length; i++) a.push(ser(v[i]));
        return "[" + a.join(",") + "]";
    }
    var o = [];
    for (var key in v) o.push(ser(key) + ":" + ser(v[key]));
    return "{" + o.join(",") + "}";
}

// ======================================================================
// دوال مشتركة بتتبعت للأفتر افكت (Gradient)
// التعليقات جواها بالإنجليزي بس
// ======================================================================

// Builds a gradient layer (Gradient Ramp based) covering the whole comp.
// Returns { layer: Layer, approx: Boolean }
function aeGradLib(comp, offX, offY, name, g) {
    var W = comp.width, H = comp.height;
    var approx = false;

    function setRamp(layer, type, S, E, c0, c1) {
        var fx = layer.property("ADBE Effect Parade").addProperty("ADBE Ramp");
        var ids = ["ADBE Ramp-0001", "ADBE Ramp-0002", "ADBE Ramp-0003", "ADBE Ramp-0004", "ADBE Ramp-0005"];
        var names = ["Start of Ramp", "Start Color", "End of Ramp", "End Color", "Ramp Shape"];
        var vals = [S, [c0[0], c0[1], c0[2], 1], E, [c1[0], c1[1], c1[2], 1], (type === "radial") ? 2 : 1];
        for (var i = 0; i < 5; i++) {
            var prop = null;
            try { prop = fx.property(ids[i]); } catch (e1) {}
            if (!prop) { try { prop = fx.property(names[i]); } catch (e2) {} }
            if (prop) prop.setValue(vals[i]);
        }
    }

    function addBand(layer, verts) {
        var m = layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
        var sh = new Shape();
        var z = [0, 0];
        sh.vertices = verts;
        sh.inTangents = [z, z, z, z];
        sh.outTangents = [z, z, z, z];
        sh.closed = true;
        m.property("ADBE Mask Shape").setValue(sh);
    }

    var S = [offX + g.start[0], offY + g.start[1]];
    var E = [offX + g.end[0], offY + g.end[1]];
    var stops = g.stops;
    var n = stops.length;
    var dx = E[0] - S[0], dy = E[1] - S[1];
    var len = Math.sqrt(dx * dx + dy * dy);
    var ux = 0, uy = 0;
    if (len > 0) { ux = dx / len; uy = dy / len; }

    if (g.type === "linear" && n > 2 && len > 0) {
        // multi-stop linear: one ramp per segment, each limited to its own band
        var pre = app.project.items.addComp(name, W, H, comp.pixelAspect, comp.duration, comp.frameRate);
        try {
            var fld = null;
            for (var fi = 1; fi <= app.project.numItems; fi++) {
                var itm = app.project.item(fi);
                if (itm instanceof FolderItem && itm.name === "Jisr") { fld = itm; break; }
            }
            if (!fld) fld = app.project.items.addFolder("Jisr");
            pre.parentFolder = fld;
        } catch (efd) {}
        var nx = -uy, ny = ux;
        var BIG = (W + H) * 2;
        for (var i = n - 2; i >= 0; i--) {
            var sl = pre.layers.addSolid([1, 1, 1], "Segment " + (i + 1), W, H, 1);
            var t0 = stops[i].pos * len, t1 = stops[i + 1].pos * len;
            setRamp(sl, "linear",
                [S[0] + ux * t0, S[1] + uy * t0],
                [S[0] + ux * t1, S[1] + uy * t1],
                stops[i].color, stops[i + 1].color);
            var a0 = (i === 0) ? -BIG : t0;
            var a1 = (i === n - 2) ? BIG : t1;
            addBand(sl, [
                [S[0] + ux * a0 - nx * BIG, S[1] + uy * a0 - ny * BIG],
                [S[0] + ux * a1 - nx * BIG, S[1] + uy * a1 - ny * BIG],
                [S[0] + ux * a1 + nx * BIG, S[1] + uy * a1 + ny * BIG],
                [S[0] + ux * a0 + nx * BIG, S[1] + uy * a0 + ny * BIG]
            ]);
        }
        var plLayer = comp.layers.add(pre);
        plLayer.name = name;
        return { layer: plLayer, approx: false };
    }

    if (n > 2) approx = true;

    var rs = S, re = E;
    if (len > 0) {
        var pl = stops[n - 1].pos;
        re = [S[0] + ux * pl * len, S[1] + uy * pl * len];
        if (g.type === "linear") {
            var p0 = stops[0].pos;
            rs = [S[0] + ux * p0 * len, S[1] + uy * p0 * len];
        }
    }
    var solid = comp.layers.addSolid([1, 1, 1], name, W, H, 1);
    setRamp(solid, g.type, rs, re, stops[0].color, stops[n - 1].color);
    return { layer: solid, approx: approx };
}

// Returns the "Jisr" project folder (creates it if needed)
function aeFolderLib() {
    for (var i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i);
        if (it instanceof FolderItem && it.name === "Jisr") return it;
    }
    return app.project.items.addFolder("Jisr");
}

// Remembers which project items exist right now
function aeSnapLib() {
    var ids = {};
    for (var i = 1; i <= app.project.numItems; i++) ids[app.project.item(i).id] = true;
    return ids;
}

// Moves every root-level item created since the snapshot into the folder
function aeTidyLib(before, folder) {
    try {
        var moves = [];
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (!before[it.id] && it.id !== folder.id && it.parentFolder === app.project.rootFolder) moves.push(it);
        }
        for (var j = 0; j < moves.length; j++) {
            try { moves[j].parentFolder = folder; } catch (e1) {}
        }
    } catch (e2) {}
}

// If the project is saved, copies the exported file next to it so the footage link survives
function aeAssetLib(path) {
    try {
        var src = new File(path);
        if (!src.exists) return path;
        var proj = app.project.file;
        if (!proj) return path;
        var dir = new Folder(proj.parent.fsName + "/AI2AE_assets");
        if (!dir.exists) dir.create();
        var dest = new File(dir.fsName + "/" + src.name);
        if (src.copy(dest.fsName)) return dest.fsName;
    } catch (e) {}
    return path;
}

function aeLibPrefix() {
    return "var __aeGrad = " + aeGradLib.toString() + ";\n" +
           "var __aeFolder = " + aeFolderLib.toString() + ";\n" +
           "var __aeSnap = " + aeSnapLib.toString() + ";\n" +
           "var __aeTidy = " + aeTidyLib.toString() + ";\n" +
           "var __aeAsset = " + aeAssetLib.toString() + ";\n";
}

// بيمسح الملفات المؤقتة الأقدم من 7 أيام
function cleanOldTemp() {
    try {
        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) return;
        var files = folder.getFiles();
        var limit = new Date().getTime() - 7 * 24 * 3600 * 1000;
        for (var i = 0; i < files.length; i++) {
            try {
                if (files[i] instanceof File && files[i].modified && files[i].modified.getTime() < limit) files[i].remove();
            } catch (e1) {}
        }
    } catch (e) {}
}

// ======================================================================
// بيتنفذ جوه After Effects (بيتبعت من الإلستريتور / الفوتوشوب)
// ======================================================================

function aeImport(data, inner) {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) {
        alert("Jisr: open a composition and make it active first.");
        return;
    }

    var offX = (comp.width - data.width) / 2;
    var offY = (comp.height - data.height) / 2;

    function toShape(pr) {
        var shape = new Shape();
        shape.vertices = pr.vertices;
        shape.inTangents = pr.inTangents;
        shape.outTangents = pr.outTangents;
        shape.closed = pr.closed;
        return shape;
    }

    function buildGroup(root, s, groupOpacity) {
        var group = root.addProperty("ADBE Vector Group");
        group.name = s.name;
        var contents = group.property("ADBE Vectors Group");

        for (var i = 0; i < s.paths.length; i++) {
            var pathProp = contents.addProperty("ADBE Vector Shape - Group");
            pathProp.property("ADBE Vector Shape").setValue(toShape(s.paths[i]));
        }

        // stroke goes above fill, like Illustrator
        if (s.stroke) {
            var stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
            stroke.property("ADBE Vector Stroke Color").setValue(s.stroke.color);
            stroke.property("ADBE Vector Stroke Width").setValue(s.stroke.width);
            stroke.property("ADBE Vector Stroke Line Cap").setValue(s.stroke.cap);
            stroke.property("ADBE Vector Stroke Line Join").setValue(s.stroke.join);
            stroke.property("ADBE Vector Stroke Miter Limit").setValue(s.stroke.miter);
            if (s.stroke.dashes && s.stroke.dashes.length) {
                var dg = stroke.property("ADBE Vector Stroke Dashes");
                for (var d = 0; d < s.stroke.dashes.length; d++) {
                    var idx = Math.floor(d / 2) + 1;
                    var nm = (d % 2 === 0) ? "ADBE Vector Stroke Dash " + idx : "ADBE Vector Stroke Gap " + idx;
                    try { dg.addProperty(nm).setValue(s.stroke.dashes[d]); } catch (e1) {}
                }
            }
        }
        if (s.fill) {
            var fill = contents.addProperty("ADBE Vector Graphic - Fill");
            fill.property("ADBE Vector Fill Color").setValue(s.fill);
        }

        if (groupOpacity !== null) {
            group.property("ADBE Vector Transform Group")
                 .property("ADBE Vector Group Opacity").setValue(groupOpacity);
        }
    }

    function placeLayer(layer, center) {
        var tr = layer.property("ADBE Transform Group");
        tr.property("ADBE Anchor Point").setValue(center);
        tr.property("ADBE Position").setValue([offX + center[0], offY + center[1]]);
    }

    function addMasks(layer, masks) {
        if (!masks || !masks.length) return;
        var parade = layer.property("ADBE Mask Parade");
        for (var i = 0; i < masks.length; i++) {
            var m = parade.addProperty("ADBE Mask Atom");
            m.property("ADBE Mask Shape").setValue(toShape(masks[i]));
            if (i > 0) m.property("ADBE Mask Mode").setValue(MaskMode.INTERSECT);
        }
    }

    var approximated = false;
    var problems = [];
    var tc = comp; // الكومب اللي بيتبني فيه الـ Gradient (بيبقى Precomp)

    function aeFolder() { return __aeFolder(); }

    function copyShape(s, fill, stroke) {
        return { name: s.name, paths: s.paths, fill: fill, stroke: stroke, opacity: s.opacity };
    }

    function makeGradientLayer(g, name) {
        var r = __aeGrad(tc, offX, offY, name, g);
        if (r.approx) approximated = true;
        return r.layer;
    }

    function setMatte(target, matteLayer) {
        try {
            if (typeof target.setTrackMatte === "function") target.setTrackMatte(matteLayer, TrackMatteType.ALPHA);
            else target.trackMatteType = TrackMatteType.ALPHA;
        } catch (e1) {
            try { target.trackMatteType = TrackMatteType.ALPHA; } catch (e2) {}
        }
    }

    // gradient clipped to the alpha of a hidden copy of the shape
    function gradientOverShape(Ld, shapeForMatte, g, name, opacity, center) {
        var gl = makeGradientLayer(g, name + " Gradient");
        var matte = tc.layers.addShape();
        matte.name = name;
        buildGroup(matte.property("ADBE Root Vectors Group"), shapeForMatte, null);
        placeLayer(matte, center);
        addMasks(matte, Ld.masks);
        setMatte(gl, matte);
        matte.enabled = false;
        try { gl.setParentWithJump(matte); } catch (e) {}
        gl.property("ADBE Transform Group").property("ADBE Opacity").setValue(opacity);
        return { gradient: gl, matte: matte };
    }

    function buildGradientUnit(Ld, s) {
        var bottom = null, base = null;

        if (s.grad) {
            var f = gradientOverShape(Ld, copyShape(s, [1, 1, 1], null), s.grad, s.name, s.opacity, s.center);
            bottom = f.gradient;
            base = f.matte;
        } else if (s.fill) {
            var fl = tc.layers.addShape();
            fl.name = s.name;
            buildGroup(fl.property("ADBE Root Vectors Group"), copyShape(s, s.fill, null), null);
            placeLayer(fl, s.center);
            addMasks(fl, Ld.masks);
            fl.property("ADBE Transform Group").property("ADBE Opacity").setValue(s.opacity);
            bottom = fl;
            base = fl;
        }

        if (s.stroke) {
            if (s.strokeGrad) {
                var white = { color: [1, 1, 1], width: s.stroke.width, cap: s.stroke.cap, join: s.stroke.join, miter: s.stroke.miter, dashes: s.stroke.dashes };
                var k = gradientOverShape(Ld, copyShape(s, null, white), s.strokeGrad, s.name + " Stroke", s.opacity, s.center);
                if (!bottom) bottom = k.gradient;
                if (!base) base = k.matte;
            } else {
                var sk = tc.layers.addShape();
                sk.name = s.name + " Stroke";
                buildGroup(sk.property("ADBE Root Vectors Group"), copyShape(s, null, s.stroke), null);
                placeLayer(sk, s.center);
                addMasks(sk, Ld.masks);
                sk.property("ADBE Transform Group").property("ADBE Opacity").setValue(s.opacity);
                if (!bottom) bottom = sk;
                if (!base) base = sk;
            }
        }

    }

    function applyLdBlend(layer, key) {
        if (!key || key === "NORMAL") return;
        try { layer.blendingMode = BlendingMode[key]; } catch (eb) {}
    }

    function addTextLayer(Ld) {
        var t = Ld.text;
        var layer;
        if (t.box) layer = comp.layers.addBoxText([t.width, t.height], t.contents);
        else layer = comp.layers.addText(t.contents);
        layer.name = Ld.name;

        var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
        var td = prop.value;
        try { if (t.font) td.font = t.font; } catch (e1) {}
        // check that the font really exists in After Effects (24.0+), try family + style, else warn
        try {
            if (t.font && app.fonts && typeof app.fonts.getFontsByPostScriptName === "function") {
                var fl = app.fonts.getFontsByPostScriptName(t.font);
                if (!fl || fl.length === 0) {
                    var fl2 = null;
                    try { fl2 = app.fonts.getFontsByFamilyNameAndStyleName(t.fontFamily, t.fontStyle); } catch (ef) {}
                    if (fl2 && fl2.length > 0) {
                        td.font = fl2[0].postScriptName;
                    } else {
                        problems.push("Font not installed in After Effects: " + t.font);
                    }
                }
            }
        } catch (ef2) {}
        td.fontSize = t.size;
        if (t.fill) {
            td.applyFill = true;
            td.fillColor = t.fill;
        } else {
            td.applyFill = false;
        }
        if (t.stroke) {
            try {
                td.applyStroke = true;
                td.strokeColor = t.stroke.color;
                td.strokeWidth = t.stroke.width;
                td.strokeOverFill = true;
            } catch (e2) {}
        } else {
            td.applyStroke = false;
        }

        var justs = {
            left: ParagraphJustification.LEFT_JUSTIFY,
            center: ParagraphJustification.CENTER_JUSTIFY,
            right: ParagraphJustification.RIGHT_JUSTIFY,
            justify: ParagraphJustification.FULL_JUSTIFY_LASTLINE_LEFT
        };
        try { td.justification = justs[t.justification]; } catch (e3) {}
        try { td.tracking = t.tracking; } catch (e4) {}
        try {
            if (t.autoLeading) {
                td.autoLeading = true;
            } else {
                td.autoLeading = false;
                td.leading = t.leading;
            }
        } catch (e5) {}
        try {
            td.allCaps = t.allCaps;
            td.smallCaps = t.smallCaps;
        } catch (e6) {}

        // per-character styles (After Effects 24.3 and later)
        if (t.runs && t.runs.length > 1 && typeof td.characterRange === "function") {
            for (var ri = 0; ri < t.runs.length; ri++) {
                var rn = t.runs[ri];
                try {
                    var cr = td.characterRange(rn.s, rn.e);
                    if (rn.font) { try { cr.font = rn.font; } catch (e8) {} }
                    cr.fontSize = rn.size;
                    if (rn.fill) cr.fillColor = rn.fill;
                    try { cr.tracking = rn.tracking; } catch (e9) {}
                } catch (e10) {}
            }
        }
        prop.setValue(td);

        var tr = layer.property("ADBE Transform Group");
        var pos = [offX + t.x, offY + t.y];
        tr.property("ADBE Position").setValue(pos);
        if (t.rotation) {
            try { tr.property("ADBE Rotate Z").setValue(t.rotation); } catch (er) {}
        }

        if (t.path) {
            // text on a path: the path becomes a mask (mode None) used as the text path
            try {
                tr.property("ADBE Anchor Point").setValue([0, 0]);
                tr.property("ADBE Position").setValue([offX, offY]);
                var pm = layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
                pm.property("ADBE Mask Shape").setValue(toShape(t.path));
                pm.property("ADBE Mask Mode").setValue(MaskMode.NONE);
                layer.property("ADBE Text Properties").property("ADBE Text Path Options").property("ADBE Text Path").setValue(1);
            } catch (ep) {}
        }

        if (t.box) {
            // line the top-left corner of the text box up with the Illustrator area
            try {
                var rect = layer.sourceRectAtTime(0, false);
                var anc = tr.property("ADBE Anchor Point").value;
                tr.property("ADBE Position").setValue([
                    pos[0] - (rect.left - anc[0]),
                    pos[1] - (rect.top - anc[1])
                ]);
            } catch (e7) {}
        }
        tr.property("ADBE Opacity").setValue(Ld.opacity);
        applyLdBlend(layer, Ld.blend);

        try {
            var rc = layer.sourceRectAtTime(0, false);
            if (!(rc.width > 0) || !(rc.height > 0)) problems.push("Text rendered empty: " + Ld.name);
        } catch (erc) {}

        // clipping masks: a text layer has its own coordinate space (unlike shape layers), so shift the mask points into it
        if (Ld.masks && Ld.masks.length && !t.rotation) {
            var anc2 = tr.property("ADBE Anchor Point").value;
            var pos2 = tr.property("ADBE Position").value;
            var mdx = anc2[0] + offX - pos2[0];
            var mdy = anc2[1] + offY - pos2[1];
            var shifted = [];
            for (var mi = 0; mi < Ld.masks.length; mi++) {
                var mk = Ld.masks[mi];
                var mv = [];
                for (var vi = 0; vi < mk.vertices.length; vi++) {
                    mv.push([mk.vertices[vi][0] + mdx, mk.vertices[vi][1] + mdy]);
                }
                shifted.push({ closed: mk.closed, vertices: mv, inTangents: mk.inTangents, outTangents: mk.outTangents });
            }
            addMasks(layer, shifted);
        }
    }

    function addImageLayer(Ld) {
        var footage = Ld._item;
        if (!footage) {
            var f = new File(__aeAsset(Ld.path));
            if (!f.exists) return;
            var before = __aeSnap();
            footage = app.project.importFile(new ImportOptions(f));
            __aeTidy(before, __aeFolder());
        }
        var layer = comp.layers.add(footage);
        layer.name = Ld.name;
        var tr = layer.property("ADBE Transform Group");
        tr.property("ADBE Position").setValue([offX + Ld.center[0], offY + Ld.center[1]]);
        tr.property("ADBE Scale").setValue([Ld.scale, Ld.scale]);
        applyLdBlend(layer, Ld.blend);
    }

    // الصور وكومبات الـ Gradient بتتعمل في الـ Project قبل الـ Undo Group (عشان الـ Undo ما يلمسهمش)
    for (var pk = 0; pk < data.layers.length; pk++) {
        var Lp = data.layers[pk];
        try {
            if (Lp.type === "image") {
                var fp = new File(__aeAsset(Lp.path));
                if (fp.exists) {
                    var bp = __aeSnap();
                    Lp._item = app.project.importFile(new ImportOptions(fp));
                    __aeTidy(bp, __aeFolder());
                }
            } else if (Lp.type !== "text" && Lp.shapes && Lp.shapes[0] && (Lp.shapes[0].grad || Lp.shapes[0].strokeGrad)) {
                var pc0 = app.project.items.addComp(Lp.shapes[0].name, comp.width, comp.height, comp.pixelAspect, comp.duration, comp.frameRate);
                try { pc0.parentFolder = aeFolder(); } catch (ef0) {}
                Lp._pre = pc0;
            }
        } catch (ep) {}
    }

    if (!inner) app.beginUndoGroup("Import from Illustrator");
    try {
        var separated = (data.mode === "separated");
        // data.layers is front-most first; build from the back so the front ends on top
        for (var k = data.layers.length - 1; k >= 0; k--) {
            var Ld = data.layers[k];
            if (Ld.type === "text") {
                addTextLayer(Ld);
                continue;
            }
            if (Ld.type === "image") {
                addImageLayer(Ld);
                continue;
            }
            var s0 = Ld.shapes[0];
            if (s0.grad || s0.strokeGrad) {
                // كل ليرات الـ Gradient بتتبني جوه Precomp، ويظهر في الـ Timeline ليري واحدة
                var pre = Ld._pre;
                if (!pre) {
                    pre = app.project.items.addComp(s0.name, comp.width, comp.height, comp.pixelAspect, comp.duration, comp.frameRate);
                    try { pre.parentFolder = aeFolder(); } catch (ef) {}
                }
                tc = pre;
                try {
                    buildGradientUnit(Ld, s0);
                } finally {
                    tc = comp;
                }
                var pl = comp.layers.add(pre);
                pl.name = s0.name;
                applyLdBlend(pl, Ld.blend);
                continue;
            }
            var layer = comp.layers.addShape();
            layer.name = Ld.name;
            var root = layer.property("ADBE Root Vectors Group");
            for (var m = 0; m < Ld.shapes.length; m++) {
                buildGroup(root, Ld.shapes[m], separated ? null : Ld.shapes[m].opacity);
            }
            placeLayer(layer, Ld.center);
            if (separated) {
                layer.property("ADBE Transform Group").property("ADBE Opacity").setValue(s0.opacity);
            }
            addMasks(layer, Ld.masks);
            applyLdBlend(layer, Ld.blend);
        }
    } catch (e) {
        alert("Jisr error: " + e.message);
    }
    if (!inner) app.endUndoGroup();
    if (approximated) {
        alert("Jisr: radial gradients with more than 2 stops were approximated with their first and last colors. Use Push as Image for an exact result.");
    }
    if (problems.length) {
        var seenP = {}, listP = [];
        for (var pi = 0; pi < problems.length; pi++) {
            if (!seenP[problems[pi]]) { seenP[problems[pi]] = true; listP.push(problems[pi]); }
        }
        alert("Jisr:\n" + listP.join("\n"));
    }
}


// بيتنفذ جوه After Effects: بيستورد ملف AI أو PSD كليري واحدة في مكانها
function aeFileImport(data) {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) {
        alert("Jisr: open a composition and make it active first.");
        return;
    }
    var offX = (comp.width - data.width) / 2;
    var offY = (comp.height - data.height) / 2;

    var f = new File(__aeAsset(data.path));
    if (!f.exists) {
        alert("Jisr: file not found:\n" + data.path);
        return;
    }

    // الاستيراد ونقل العناصر في الـ Project بره الـ Undo Group (عشان الـ Undo ما يلمسهمش)
    var imported = null;
    try {
        var before = __aeSnap();
        var io = new ImportOptions(f);
        if (data.kind === "psd") {
            io.importAs = ImportAsType.COMP;
            imported = app.project.importFile(io);
            __aeTidy(before, __aeFolder());
            if (!data.asLayers) {
                try {
                    imported.duration = comp.duration;
                    imported.frameRate = comp.frameRate;
                    for (var i = 1; i <= imported.numLayers; i++) {
                        try { imported.layer(i).outPoint = comp.duration; } catch (e0) {}
                    }
                } catch (e1) {}
            }
        } else {
            // the AI stays vector: one footage layer with continuous rasterization on
            io.importAs = ImportAsType.FOOTAGE;
            imported = app.project.importFile(io);
            __aeTidy(before, __aeFolder());
        }
    } catch (eImp) {
        alert("Jisr error: " + eImp.message);
        return;
    }

    app.beginUndoGroup("Import " + data.kind.toUpperCase() + " file");
    try {
        var layer;

        if (data.kind === "psd" && data.asLayers) {
            // plain layers (no composition): each Photoshop layer is copied out of the imported PSD into the comp
            var pcl = imported;
            var ddx = offX + data.center[0] - pcl.width / 2;
            var ddy = offY + data.center[1] - pcl.height / 2;
            // bottom layer first, so each copy lands on top and the order is kept
            for (var li = pcl.numLayers; li >= 1; li--) {
                pcl.layer(li).copyToComp(comp);
                var cl = comp.layer(1);
                var ctr = cl.property("ADBE Transform Group");
                var cpv = ctr.property("ADBE Position").value;
                ctr.property("ADBE Position").setValue(cpv.length > 2 ? [cpv[0] + ddx, cpv[1] + ddy, cpv[2]] : [cpv[0] + ddx, cpv[1] + ddy]);
                try { cl.inPoint = 0; cl.outPoint = comp.duration; } catch (e3) {}

                // تصحيح المكان: الليرات العادية (مش النص) بنظبط مركزها على المكان الحقيقي في الفوتوشوب
                try {
                    if (!(cl instanceof TextLayer) && data.items) {
                        var mi = -1;
                        for (var ii = 0; ii < data.items.length; ii++) {
                            if (!data.items[ii].used && data.items[ii].name === cl.name) { mi = ii; break; }
                        }
                        if (mi >= 0) {
                            var it = data.items[mi];
                            it.used = true;
                            var rcc = cl.sourceRectAtTime(0, false);
                            var rot = ctr.property("ADBE Rotate Z").value;
                            if (rcc.width > 0 && Math.abs(rot) < 0.01) {
                                var wantX, wantY;
                                if (Math.abs(rcc.width - it.gw) <= 2) { wantX = it.gcx; wantY = it.gcy; }
                                else if (Math.abs(rcc.width - it.bw) <= 2) { wantX = it.bcx; wantY = it.bcy; }
                                else { wantX = null; }
                                if (wantX !== null) {
                                    var an = ctr.property("ADBE Anchor Point").value;
                                    var sc = ctr.property("ADBE Scale").value;
                                    var ps2 = ctr.property("ADBE Position").value;
                                    var curX = ps2[0] + (rcc.left + rcc.width / 2 - an[0]) * sc[0] / 100;
                                    var curY = ps2[1] + (rcc.top + rcc.height / 2 - an[1]) * sc[1] / 100;
                                    var fx2 = offX + wantX - curX, fy2 = offY + wantY - curY;
                                    ctr.property("ADBE Position").setValue(ps2.length > 2 ? [ps2[0] + fx2, ps2[1] + fy2, ps2[2]] : [ps2[0] + fx2, ps2[1] + fy2]);
                                }
                            }
                        }
                    }
                } catch (e4) {}
            }
            app.endUndoGroup();
            return;
        }

        layer = comp.layers.add(imported);
        if (data.kind !== "psd") {
            try { layer.collapseTransformation = true; } catch (e2) {}
        }

        layer.name = data.name;
        layer.property("ADBE Transform Group").property("ADBE Position").setValue([
            offX + data.center[0],
            offY + data.center[1]
        ]);
        if (data.blend && data.blend !== "NORMAL") {
            try { layer.blendingMode = BlendingMode[data.blend]; } catch (eb) {}
        }
    } catch (e) {
        alert("Jisr error: " + e.message);
    }
    app.endUndoGroup();
}

// بيتنفذ جوه After Effects: ملف PSD لـ Artboard بيدخل كـ Composition جواها ليرات الفوتوشوب العادية
function aeArtboardCompImport(data) {
    var f = new File(__aeAsset(data.path));
    if (!f.exists) {
        alert("Jisr: file not found:\n" + data.path);
        return;
    }
    try {
        var active = app.project.activeItem;
        var before = __aeSnap();
        var io = new ImportOptions(f);
        // Retain Layer Sizes: كل ليري بتفضل بحجمها وحدودها الأصلية، مش مقصوصة على الـ Artboard
        try { io.importAs = ImportAsType.COMP_CROPPED_LAYERS; } catch (eT) { io.importAs = ImportAsType.COMP; }
        var pc = app.project.importFile(io);
        __aeTidy(before, __aeFolder());
        pc.name = data.name;

        // حجم الـ Comp = حجم الـ Artboard، والليرات بتتزاح بالنسبة لركن الـ Artboard
        try {
            var ox = data.origin ? data.origin[0] : 0, oy = data.origin ? data.origin[1] : 0;
            if (data.width > 0 && data.height > 0 && (pc.width !== data.width || pc.height !== data.height || ox || oy)) {
                pc.width = Math.round(data.width);
                pc.height = Math.round(data.height);
                if (ox || oy) {
                    for (var li = 1; li <= pc.numLayers; li++) {
                        try {
                            var pp = pc.layer(li).property("ADBE Transform Group").property("ADBE Position");
                            var pv = pp.value;
                            pp.setValue(pv.length > 2 ? [pv[0] - ox, pv[1] - oy, pv[2]] : [pv[0] - ox, pv[1] - oy]);
                        } catch (eL) {}
                    }
                }
            }
        } catch (eS) {}

        if (active instanceof CompItem) {
            try {
                pc.duration = active.duration;
                pc.frameRate = active.frameRate;
                for (var i = 1; i <= pc.numLayers; i++) {
                    try { pc.layer(i).outPoint = active.duration; } catch (e0) {}
                }
            } catch (e1) {}
        }
        pc.openInViewer();
    } catch (e) {
        alert("Jisr error: " + e.message);
    }
}

function aeImportImage(data) {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) {
        alert("Jisr: open a composition and make it active first.");
        return;
    }
    var f = new File(__aeAsset(data.path));
    if (!f.exists) {
        alert("Jisr: exported image not found:\n" + data.path);
        return;
    }
    // الاستيراد ونقل العناصر في الـ Project بره الـ Undo Group (عشان الـ Undo ما يلمسهمش)
    var footage = null;
    try {
        var before = __aeSnap();
        footage = app.project.importFile(new ImportOptions(f));
        __aeTidy(before, __aeFolder());
    } catch (eI) {
        alert("Jisr error: " + eI.message);
        return;
    }
    app.beginUndoGroup("Import image from Illustrator");
    try {
        var layer = comp.layers.add(footage);
        layer.name = data.name;
        var tr = layer.property("ADBE Transform Group");
        tr.property("ADBE Position").setValue([
            (comp.width - data.width) / 2 + data.center[0],
            (comp.height - data.height) / 2 + data.center[1]
        ]);
        tr.property("ADBE Scale").setValue([data.scale, data.scale]);
        if (data.blend && data.blend !== "NORMAL") {
            try { layer.blendingMode = BlendingMode[data.blend]; } catch (eb) {}
        }
    } catch (e) {
        alert("Jisr error: " + e.message);
    }
    app.endUndoGroup();
}

// ======================================================================
// Illustrator  ->  After Effects
// ======================================================================

function toRGB(color) {
    if (!color) return null;
    var t = color.typename;
    if (t === "NoColor") return null;

    if (t === "RGBColor") {
        return [color.red / 255, color.green / 255, color.blue / 255];
    }
    if (t === "CMYKColor") {
        try {
            var rgb = app.convertSampleColor(
                ImageColorSpace.CMYK,
                [color.cyan, color.magenta, color.yellow, color.black],
                ImageColorSpace.RGB,
                ColorConvertPurpose.defaultpurpose
            );
            return [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255];
        } catch (e) {
            var k = 1 - color.black / 100;
            return [(1 - color.cyan / 100) * k, (1 - color.magenta / 100) * k, (1 - color.yellow / 100) * k];
        }
    }
    if (t === "GrayColor") {
        var v = 1 - color.gray / 100;
        return [v, v, v];
    }
    if (t === "SpotColor") {
        var base = toRGB(color.spot.color) || [0.5, 0.5, 0.5];
        var tint = color.tint / 100;
        return [1 - tint * (1 - base[0]), 1 - tint * (1 - base[1]), 1 - tint * (1 - base[2])];
    }
    if (t === "GradientColor") {
        // مؤقتًا: أول لون في الـ Gradient
        try { return toRGB(color.gradient.gradientStops[0].color); } catch (e2) { return [0.5, 0.5, 0.5]; }
    }
    return [0.5, 0.5, 0.5];
}

function zKey(item) {
    var key = [], p = item;
    while (p && p.typename !== "Document") {
        var z = 0;
        try { if (p.zOrderPosition !== undefined) z = p.zOrderPosition; } catch (e) {}
        key.unshift(z);
        p = p.parent;
    }
    return key;
}

function effOpacity(item) {
    var o = item.opacity;
    var p = item.parent;
    while (p && p.typename === "GroupItem") {
        o = o * p.opacity / 100;
        p = p.parent;
    }
    return o;
}

function getClipPath(group) {
    for (var i = 0; i < group.pageItems.length; i++) {
        var c = group.pageItems[i];
        if (c.typename === "PathItem" && c.clipping) return c;
    }
    return null;
}

function convertPath(it, L, T) {
    var v = [], inT = [], outT = [];
    for (var p = 0; p < it.pathPoints.length; p++) {
        var pp = it.pathPoints[p];
        var ax = pp.anchor[0] - L,         ay = T - pp.anchor[1];
        var lx = pp.leftDirection[0] - L,  ly = T - pp.leftDirection[1];
        var rx = pp.rightDirection[0] - L, ry = T - pp.rightDirection[1];
        v.push([ax, ay]);
        inT.push([lx - ax, ly - ay]);
        outT.push([rx - ax, ry - ay]);
    }
    return { closed: it.closed, vertices: v, inTangents: inT, outTangents: outT };
}

function colorKey(c) {
    try {
        var k = c.typename;
        if (c.red !== undefined) k += c.red + "," + c.green + "," + c.blue;
        if (c.cyan !== undefined) k += c.cyan + "," + c.magenta + "," + c.yellow + "," + c.black;
        if (c.gray !== undefined) k += c.gray;
        return k;
    } catch (e) { return "?"; }
}

// بيقسّم النص لـ Runs (كل Run ليه نفس الخط والحجم واللون والـ Tracking)
function buildRuns(tf) {
    var out = { runs: [], hasGrad: false, truncated: false };
    try {
        var chars = tf.textRange.characters;
        var total = chars.length;
        var n = Math.min(total, 1500);
        out.truncated = total > n;
        var cur = null;
        for (var i = 0; i < n; i++) {
            var a = chars[i].characterAttributes;
            var fill = null;
            try {
                if (a.fillColor.typename === "GradientColor") out.hasGrad = true;
                fill = toRGB(a.fillColor);
            } catch (e0) {}
            var font = "";
            try { font = a.textFont.name; } catch (e1) {}
            var tr = 0;
            try { tr = a.tracking; } catch (e2) {}
            var key = font + "|" + a.size + "|" + (fill ? fill.join(",") : "none") + "|" + tr;
            if (!cur || cur.key !== key) {
                cur = { key: key, s: i, e: i + 1, font: font, size: a.size, fill: fill, tracking: tr };
                out.runs.push(cur);
            } else {
                cur.e = i + 1;
            }
        }
        for (var r = 0; r < out.runs.length; r++) delete out.runs[r].key;
    } catch (e) {}
    return out;
}

// زاوية دوران نص النقطة (سطر واحد): من محور الحروف بعد تحويل نسخة منه لـ Outlines
// بترجع درجات عكس عقارب الساعة (0 لو النص أفقي أو مش قادر يحدد)
// ميل خط الأساس من قيعان الحروف بفلترة الحروف اللي ليها ذيل (g, y, p...)، بيرجّع الزاوية بالراديان أو null
function baselineAngle(xs, ys) {
    var n = xs.length;
    if (n < 3) return null;
    var use = [], i;
    for (i = 0; i < n; i++) use.push(i);
    var m = 0, c = 0;
    for (var iter = 0; iter < 4; iter++) {
        var sx = 0, sy = 0, sxx = 0, sxy = 0, k = use.length;
        for (i = 0; i < k; i++) { var xx = xs[use[i]], yy = ys[use[i]]; sx += xx; sy += yy; sxx += xx * xx; sxy += xx * yy; }
        var den = k * sxx - sx * sx;
        if (k < 3 || Math.abs(den) < 1e-9) return null;
        m = (k * sxy - sx * sy) / den;
        c = (sy - m * sx) / k;
        var res = [];
        for (i = 0; i < n; i++) res.push({ i: i, r: Math.abs(ys[i] - (m * xs[i] + c)) });
        res.sort(function (a, b) { return a.r - b.r; });
        var keep = Math.max(3, Math.ceil(n * 0.6));
        use = [];
        for (i = 0; i < keep && i < res.length; i++) use.push(res[i].i);
    }
    return Math.atan(m);
}

function textRotation(tf) {
    var g = null;
    try {
        if (tf.kind != TextType.POINTTEXT) return 0;
        if (tf.lines.length !== 1) return 0;

        var dup = tf.duplicate();
        g = dup.createOutline();
        var items = g.pageItems;
        var n = items.length;
        if (n < 4) { g.remove(); return 0; }

        var xs = [], ys = [], bots = [], i;
        var mx = 0, my = 0;
        for (i = 0; i < n; i++) {
            var bb = items[i].geometricBounds;
            xs.push((bb[0] + bb[2]) / 2);
            ys.push((bb[1] + bb[3]) / 2);
            bots.push(bb[3]);
            mx += xs[i];
            my += ys[i];
        }
        mx /= n;
        my /= n;

        var cxx = 0, cyy = 0, cxy = 0;
        for (i = 0; i < n; i++) {
            cxx += (xs[i] - mx) * (xs[i] - mx);
            cyy += (ys[i] - my) * (ys[i] - my);
            cxy += (xs[i] - mx) * (ys[i] - my);
        }
        var half = (cxx + cyy) / 2;
        var root = Math.sqrt(((cxx - cyy) / 2) * ((cxx - cyy) / 2) + cxy * cxy);
        var l1 = half + root, l2 = half - root;
        if (!(l1 > 9 * Math.max(l2, 1e-6))) { g.remove(); return 0; } // الحروف مش على خط واضح

        var theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy); // (-90, 90]
        // قرب الأفقي: مراكز الحروف بتتأثر بفرق طولها (حروف طويلة وقصيرة) فبنحسب الميل من خط الأساس
        if (Math.abs(theta) < 10 * Math.PI / 180) {
            var rb = baselineAngle(xs, bots);
            if (rb !== null) theta = rb;
        }
        var ax = Math.cos(theta), ay = Math.sin(theta);

        // ترتيب الحروف في الـ Outlines مش مضمون، فبنحدد بداية النص من مكانها بالنسبة للـ Anchor
        var just = null;
        try { just = tf.paragraphs[0].paragraphAttributes.justification; } catch (ej) {}
        var an = tf.anchor;
        var d0 = Math.sqrt((xs[0] - an[0]) * (xs[0] - an[0]) + (ys[0] - an[1]) * (ys[0] - an[1]));
        var d1 = Math.sqrt((xs[n - 1] - an[0]) * (xs[n - 1] - an[0]) + (ys[n - 1] - an[1]) * (ys[n - 1] - an[1]));
        var sIdx = -1;
        if (just == Justification.LEFT) sIdx = (d0 <= d1) ? 0 : n - 1;
        else if (just == Justification.RIGHT) sIdx = (d0 <= d1) ? n - 1 : 0;
        if (sIdx >= 0) {
            var eIdx = (sIdx === 0) ? n - 1 : 0;
            var dot = (xs[eIdx] - xs[sIdx]) * ax + (ys[eIdx] - ys[sIdx]) * ay;
            if (dot < 0) theta += Math.PI;
        }

        g.remove();
        var deg = theta * 180 / Math.PI;
        while (deg > 180) deg -= 360;
        while (deg <= -180) deg += 360;
        if (Math.abs(deg) < 0.75) deg = 0; // ميل أقل من 0.75 درجة غالبًا خطأ قياس مش دوران حقيقي
        return deg;
    } catch (e) {
        try { if (g) g.remove(); } catch (e2) {}
        return 0;
    }
}

// بيصدّر عنصر واحد كـ PNG (للنص اللي عليه Gradient)
function exportItemPNG(doc, item, L, T) {
    var tmp = null;
    var oldSel = null;
    try { oldSel = doc.selection; } catch (e0) {}
    try {
        var EXPORT_SCALE = 2;
        doc.selection = null;
        item.selected = true;

        var b = item.visibleBounds;
        var w = b[2] - b[0], h = b[1] - b[3];
        var cx = (b[0] + b[2]) / 2 - L;
        var cy = T - (b[1] + b[3]) / 2;

        app.copy();
        tmp = app.documents.add(DocumentColorSpace.RGB, Math.ceil(w) + 2, Math.ceil(h) + 2);
        app.paste();

        var ps = tmp.selection;
        if (!ps || ps.length === 0) throw new Error("paste failed");
        var pl = 1e9, pr = -1e9, pt = -1e9, pb = 1e9;
        for (var j = 0; j < ps.length; j++) {
            var bj = ps[j].visibleBounds;
            if (bj[0] < pl) pl = bj[0];
            if (bj[2] > pr) pr = bj[2];
            if (bj[1] > pt) pt = bj[1];
            if (bj[3] < pb) pb = bj[3];
        }
        var tab = tmp.artboards[0].artboardRect;
        var dx = (tab[0] + tab[2]) / 2 - (pl + pr) / 2;
        var dy = (tab[1] + tab[3]) / 2 - (pt + pb) / 2;
        for (var m = 0; m < ps.length; m++) ps[m].translate(dx, dy);

        var opts = new ExportOptionsPNG24();
        opts.antiAliasing = true;
        opts.transparency = true;
        opts.artBoardClipping = true;
        opts.horizontalScale = 100 * EXPORT_SCALE;
        opts.verticalScale = 100 * EXPORT_SCALE;

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var file = new File(folder.fsName + "/txt_" + (new Date().getTime()) + "_" + Math.round(Math.random() * 100000) + ".png");
        tmp.exportFile(file, ExportType.PNG24, opts);

        tmp.close(SaveOptions.DONOTSAVECHANGES);
        tmp = null;
        try { app.activeDocument = doc; } catch (e1) {}
        try { doc.selection = oldSel; } catch (e2) {}

        return { path: file.fsName, center: [cx, cy], scale: 100 / EXPORT_SCALE };
    } catch (e) {
        try { if (tmp) tmp.close(SaveOptions.DONOTSAVECHANGES); } catch (e3) {}
        try { app.activeDocument = doc; } catch (e4) {}
        try { doc.selection = oldSel; } catch (e5) {}
        return null;
    }
}

function buildTextData(tf, L, T) {
    var ca = tf.textRange.characters[0].characterAttributes;

    // أول حرف ممكن يكون من غير Fill، فبندور على أول حرف ليه لون
    var fill = null;
    try {
        var allChars = tf.textRange.characters;
        var scan = Math.min(allChars.length, 200);
        for (var fi = 0; fi < scan && !fill; fi++) {
            try { fill = toRGB(allChars[fi].characterAttributes.fillColor); } catch (e1) {}
        }
    } catch (e1b) {}
    var fillMissing = false;
    var stroke = null;
    try {
        var sc = toRGB(ca.strokeColor);
        if (sc && ca.strokeWeight > 0) stroke = { color: sc, width: ca.strokeWeight };
    } catch (e2) {}

    var just = "left";
    try {
        var j = tf.paragraphs[0].paragraphAttributes.justification;
        if (j == Justification.CENTER) just = "center";
        else if (j == Justification.RIGHT) just = "right";
        else if (j != Justification.LEFT) just = "justify";
    } catch (e3) {}

    var auto = true, leading = 0;
    try { auto = ca.autoLeading; leading = ca.leading; } catch (e4) {}

    var caps = false, smallCaps = false;
    try {
        caps = (ca.capitalization == FontCapsOption.ALLCAPS);
        smallCaps = (ca.capitalization == FontCapsOption.SMALLCAPS || ca.capitalization == FontCapsOption.ALLSMALLCAPS);
    } catch (e5) {}

    var font = "", fontFamily = "", fontStyle = "";
    try { font = ca.textFont.name; } catch (e6) {}
    try { fontFamily = ca.textFont.family; fontStyle = ca.textFont.style; } catch (e6b) {}

    // نص من غير Fill ولا Stroke مش هيظهر خالص، فبنخليه أسود ونقولك
    if (!fill && !stroke) {
        fill = [0, 0, 0];
        fillMissing = true;
    }

    var isPath = (tf.kind == TextType.PATHTEXT);
    var box = (tf.kind == TextType.AREATEXT);
    var x = 0, y = 0, w = 0, h = 0;
    var path = null;
    var rotation = 0;
    if (isPath) {
        path = convertPath(tf.textPath, L, T);
        path.closed = tf.textPath.closed;
    } else if (box) {
        var b = tf.textPath.geometricBounds; // [left, top, right, bottom]
        x = b[0] - L;
        y = T - b[1];
        w = b[2] - b[0];
        h = b[1] - b[3];
    } else {
        x = tf.anchor[0] - L;
        y = T - tf.anchor[1];
        var ang = textRotation(tf);
        if (Math.abs(ang) >= 3) rotation = -ang; // الأفتر بيدوّر في اتجاه عقارب الساعة
    }

    var tracking = 0;
    try { tracking = ca.tracking; } catch (e7) {}

    return {
        contents: tf.contents,
        font: font,
        fontFamily: fontFamily,
        fontStyle: fontStyle,
        fillMissing: fillMissing,
        size: ca.size,
        fill: fill,
        stroke: stroke,
        justification: just,
        tracking: tracking,
        autoLeading: auto,
        leading: leading,
        box: box,
        x: x,
        y: y,
        width: w,
        height: h,
        allCaps: caps,
        smallCaps: smallCaps,
        rotation: rotation,
        path: path,
        runs: null
    };
}

function gradData(color, b, L, T) {
    var gr = color.gradient;
    var stops = [];
    for (var i = 0; i < gr.gradientStops.length; i++) {
        var gs = gr.gradientStops[i];
        stops.push({ pos: gs.rampPoint / 100, color: toRGB(gs.color) || [0.5, 0.5, 0.5] });
    }
    stops.sort(function (a, b2) { return a.pos - b2.pos; });

    var type = (gr.type == GradientType.RADIAL) ? "radial" : "linear";

    // b = geometricBounds [left, top, right, bottom] (y لفوق)
    var w = b[2] - b[0], h = b[1] - b[3];
    var cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    var ang = 0;
    try { ang = color.angle; } catch (e0) {}
    var a = ang * Math.PI / 180;
    var ca = Math.cos(a), sa = Math.sin(a);

    var sx = 0, sy = 0, ex = 0, ey = 0;
    var ok = false;
    try {
        var len = color.length;
        var ox = color.origin[0], oy = color.origin[1];
        var ref = (type === "radial") ? Math.max(w, h) / 2 : (Math.abs(w * ca) + Math.abs(h * sa));
        var inside = ox >= b[0] - 0.3 * w && ox <= b[2] + 0.3 * w && oy >= b[3] - 0.3 * h && oy <= b[1] + 0.3 * h;
        // لو القيم دي منطقية بالنسبة للشكل بنستخدمها، وإلا بنحسب الاتجاه من حدود الشكل
        if (len > 0 && ref > 0 && len > 0.4 * ref && len < 2.5 * ref && inside) {
            sx = ox;
            sy = oy;
            if (type === "radial") { ex = ox + len; ey = oy; }
            else { ex = ox + ca * len; ey = oy + sa * len; }
            ok = true;
        }
    } catch (e1) {}

    if (!ok) {
        if (type === "radial") {
            sx = cx; sy = cy;
            ex = cx + Math.max(w, h) / 2; ey = cy;
        } else {
            var bl = Math.abs(w * ca) + Math.abs(h * sa);
            sx = cx - ca * bl / 2; sy = cy - sa * bl / 2;
            ex = cx + ca * bl / 2; ey = cy + sa * bl / 2;
        }
    }
    return { type: type, start: [sx - L, T - sy], end: [ex - L, T - ey], stops: stops, estimated: !ok };
}

// الـ Blending Mode بتاع العنصر (أو أقرب Group فوقه عليه Blend) كمفتاح بتاع الأفتر. NORMAL لو مفيش
function aiBlend(item) {
    var table = [
        ["COLORBURN", "COLOR_BURN"], ["COLORDODGE", "COLOR_DODGE"], ["DARKEN", "DARKEN"], ["DIFFERENCE", "DIFFERENCE"],
        ["EXCLUSION", "EXCLUSION"], ["HARDLIGHT", "HARD_LIGHT"], ["HUE", "HUE"], ["LIGHTEN", "LIGHTEN"],
        ["LUMINOSITY", "LUMINOSITY"], ["MULTIPLY", "MULTIPLY"], ["OVERLAY", "OVERLAY"], ["SATURATION", "SATURATION"],
        ["SCREEN", "SCREEN"], ["SOFTLIGHT", "SOFT_LIGHT"], ["COLORBLEND", "COLOR"]
    ];
    var p = item, guard = 0;
    while (p && guard++ < 30) {
        try {
            var bm = p.blendingMode;
            if (bm !== undefined && bm !== null && bm != BlendModes.NORMAL) {
                for (var i = 0; i < table.length; i++) {
                    try { if (bm == BlendModes[table[i][0]]) return table[i][1]; } catch (e1) {}
                }
            }
        } catch (e0) {}
        try { p = p.parent; } catch (e2) { break; }
        if (!p) break;
        try { if (p.typename === "Document") break; } catch (e3) { break; }
    }
    return "NORMAL";
}

// اسم العنصر زي ما هو في الإلستريتور: الاسم لو متسمّي، محتوى النص للتكست، وإلا نفس التسمية الافتراضية بتاعة لوحة الـ Layers
function aiName(item) {
    try { if (item.name) return item.name; } catch (e) {}
    try {
        var t = item.typename;
        if (t === "TextFrame") {
            var c = String(item.contents).replace(/[\r\n\u0003]+/g, " ").replace(/^\s+|\s+$/g, "");
            if (c) return c.substring(0, 40);
        }
        if (t === "CompoundPathItem") return "<Compound Path>";
        if (t === "GroupItem") return item.clipped ? "<Clip Group>" : "<Group>";
        if (t === "PathItem") return "<Path>";
    } catch (e2) {}
    return "<Item>";
}

function jisrVersion() { return "1.28.2"; }

function sendToAE(mode) {
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";

        var doc = app.activeDocument;
        var sel = doc.selection;
        if (!sel || sel.length === 0) return "ERR:Select at least one shape";

        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        var separated = (mode === "separated");
        var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;
        var L = ab[0], T = ab[1];

        // ---- تجميع الأشكال ----
        var list = [];
        var pathTextSkipped = 0;
        var clipCounter = 0;
        var clipNames = {};

        function collect(item, clips, clipId, owner) {
            var t = item.typename;
            if (t === "PathItem") {
                if (item.guides || item.clipping || item.pathPoints.length === 0) return;
                list.push({ ref: item, style: item, paths: [item], clips: clips, clipId: clipId, owner: owner });
            } else if (t === "CompoundPathItem") {
                if (item.pathItems.length === 0) return;
                var ps = [];
                for (var i = 0; i < item.pathItems.length; i++) ps.push(item.pathItems[i]);
                list.push({ ref: item, style: item.pathItems[0], paths: ps, clips: clips, clipId: clipId, owner: owner });
            } else if (t === "TextFrame") {
                if (!item.contents || item.contents.length === 0) return;
                list.push({ ref: item, isText: true, clips: clips, clipId: clipId, owner: owner });
            } else if (t === "GroupItem") {
                var nclips = clips, nid = clipId;
                if (item.clipped) {
                    var cp = getClipPath(item);
                    if (cp) {
                        clipCounter++;
                        nid = clipCounter;
                        nclips = clips.concat([cp]);
                        clipNames[nid] = aiName(item);
                    }
                }
                var nowner = item.name ? item.name : owner;
                for (var j = 0; j < item.pageItems.length; j++) collect(item.pageItems[j], nclips, nid, nowner);
            }
        }
        for (var s = 0; s < sel.length; s++) collect(sel[s], [], 0, "");

        if (list.length === 0) return "ERR:No shapes or text in selection";

        // الأمامي الأول
        for (var q = 0; q < list.length; q++) list[q].key = zKey(list[q].ref);
        list.sort(function (a, b) {
            var n = Math.min(a.key.length, b.key.length);
            for (var i = 0; i < n; i++) {
                if (a.key[i] !== b.key[i]) return b.key[i] - a.key[i];
            }
            return 0;
        });

        var layerMap = {};
        var notes = [];
        var layers = [];
        var bounds = [];

        for (var k = 0; k < list.length; k++) {
            var entry = list[k], st = entry.style;

            if (entry.isText) {
                var tf = entry.ref;
                var tname = aiName(tf);

                var info = buildRuns(tf);

                // نص عليه Gradient: بيتنقل كصورة عشان الشكل يفضل زي ما هو (الأفتر مبيسمحش بـ Gradient على النص من سكريبت)
                if (info.hasGrad) {
                    var img = exportItemPNG(doc, tf, L, T);
                    if (img) {
                        layers.push({
                            isText: true,
                            type: "image",
                            name: tname,
                            blend: aiBlend(tf),
                            path: img.path,
                            center: img.center,
                            scale: img.scale
                        });
                        notes.push("gradient text sent as image");
                        continue;
                    }
                    notes.push("gradient text: first color used");
                }

                var tmasks = null;
                if (entry.clips.length) {
                    tmasks = [];
                    for (var tci = 0; tci < entry.clips.length; tci++) {
                        var tmp2 = convertPath(entry.clips[tci], L, T);
                        tmp2.closed = true;
                        tmasks.push(tmp2);
                    }
                }

                var tdata = buildTextData(tf, L, T);
                if (tdata.fillMissing) notes.push("text without fill: black used");
                if (info.runs.length > 1) {
                    tdata.runs = info.runs;
                    if (info.truncated) notes.push("long text: styles read for the first 1500 characters");
                }
                layers.push({
                    isText: true,
                    type: "text",
                    name: tname,
                    blend: aiBlend(tf),
                    opacity: effOpacity(tf),
                    masks: tmasks,
                    text: tdata
                });
                continue;
            }

            var paths = [];
            for (var pi = 0; pi < entry.paths.length; pi++) paths.push(convertPath(entry.paths[pi], L, T));

            var fill = st.filled ? toRGB(st.fillColor) : null;
            var grad = null;
            if (st.filled && st.fillColor.typename === "GradientColor") {
                try {
                    grad = gradData(st.fillColor, entry.ref.geometricBounds, L, T);
                    if (grad.estimated) notes.push("gradient direction estimated from the shape bounds");
                } catch (eg) { grad = null; }
            }
            var stroke = null;
            if (st.stroked) {
                var sc = toRGB(st.strokeColor);
                if (sc) {
                    var dashes = [];
                    try {
                        var sd = st.strokeDashes;
                        if (sd && sd.length > 0) {
                            var pairs = Math.min(3, Math.ceil(sd.length / 2));
                            for (var di = 0; di < pairs; di++) {
                                var dv = sd[di * 2];
                                var gv = (sd[di * 2 + 1] !== undefined) ? sd[di * 2 + 1] : dv;
                                dashes.push(dv);
                                dashes.push(gv);
                            }
                        }
                    } catch (e3) {}
                    stroke = {
                        color: sc,
                        width: st.strokeWidth,
                        cap: (st.strokeCap == StrokeCap.ROUNDENDCAP) ? 2 : (st.strokeCap == StrokeCap.PROJECTINGENDCAP ? 3 : 1),
                        join: (st.strokeJoin == StrokeJoin.ROUNDENDJOIN) ? 2 : (st.strokeJoin == StrokeJoin.BEVELENDJOIN ? 3 : 1),
                        miter: st.strokeMiterLimit,
                        dashes: dashes
                    };
                }
            }

            var b = entry.ref.geometricBounds; // [left, top, right, bottom]
            var shape = {
                name: aiName(entry.ref),
                blend: aiBlend(entry.ref),
                paths: paths,
                fill: fill,
                grad: grad,
                stroke: stroke,
                opacity: effOpacity(entry.ref),
                center: [(b[0] + b[2]) / 2 - L, T - (b[1] + b[3]) / 2]
            };

            var splitLayer = (separated || grad || shape.blend !== "NORMAL"); // الشكل اللي عليه Blend Mode بياخد ليري لوحده
            var key = splitLayer ? ("s" + k) : ("c" + entry.clipId);
            var Ld = layerMap[key];
            if (!Ld) {
                var masks = null;
                if (entry.clips.length) {
                    masks = [];
                    for (var ci = 0; ci < entry.clips.length; ci++) {
                        var mp = convertPath(entry.clips[ci], L, T);
                        mp.closed = true;
                        masks.push(mp);
                    }
                }
                Ld = {
                    name: splitLayer ? shape.name : (entry.clipId ? clipNames[entry.clipId] : shape.name),
                    auto: !(splitLayer || entry.clipId),
                    blend: shape.blend,
                    owners: [],
                    center: [0, 0],
                    masks: masks,
                    shapes: []
                };
                layerMap[key] = Ld;
                layers.push(Ld);
                bounds.push([1e9, -1e9, -1e9, 1e9]);
                Ld.idx = bounds.length - 1;
            }
            Ld.shapes.push(shape);
            Ld.owners.push(entry.owner || "");
            var bb = bounds[Ld.idx];
            if (b[0] < bb[0]) bb[0] = b[0];
            if (b[1] > bb[1]) bb[1] = b[1];
            if (b[2] > bb[2]) bb[2] = b[2];
            if (b[3] < bb[3]) bb[3] = b[3];
        }

        var outLayers = [];
        for (var li = 0; li < layers.length; li++) {
            if (layers[li].isText) {
                outLayers.push(layers[li]);
                continue;
            }
            var bl = bounds[layers[li].idx];
            var lname = layers[li].name;
            if (layers[li].auto && layers[li].shapes.length > 1) {
                // أكتر من شكل في ليري واحدة: اسم الـ Group اللي جواه لو كلهم منه، وإلا اسم أول شكل + عددهم
                var ow = layers[li].owners, same = ow[0] !== "";
                for (var oi = 1; oi < ow.length; oi++) if (ow[oi] !== ow[0]) same = false;
                lname = same ? ow[0] : (layers[li].shapes[0].name + " +" + (layers[li].shapes.length - 1));
            }
            outLayers.push({
                blend: layers[li].blend,
                name: lname,
                center: [(bl[0] + bl[2]) / 2 - L, T - (bl[1] + bl[3]) / 2],
                masks: layers[li].masks,
                shapes: layers[li].shapes
            });
        }

        var data = {
            mode: separated ? "separated" : "combined",
            width: ab[2] - ab[0],
            height: ab[1] - ab[3],
            layers: outLayers
        };

        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() + "(" + aeImport.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");

        var seen = {}, uniq = [];
        for (var ni = 0; ni < notes.length; ni++) {
            if (!seen[notes[ni]]) { seen[notes[ni]] = true; uniq.push(notes[ni]); }
        }
        return "OK:" + list.length + (uniq.length ? " (" + uniq.join("; ") + ")" : "");
    } catch (e) {
        return "ERR:" + e.message;
    }
}

// ----------------------------------------------------------------------
// Push as Image: التحديد يتحول PNG ويتحط في الأفتر كـ Footage
// ----------------------------------------------------------------------

function sendImageToAE() {
    var src = null, tmp = null;
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";
        src = app.activeDocument;
        var sel = src.selection;
        if (!sel || sel.length === 0) return "ERR:Select something first";

        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        var EXPORT_SCALE = 2; // الصورة بتتصدّر 200% وبتتصغّر في الأفتر عشان تبقى حادة

        var ab = src.artboards[src.artboards.getActiveArtboardIndex()].artboardRect;
        var L = ab[0], T = ab[1];

        var minL = 1e9, maxR = -1e9, maxT = -1e9, minB = 1e9;
        for (var i = 0; i < sel.length; i++) {
            var b = sel[i].visibleBounds;
            if (b[0] < minL) minL = b[0];
            if (b[2] > maxR) maxR = b[2];
            if (b[1] > maxT) maxT = b[1];
            if (b[3] < minB) minB = b[3];
        }
        var w = maxR - minL, h = maxT - minB;
        var name = aiName(sel[0]) + (sel.length > 1 ? " +" + (sel.length - 1) : "");

        app.copy();
        tmp = app.documents.add(DocumentColorSpace.RGB, Math.ceil(w) + 2, Math.ceil(h) + 2);
        app.paste();

        var ps = tmp.selection;
        if (!ps || ps.length === 0) {
            tmp.close(SaveOptions.DONOTSAVECHANGES);
            tmp = null;
            return "ERR:Paste failed";
        }

        var pl = 1e9, pr = -1e9, pt = -1e9, pb = 1e9;
        for (var j = 0; j < ps.length; j++) {
            var bj = ps[j].visibleBounds;
            if (bj[0] < pl) pl = bj[0];
            if (bj[2] > pr) pr = bj[2];
            if (bj[1] > pt) pt = bj[1];
            if (bj[3] < pb) pb = bj[3];
        }
        var tab = tmp.artboards[0].artboardRect;
        var dx = (tab[0] + tab[2]) / 2 - (pl + pr) / 2;
        var dy = (tab[1] + tab[3]) / 2 - (pt + pb) / 2;
        for (var m = 0; m < ps.length; m++) ps[m].translate(dx, dy);

        var opts = new ExportOptionsPNG24();
        opts.antiAliasing = true;
        opts.transparency = true;
        opts.artBoardClipping = true;
        opts.horizontalScale = 100 * EXPORT_SCALE;
        opts.verticalScale = 100 * EXPORT_SCALE;

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var file = new File(folder.fsName + "/img_" + (new Date().getTime()) + ".png");
        tmp.exportFile(file, ExportType.PNG24, opts);

        tmp.close(SaveOptions.DONOTSAVECHANGES);
        tmp = null;
        try { app.activeDocument = src; } catch (e0) {}

        var data = {
            path: file.fsName,
            name: name,
            width: ab[2] - ab[0],
            height: ab[1] - ab[3],
            center: [(minL + maxR) / 2 - L, T - (maxT + minB) / 2],
            scale: 100 / EXPORT_SCALE,
            blend: (sel.length === 1) ? aiBlend(sel[0]) : "NORMAL"
        };

        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() + "(" + aeImportImage.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");

        return "OK:1";
    } catch (e) {
        try { if (tmp) tmp.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
        try { if (src) app.activeDocument = src; } catch (e3) {}
        return "ERR:" + e.message;
    }
}


// ---- Push Images Separated: كل عنصر محدد بيتبعت صورة PNG لوحدها في نفس مكانه ----

function sendImagesSeparatedToAE() {
    var src = null, tmp = null, origSel = [];
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";
        src = app.activeDocument;
        var sel0 = src.selection;
        if (!sel0 || sel0.length === 0) return "ERR:Select something first";

        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        var EXPORT_SCALE = 2;
        var ab = src.artboards[src.artboards.getActiveArtboardIndex()].artboardRect;
        var L = ab[0], T = ab[1];

        // الأمامي الأول (نفس ترتيب باقي الأزرار)
        var items = [];
        for (var a = 0; a < sel0.length; a++) { items.push(sel0[a]); origSel.push(sel0[a]); }
        var keys = [];
        for (var q = 0; q < items.length; q++) keys.push({ ref: items[q], key: zKey(items[q]) });
        keys.sort(function (x, y) {
            var n = Math.min(x.key.length, y.key.length);
            for (var i = 0; i < n; i++) {
                if (x.key[i] !== y.key[i]) return y.key[i] - x.key[i];
            }
            return 0;
        });

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var stamp = new Date().getTime();
        var out = [];

        for (var k = 0; k < keys.length; k++) {
            var item = keys[k].ref;
            var b = item.visibleBounds;
            var w = b[2] - b[0], h = b[1] - b[3];
            if (!(w > 0 && h > 0)) continue;

            src.selection = null;
            item.selected = true;
            app.copy();

            tmp = app.documents.add(DocumentColorSpace.RGB, Math.ceil(w) + 2, Math.ceil(h) + 2);
            app.paste();
            var ps = tmp.selection;
            if (!ps || ps.length === 0) {
                tmp.close(SaveOptions.DONOTSAVECHANGES);
                tmp = null;
                try { app.activeDocument = src; } catch (e0) {}
                continue;
            }
            var pl = 1e9, pr = -1e9, pt = -1e9, pb = 1e9;
            for (var j = 0; j < ps.length; j++) {
                var bj = ps[j].visibleBounds;
                if (bj[0] < pl) pl = bj[0];
                if (bj[2] > pr) pr = bj[2];
                if (bj[1] > pt) pt = bj[1];
                if (bj[3] < pb) pb = bj[3];
            }
            var tab = tmp.artboards[0].artboardRect;
            var dx = (tab[0] + tab[2]) / 2 - (pl + pr) / 2;
            var dy = (tab[1] + tab[3]) / 2 - (pt + pb) / 2;
            for (var m = 0; m < ps.length; m++) ps[m].translate(dx, dy);

            var opts = new ExportOptionsPNG24();
            opts.antiAliasing = true;
            opts.transparency = true;
            opts.artBoardClipping = true;
            opts.horizontalScale = 100 * EXPORT_SCALE;
            opts.verticalScale = 100 * EXPORT_SCALE;
            var file = new File(folder.fsName + "/img_" + stamp + "_" + k + ".png");
            tmp.exportFile(file, ExportType.PNG24, opts);
            tmp.close(SaveOptions.DONOTSAVECHANGES);
            tmp = null;
            try { app.activeDocument = src; } catch (e1) {}

            out.push({
                type: "image",
                name: aiName(item),
                blend: aiBlend(item),
                path: file.fsName,
                center: [(b[0] + b[2]) / 2 - L, T - (b[1] + b[3]) / 2],
                scale: 100 / EXPORT_SCALE
            });
        }

        // نرجّع التحديد الأصلي
        try { src.selection = origSel; } catch (e2) {}

        if (out.length === 0) return "ERR:Nothing to export";

        var data = { mode: "separated", width: ab[2] - ab[0], height: ab[1] - ab[3], layers: out };
        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() + "(" + aeImport.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");

        return "OK:" + out.length + " images";
    } catch (e) {
        try { if (tmp) tmp.close(SaveOptions.DONOTSAVECHANGES); } catch (e3) {}
        try { if (src) app.activeDocument = src; } catch (e4) {}
        try { if (src) src.selection = origSel; } catch (e5) {}
        return "ERR:" + e.message;
    }
}

// ---- Send Artboard (Illustrator): الـ Artboard النشطة كلها صورة PNG واحدة ----

function sendArtboardToAE() {
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";
        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        var src = app.activeDocument;
        var ai = src.artboards.getActiveArtboardIndex();
        var abo = src.artboards[ai];
        var r = abo.artboardRect;
        var w = r[2] - r[0], h = r[1] - r[3];
        var EXPORT_SCALE = 2;

        var opts = new ExportOptionsPNG24();
        opts.antiAliasing = true;
        opts.transparency = true;
        opts.artBoardClipping = true;
        opts.horizontalScale = 100 * EXPORT_SCALE;
        opts.verticalScale = 100 * EXPORT_SCALE;

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var file = new File(folder.fsName + "/ab_" + (new Date().getTime()) + ".png");
        src.exportFile(file, ExportType.PNG24, opts);

        var data = {
            path: file.fsName,
            name: abo.name || "Artboard",
            width: w,
            height: h,
            center: [w / 2, h / 2],
            scale: 100 / EXPORT_SCALE
        };

        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() + "(" + aeImportImage.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");
        return "OK:artboard " + data.name + " (" + Math.round(w) + "x" + Math.round(h) + ")";
    } catch (e) {
        return "ERR:" + e.message;
    }
}

// ----------------------------------------------------------------------
// Send as AI / PSD: العنصر المحدد بس بيتحفظ كملف AI أو PSD ويتحط في الأفتر في مكانه
// ----------------------------------------------------------------------

function sendFileToAE(kind) {
    var tmp = null, src = null;
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";

        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        src = app.activeDocument;
        var sel = src.selection;
        if (!sel || sel.length === 0) return "ERR:Select at least one object";

        var asPSD = (kind === "psd");

        var ab = src.artboards[src.artboards.getActiveArtboardIndex()].artboardRect;
        var L = ab[0], T = ab[1];

        var minL = 1e9, maxR = -1e9, maxT = -1e9, minB = 1e9;
        for (var i = 0; i < sel.length; i++) {
            var b = sel[i].visibleBounds;
            if (b[0] < minL) minL = b[0];
            if (b[2] > maxR) maxR = b[2];
            if (b[1] > maxT) maxT = b[1];
            if (b[3] < minB) minB = b[3];
        }
        var name = aiName(sel[0]) + (sel.length > 1 ? " +" + (sel.length - 1) : "");

        // مستند جديد فيه العنصر بس، والـ Artboard بتتظبط على حجمه بالظبط
        app.copy();
        tmp = app.documents.add(asPSD ? DocumentColorSpace.RGB : src.documentColorSpace, 100, 100);
        app.paste();

        var ps = tmp.selection;
        if (!ps || ps.length === 0) {
            tmp.close(SaveOptions.DONOTSAVECHANGES);
            tmp = null;
            return "ERR:Paste failed";
        }
        var pl = 1e9, pr = -1e9, pt = -1e9, pb = 1e9;
        for (var j = 0; j < ps.length; j++) {
            var bj = ps[j].visibleBounds;
            if (bj[0] < pl) pl = bj[0];
            if (bj[2] > pr) pr = bj[2];
            if (bj[1] > pt) pt = bj[1];
            if (bj[3] < pb) pb = bj[3];
        }
        tmp.artboards[0].artboardRect = [pl, pt, pr, pb];

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var stamp = new Date().getTime();
        var file = new File(folder.fsName + "/obj_" + stamp + (asPSD ? ".psd" : ".ai"));

        if (asPSD) {
            var po = new ExportOptionsPhotoshop();
            po.resolution = 72;
            po.antiAliasing = true;
            po.writeLayers = true;
            po.editableText = true;
            po.maximumEditability = true;
            po.imageColorSpace = ImageColorSpace.RGB;
            try { po.artBoardClipping = true; } catch (e1) {}
            tmp.exportFile(file, ExportType.PHOTOSHOP, po);
        } else {
            var ao = new IllustratorSaveOptions();
            ao.pdfCompatible = true; // الأفتر بيقرا الـ AI من الـ PDF اللي جواه
            tmp.saveAs(file, ao);
        }

        tmp.close(SaveOptions.DONOTSAVECHANGES);
        tmp = null;
        try { app.activeDocument = src; } catch (e2) {}

        var data = {
            kind: asPSD ? "psd" : "ai",
            blend: (sel.length === 1) ? aiBlend(sel[0]) : "NORMAL",
            path: file.fsName,
            name: name,
            width: ab[2] - ab[0],
            height: ab[1] - ab[3],
            center: [(minL + maxR) / 2 - L, T - (maxT + minB) / 2]
        };

        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() + "(" + aeFileImport.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");

        return "OK:1";
    } catch (e) {
        try { if (tmp) tmp.close(SaveOptions.DONOTSAVECHANGES); } catch (e3) {}
        try { if (src) app.activeDocument = src; } catch (e4) {}
        return "ERR:" + e.message;
    }
}

// ======================================================================
// Photoshop  ->  After Effects
//   - Text/Shape بسيط           -> Layer حقيقية (Text Layer / Shape Layer)
//   - Text/Shape عليه Styles    -> Layer واحدة بكل الـ Styles (عن طريق PSD)
//   - غير كده                   -> صورة PNG
// ======================================================================

// بيتنفذ جوه After Effects (بيتبعت من الفوتوشوب) - التعليقات هنا بالإنجليزي بس
// بيعتمد على __aeImport و __aeGrad اللي بيتبعتوا معاه في نفس الرسالة
function aePSImport(data) {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) {
        alert("Jisr: open a composition and make it active first.");
        return;
    }

    var offX = (comp.width - data.width) / 2;
    var offY = (comp.height - data.height) / 2;

    // Photoshop blend mode (string id) -> After Effects BlendingMode key
    var modes = {
        normal: "NORMAL", passThrough: "NORMAL", dissolve: "DISSOLVE",
        darken: "DARKEN", multiply: "MULTIPLY", colorBurn: "COLOR_BURN",
        linearBurn: "LINEAR_BURN", darkerColor: "DARKER_COLOR",
        lighten: "LIGHTEN", screen: "SCREEN", colorDodge: "COLOR_DODGE",
        linearDodge: "LINEAR_DODGE", lighterColor: "LIGHTER_COLOR",
        overlay: "OVERLAY", softLight: "SOFT_LIGHT", hardLight: "HARD_LIGHT",
        vividLight: "VIVID_LIGHT", linearLight: "LINEAR_LIGHT", pinLight: "PIN_LIGHT",
        hardMix: "HARD_MIX", difference: "DIFFERENCE", exclusion: "EXCLUSION",
        subtract: "SUBTRACT", divide: "DIVIDE", hue: "HUE", saturation: "SATURATION",
        color: "COLOR", luminosity: "LUMINOSITY"
    };

    function applyBlend(layer, blend) {
        var key = modes[blend];
        if (key && key !== "NORMAL") {
            try { layer.blendingMode = BlendingMode[key]; } catch (e1) {}
        }
    }

    function addImage(u) {
        var footage = u._item;
        if (!footage) {
            var f = new File(__aeAsset(u.path));
            if (!f.exists) return;
            var before = __aeSnap();
            footage = app.project.importFile(new ImportOptions(f));
            __aeTidy(before, __aeFolder());
        }
        var layer = comp.layers.add(footage);
        layer.name = u.name;
        var tr = layer.property("ADBE Transform Group");
        tr.property("ADBE Position").setValue([offX + u.center[0], offY + u.center[1]]);
        tr.property("ADBE Opacity").setValue(u.opacity);
        applyBlend(layer, u.blend);
    }

    // aligns the centre of the text's real outline with the centre of the Photoshop text (paragraph text)
    function alignInk(layer, ink) {
        var id = app.findMenuCommandId("Create Shapes from Text");
        if (!id) return;
        comp.openInViewer();
        for (var i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
        layer.selected = true;
        app.executeCommand(id);

        var sel = comp.selectedLayers;
        var sh = null;
        for (var j = 0; j < sel.length; j++) {
            if (sel[j] instanceof ShapeLayer) { sh = sel[j]; break; }
        }
        layer.enabled = true;
        if (!sh) return;

        var r = sh.sourceRectAtTime(0, false);
        var st = sh.property("ADBE Transform Group");
        var sp = st.property("ADBE Position").value;
        var sa = st.property("ADBE Anchor Point").value;
        var cx = sp[0] + r.left + r.width / 2 - sa[0];
        var cy = sp[1] + r.top + r.height / 2 - sa[1];
        sh.remove();

        var wantX = offX + (ink[0] + ink[2]) / 2;
        var wantY = offY + (ink[1] + ink[3]) / 2;
        var pp = layer.property("ADBE Transform Group").property("ADBE Position");
        var pv = pp.value;
        pp.setValue([pv[0] + (wantX - cx), pv[1] + (wantY - cy)]);
    }

    function addText(u) {
        var t = u.text;
        var layer;
        if (t.box) layer = comp.layers.addBoxText([t.width, t.height], t.contents);
        else layer = comp.layers.addText(t.contents);
        layer.name = u.name;

        var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
        var td = prop.value;
        try { td.font = t.font; } catch (e1) {}
        td.fontSize = t.size;
        td.applyFill = true;
        td.fillColor = t.color;
        if (t.stroke) {
            try {
                td.applyStroke = true;
                td.strokeColor = t.stroke.color;
                td.strokeWidth = t.stroke.width;
                td.strokeOverFill = t.stroke.overFill;
            } catch (es) {}
        } else {
            td.applyStroke = false;
        }

        var justs = {
            left: ParagraphJustification.LEFT_JUSTIFY,
            center: ParagraphJustification.CENTER_JUSTIFY,
            right: ParagraphJustification.RIGHT_JUSTIFY,
            justify: ParagraphJustification.FULL_JUSTIFY_LASTLINE_LEFT
        };
        try { td.justification = justs[t.justification]; } catch (e2) {}
        try { td.tracking = t.tracking; } catch (e3) {}
        try { if (t.baselineShift) td.baselineShift = t.baselineShift; } catch (e3b) {}
        try {
            if (t.autoLeading) {
                td.autoLeading = true;
            } else {
                td.autoLeading = false;
                td.leading = t.leading;
            }
        } catch (e4) {}
        try {
            td.fauxBold = t.fauxBold;
            td.fauxItalic = t.fauxItalic;
            td.allCaps = t.allCaps;
            td.smallCaps = t.smallCaps;
        } catch (e5) {}

        // أجزاء النص بستايلات مختلفة (Font / Size / لون / تراكنج) - After Effects 24.3 وأحدث
        if (t.runs && t.runs.length > 1 && typeof td.characterRange === "function") {
            for (var ri = 0; ri < t.runs.length; ri++) {
                var rn = t.runs[ri];
                try {
                    var cr = td.characterRange(rn.s, rn.e);
                    if (rn.font) { try { cr.font = rn.font; } catch (e8) {} }
                    cr.fontSize = rn.size;
                    if (rn.fill) cr.fillColor = rn.fill;
                    try { cr.tracking = rn.tracking; } catch (e9) {}
                } catch (e10) {}
            }
        }
        prop.setValue(td);

        var tr = layer.property("ADBE Transform Group");
        var pos = [offX + t.x, offY + t.y];
        tr.property("ADBE Position").setValue(pos);
        if (t.rotation) {
            try { tr.property("ADBE Rotate Z").setValue(t.rotation); } catch (er1) {}
        }
        if (t.scaleX && Math.abs(t.scaleX - 100) > 0.01) {
            try { tr.property("ADBE Scale").setValue([t.scaleX, 100]); } catch (es1) {}
        }

        if (t.box) {
            // line the top-left corner of the text box up with the Photoshop box
            try {
                var rect = layer.sourceRectAtTime(0, false);
                var anc = tr.property("ADBE Anchor Point").value;
                tr.property("ADBE Position").setValue([
                    pos[0] - (rect.left - anc[0]),
                    pos[1] - (rect.top - anc[1])
                ]);
            } catch (e6) {}
            if (t.ink && !t.rotation) {
                try { alignInk(layer, t.ink); } catch (e14) {}
            }
        }
        tr.property("ADBE Opacity").setValue(u.opacity);
        applyBlend(layer, u.blend);

        // shadow / glow: Drop Shadow effects on the same text layer (no extra layers)
        if (u.fx && u.fx.length) applyFx(layer, u.fx);
    }

    // shadow / glow: Drop Shadow effects on the same layer (text or shape)
    function applyFx(layer, list) {
        for (var fi = 0; fi < list.length; fi++) {
            var f = list[fi];
            try {
                var fx = layer.property("ADBE Effect Parade").addProperty("ADBE Drop Shadow");
                var fc = f.color;
                fx.property(1).setValue([fc[0], fc[1], fc[2], 1]);
                var fop = fx.property(2);
                var fmx = 100;
                try { if (fop.hasMax) fmx = fop.maxValue; } catch (e12) {}
                fop.setValue(f.opacity / 100 * fmx);
                fx.property(3).setValue(f.direction);
                fx.property(4).setValue(f.distance);
                fx.property(5).setValue(f.softness);
                fx.name = "PS " + f.kind;
            } catch (e13) {}
        }
    }

    // true if the layer has at least one enabled (editable) layer style
    function hasStyles(layer) {
        try {
            var ls = layer.property("ADBE Layer Styles");
            for (var i = 1; i <= ls.numProperties; i++) {
                var p = ls.property(i);
                if (p.matchName.indexOf("/enabled") !== -1 && p.enabled) return true;
            }
        } catch (e) {}
        return false;
    }

    function selectOnly(layer) {
        for (var i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
        layer.selected = true;
    }

    // a Photoshop layer (with all of its layer styles) imported through a one-layer PSD
    function addPSD(u) {
        var psdComp = u._item;
        if (!psdComp) {
            var f = new File(__aeAsset(u.path));
            if (!f.exists) return;
            var before = __aeSnap();
            var io = new ImportOptions(f);
            io.importAs = ImportAsType.COMP;
            psdComp = app.project.importFile(io);
            __aeTidy(before, __aeFolder());
        }
        if (!psdComp || psdComp.numLayers < 1) return;

        psdComp.layer(1).copyToComp(comp);
        var layer = comp.layer(1);
        layer.name = u.name;

        // psd comp coordinates = Photoshop document coordinates
        var tr = layer.property("ADBE Transform Group");
        var pv = tr.property("ADBE Position").value;
        var org = u.origin || [0, 0];
        tr.property("ADBE Position").setValue([pv[0] - org[0] + offX, pv[1] - org[1] + offY]);
        tr.property("ADBE Opacity").setValue(u.opacity);
        applyBlend(layer, u.blend);

        // text: try to turn the imported layer into a live text layer, keeping its styles
        if (u.isText && u.convert && hasStyles(layer)) {
            try {
                var id = app.findMenuCommandId("Convert To Editable Text");
                if (!id) id = app.findMenuCommandId("Convert to Editable Text");
                if (id) {
                    comp.openInViewer();
                    selectOnly(layer);
                    app.executeCommand(id);
                    var sel = comp.selectedLayers;
                    if (sel.length === 1 && sel[0] instanceof TextLayer) {
                        if (!hasStyles(sel[0])) {
                            // conversion dropped the styles: go back to the exact (image) version
                            app.executeCommand(16);
                        }
                    }
                }
            } catch (e) {}
        }
    }

    // الاستيراد ونقل العناصر في الـ Project بره الـ Undo Group (عشان الـ Undo ما يلمسهمش)
    for (var pi0 = 0; pi0 < data.layers.length; pi0++) {
        var pu = data.layers[pi0];
        if (pu.type === "text" || pu.type === "shape") continue;
        try {
            var pf = new File(__aeAsset(pu.path));
            if (!pf.exists) continue;
            var pb = __aeSnap();
            var pio = new ImportOptions(pf);
            if (pu.type === "psd") pio.importAs = ImportAsType.COMP;
            pu._item = app.project.importFile(pio);
            __aeTidy(pb, __aeFolder());
        } catch (epi) {}
    }

    app.beginUndoGroup("Import layers from Photoshop");
    try {
        // data.layers is back-most first, so each new layer lands on top
        for (var i = 0; i < data.layers.length; i++) {
            var u = data.layers[i];
            if (u.type === "text") {
                addText(u);
            } else if (u.type === "shape") {
                __aeImport(u.shapeData, true);
                applyBlend(comp.layer(1), u.blend);
                if (u.fx && u.fx.length) applyFx(comp.layer(1), u.fx);
            } else if (u.type === "psd") {
                addPSD(u);
            } else {
                addImage(u);
            }
        }
    } catch (e) {
        alert("Jisr error: " + e.message);
    }
    app.endUndoGroup();
}

// ---- جوه Photoshop ----

function pxVal(u) {
    if (u === undefined || u === null) return 0;
    if (typeof u === "number") return u;
    try { if (u.type === "px") return u.value; } catch (e) {}
    return u.as("px");
}

function psNum(o, key) {
    var k = stringIDToTypeID(key);
    try { return o.getUnitDoubleValue(k); } catch (e1) {}
    try { return o.getDouble(k); } catch (e2) {}
    return o.getInteger(k);
}

function psRGB(o) {
    return [psNum(o, "red") / 255, psNum(o, "grain") / 255, psNum(o, "blue") / 255];
}

function psFindLayer(container, id) {
    for (var i = 0; i < container.layers.length; i++) {
        var l = container.layers[i];
        try { if (l.id === id) return l; } catch (e) {}
        if (l.typename === "LayerSet") {
            var f = psFindLayer(l, id);
            if (f) return f;
        }
    }
    return null;
}

// حدود الـ Artboard من وصف الليري (لو الليري نفسها Artboard)
function psArtboardRect(d) {
    try {
        if (!d.hasKey(stringIDToTypeID("artboard"))) return null;
        var r = d.getObjectValue(stringIDToTypeID("artboard")).getObjectValue(stringIDToTypeID("artboardRect"));
        return { l: psNum(r, "left"), t: psNum(r, "top"), r: psNum(r, "right"), b: psNum(r, "bottom") };
    } catch (e) { return null; }
}

// الـ Artboard اللي الليري جواها (بيدوّر في الـ Groups اللي فوقها). لو مفيش Artboards بيرجّع المستند كله
function psArtboardOf(src, id, inf, docW, docH) {
    var rc = psArtboardRect(inf.d);
    var abName = rc ? inf.name : "";
    if (!rc) {
        try {
            var layer = psFindLayer(src, id);
            var p = layer ? layer.parent : null;
            var guard = 0;
            while (p && p.typename !== "Document" && guard++ < 60) {
                var ref = new ActionReference();
                ref.putIdentifier(charIDToTypeID("Lyr "), p.id);
                rc = psArtboardRect(executeActionGet(ref));
                if (rc) { abName = p.name; break; }
                p = p.parent;
            }
        } catch (e) {}
    }
    if (rc && rc.r - rc.l > 0 && rc.b - rc.t > 0) return { x: rc.l, y: rc.t, w: rc.r - rc.l, h: rc.b - rc.t, found: true, name: abName };
    return { x: 0, y: 0, w: docW, h: docH, found: false, name: "" };
}

function psSelectedLayers() {
    var doc = app.activeDocument;
    var out = [];

    var hasBg = true;
    try { doc.backgroundLayer; } catch (e0) { hasBg = false; }

    var ref = new ActionReference();
    ref.putEnumerated(charIDToTypeID("Dcmn"), charIDToTypeID("Ordn"), charIDToTypeID("Trgt"));
    var desc = executeActionGet(ref);

    if (desc.hasKey(stringIDToTypeID("targetLayers"))) {
        var list = desc.getList(stringIDToTypeID("targetLayers"));
        for (var i = 0; i < list.count; i++) {
            var idx = list.getReference(i).getIndex();
            if (!hasBg) idx += 1;
            var r = new ActionReference();
            r.putProperty(charIDToTypeID("Prpr"), stringIDToTypeID("layerID"));
            r.putIndex(charIDToTypeID("Lyr "), idx);
            out.push({ idx: idx, id: executeActionGet(r).getInteger(stringIDToTypeID("layerID")) });
        }
    } else {
        var r2 = new ActionReference();
        r2.putProperty(charIDToTypeID("Prpr"), stringIDToTypeID("layerID"));
        r2.putEnumerated(charIDToTypeID("Lyr "), charIDToTypeID("Ordn"), charIDToTypeID("Trgt"));
        out.push({ idx: 0, id: executeActionGet(r2).getInteger(stringIDToTypeID("layerID")) });
    }

    out.sort(function (a, b) { return a.idx - b.idx; }); // الخلفي الأول
    return out;
}

function psBounds(descriptor, key) {
    var b = descriptor.getObjectValue(stringIDToTypeID(key || "bounds")); // "bounds" بيشمل الـ Layer Effects
    return {
        l: b.getUnitDoubleValue(stringIDToTypeID("left")),
        t: b.getUnitDoubleValue(stringIDToTypeID("top")),
        r: b.getUnitDoubleValue(stringIDToTypeID("right")),
        b: b.getUnitDoubleValue(stringIDToTypeID("bottom"))
    };
}

function psLayerInfo(id) {
    var ref = new ActionReference();
    ref.putIdentifier(charIDToTypeID("Lyr "), id);
    var d = executeActionGet(ref);
    var bb = psBounds(d, "bounds");

    // حدود الليري من غير الـ Effects
    var gb = { l: bb.l, t: bb.t, r: bb.r, b: bb.b };
    try { gb = psBounds(d, "boundsNoEffects"); } catch (e0) {}

    var kind = 0;
    try { kind = d.getInteger(stringIDToTypeID("layerKind")); } catch (e1) {}
    var hasEffects = false;
    try { hasEffects = d.hasKey(stringIDToTypeID("layerEffects")); } catch (e2) {}
    var hasMask = false;
    try {
        hasMask = d.hasKey(stringIDToTypeID("hasUserMask")) && d.getBoolean(stringIDToTypeID("hasUserMask"));
    } catch (e3) {}

    return {
        name: d.getString(stringIDToTypeID("name")),
        opacity: Math.round(d.getInteger(stringIDToTypeID("opacity")) / 255 * 100),
        blend: typeIDToStringID(d.getEnumerationValue(stringIDToTypeID("mode"))),
        kind: kind,          // 3 = Text, 4 = Shape
        hasEffects: hasEffects,
        hasMask: hasMask,
        d: d,
        gb: gb,
        l: bb.l, t: bb.t, r: bb.r, b: bb.b
    };
}

function psActiveLayerBounds(key) {
    var ref = new ActionReference();
    ref.putEnumerated(charIDToTypeID("Lyr "), charIDToTypeID("Ordn"), charIDToTypeID("Trgt"));
    return psBounds(executeActionGet(ref), key || "bounds");
}

// نسخ ليري (أو Group) من الدوكيومنت الحالي لدوكيومنت تاني
function psDuplicateTo(layerId, targetDocId) {
    var dd = new ActionDescriptor();
    var from = new ActionReference();
    from.putIdentifier(charIDToTypeID("Lyr "), layerId);
    dd.putReference(charIDToTypeID("null"), from);
    var to = new ActionReference();
    to.putIdentifier(charIDToTypeID("Dcmn"), targetDocId);
    dd.putReference(charIDToTypeID("T   "), to);
    dd.putInteger(charIDToTypeID("Vrsn"), 5);
    executeAction(charIDToTypeID("Dplc"), dd, DialogModes.NO);
}

// ---- Layer Styles بتاعة النص: بتتحول لحاجات بتتحط على نفس الليري ----

function psParseStyles(d) {
    var res = { fx: [], stroke: null, colorOverlay: null, gradFirst: null, skipped: [] };
    var le = null;
    try { le = d.getObjectValue(stringIDToTypeID("layerEffects")); } catch (e) { return res; }
    try {
        if (d.hasKey(stringIDToTypeID("layerFXVisible")) && !d.getBoolean(stringIDToTypeID("layerFXVisible"))) return res;
    } catch (e0) {}

    function enabledOf(o) {
        try { return o.getBoolean(stringIDToTypeID("enabled")); } catch (e1) { return true; }
    }

    // الفوتوشوب 2021 وأحدث بيخزّن الـ Styles في قوائم (dropShadowMulti ...)، والأقدم في مفتاح عادي
    function list(name) {
        var out = [];
        try {
            var km = stringIDToTypeID(name + "Multi");
            if (le.hasKey(km)) {
                var l = le.getList(km);
                for (var i = 0; i < l.count; i++) {
                    var o = l.getObjectValue(i);
                    if (enabledOf(o)) out.push(o);
                }
                return out;
            }
        } catch (e2) {}
        try {
            var k = stringIDToTypeID(name);
            if (le.hasKey(k)) {
                var o2 = le.getObjectValue(k);
                if (enabledOf(o2)) out.push(o2);
            }
        } catch (e3) {}
        return out;
    }

    function colorOf(o) {
        try { return psRGB(o.getObjectValue(stringIDToTypeID("color"))); } catch (e4) {}
        try {
            var cols = o.getObjectValue(stringIDToTypeID("gradient")).getList(stringIDToTypeID("colors"));
            return psRGB(cols.getObjectValue(0).getObjectValue(stringIDToTypeID("color")));
        } catch (e5) {}
        return [1, 1, 1];
    }
    function modeOf(o) {
        try { return typeIDToStringID(o.getEnumerationValue(stringIDToTypeID("mode"))); } catch (e6) { return "normal"; }
    }
    function numOf(o, k, def) {
        try { return psNum(o, k); } catch (e7) { return def; }
    }

    var i;

    // Drop Shadow
    var shadows = list("dropShadow");
    for (i = 0; i < shadows.length; i++) {
        var ds = shadows[i];
        var ang = numOf(ds, "localLightingAngle", 120);
        var dist = numOf(ds, "distance", 5);
        var rad = ang * Math.PI / 180;
        var sx = -Math.cos(rad) * dist, sy = Math.sin(rad) * dist; // اتجاه الظل على الشاشة
        var dir = Math.atan2(sx, -sy) * 180 / Math.PI;
        if (dir < 0) dir += 360;
        res.fx.push({ kind: "Shadow", color: colorOf(ds), opacity: numOf(ds, "opacity", 75),
                      direction: dir, distance: dist, softness: numOf(ds, "blur", 5) });
    }

    // Outer Glow = ظل من غير مسافة
    var glows = list("outerGlow");
    for (i = 0; i < glows.length; i++) {
        var og = glows[i];
        var spread = numOf(og, "chokeMatte", 0);
        var glow = { kind: "Glow", color: colorOf(og), opacity: numOf(og, "opacity", 75),
                     direction: 0, distance: 0, softness: numOf(og, "blur", 5) };
        res.fx.push(glow);
        if (spread >= 10) {
            res.fx.push({ kind: "Glow 2", color: glow.color, opacity: glow.opacity,
                          direction: 0, distance: 0, softness: glow.softness });
        }
    }

    // Stroke
    var strokes = list("frameFX");
    if (strokes.length) {
        var fr = strokes[0];
        var style = "outsetFrame";
        try { style = typeIDToStringID(fr.getEnumerationValue(stringIDToTypeID("style"))); } catch (e8) {}
        res.stroke = { color: colorOf(fr), size: numOf(fr, "size", 3), position: style };
    }

    // Color Overlay
    var fills = list("solidFill");
    for (i = 0; i < fills.length && !res.colorOverlay; i++) {
        if (numOf(fills[i], "opacity", 100) >= 95 && modeOf(fills[i]) === "normal") res.colorOverlay = colorOf(fills[i]);
    }

    // Gradient Overlay: الأفتر مش بيسمح بـ Gradient على النص من سكريبت، فبناخد أول لون
    var grads = list("gradientFill");
    if (grads.length) {
        res.gradFirst = colorOf(grads[0]);
        res.skipped.push("gradient overlay (first color used)");
    }

    var unsupported = [["innerShadow", "inner shadow"], ["innerGlow", "inner glow"], ["bevelEmboss", "bevel"],
                       ["chromeFX", "satin"], ["patternFill", "pattern overlay"]];
    for (var u = 0; u < unsupported.length; u++) {
        if (list(unsupported[u][0]).length) res.skipped.push(unsupported[u][1]);
    }
    return res;
}

// ---- Text ----
// بيرجع Unit، أو { fail: "السبب" } (والليري تروح صورة)

// هل النص عليه Warp Text (Arc / Flag / Wave...)؟ الأفتر مفيهوش Warp للنص، فبيتبعت كليري PSD بنفس شكله
function psTextWarped(inf) {
    try {
        var tk = inf.d.getObjectValue(stringIDToTypeID("textKey"));
        if (!tk.hasKey(stringIDToTypeID("warp"))) return false;
        var w = tk.getObjectValue(stringIDToTypeID("warp"));
        var st = typeIDToStringID(w.getEnumerationValue(stringIDToTypeID("warpStyle")));
        if (st && st !== "warpNone") return true;
        // Custom / Perspective أحيانًا بتجي بقيم من غير Style واضح
        try { if (Math.abs(psNum(w, "warpValue")) > 0.01) return true; } catch (e1) {}
        try { if (Math.abs(psNum(w, "warpPerspective")) > 0.01) return true; } catch (e2) {}
        try { if (Math.abs(psNum(w, "warpPerspectiveOther")) > 0.01) return true; } catch (e3) {}
    } catch (e) {}
    return false;
}

function psTryText(src, id, inf, ox, oy) {
    try {
        var layer = psFindLayer(src, id);
        var isTxt = false;
        try { isTxt = layer && layer.kind == LayerKind.TEXT; } catch (eK) { isTxt = (inf.kind === 3); }
        if (!layer || !isTxt) return { fail: "text layer not found" };

        // real size = font size x document resolution (72 = 1) x the Transform scale
        var resK = src.resolution / 72;
        var xx = 1, xy = 0, yx = 0, yy = 1;
        var baseSize = 0, baseLeading = 0, baseShift = 0;
        try {
            var tk = inf.d.getObjectValue(stringIDToTypeID("textKey"));
            // the text scale lives in textKey.transform (and sometimes in textShape[0].transform): use whichever is not identity
            var cands = [];
            try { cands.push(tk.getObjectValue(stringIDToTypeID("transform"))); } catch (e0x) {}
            try { cands.push(tk.getList(stringIDToTypeID("textShape")).getObjectValue(0).getObjectValue(stringIDToTypeID("transform"))); } catch (e0y) {}
            for (var ci = 0; ci < cands.length; ci++) {
                try {
                    var cxx = psNum(cands[ci], "xx"), cxy = psNum(cands[ci], "xy");
                    var cyx = psNum(cands[ci], "yx"), cyy = psNum(cands[ci], "yy");
                    var ident = Math.abs(cxx - 1) < 0.0001 && Math.abs(cyy - 1) < 0.0001 && Math.abs(cxy) < 0.0001 && Math.abs(cyx) < 0.0001;
                    if (!ident || ci === cands.length - 1) { xx = cxx; xy = cxy; yx = cyx; yy = cyy; if (!ident) break; }
                } catch (e0a) {}
            }
            try {
                var ts = tk.getList(stringIDToTypeID("textStyleRange")).getObjectValue(0).getObjectValue(stringIDToTypeID("textStyle"));
                try { baseSize = psNum(ts, "size"); } catch (e0b) {}
                try { baseLeading = psNum(ts, "leading"); } catch (e0c) {}
                try { baseShift = psNum(ts, "baselineShift"); } catch (e0d) {}
            } catch (e0e) {}
        } catch (e0) {}

        var sx = Math.sqrt(xx * xx + xy * xy);
        var sy = Math.sqrt(yx * yx + yy * yy);
        if (!(sx > 0) || !(sy > 0)) { sx = 1; sy = 1; xx = 1; xy = 0; yx = 0; yy = 1; }
        if (Math.abs((xx * yx + xy * yy) / (sx * sy)) > 0.02) return { fail: "skewed text" };

        var rotation = Math.atan2(xy, xx) * 180 / Math.PI; // degrees, clockwise (like After Effects)
        if (Math.abs(rotation) < 0.05) rotation = 0;
        var scaleX = (Math.abs(sx / sy - 1) > 0.01) ? (sx / sy * 100) : 100;

        var ti = null;
        try { ti = layer.textItem; } catch (eTi) {}

        // أي خاصية في الـ DOM ممكن ترمي "General Photoshop error" (خطوط معينة / Variable fonts...). بنقرا كل واحدة لوحدها،
        // ولو فشلت بنرجع للـ Descriptor أو لقيمة افتراضية بدل ما الليري تتحول لصورة
        var fellBack = [];
        var tkd = null, tsd = null, psd0 = null;
        try { tkd = inf.d.getObjectValue(stringIDToTypeID("textKey")); } catch (eq0) {}
        try { tsd = tkd.getList(stringIDToTypeID("textStyleRange")).getObjectValue(0).getObjectValue(stringIDToTypeID("textStyle")); } catch (eq1) {}
        try { psd0 = tkd.getList(stringIDToTypeID("paragraphStyleRange")).getObjectValue(0).getObjectValue(stringIDToTypeID("paragraphStyle")); } catch (eq2) {}
        var safe = function (name, f, fb) {
            try { return f(); } catch (eS) { fellBack.push(name); try { return fb(); } catch (eS2) { return null; } }
        };

        // الفوتوشوب بيرجّع الحجم بالبكسل (حسب دقة المستند) من الـ DOM، فمفيش ضرب في الدقة. بنضرب في الـ Scale بس
        var sizePx = 0;
        try { sizePx = pxVal(ti.size) * sy; } catch (e0f) {}
        if (!(sizePx > 0)) sizePx = baseSize * sy;
        var color = safe("color", function () {
            var c = ti.color.rgb;
            return [c.red / 255, c.green / 255, c.blue / 255];
        }, function () {
            var cd = tsd.getObjectValue(stringIDToTypeID("color"));
            return [psNum(cd, "red") / 255, psNum(cd, "grain") / 255, psNum(cd, "blue") / 255];
        });
        if (!color) color = [0, 0, 0];

        // Layer Styles: بتتحول لحاجات على نفس الليري (Stroke / Shadow / Glow / لون)
        var sty = inf.hasEffects ? psParseStyles(inf.d) : null;
        var strokeInfo = null;
        if (sty) {
            if (sty.colorOverlay) color = sty.colorOverlay;
            else if (sty.gradFirst) color = sty.gradFirst;
            if (sty.stroke) {
                var outside = (sty.stroke.position === "outsetFrame");
                strokeInfo = {
                    color: sty.stroke.color,
                    width: outside ? sty.stroke.size * 2 : sty.stroke.size,
                    overFill: !outside
                };
            }
        }

        var just = safe("justification", function () {
            var j = ti.justification;
            if (j == Justification.CENTER) return "center";
            if (j == Justification.RIGHT) return "right";
            if (j == Justification.LEFT) return "left";
            return "justify";
        }, function () {
            var al = typeIDToStringID(psd0.getEnumerationValue(stringIDToTypeID("align")));
            return (al === "center") ? "center" : (al === "right") ? "right" : (al === "left") ? "left" : "justify";
        });
        if (!just) just = "left";

        var box = safe("kind", function () { return (ti.kind == TextType.PARAGRAPHTEXT); }, function () {
            return tkd.hasKey(stringIDToTypeID("textShape")) &&
                   typeIDToStringID(tkd.getList(stringIDToTypeID("textShape")).getObjectValue(0).getEnumerationValue(stringIDToTypeID("char"))) === "box";
        });
        var auto = safe("autoLeading", function () { return ti.useAutoLeading; }, function () {
            return tsd.getBoolean(stringIDToTypeID("autoLeading"));
        });
        if (auto === null) auto = true;
        var leadPx = 0;
        if (!auto) {
            try { leadPx = pxVal(ti.leading) * sy; } catch (e0g) {}
            if (!(leadPx > 0)) leadPx = baseLeading * sy;
        }
        var shiftPx = 0;
        try { shiftPx = pxVal(ti.baselineShift) * sy; } catch (e0h) {}
        if (!shiftPx) shiftPx = baseShift * sy;

        var tContents = safe("contents", function () { return ti.contents; }, function () { return tkd.getString(charIDToTypeID("Txt ")); });
        var tFont = safe("font", function () { return ti.font; }, function () { return tsd.getString(stringIDToTypeID("fontPostScriptName")); });
        var tTrack = safe("tracking", function () { return ti.tracking; }, function () { return psNum(tsd, "tracking"); });
        var tFB = safe("fauxBold", function () { return ti.fauxBold; }, function () { return tsd.getBoolean(stringIDToTypeID("syntheticBold")); });
        var tFI = safe("fauxItalic", function () { return ti.fauxItalic; }, function () { return tsd.getBoolean(stringIDToTypeID("syntheticItalic")); });
        var capsV = safe("capitalization", function () { return ti.capitalization; }, function () { return TextCase.NORMAL; });
        // الموضع: لو فشل نستخدم حدود الحروف (الأفتر بيضبط الموضع على الحروف الفعلية أصلاً)
        var tPos = safe("position", function () { return [pxVal(ti.position[0]), pxVal(ti.position[1])]; }, function () {
            return [inf.gb.l, inf.gb.b];
        });
        if (tContents === null || tContents === undefined) return { fail: "text contents unreadable" };
        if (!tFont) tFont = "ArialMT";

        // أجزاء النص اللي ليها ستايل مختلف (Light / Bold / لون / حجم): كل جزء ليه Font وSize ولون وتراكنج
        var runs = [];
        try {
            var tsl = tkd.getList(stringIDToTypeID("textStyleRange"));
            if (tsl.count > 1 && baseSize > 0 && sizePx > 0) {
                var unitPx = sizePx / baseSize;
                var overlay = !!(sty && (sty.colorOverlay || sty.gradFirst));
                for (var ri = 0; ri < tsl.count; ri++) {
                    var rd = tsl.getObjectValue(ri);
                    var rts = rd.getObjectValue(stringIDToTypeID("textStyle"));
                    var rs = rd.getInteger(stringIDToTypeID("from"));
                    var re = Math.min(rd.getInteger(stringIDToTypeID("to")), String(tContents).length);
                    if (!(re > rs)) continue;
                    var rf = "";
                    try { rf = rts.getString(stringIDToTypeID("fontPostScriptName")); } catch (er1) {}
                    var rsz = baseSize;
                    try { rsz = psNum(rts, "size"); } catch (er2) {}
                    var rfill = color;
                    if (!overlay) {
                        try {
                            var rcd = rts.getObjectValue(stringIDToTypeID("color"));
                            rfill = [psNum(rcd, "red") / 255, psNum(rcd, "grain") / 255, psNum(rcd, "blue") / 255];
                        } catch (er3) {}
                    }
                    var rtr = 0;
                    try { rtr = psNum(rts, "tracking"); } catch (er4) {}
                    var run = { s: rs, e: re, font: rf || tFont, size: rsz * unitPx, fill: rfill, tracking: rtr };
                    var pr = runs.length ? runs[runs.length - 1] : null;
                    if (pr && pr.e === run.s && pr.font === run.font && Math.abs(pr.size - run.size) < 0.01 &&
                        pr.tracking === run.tracking && pr.fill.join(",") === run.fill.join(",")) {
                        pr.e = run.e;
                    } else {
                        runs.push(run);
                    }
                }
            }
        } catch (eRuns) { runs = []; }

        var t = {
            contents: tContents,
            font: tFont,
            size: sizePx,
            color: color,
            stroke: strokeInfo,
            justification: just,
            tracking: tTrack || 0,
            autoLeading: auto,
            leading: leadPx,
            box: box,
            x: tPos[0] - ox,
            y: tPos[1] - oy,
            width: 0,
            height: 0,
            fauxBold: !!tFB,
            fauxItalic: !!tFI,
            allCaps: (capsV == TextCase.ALLCAPS),
            smallCaps: (capsV == TextCase.SMALLCAPS),
            ink: [inf.gb.l - ox, inf.gb.t - oy, inf.gb.r - ox, inf.gb.b - oy], // حدود الحروف الفعلية في الفوتوشوب
            rotation: rotation,
            scaleX: scaleX,
            baselineShift: shiftPx
        };
        if (runs.length > 1) t.runs = runs;
        var dbgTxt = Math.round(sizePx * 10) / 10 + "px" + (auto ? " auto-leading" : " leading " + Math.round(leadPx * 10) / 10 + "px") + (sy !== 1 ? " (scale " + Math.round(sy * 1000) / 1000 + ")" : "") +
                     (runs.length > 1 ? " [" + runs.length + " style runs]" : "") +
                     (fellBack.length ? " [DOM failed: " + fellBack.join(",") + " - used fallback]" : "");
        if (box) {
            try { t.width = pxVal(ti.width); t.height = pxVal(ti.height); } catch (eW) { t.box = false; }
        }
        return {
            type: "text",
            name: inf.name,
            opacity: inf.opacity,
            blend: inf.blend,
            text: t,
            dbg: dbgTxt,
            fx: sty ? sty.fx : [],
            skipped: sty ? sty.skipped : []
        };
    } catch (e) {
        return { fail: "text error: " + e.message };
    }
}

// ---- Shape (Fill / Stroke بلون واحد) ----

function psPathArea(vs) {
    var a = 0;
    for (var i = 0; i < vs.length; i++) {
        var j = (i + 1) % vs.length;
        a += vs[i][0] * vs[j][1] - vs[j][0] * vs[i][1];
    }
    return a / 2;
}

function psReversePath(p) {
    var v = [], i2 = [], o2 = [];
    for (var k = p.vertices.length - 1; k >= 0; k--) {
        v.push(p.vertices[k]);
        i2.push(p.outTangents[k]);
        o2.push(p.inTangents[k]);
    }
    return { closed: p.closed, vertices: v, inTangents: i2, outTangents: o2 };
}

function psShapePaths(id) {
    var ref = new ActionReference();
    ref.putEnumerated(stringIDToTypeID("path"), charIDToTypeID("Ordn"), stringIDToTypeID("vectorMask"));
    ref.putIdentifier(charIDToTypeID("Lyr "), id);
    var d = executeActionGet(ref);
    var comps = d.getObjectValue(stringIDToTypeID("pathContents")).getList(stringIDToTypeID("pathComponents"));

    var result = [];
    var refSign = 0;

    for (var i = 0; i < comps.count; i++) {
        var comp = comps.getObjectValue(i);
        var op = "add";
        try { op = typeIDToStringID(comp.getEnumerationValue(stringIDToTypeID("shapeOperation"))); } catch (e0) {}
        var subs = comp.getList(stringIDToTypeID("subpathListKey"));

        for (var j = 0; j < subs.count; j++) {
            var sp = subs.getObjectValue(j);
            var closed = sp.getBoolean(stringIDToTypeID("closedSubpath"));
            var pts = sp.getList(stringIDToTypeID("points"));
            var v = [], inT = [], outT = [];

            for (var k = 0; k < pts.count; k++) {
                var pt = pts.getObjectValue(k);
                var a = pt.getObjectValue(stringIDToTypeID("anchor"));
                var f = pt.getObjectValue(stringIDToTypeID("forward"));
                var b = pt.getObjectValue(stringIDToTypeID("backward"));
                var ax = psNum(a, "horizontal"), ay = psNum(a, "vertical");
                var fx = psNum(f, "horizontal"), fy = psNum(f, "vertical");
                var bx = psNum(b, "horizontal"), by = psNum(b, "vertical");
                v.push([ax, ay]);
                inT.push([bx - ax, by - ay]);
                outT.push([fx - ax, fy - ay]);
            }

            var path = { closed: closed, vertices: v, inTangents: inT, outTangents: outT };

            // الفتحات (Subtract) لازم تتعكس اتجاهها عشان تظبط في الأفتر
            if (closed && v.length > 2) {
                var area = psPathArea(v);
                var sign = (area >= 0) ? 1 : -1;
                if (refSign === 0) refSign = sign;
                var want = (op === "subtract") ? -refSign : refSign;
                if (sign !== want) path = psReversePath(path);
            }
            result.push(path);
        }
    }
    return result;
}

// لو قراءة الـ Path فشلت (General Photoshop error): بنبني المستطيل من بيانات الـ Live Shape (الحدود والـ Corner Radius)
function psRectPathsFallback(d, inf) {
    var l, t, r, b;
    var got = false;
    try {
        var bb = d.getObjectValue(stringIDToTypeID("keyOriginType")); // بيرمي لو مفيش
    } catch (e0) {}
    try {
        var bx = d.getObjectValue(stringIDToTypeID("keyOriginShapeBBox"));
        l = psNum(bx, "left"); t = psNum(bx, "top"); r = psNum(bx, "right"); b = psNum(bx, "bottom");
        got = (r - l > 0 && b - t > 0);
    } catch (e1) {}
    if (!got) { l = inf.gb.l; t = inf.gb.t; r = inf.gb.r; b = inf.gb.b; }
    if (!(r - l > 0 && b - t > 0)) return null;

    var tl = 0, tr = 0, br = 0, bl = 0;
    try {
        var rr = d.getObjectValue(stringIDToTypeID("keyOriginRRectRadii"));
        tl = psNum(rr, "topLeft"); tr = psNum(rr, "topRight"); br = psNum(rr, "bottomRight"); bl = psNum(rr, "bottomLeft");
    } catch (e2) {}
    var mx = Math.min(r - l, b - t) / 2;
    tl = Math.max(0, Math.min(tl, mx)); tr = Math.max(0, Math.min(tr, mx));
    br = Math.max(0, Math.min(br, mx)); bl = Math.max(0, Math.min(bl, mx));
    var k = 0.5522847498;

    var v = [[l + tl, t], [r - tr, t], [r, t + tr], [r, b - br], [r - br, b], [l + bl, b], [l, b - bl], [l, t + tl]];
    var inT = [[-k * tl, 0], [0, 0], [0, -k * tr], [0, 0], [k * br, 0], [0, 0], [0, k * bl], [0, 0]];
    var outT = [[0, 0], [k * tr, 0], [0, 0], [0, k * br], [0, 0], [-k * bl, 0], [0, 0], [0, -k * tl]];
    return [{ closed: true, vertices: v, inTangents: inT, outTangents: outT }];
}

// fail.psd = true معناها: الشكل فيه Gradient/Pattern فيروح للـ PSD بدل الصورة
function psTryShape(id, inf, docW, docH, ox, oy) {
    var step = "start";
    try {
        var d = inf.d;
        var fillEnabled = true, strokeEnabled = false;
        var ssi = null;

        if (d.hasKey(stringIDToTypeID("AGMStrokeStyleInfo"))) {
            ssi = d.getObjectValue(stringIDToTypeID("AGMStrokeStyleInfo"));
            if (ssi.hasKey(stringIDToTypeID("fillEnabled"))) fillEnabled = ssi.getBoolean(stringIDToTypeID("fillEnabled"));
            if (ssi.hasKey(stringIDToTypeID("strokeEnabled"))) strokeEnabled = ssi.getBoolean(stringIDToTypeID("strokeEnabled"));
        }

        step = "fill";
        var fill = null;
        if (fillEnabled) {
            // شكل من غير Fill (No Color) ممكن ميبقاش فيه adjustment خالص: ساعتها بيبقى Stroke بس
            var adj = null;
            try { adj = d.getList(stringIDToTypeID("adjustment")); } catch (eAdj) {}
            if (adj && adj.count >= 1) {
                if (adj.getObjectType(0) != stringIDToTypeID("solidColorLayer")) return { fail: "gradient/pattern fill", psd: true };
                fill = psRGB(adj.getObjectValue(0).getObjectValue(stringIDToTypeID("color")));
            }
        }

        step = "stroke";
        var stroke = null;
        if (strokeEnabled) {
            var content = null;
            try { content = ssi.getObjectValue(stringIDToTypeID("strokeStyleContent")); } catch (eCt) {}
            var sc = null;
            try { sc = psRGB(content.getObjectValue(stringIDToTypeID("color"))); } catch (e0) {}
            if (!sc) return { fail: content ? "gradient stroke" : "stroke color unreadable", psd: !!content };

            var w = 1;
            try { w = psNum(ssi, "strokeStyleLineWidth"); } catch (eW) {}
            var capS = "strokeStyleButtCap", joinS = "strokeStyleMiterJoin";
            try { capS = typeIDToStringID(ssi.getEnumerationValue(stringIDToTypeID("strokeStyleLineCapType"))); } catch (eC) {}
            try { joinS = typeIDToStringID(ssi.getEnumerationValue(stringIDToTypeID("strokeStyleLineJoinType"))); } catch (eJ) {}
            var miter = 4;
            try { miter = psNum(ssi, "strokeStyleMiterLimit"); } catch (e1) {}

            var dashes = [];
            try {
                var dl = ssi.getList(stringIDToTypeID("strokeStyleLineDashSet"));
                for (var q = 0; q < dl.count && q < 6; q++) dashes.push(dl.getDouble(q) * w);
                if (dashes.length % 2 === 1) dashes.push(dashes[dashes.length - 1]);
            } catch (e2) {}

            stroke = {
                color: sc,
                width: w,
                cap: (capS.indexOf("Round") !== -1) ? 2 : ((capS.indexOf("Square") !== -1) ? 3 : 1),
                join: (joinS.indexOf("Round") !== -1) ? 2 : ((joinS.indexOf("Bevel") !== -1) ? 3 : 1),
                miter: miter,
                dashes: dashes
            };
        }

        if (!fill && !stroke) return { fail: "no fill or stroke" };

        // Layer Styles على الشكل: اللون / الـ Stroke بيتحولوا لخصائص الشكل، والظل والـ Glow بيروحوا Effects على نفس الليري
        step = "styles";
        var sty = null;
        if (inf.hasEffects) { try { sty = psParseStyles(d); } catch (eSt) { sty = null; } }
        if (sty) {
            if (fill) {
                if (sty.colorOverlay) fill = sty.colorOverlay;
                else if (sty.gradFirst) fill = sty.gradFirst;
            }
            if (!stroke && sty.stroke) {
                var outsideS = (sty.stroke.position === "outsetFrame");
                stroke = { color: sty.stroke.color, width: outsideS ? sty.stroke.size * 2 : sty.stroke.size, cap: 1, join: 1, miter: 4, dashes: [] };
            }
        }
        if (!fill && !stroke) return { fail: "no fill or stroke" };

        step = "paths";
        var paths = null, pathErr = "";
        try { paths = psShapePaths(id); } catch (eP) { pathErr = eP.message; }
        if (!paths || paths.length === 0) {
            try { paths = psRectPathsFallback(d, inf); } catch (eP2) {}
        }
        if (!paths || paths.length === 0) return { fail: "no path data" + (pathErr ? " (" + pathErr + ")" : "") };
        for (var pa = 0; pa < paths.length; pa++) {
            for (var pv = 0; pv < paths[pa].vertices.length; pv++) {
                paths[pa].vertices[pv][0] -= ox;
                paths[pa].vertices[pv][1] -= oy;
            }
        }

        var center = [(inf.l + inf.r) / 2 - ox, (inf.t + inf.b) / 2 - oy];
        var shape = {
            name: inf.name,
            paths: paths,
            fill: fill,
            grad: null,
            stroke: stroke,
            opacity: inf.opacity,
            center: center
        };

        return {
            type: "shape",
            name: inf.name,
            blend: inf.blend,
            fx: sty ? sty.fx : [],
            skipped: sty ? sty.skipped : [],
            shapeData: {
                mode: "separated",
                width: docW,
                height: docH,
                layers: [{ name: inf.name, center: center, masks: null, shapes: [shape] }]
            }
        };
    } catch (e) {
        return { fail: "shape error at " + step + ": " + e.message };
    }
}

// ---- Solid Color Fill layer (الخلفيات اللي من نوع Color Fill): بتروح الأفتر Shape Layer بلون واحد ----

function psIsSolidFill(inf) {
    try {
        if (inf.kind === 3 || inf.kind === 4) return false;
        var adj = inf.d.getList(stringIDToTypeID("adjustment"));
        return adj.count >= 1 && adj.getObjectType(0) == stringIDToTypeID("solidColorLayer");
    } catch (e) { return false; }
}

function psTryFillLayer(id, inf, ab, baseAb) {
    try {
        var d = inf.d;
        var adj = d.getList(stringIDToTypeID("adjustment"));
        var fill = psRGB(adj.getObjectValue(0).getObjectValue(stringIDToTypeID("color")));

        var paths = null;
        var hasVM = false;
        try { hasVM = d.hasKey(stringIDToTypeID("hasVectorMask")) && d.getBoolean(stringIDToTypeID("hasVectorMask")); } catch (e0) {}
        if (hasVM) {
            try {
                paths = psShapePaths(id);
                for (var pa = 0; pa < paths.length; pa++) {
                    for (var pv = 0; pv < paths[pa].vertices.length; pv++) {
                        paths[pa].vertices[pv][0] -= ab.x;
                        paths[pa].vertices[pv][1] -= ab.y;
                    }
                }
            } catch (e1) { paths = null; }
        }

        var center;
        if (paths && paths.length > 0) {
            center = [(inf.l + inf.r) / 2 - ab.x, (inf.t + inf.b) / 2 - ab.y];
        } else {
            // مفيش Vector Mask: الليري بتغطي الـ Artboard كلها
            var W = ab.w, H = ab.h;
            paths = [{
                closed: true,
                vertices: [[0, 0], [W, 0], [W, H], [0, H]],
                inTangents: [[0, 0], [0, 0], [0, 0], [0, 0]],
                outTangents: [[0, 0], [0, 0], [0, 0], [0, 0]]
            }];
            center = [W / 2, H / 2];
        }

        var shape = { name: inf.name, paths: paths, fill: fill, grad: null, stroke: null, opacity: inf.opacity, center: center };
        return {
            type: "shape",
            name: inf.name,
            blend: inf.blend,
            shapeData: {
                mode: "separated",
                width: baseAb.w,
                height: baseAb.h,
                layers: [{ name: inf.name, center: center, masks: null, shapes: [shape] }]
            }
        };
    } catch (e) {
        return { fail: "fill layer error: " + e.message };
    }
}

// ---- ليري عليها Layer Styles: بتتحفظ كـ PSD من ليري واحدة، والأفتر بيستوردها بالـ Styles بتاعتها ----

function psExportPSD(src, id, inf, folder, stamp, i) {
    var tmp = null;
    try {
        tmp = app.documents.add(src.width.as("px"), src.height.as("px"), src.resolution, "ai2ae_psd", NewDocumentMode.RGB, DocumentFill.TRANSPARENT);
        var emptyLayer = tmp.layers[0];

        app.activeDocument = src;
        psDuplicateTo(id, tmp.id);

        app.activeDocument = tmp;
        var dup = tmp.activeLayer;

        // نرجّع الليري لنفس مكانها الأصلي
        var nb = psActiveLayerBounds("boundsNoEffects");
        dup.translate(inf.gb.l - nb.l, inf.gb.t - nb.t);

        try { emptyLayer.remove(); } catch (er) {}

        var file = new File(folder.fsName + "/ps_" + stamp + "_" + i + ".psd");
        var opts = new PhotoshopSaveOptions();
        opts.layers = true;
        opts.embedColorProfile = false;
        tmp.saveAs(file, opts, true, Extension.LOWERCASE);

        tmp.close(SaveOptions.DONOTSAVECHANGES);
        tmp = null;
        app.activeDocument = src;
        return file.fsName;
    } catch (e) {
        try { if (tmp) tmp.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
        try { app.activeDocument = src; } catch (e3) {}
        return null;
    }
}

// ---- الدالة الرئيسية ----
// convertText = true: النص اللي عليه Styles بيتحول لـ Text Layer حقيقية في الأفتر (لو الـ Styles اتحافظ عليها)

function psSendInner(convertText) {
    var src = null, tmp = null;
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";

        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        src = app.activeDocument;
        app.preferences.rulerUnits = Units.PIXELS;
        app.preferences.typeUnits = TypeUnits.PIXELS;

        var docW = src.width.as("px");
        var docH = src.height.as("px");

        var sel = psSelectedLayers();
        if (sel.length === 0) return "ERR:Select at least one layer";

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var stamp = new Date().getTime();

        var out = [];
        var baseAb = null;
        var abSeen = {}, abCount = 0;
        var nText = 0, nShape = 0, nStyled = 0, nImage = 0, nMask = 0;
        var fails = [];
        var skipped = {};
        var fxSeen = {};
        var dbgList = [];
        var fillMaskNote = [];
        var shapeMaskNote = [];
        var warpedNote = [];

        for (var i = 0; i < sel.length; i++) {
            var inf = psLayerInfo(sel[i].id);

            // مكان الليري بيتحسب بالنسبة للـ Artboard بتاعتها مش للمستند كله
            var ab = psArtboardOf(src, sel[i].id, inf, docW, docH);
            if (!baseAb) baseAb = ab;
            var abKey = ab.x + "," + ab.y;
            if (!abSeen[abKey]) { abSeen[abKey] = true; abCount++; }

            // Color Fill (خلفية بلون واحد) من غير Styles: Shape Layer حقيقية
            if (!inf.hasEffects && psIsSolidFill(inf)) {
                var fu = psTryFillLayer(sel[i].id, inf, ab, baseAb);
                if (fu && !fu.fail) {
                    out.push(fu);
                    nShape++;
                    if (inf.hasMask) fillMaskNote.push(inf.name);
                    continue;
                }
                fails.push(inf.name + ": " + (fu ? fu.fail : "unknown"));
            }

            if (inf.kind === 3 || inf.kind === 4) {
                var viaPSD = false;

                var warped = (inf.kind === 3) && psTextWarped(inf);
                if (warped) {
                    viaPSD = true; // نص عليه Warp: بيتبعت كليري PSD بنفس شكله
                    warpedNote.push(inf.name);
                } else if (inf.hasMask && inf.kind === 3) {
                    nMask++;
                } else {
                    if (inf.hasMask) shapeMaskNote.push(inf.name);
                    var unit = (inf.kind === 3)
                        ? psTryText(src, sel[i].id, inf, ab.x, ab.y)
                        : psTryShape(sel[i].id, inf, baseAb.w, baseAb.h, ab.x, ab.y);
                    if (unit && !unit.fail) {
                        out.push(unit);
                        if (inf.kind === 3) nText++; else nShape++;
                        if (unit.dbg) dbgList.push(unit.dbg);
                        if (unit.skipped) {
                            for (var sk = 0; sk < unit.skipped.length; sk++) skipped[unit.skipped[sk]] = true;
                        }
                        if (unit.fx) {
                            for (var fq = 0; fq < unit.fx.length; fq++) fxSeen[unit.fx[fq].kind] = true;
                        }
                        continue;
                    }
                    if (unit && unit.psd && inf.kind === 4) viaPSD = true;
                    else fails.push(inf.name + ": " + (unit ? unit.fail : "unknown"));
                }

                if (viaPSD) {
                    var psdPath = psExportPSD(src, sel[i].id, inf, folder, stamp, i);
                    if (psdPath) {
                        out.push({
                            type: "psd",
                            name: inf.name,
                            path: psdPath,
                            isText: (inf.kind === 3) && !warped,
                            origin: [ab.x, ab.y],
                            convert: convertText && !warped,
                            opacity: inf.opacity,
                            blend: inf.blend
                        });
                        nStyled++;
                        continue;
                    }
                    fails.push(inf.name + ": PSD export failed");
                }
            }

            // صورة PNG
            var w = Math.ceil(inf.r - inf.l);
            var h = Math.ceil(inf.b - inf.t);
            if (w <= 0 || h <= 0) continue; // ليري فاضية أو Adjustment

            tmp = app.documents.add(w, h, src.resolution, "ai2ae_tmp", NewDocumentMode.RGB, DocumentFill.TRANSPARENT);

            app.activeDocument = src;
            psDuplicateTo(sel[i].id, tmp.id);

            app.activeDocument = tmp;
            var dup = tmp.activeLayer;

            var nb = psActiveLayerBounds("bounds");
            dup.translate(-nb.l, -nb.t);

            // الـ Opacity والـ Blend Mode بيتنقلوا للأفتر، فنصفّرهم هنا عشان ما يتطبقوش مرتين
            dup.opacity = 100;
            dup.visible = true;
            try { dup.blendMode = BlendMode.NORMAL; } catch (eb) {}

            var file = new File(folder.fsName + "/ps_" + stamp + "_" + i + ".png");
            var png = new PNGSaveOptions();
            png.interlaced = false;
            tmp.saveAs(file, png, true, Extension.LOWERCASE);

            tmp.close(SaveOptions.DONOTSAVECHANGES);
            tmp = null;
            app.activeDocument = src;

            out.push({
                type: "image",
                name: inf.name,
                path: file.fsName,
                center: [inf.l + w / 2 - ab.x, inf.t + h / 2 - ab.y],
                opacity: inf.opacity,
                blend: inf.blend
            });
            nImage++;
        }

        if (out.length === 0) return "ERR:Nothing to export (empty layers?)";

        var data = { width: baseAb.w, height: baseAb.h, layers: out };

        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() +
                  "var __aeImport = " + aeImport.toString() + ";\n" +
                  "(" + aePSImport.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");

        var detail = [];
        if (nMask) detail.push(nMask + " with mask");
        if (fails.length) detail.push(fails.slice(0, 3).join("; "));
        if (fillMaskNote.length) detail.push("fill mask not transferred (assumed full): " + fillMaskNote.slice(0, 3).join(", "));

        var skippedList = [];
        for (var skKey in skipped) skippedList.push(skKey);
        var fxList = [];
        for (var fxKey in fxSeen) fxList.push(fxKey);

        var abNote = baseAb.found ? " - artboards: " + abCount + " (" + Math.round(baseAb.w) + "x" + Math.round(baseAb.h) + ")" : "";
        return "OK:" + out.length + " layers (" + nText + " text, " + nShape + " shape, " + nStyled + " styled, " + nImage + " image" +
               (detail.length ? "; as image: " + detail.join(", ") : "") + ")" +
               (fxList.length ? " - effects: " + fxList.join(", ") : " - no shadow/glow found on the text") +
               (skippedList.length ? " - not transferred: " + skippedList.join(", ") : "") +
               (shapeMaskNote.length ? " - shape mask not transferred: " + shapeMaskNote.slice(0, 3).join(", ") : "") +
               (warpedNote.length ? " - warped text sent as PSD layer (keeps the warp, not editable text): " + warpedNote.slice(0, 3).join(", ") : "") + abNote +
               (dbgList.length ? " - text: " + dbgList.slice(0, 3).join(" | ") : "");
    } catch (e) {
        try { if (tmp) tmp.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
        try { if (src) app.activeDocument = src; } catch (e3) {}
        return "ERR:" + e.message;
    }
}

function sendPSToAE(convertText) {
    var prevRuler = null, prevType = null;
    try { prevRuler = app.preferences.rulerUnits; } catch (e0) {}
    try { prevType = app.preferences.typeUnits; } catch (e00) {}
    try {
        return psSendInner(convertText === true || convertText === "true");
    } catch (e) {
        return "ERR:" + e.message;
    } finally {
        try { if (prevRuler !== null) app.preferences.rulerUnits = prevRuler; } catch (e1) {}
        try { if (prevType !== null) app.preferences.typeUnits = prevType; } catch (e2) {}
    }
}

// ---- Send as PSD: الليرات المحددة بس بتتحفظ كملف PSD (بالـ Styles) مقصوص على حجمها ----

function psSendPSDInner() {
    var src = null, tmp = null;
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";

        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        src = app.activeDocument;
        app.preferences.rulerUnits = Units.PIXELS;
        var docW = src.width.as("px");
        var docH = src.height.as("px");

        var sel = psSelectedLayers();
        if (sel.length === 0) return "ERR:Select at least one layer";

        // لازم نقرا معلومات كل الليرات قبل ما ندخل الدوكيومنت المؤقت،
        // لأن الـ Layer ID بيتدوّر عليه في الدوكيومنت النشط بس
        var infos = [];
        for (var k = 0; k < sel.length; k++) infos.push(psLayerInfo(sel[k].id));
        var ab0 = psArtboardOf(src, sel[0].id, infos[0], docW, docH); // الملف واحد، فبنستخدم Artboard أول ليري

        // لو أي ليري فيها ماسك (Layer / Vector Mask) أو Clipping Mask، الملف بيدخل الأفتر في Comp. غير كده بيدخل ليرات عادية
        var needsComp = false;
        for (var mk = 0; mk < infos.length; mk++) {
            var md = infos[mk].d;
            if (infos[mk].hasMask) needsComp = true;
            try { if (md.hasKey(stringIDToTypeID("group")) && md.getBoolean(stringIDToTypeID("group"))) needsComp = true; } catch (em1) {}
            try {
                if (infos[mk].kind !== 4 && md.hasKey(stringIDToTypeID("hasVectorMask")) && md.getBoolean(stringIDToTypeID("hasVectorMask"))) needsComp = true;
            } catch (em2) {}
        }

        tmp = app.documents.add(docW, docH, src.resolution, "ai2ae_file", NewDocumentMode.RGB, DocumentFill.TRANSPARENT);
        var emptyLayer = tmp.layers[0];

        var ul = 1e9, ut = 1e9, ur = -1e9, ub = -1e9;
        var count = 0, firstName = "";

        for (var i = 0; i < sel.length; i++) {
            var inf = infos[i];
            if (inf.r - inf.l <= 0 || inf.b - inf.t <= 0) continue; // ليري فاضية أو Adjustment

            app.activeDocument = src;
            psDuplicateTo(sel[i].id, tmp.id);

            app.activeDocument = tmp;
            var dup = tmp.activeLayer;
            var nb = psActiveLayerBounds("boundsNoEffects");
            dup.translate(inf.gb.l - nb.l, inf.gb.t - nb.t); // نرجّعها لمكانها الأصلي

            if (inf.l < ul) ul = inf.l;
            if (inf.t < ut) ut = inf.t;
            if (inf.r > ur) ur = inf.r;
            if (inf.b > ub) ub = inf.b;
            if (count === 0) firstName = inf.name;
            count++;
        }

        if (count === 0) {
            tmp.close(SaveOptions.DONOTSAVECHANGES);
            tmp = null;
            app.activeDocument = src;
            return "ERR:Nothing to export (empty layers?)";
        }

        try { emptyLayer.remove(); } catch (er) {}

        // نقص الكانفس على حجم الليرات
        var cl = Math.max(0, Math.floor(ul));
        var ct = Math.max(0, Math.floor(ut));
        var cr = Math.min(docW, Math.ceil(ur));
        var cb = Math.min(docH, Math.ceil(ub));
        tmp.crop([cl, ct, cr, cb]);

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var file = new File(folder.fsName + "/obj_" + new Date().getTime() + ".psd");
        var opts = new PhotoshopSaveOptions();
        opts.layers = true;
        opts.embedColorProfile = false;
        tmp.saveAs(file, opts, true, Extension.LOWERCASE);

        tmp.close(SaveOptions.DONOTSAVECHANGES);
        tmp = null;
        app.activeDocument = src;

        var data = {
            kind: "psd",
            path: file.fsName,
            name: (count === 1) ? firstName : "PS Layers",
            asLayers: !needsComp,
            items: (function () {
                var arr = [];
                for (var q = 0; q < infos.length; q++) {
                    var iq = infos[q];
                    arr.push({
                        name: iq.name,
                        gcx: (iq.gb.l + iq.gb.r) / 2 - ab0.x, gcy: (iq.gb.t + iq.gb.b) / 2 - ab0.y, gw: iq.gb.r - iq.gb.l,
                        bcx: (iq.l + iq.r) / 2 - ab0.x, bcy: (iq.t + iq.b) / 2 - ab0.y, bw: iq.r - iq.l
                    });
                }
                return arr;
            })(),
            width: ab0.w,
            height: ab0.h,
            center: [(cl + cr) / 2 - ab0.x, (ct + cb) / 2 - ab0.y]
        };

        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() + "(" + aeFileImport.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");

        return "OK:" + count + (needsComp ? " layers (masks found: sent in a comp)" : " layers (plain layers)");
    } catch (e) {
        try { if (tmp) tmp.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
        try { if (src) app.activeDocument = src; } catch (e3) {}
        return "ERR:" + e.message;
    }
}

// ---- Push as Image: كل ليري محددة بتتبعت كصورة PNG لوحدها (بالـ Styles) في نفس مكانها ----

function psSendImagesInner() {
    var src = null, tmp = null;
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";

        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        src = app.activeDocument;
        app.preferences.rulerUnits = Units.PIXELS;
        var docW = src.width.as("px");
        var docH = src.height.as("px");

        var sel = psSelectedLayers();
        if (sel.length === 0) return "ERR:Select at least one layer";

        // نقرا كل المعلومات الأول وإحنا في المستند الأصلي
        var infos = [], abs = [];
        for (var k = 0; k < sel.length; k++) {
            infos.push(psLayerInfo(sel[k].id));
            abs.push(psArtboardOf(src, sel[k].id, infos[k], docW, docH));
        }

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var stamp = new Date().getTime();

        var out = [];
        var baseAb = null, abSeen = {}, abCount = 0;

        for (var i = 0; i < sel.length; i++) {
            var inf = infos[i], ab = abs[i];
            if (!baseAb) baseAb = ab;
            var abKey = ab.x + "," + ab.y;
            if (!abSeen[abKey]) { abSeen[abKey] = true; abCount++; }

            var w = Math.ceil(inf.r - inf.l);
            var h = Math.ceil(inf.b - inf.t);
            if (w <= 0 || h <= 0) continue; // ليري فاضية أو Adjustment

            tmp = app.documents.add(w, h, src.resolution, "ai2ae_img", NewDocumentMode.RGB, DocumentFill.TRANSPARENT);

            app.activeDocument = src;
            psDuplicateTo(sel[i].id, tmp.id);

            app.activeDocument = tmp;
            var dup = tmp.activeLayer;
            var nb = psActiveLayerBounds("bounds");
            dup.translate(-nb.l, -nb.t);

            // الـ Opacity والـ Blend Mode بيتنقلوا للأفتر، فنصفّرهم هنا عشان ما يتطبقوش مرتين
            dup.opacity = 100;
            dup.visible = true;
            try { dup.blendMode = BlendMode.NORMAL; } catch (eb) {}

            var file = new File(folder.fsName + "/img_" + stamp + "_" + i + ".png");
            var png = new PNGSaveOptions();
            png.interlaced = false;
            tmp.saveAs(file, png, true, Extension.LOWERCASE);

            tmp.close(SaveOptions.DONOTSAVECHANGES);
            tmp = null;
            app.activeDocument = src;

            out.push({
                type: "image",
                name: inf.name,
                path: file.fsName,
                center: [inf.l + w / 2 - ab.x, inf.t + h / 2 - ab.y],
                opacity: inf.opacity,
                blend: inf.blend
            });
        }

        if (out.length === 0) return "ERR:Nothing to export (empty layers?)";

        var data = { width: baseAb.w, height: baseAb.h, layers: out };

        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() +
                  "var __aeImport = " + aeImport.toString() + ";\n" +
                  "(" + aePSImport.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");

        return "OK:" + out.length + " images" + (baseAb.found ? " - artboards: " + abCount + " (" + Math.round(baseAb.w) + "x" + Math.round(baseAb.h) + ")" : "");
    } catch (e) {
        try { if (tmp) tmp.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
        try { if (src) app.activeDocument = src; } catch (e3) {}
        return "ERR:" + e.message;
    }
}

function sendPSImagesToAE() {
    var prevRuler = null;
    try { prevRuler = app.preferences.rulerUnits; } catch (e0) {}
    try {
        return psSendImagesInner();
    } catch (e) {
        return "ERR:" + e.message;
    } finally {
        try { if (prevRuler !== null) app.preferences.rulerUnits = prevRuler; } catch (e1) {}
    }
}

// ---- Send Artboard: الـ Artboard كلها (اللي فيها الليري المحددة) صورة PNG واحدة ----

function psSendArtboardInner() {
    var src = null, dup = null;
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";

        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        src = app.activeDocument;
        app.preferences.rulerUnits = Units.PIXELS;
        var docW = src.width.as("px");
        var docH = src.height.as("px");

        var sel = psSelectedLayers();
        var inf = psLayerInfo(sel[0].id);
        var ab = psArtboardOf(src, sel[0].id, inf, docW, docH);

        dup = src.duplicate("ai2ae_artboard", false);
        app.activeDocument = dup;

        if (ab.found) {
            // نخفي باقي الـ Artboards عشان ما يظهروش في الصورة
            for (var i = 0; i < dup.layers.length; i++) {
                try {
                    var lr = dup.layers[i];
                    var rf = new ActionReference();
                    rf.putIdentifier(charIDToTypeID("Lyr "), lr.id);
                    var rcI = psArtboardRect(executeActionGet(rf));
                    if (rcI && (Math.abs(rcI.l - ab.x) > 0.5 || Math.abs(rcI.t - ab.y) > 0.5)) lr.visible = false;
                } catch (eh) {}
            }
            dup.crop([Math.max(0, ab.x), Math.max(0, ab.y), Math.min(docW, ab.x + ab.w), Math.min(docH, ab.y + ab.h)]);
        }

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var file = new File(folder.fsName + "/ab_" + new Date().getTime() + ".png");
        var png = new PNGSaveOptions();
        png.interlaced = false;
        dup.saveAs(file, png, true, Extension.LOWERCASE);

        dup.close(SaveOptions.DONOTSAVECHANGES);
        dup = null;
        app.activeDocument = src;

        var nm = ab.name ? ab.name : src.name.replace(/\.[^\.]+$/, "");
        var data = {
            width: ab.w,
            height: ab.h,
            layers: [{ type: "image", name: nm, path: file.fsName, center: [ab.w / 2, ab.h / 2], opacity: 100, blend: "normal" }]
        };

        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() +
                  "var __aeImport = " + aeImport.toString() + ";\n" +
                  "(" + aePSImport.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");

        return "OK:artboard " + nm + " (" + Math.round(ab.w) + "x" + Math.round(ab.h) + ")";
    } catch (e) {
        try { if (dup) dup.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
        try { if (src) app.activeDocument = src; } catch (e3) {}
        return "ERR:" + e.message;
    }
}

function sendPSArtboardToAE() {
    var prevRuler = null;
    try { prevRuler = app.preferences.rulerUnits; } catch (e0) {}
    try {
        return psSendArtboardInner();
    } catch (e) {
        return "ERR:" + e.message;
    } finally {
        try { if (prevRuler !== null) app.preferences.rulerUnits = prevRuler; } catch (e1) {}
    }
}

// ---- Send Artboard as Comp: الـ Artboard بتدخل الأفتر Composition جواها ليرات الفوتوشوب العادية ----

function psTopArtboards(doc) {
    var list = [];
    for (var i = 0; i < doc.layers.length; i++) {
        try {
            var L = doc.layers[i];
            var rf = new ActionReference();
            rf.putIdentifier(charIDToTypeID("Lyr "), L.id);
            var rc = psArtboardRect(executeActionGet(rf));
            if (rc && rc.r - rc.l > 0 && rc.b - rc.t > 0) list.push({ index: i, name: L.name, rc: rc });
        } catch (e) {}
    }
    return list;
}

function psUngroupSelected() {
    var ud = new ActionDescriptor();
    var ur = new ActionReference();
    ur.putEnumerated(charIDToTypeID("Lyr "), charIDToTypeID("Ordn"), charIDToTypeID("Trgt"));
    ud.putReference(charIDToTypeID("null"), ur);
    executeAction(stringIDToTypeID("ungroupLayersEvent"), ud, DialogModes.NO);
}

// بيفك الـ Artboard لليرات عادية على مستوى الملف. لو الأمر فشل بينقل الليرات بره الـ Artboard بإيده. بيرجّع true لو الـ Artboard اتفكت
function psFlattenArtboard(doc, keep) {
    try {
        doc.activeLayer = keep;
        psUngroupSelected();
    } catch (e0) {}
    var still = false, n = 0;
    try { n = keep.layers.length; still = true; } catch (e1) { still = false; }
    if (!still) return true;
    try {
        var guard = 0;
        while (keep.layers.length > 0 && guard++ < 2000) keep.layers[0].move(keep, ElementPlacement.PLACEBEFORE);
        keep.remove();
        return true;
    } catch (e2) {}
    return false;
}

// بيفك الـ Groups البسيطة (من غير ماسك ولا Effects ولا Opacity ولا Blend)، عشان الأفتر ما يعملش منها Comps جوه بعض
function psUngroupSimpleGroups(doc) {
    var guard = 0, changed = true;
    while (changed && guard++ < 300) {
        changed = false;
        for (var i = 0; i < doc.layers.length; i++) {
            var L = doc.layers[i];
            try {
                if (L.typename !== "LayerSet") continue;
                var inf = psLayerInfo(L.id);
                var d = inf.d;
                var simple = (inf.opacity === 100 && inf.blend === "passThrough" && !inf.hasMask && !inf.hasEffects);
                try { if (simple && d.hasKey(stringIDToTypeID("hasVectorMask")) && d.getBoolean(stringIDToTypeID("hasVectorMask"))) simple = false; } catch (e1) {}
                try { if (simple && d.hasKey(stringIDToTypeID("group")) && d.getBoolean(stringIDToTypeID("group"))) simple = false; } catch (e2) {}
                try { if (simple && psArtboardRect(d)) simple = false; } catch (e3) {}
                if (!simple) continue;
                doc.activeLayer = L;
                psUngroupSelected();
                changed = true;
                break;
            } catch (e) {}
        }
    }
}

function psSendArtboardCompInner() {
    var src = null, dup = null;
    try {
        cleanOldTemp();
        if (app.documents.length === 0) return "ERR:Open a document first";

        var status = BridgeTalk.getStatus("aftereffects");
        if (status === "ISNOTINSTALLED") return "ERR:After Effects is not installed";
        if (status === "ISNOTRUNNING") return "ERR:Open After Effects first";

        src = app.activeDocument;
        app.preferences.rulerUnits = Units.PIXELS;
        var docW = src.width.as("px");
        var docH = src.height.as("px");

        // أي Artboard؟ لو واحدة بس بتتبعت، ولو كذا واحدة بتتبعت اللي عليها السيلكت
        var abs = psTopArtboards(src);
        var target = null;
        var name = src.name.replace(/\.[^\.]+$/, "");
        if (abs.length === 1) {
            target = abs[0];
        } else if (abs.length > 1) {
            var sel = psSelectedLayers();
            var inf = psLayerInfo(sel[0].id);
            var ab = psArtboardOf(src, sel[0].id, inf, docW, docH);
            if (!ab.found) return "ERR:There are " + abs.length + " artboards: select the artboard (or a layer inside it) first";
            for (var a = 0; a < abs.length; a++) {
                if (Math.abs(abs[a].rc.l - ab.x) < 0.5 && Math.abs(abs[a].rc.t - ab.y) < 0.5) { target = abs[a]; break; }
            }
            if (!target) return "ERR:Could not find the selected artboard";
        }
        if (target) name = target.name;
        var flattened = true;

        dup = src.duplicate("ai2ae_abcomp", false);
        app.activeDocument = dup;

        if (target) {
            // نمسح باقي الـ Artboards من النسخة (من آخر واحدة لأول واحدة)
            var keepLayer = null;
            for (var i = dup.layers.length - 1; i >= 0; i--) {
                try {
                    var L = dup.layers[i];
                    var rf = new ActionReference();
                    rf.putIdentifier(charIDToTypeID("Lyr "), L.id);
                    var rc = psArtboardRect(executeActionGet(rf));
                    if (!rc) continue;
                    if (Math.abs(rc.l - target.rc.l) < 0.5 && Math.abs(rc.t - target.rc.t) < 0.5) keepLayer = L;
                    else L.remove();
                } catch (er) {}
            }
            // نفك الـ Artboard لليرات عادية، عشان الأفتر ياخدها ليرات الفوتوشوب مباشرة
            if (keepLayer) flattened = psFlattenArtboard(dup, keepLayer);
        }

        // الـ Groups اللي جوه الـ Artboard بتفضل Groups: بتدخل الأفتر Comps (واحدة لكل Group)، والـ Artboard نفسها بس اتفكت
        // مفيش Crop: الليرات بتفضل بكل بكسلاتها وحدودها الأصلية (حتى اللي طالع بره الـ Artboard)

        var folder = new Folder(Folder.temp.fsName + "/AI2AE");
        if (!folder.exists) folder.create();
        var file = new File(folder.fsName + "/abcomp_" + new Date().getTime() + ".psd");
        var opts = new PhotoshopSaveOptions();
        opts.layers = true;
        opts.embedColorProfile = false;
        dup.saveAs(file, opts, true, Extension.LOWERCASE);

        dup.close(SaveOptions.DONOTSAVECHANGES);
        dup = null;
        app.activeDocument = src;

        var data = {
            path: file.fsName,
            name: name,
            origin: target ? [target.rc.l, target.rc.t] : [0, 0],
            width: target ? target.rc.r - target.rc.l : docW,
            height: target ? target.rc.b - target.rc.t : docH
        };
        var bt = new BridgeTalk();
        bt.target = "aftereffects";
        bt.body = aeLibPrefix() + "(" + aeArtboardCompImport.toString() + ")(" + ser(data) + ");";
        bt.send();
        BridgeTalk.bringToFront("aftereffects");

        return "OK:artboard " + name + " as a comp" + (abs.length > 1 ? " (" + abs.length + " artboards in the file)" : "") +
               (flattened ? "" : " - could not ungroup the artboard (it may come as a nested comp)");
    } catch (e) {
        try { if (dup) dup.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
        try { if (src) app.activeDocument = src; } catch (e3) {}
        return "ERR:" + e.message;
    }
}

function sendPSArtboardCompToAE() {
    var prevRuler = null;
    try { prevRuler = app.preferences.rulerUnits; } catch (e0) {}
    try {
        return psSendArtboardCompInner();
    } catch (e) {
        return "ERR:" + e.message;
    } finally {
        try { if (prevRuler !== null) app.preferences.rulerUnits = prevRuler; } catch (e1) {}
    }
}

function sendPSDFromPS() {
    var prevRuler = null;
    try { prevRuler = app.preferences.rulerUnits; } catch (e0) {}
    try {
        return psSendPSDInner();
    } catch (e) {
        return "ERR:" + e.message;
    } finally {
        try { if (prevRuler !== null) app.preferences.rulerUnits = prevRuler; } catch (e1) {}
    }
}
