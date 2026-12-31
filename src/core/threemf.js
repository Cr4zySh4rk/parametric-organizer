// Writes a Bambu Studio / OrcaSlicer project 3MF (write3mf): several plates, one object per part with one <part>
// per body. For slicers that ignore plates, writePlates makes a zip of plain 3MF files, one for each plate.
import { zipSync, strToU8 } from 'fflate';
import { PRINTERS, plateFor } from './params.js';
import { squareOn, centredOn, originOf } from './plates.js';

// Studio 2.0 and later opens this without a "newer version" prompt (it is not newer than them) and without
// rewriting settings (it does that only for files older than 2.0).
const VERSION = '02.00.00.00';

// Names of the makers' own system presets (0.4 nozzle). The slicer takes all settings, G-code included, from them.
// Bambu's are the names in Bambu Studio. The rest are the names in OrcaSlicer: [printer, process, filament,
// printable height]. Where OrcaSlicer has renamed a filament, the older name is kept: old releases know it, and
// new ones look it up (renamed_from in their profiles).
const bambu = (model, process, filament = `Bambu PLA Basic @BBL ${model}`) => (name) =>
  ({ machine: `${name} 0.4 nozzle`, process: `0.20mm Standard @BBL ${process ?? model}`, filament });
const orca = (machine, process, filament, height) => () => ({ machine, process, filament, height });
export const PRESETS = Object.fromEntries(Object.entries({
  A1M: bambu('A1M'), A1: bambu('A1'), P1S: bambu('P1S', 'X1C', 'Bambu PLA Basic @BBL P1S 0.4 nozzle'), P2S: bambu('P2S'), X1C: bambu('X1C'), H2S: bambu('H2S'),
  ender3v3se: orca('Creality Ender-3 V3 SE 0.4 nozzle', '0.20mm Standard @Creality Ender3V3SE 0.4', 'Creality Generic PLA @Ender-3V3-all', 250),
  ender3v3ke: orca('Creality Ender-3 V3 KE 0.4 nozzle', '0.20mm Standard @Creality Ender3V3KE', 'Creality Generic PLA @Ender-3V3-all', 245),
  k1c: orca('Creality K1C 0.4 nozzle', '0.20mm Standard @Creality K1C', 'Generic PLA @K1C-all', 250),
  k1max: orca('Creality K1 Max (0.4 nozzle)', '0.20mm Standard @Creality K1Max (0.4 nozzle)', 'Creality HF Generic PLA', 300),
  k2plus: orca('Creality K2 Plus 0.4 nozzle', '0.16mm Optimal @Creality K2 Plus 0.4 nozzle', 'Generic PLA @K2 Plus-all', 350),
  mini: orca('Prusa MINI 0.4 nozzle', '0.20mm Standard @MINI', 'Prusa Generic PLA', 180),
  mk4s: orca('Prusa MK4S 0.4 nozzle', '0.20mm SPEED @MK4S 0.4', 'Prusa Generic PLA @MK4S', 220),
  coreone: orca('Prusa CORE One 0.4 nozzle', '0.20mm SPEED @CORE One 0.4', 'Prusament PLA @CORE One', 270),
  xl: orca('Prusa XL 0.4 nozzle', '0.20mm Speed @Prusa XL 0.4', 'Prusa Generic PLA @XL', 360),
  kobras1: orca('Anycubic Kobra S1 0.4 nozzle', '0.20mm Standard @Anycubic Kobra S1 0.4 nozzle', 'Anycubic PLA @Anycubic Kobra S1 0.4 nozzle', 250),
  kobra3: orca('Anycubic Kobra 3 0.4 nozzle', '0.16mm Optimal @Anycubic Kobra 3 0.4 nozzle', 'Anycubic PLA @Anycubic Kobra 3 0.4 nozzle', 260),
  neptune4pro: orca('Elegoo Neptune 4 Pro 0.4 nozzle', '0.20mm Standard @Elegoo N4Pro 0.4 nozzle', 'Elegoo PLA @EN4 Series', 265),
  centauri: orca('Elegoo Centauri Carbon 0.4 nozzle', '0.20mm Standard @Elegoo CC 0.4 nozzle', 'Elegoo PLA @ECC', 256),
  neptune4max: orca('Elegoo Neptune 4 Max 0.4 nozzle', '0.20mm Standard @Elegoo N4Max 0.4 nozzle', 'Elegoo PLA @EN4 Series', 480),
  sv06: orca('Sovol SV06 0.4 nozzle', '0.20mm Standard @Sovol SV06', 'Generic PLA @System', 250),
  sv08: orca('Sovol SV08 0.4 nozzle', '0.20mm Standard @Sovol SV08 0.4 nozzle', 'Sovol SV08 PLA', 345),
  ad5m: orca('Flashforge Adventurer 5M 0.4 Nozzle', '0.20mm Standard @Flashforge AD5M 0.4 Nozzle', 'Flashforge Generic PLA', 220),
  q1pro: orca('Qidi Q1 Pro 0.4 nozzle', '0.20mm Standard @Qidi Q1 Pro', 'Qidi Generic PLA @Qidi Q1 Pro 0.4 nozzle', 240),
  plus4: orca('Qidi X-Plus 4 0.4 nozzle', '0.20mm Standard @Qidi XPlus4', 'Qidi Generic PLA @Qidi X-Plus 4 0.4 nozzle', 280),
  voron300: orca('Voron 2.4 300 0.4 nozzle', '0.20mm Standard @Voron', 'Generic PLA @System', 275),
  voron350: orca('Voron 2.4 350 0.4 nozzle', '0.20mm Standard @Voron', 'Generic PLA @System', 325),
}).map(([id, make]) => [id, make(PRINTERS[id].name)]));
const SLOTS = ['body', 'lid', 'text', 'case', 'latch'];

/** Where Studio puts plate i of n (compute_colum_count and plate_stride in PartPlate.cpp). */
export function plateOrigin(i, n, printer) {
  const { bed, depth = bed } = PRINTERS[printer], cols = Math.ceil(Math.sqrt(n));
  return [(i % cols) * bed * 1.2, -Math.floor(i / cols) * depth * 1.2];
}

const esc = (s) => String(s)
  .replace(/[\u0000-\u001f\ud800-\udfff\ufffe\uffff]/gu, ' ')
  .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const num = (v) => String(Math.round(v * 1e5) / 1e5);
const meta = (key, value, pad) => `${pad}<metadata key="${key}" value="${esc(value)}"/>\n`;
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';

/** The bodies of one part as meshes, lying as printed, footprint centered on (0, 0), turned if asked. */
function pose(part, turn) {
  const bodies = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const b of part.bodies) {
    if (b.solid.isEmpty()) continue;
    const m = b.solid.transform(part.toBed).getMesh(), n = m.numProp, v = [];
    for (let i = 0; i < m.vertProperties.length; i += n) {
      let x = m.vertProperties[i], y = m.vertProperties[i + 1];
      if (turn) [x, y] = [-y, x];
      const q = [x, y, m.vertProperties[i + 2]];
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q[a]); hi[a] = Math.max(hi[a], q[a]); }
      v.push(q);
    }
    bodies.push({ name: b.name, slot: b.slot, v, t: m.triVerts });
  }
  const shift = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]];
  for (const b of bodies) for (const q of b.v) for (let a = 0; a < 3; a++) q[a] -= shift[a];
  return bodies;
}

function meshXml(id, { v, t }) {
  const out = [`  <object id="${id}" type="model">\n   <mesh>\n    <vertices>\n`];
  for (const [x, y, z] of v) out.push(`     <vertex x="${num(x)}" y="${num(y)}" z="${num(z)}"/>\n`);
  out.push('    </vertices>\n    <triangles>\n');
  for (let i = 0; i < t.length; i += 3) out.push(`     <triangle v1="${t[i]}" v2="${t[i + 1]}" v3="${t[i + 2]}"/>\n`);
  out.push('    </triangles>\n   </mesh>\n  </object>\n');
  return out.join('');
}

/** Gives each body the number (from 1) of its filament; equal colors share one, in the order of SLOTS. */
function filamentsOf(objects, p) {
  for (const o of objects) {
    const own = o.bodies.find((b) => b.slot !== 'text')?.slot ?? 'lid';
    for (const b of o.bodies) {
      const slot = b.slot === 'text' && !p.text.color ? own : b.slot;
      b.color = p.colors[slot].toUpperCase();
      b.order = SLOTS.indexOf(slot);
    }
  }
  const colors = [...new Set(objects.flatMap((o) => o.bodies).sort((a, b) => a.order - b.order).map((b) => b.color))];
  for (const o of objects) for (const b of o.bodies) b.extruder = colors.indexOf(b.color) + 1;
  return colors;
}

/** How much to purge going from one color to another: more when going to a lighter one. */
function flush(from, to) {
  const light = (c) => [0.299, 0.587, 0.114].reduce((s, f, i) => s + f * parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16) / 255, 0);
  return Math.round(200 + 500 * Math.max(0, light(to) - light(from)));
}

function bedConfig(printer, height) {
  const { bed, depth = bed } = PRINTERS[printer], [x, y] = originOf(printer);
  return { printable_area: [[0, 0], [bed, 0], [bed, depth], [0, depth]].map(([a, b]) => `${x + a}x${y + b}`), printable_height: String(height) };
}

/**
 * Only the names of the system presets and the values that differ from them.
 * The slicer reads every other printer, process and filament setting from the named presets
 * (PresetCollection::load_external_preset), because different_settings_to_system does not list it.
 * For the OrcaSlicer printers the bed is written too: Orca adds a maker's presets only once the user adds one of
 * its printers, and without them it keeps the file's values over generic ones (and asks the user to confirm
 * them), so the plates still have the right size.
 */
function projectConfig(printer, colors, plates, tower) {
  const n = colors.length, each = (v) => Array(n).fill(v), presets = PRESETS[printer];
  const multi = plates.some((pl) => new Set(pl.objects.flatMap((o) => o.bodies.map((b) => b.extruder))).size > 1);
  const noTower = multi && !tower;
  return {
    name: 'project_settings', from: 'project', version: VERSION,
    printer_settings_id: presets.machine,
    print_settings_id: presets.process,
    filament_settings_id: each(presets.filament),
    filament_colour: colors,
    filament_type: each('PLA'),
    // These three must be as long as filament_colour, or Studio rejects the config or loses presets.
    filament_diameter: each('1.75'),
    filament_self_index: colors.map((_, i) => String(i + 1)),
    filament_extruder_variant: each('Direct Drive Standard'),
    // Process, then one per filament, then printer.
    different_settings_to_system: [noTower ? 'enable_prime_tower' : '', ...each(''), ''],
    ...(noTower && { enable_prime_tower: '0' }),
    ...(presets.height && bedConfig(printer, presets.height)),
    curr_bed_type: 'Textured PEI Plate',
    flush_volumes_matrix: colors.flatMap((a, i) => colors.map((b, j) => String(i === j ? 0 : flush(a, b)))),
    flush_volumes_vector: Array(2 * n).fill('140'),
    flush_multiplier: ['1'],
    ...(tower && { wipe_tower_x: plates.map(() => String(tower[0])), wipe_tower_y: plates.map(() => String(tower[1])) }),
  };
}

/** A 3MF package: the given files plus the two every package needs. */
function pack(files) {
  const all = {
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
 <Default Extension="config" ContentType="text/xml"/>
</Types>
`,
    '_rels/.rels': `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`,
    ...files,
  };
  return zipSync(Object.fromEntries(Object.entries(all).map(([name, text]) => [name, strToU8(text)])), { level: 6 });
}

/**
 * One plate as a plain 3MF. Each part is one object with one mesh holding all its bodies, so that inlaid text
 * stays with its part. Colors are core 3MF base materials; Slic3r_PE_model.config tells PrusaSlicer (and
 * its relatives) which triangles make which volume, and which extruder, walls and infill each takes. The
 * vertices are already in place on the bed and the items have no transform: PrusaSlicer 2.7.2 applies an
 * item's transform to an object's first volume only, which moved inlaid text away from its part.
 */
function plateFile(objects, colors) {
  const model = [XML,
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n',
    ' <resources>\n  <basematerials id="1">\n',
    ...colors.map((c, i) => `   <base name="Filament ${i + 1}" displaycolor="${c}"/>\n`), '  </basematerials>\n'];
  const config = [XML, '<config>\n'];
  const value = (type, key, v, pad) => `${pad}<metadata type="${type}" key="${key}" value="${esc(v)}"/>\n`;
  objects.forEach((o, i) => {
    const id = i + 2, { walls, infill } = o.part.print;
    model.push(`  <object id="${id}" type="model" name="${esc(o.part.name)}" pid="1" pindex="${o.bodies[0].extruder - 1}">\n   <mesh>\n    <vertices>\n`);
    const [dx, dy, dz] = o.at;
    for (const b of o.bodies) for (const [x, y, z] of b.v) model.push(`     <vertex x="${num(x + dx)}" y="${num(y + dy)}" z="${num(z + dz)}"/>\n`);
    model.push('    </vertices>\n    <triangles>\n');
    config.push(` <object id="${id}" instances_count="1">\n`, value('object', 'name', o.part.name, '  '),
      value('object', 'extruder', o.bodies[0].extruder, '  '), value('object', 'perimeters', walls, '  '), value('object', 'fill_density', `${infill}%`, '  '));
    // PrusaSlicer's default patterns cannot all be 100 % dense.
    if (infill >= 100) config.push(value('object', 'fill_pattern', 'rectilinear', '  '));
    let first = 0, base = 0;
    for (const b of o.bodies) {
      for (let k = 0; k < b.t.length; k += 3) {
        model.push(`     <triangle v1="${base + b.t[k]}" v2="${base + b.t[k + 1]}" v3="${base + b.t[k + 2]}" pid="1" p1="${b.extruder - 1}"/>\n`);
      }
      base += b.v.length;
      config.push(`  <volume firstid="${first}" lastid="${first + b.t.length / 3 - 1}">\n`, value('volume', 'name', b.name, '   '),
        value('volume', 'volume_type', 'ModelPart', '   '), value('volume', 'extruder', b.extruder, '   '), '  </volume>\n');
      first += b.t.length / 3;
    }
    model.push('    </triangles>\n   </mesh>\n  </object>\n');
    config.push(' </object>\n');
  });
  model.push(' </resources>\n <build>\n',
    ...objects.map((o, i) => `  <item objectid="${i + 2}" printable="1"/>\n`),
    ' </build>\n</model>\n');
  config.push('</config>\n');
  return pack({ '3D/3dmodel.model': model.join(''), 'Metadata/Slic3r_PE_model.config': config.join('') });
}

/** plates: from packPlates. p: normalized settings. Returns a zip of one 3MF per plate, parts centred on the bed. */
export function writePlates({ plates, p }) {
  if (!plates.length) throw new Error('Nothing to export');
  const size = plates[0].size;
  const biggest = Math.max(...plates.flatMap((pl) => pl.items.map((q) => Math.max(q.w, q.d))));
  const { printer } = plateFor(p, biggest);
  const square = centredOn(p, printer, size), [bx, by] = originOf(printer);
  const laid = plates.map((plate) => ({
    name: plate.name,
    objects: plate.items.map(({ part, x, y, turn }) => ({ part, bodies: pose(part, turn), at: [bx + square.x + x, by + square.y + y, 0] })),
  }));
  // Numbered across all the plates, so a color keeps its extruder from file to file.
  const colors = filamentsOf(laid.flatMap((pl) => pl.objects), p);
  const digits = String(laid.length).length;
  return zipSync(Object.fromEntries(laid.map((plate, i) => [
    `${String(i + 1).padStart(digits, '0')} ${plate.name}.3mf`, [plateFile(plate.objects, colors), { level: 0 }],
  ])));
}

/** plates: from packPlates. p: normalized settings. Returns the file's bytes. */
export function write3mf({ plates, p }) {
  if (!plates.length) throw new Error('Nothing to export');
  const size = plates[0].size;
  const biggest = Math.max(...plates.flatMap((pl) => pl.items.map((q) => Math.max(q.w, q.d))));
  const { printer } = plateFor(p, biggest);
  if (!PRESETS[printer]) throw new Error('A custom bed has no project file: use one 3MF per plate.');
  const square = squareOn(printer, size), [bx, by] = originOf(printer);
  // In the bed's own coordinates, which on some printers start below 0.
  const tower = square.tower && [square.tower[0] + bx, square.tower[1] + by];
  let id = 1;
  const all = [];
  const laid = plates.map((plate, i) => {
    const [ox, oy] = plateOrigin(i, plates.length, printer);
    const objects = plate.items.map(({ part, x, y, turn }) => {
      const bodies = pose(part, turn);
      for (const b of bodies) b.id = id++;
      return { part, bodies, id: id++, at: [ox + bx + square.x + x, oy + by + square.y + y, 0] };
    });
    all.push(...objects);
    return { name: plate.name, objects };
  });
  const colors = filamentsOf(all, p);

  const model = [XML,
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n',
    ` <metadata name="Application">BambuStudio-${VERSION}</metadata>\n`,
    ' <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n'];
  for (const o of all) {
    for (const b of o.bodies) model.push(meshXml(b.id, b));
    model.push(`  <object id="${o.id}" type="model" name="${esc(o.part.name)}">\n   <components>\n`,
      ...o.bodies.map((b) => `    <component objectid="${b.id}"/>\n`), '   </components>\n  </object>\n');
  }
  model.push(' </resources>\n <build>\n',
    ...all.map((o) => `  <item objectid="${o.id}" transform="1 0 0 0 1 0 0 0 1 ${o.at.map(num).join(' ')}" printable="1"/>\n`),
    ' </build>\n</model>\n');

  const settings = [XML, '<config>\n'];
  for (const o of all) {
    const { walls, infill } = o.part.print;
    settings.push(`  <object id="${o.id}">\n`, meta('name', o.part.name, '    '), meta('extruder', o.bodies[0].extruder, '    '),
      meta('wall_loops', walls, '    '), meta('sparse_infill_density', `${infill}%`, '    '));
    // The default grid pattern cannot be 100 % dense.
    if (infill >= 100) settings.push(meta('sparse_infill_pattern', 'zig-zag', '    '));
    for (const b of o.bodies) {
      settings.push(`    <part id="${b.id}" subtype="normal_part">\n`, meta('name', b.name, '      '), meta('extruder', b.extruder, '      '), '    </part>\n');
    }
    settings.push('  </object>\n');
  }
  laid.forEach((plate, i) => {
    settings.push('  <plate>\n', meta('plater_id', i + 1, '    '), meta('plater_name', plate.name, '    '), meta('locked', 'false', '    '));
    for (const o of plate.objects) {
      settings.push('    <model_instance>\n', meta('object_id', o.id, '      '), meta('instance_id', 0, '      '),
        meta('identify_id', 100 + o.id, '      '), '    </model_instance>\n');
    }
    settings.push('  </plate>\n');
  });
  settings.push('</config>\n');

  return pack({
    '3D/3dmodel.model': model.join(''),
    'Metadata/model_settings.config': settings.join(''),
    'Metadata/project_settings.config': JSON.stringify(projectConfig(printer, colors, laid, tower), null, 4),
  });
}
