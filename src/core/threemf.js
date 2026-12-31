// Writes a Bambu Studio / OrcaSlicer project 3MF: several plates, one object per part with one <part> per body.
// The geometry is also plain core 3MF, so other slicers still get every body in the right place.
import { zipSync, strToU8 } from 'fflate';
import { PRINTERS, plateFor } from './params.js';
import { squareOn } from './plates.js';

// Studio 2.0 and later opens this without a "newer version" prompt (it is not newer than them) and without
// rewriting settings (it does that only for files older than 2.0).
const VERSION = '02.00.00.00';

// Names of Bambu's own system presets (0.4 nozzle). Studio takes all settings, G-code included, from them.
const PRESETS = {
  A1M: { process: '0.20mm Standard @BBL A1M', filament: 'Bambu PLA Basic @BBL A1M' },
  A1: { process: '0.20mm Standard @BBL A1', filament: 'Bambu PLA Basic @BBL A1' },
  P1S: { process: '0.20mm Standard @BBL X1C', filament: 'Bambu PLA Basic @BBL P1S 0.4 nozzle' },
  P2S: { process: '0.20mm Standard @BBL P2S', filament: 'Bambu PLA Basic @BBL P2S' },
  X1C: { process: '0.20mm Standard @BBL X1C', filament: 'Bambu PLA Basic @BBL X1C' },
  H2S: { process: '0.20mm Standard @BBL H2S', filament: 'Bambu PLA Basic @BBL H2S' },
};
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

/**
 * Only the names of the system presets and the values that differ from them.
 * Studio reads every other printer, process and filament setting from the named presets
 * (PresetCollection::load_external_preset), because different_settings_to_system does not list it.
 */
function projectConfig(printer, colors, plates, tower) {
  const n = colors.length, each = (v) => Array(n).fill(v), presets = PRESETS[printer];
  const multi = plates.some((pl) => new Set(pl.objects.flatMap((o) => o.bodies.map((b) => b.extruder))).size > 1);
  const noTower = multi && !tower;
  return {
    name: 'project_settings', from: 'project', version: VERSION,
    printer_settings_id: `${PRINTERS[printer].name} 0.4 nozzle`,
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
    curr_bed_type: 'Textured PEI Plate',
    flush_volumes_matrix: colors.flatMap((a, i) => colors.map((b, j) => String(i === j ? 0 : flush(a, b)))),
    flush_volumes_vector: Array(2 * n).fill('140'),
    flush_multiplier: ['1'],
    ...(tower && { wipe_tower_x: plates.map(() => String(tower[0])), wipe_tower_y: plates.map(() => String(tower[1])) }),
  };
}

/** plates: from packPlates. p: normalized settings. Returns the file's bytes. */
export function write3mf({ plates, p }) {
  if (!plates.length) throw new Error('Nothing to export');
  const size = plates[0].size;
  const biggest = Math.max(...plates.flatMap((pl) => pl.items.map((q) => Math.max(q.w, q.d))));
  const { printer } = plateFor(p, biggest);
  const square = squareOn(printer, size);
  let id = 1;
  const all = [];
  const laid = plates.map((plate, i) => {
    const [ox, oy] = plateOrigin(i, plates.length, printer);
    const objects = plate.items.map(({ part, x, y, turn }) => {
      const bodies = pose(part, turn);
      for (const b of bodies) b.id = id++;
      return { part, bodies, id: id++, at: [ox + square.x + x, oy + square.y + y, 0] };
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

  const files = {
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
    '3D/3dmodel.model': model.join(''),
    'Metadata/model_settings.config': settings.join(''),
    'Metadata/project_settings.config': JSON.stringify(projectConfig(printer, colors, laid, square.tower), null, 4),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])), { level: 6 });
}
