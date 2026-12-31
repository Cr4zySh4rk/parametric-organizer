// Parametric Organizer: a small parts organizer with snap-on hinged lids, or Gridfinity bins, and a storage case for them.
// License: Creative Commons Attribution 4.0 (CC BY 4.0). Use it, change it and sell prints, with credit to Adithya Manjunath.
// Every part prints without supports. Levers and hooks: 4 walls, 100 % infill. Lids: 100 % infill. Everything else: 3 walls.
// The case's hinge and latch axles are cut from 1.75 mm filament.
// Gridfinity is by Zack Freedman.

/* [Organizer] */
// Organizer with its own bins, or Gridfinity bins
type = "organizer"; // [organizer:Organizer, gridfinity:Gridfinity]
// Organizer length, left to right, in mm (Organizer only)
length = 100; // [40:1:290]
// Organizer width, front to back, in mm (Organizer only)
width = 70; // [30:1:290]
// Organizer height in mm (Organizer only)
height = 23; // [12:0.5:120]
// Radius of the organizer's corners, 0 is square (Organizer only)
corner_radius = 8; // [0:0.5:20]
// Thickness of the organizer's floor in mm (Organizer only)
floor_thickness = 0.8; // [0.8:0.1:3]

/* [Bins] */
// Front row first, rows split by |. Widths: "1,1,2 | 1,1" ("1.5: 2,1" = deeper row, "30mm" = exact). Or a letter map, same letter = one big bin: "A A B | A A C"
bins = "1,1,1,1,1 | 1,1,1,1,1 | 1,1,1,1,1 | 1,1,1,1,1";
// Letter maps only, optional: column widths left to right, e.g. "2,1,1" or "40mm,1,1"
map_column_widths = "";
// Letter maps only, optional: row depths front to back, e.g. "1.5,1"
map_row_depths = "";
// Snap-on hinged lid on every bin that is big enough
lids = true;
// Gridfinity: width in 42 mm squares
gridfinity_columns = 3; // [1:1:6]
// Gridfinity: depth in 42 mm squares
gridfinity_rows = 2; // [1:1:6]
// Gridfinity: height in 7 mm units, foot included
gridfinity_units = 4; // [2:1:14]
// Gridfinity: empty = all 1x1. A letter map such as "A A B | A A C" sets the size itself. Or widths in squares: "2,1 | 1,1,1" ("2: 2,1" = 2 squares deep)
gridfinity_bins = "";

/* [Labels] */
// Lid labels in bin order: commas between bins, | between rows, ; for a new line. With a letter map: "A = M3 x10, B = Nuts"
labels = "";
// How the letters sit in the lid
label_style = "embedded"; // [engraved:Engraved, embossed:Embossed, embedded:Embedded (flush)]
// Print the letters in the second color
label_second_color = true;
// Capital letter height in mm, 0 = largest that fits
text_size = 0; // [0:0.5:12]
// Font of the labels and the case title
font = "DejaVu Sans:style=Bold"; // font
// Depth of the letters in mm
text_depth = 0.6; // [0.4:0.1:0.8]

/* [Case] */
// Add the storage case
case_on = true;
// Text on the case lid
case_title = "";
// Gap around the organizer inside the case in mm, smaller is snugger
case_snugness = 0.25; // [0.1:0.05:0.6]
// Most height for the case lid in mm; a low organizer gets a lower one
case_lid_height = 20; // [18:1:30]

/* [Colors] */
// Organizer or bins
body_color = "#dcd8cf"; // color
// Bin lids
lid_color = "#2f6db5"; // color
// Labels and title
text_color = "#ffffff"; // color
// Case base and lid
case_color = "#2f62c9"; // color
// Latch levers and hooks
latch_color = "#d8322a"; // color

/* [Hidden] */
// For local use: "" shows the assembly in preview (F5). "plate" or a part name with show_n renders just that (F6 / command line).
show = "";
show_n = 1;
PITCH = 42; GFGAP = 0.25; UNIT = 7; FOOT = 4.75; PLATE_H = 4.65; GFR = 3.75;
TOP = 2; BACK = 2.3; THICK = 1.8; MIN_OPENING = 14; LGAP = 0.2; PIN = 1.85; HOLE = 2.1; REACH = 0.65; HOLE_DEPTH = 0.8;
HINGE_GAP = 0.35; CLICK_W = 1.4; BUMP = 0.85; GUIDE = 0.15; KEEP_GAP = 0.12; BUMP_AT = 1.95; FINGER = 8.45;
BOTTOM_BEVEL = 1.5; RIM_BEVEL = 0.7; BIN_RIM_BEVEL = 0.5; SCOOP = 1.2; BIN_FLOOR = 5.5; HINGE_R = 0.5;
INLAY = 0.4; SKIN = 0.6; PANEL = 1.2; MAX_CAP = 12; MIN_CAP = 2.4;
PLATE = 180; PGAP = 3;
S2 = sqrt(2);

function clamp(v, lo, hi) = min(hi, max(lo, v));
gf = type == "gridfinity";
ORG_MAP = !gf && is_map(bins);
GF_MAP = gf && is_map(gridfinity_bins);
ORG_CELLS = ORG_MAP ? map_cells(bins) : [];
GF_CELLS = GF_MAP ? map_cells(gridfinity_bins) : [];
USE_MAP = ORG_MAP || GF_MAP;

// Labels by letter ("A = Nuts") or, for a map, simply in bin order
LABEL_PAIRS = [for (t = split(labels, ",")) for (u = split(t, "|")) let(p = split(u, "="))
  if (len(p) > 1) [trim(p[0]), trim(substr(u, positions(u, "=")[0] + 1, len(u)))]];
LABEL_LIST = [for (t = split(labels, ",")) for (u = split(t, "|")) trim(u)];
function map_label(ch, i) = len(LABEL_PAIRS) > 0
  ? let(hit = [for (p = LABEL_PAIRS) if (p[0] == ch) p[1]]) len(hit) > 0 ? hit[0] : ""
  : i < len(LABEL_LIST) ? LABEL_LIST[i] : "";

G_COLS = gf && GF_MAP ? min(6, map_width(GF_CELLS)) : round(clamp(gridfinity_columns, 1, 6));
G_ROWS = gf && GF_MAP ? min(6, len(GF_CELLS)) : round(clamp(gridfinity_rows, 1, 6));
G_UNITS = round(clamp(gridfinity_units, 2, 14));
C_L = gf ? G_COLS * PITCH : clamp(length, 40, 290);
C_W = gf ? G_ROWS * PITCH : clamp(width, 30, 290);
C_H = gf ? G_UNITS * UNIT : clamp(height, 12, 120);
C_CORNER = gf ? 4 : clamp(corner_radius, 0, 20);
WALL = lids ? 1.6 : 1.2;
FLOOR = clamp(floor_thickness, 0.8, 3);
STYLE = (label_style == "embedded" && !label_second_color) ? "engraved" : label_style;

// ---------------------------------------------------------------- text input

function sum(v, i = 0, acc = 0) = i >= len(v) ? acc : sum(v, i + 1, acc + v[i]);
function flat(v) = [for (a = v) for (b = a) b];
function substr(s, a, b, acc = "") = a >= b ? acc : substr(s, a + 1, b, str(acc, s[a]));
function positions(s, c) = len(s) == 0 ? [] : [for (i = [0:len(s) - 1]) if (s[i] == c) i];
function split(s, c) = let(p = positions(s, c), e = concat([-1], p, [len(s)])) [for (i = [0:len(e) - 2]) substr(s, e[i] + 1, e[i + 1])];
function is_space(c) = c == " " || c == "\t" || c == "\r" || c == "\n";
function trim_a(s, i = 0) = i < len(s) && is_space(s[i]) ? trim_a(s, i + 1) : i;
function trim_b(s, i) = i > 0 && is_space(s[i - 1]) ? trim_b(s, i - 1) : i;
function trim(s) = let(a = trim_a(s), b = trim_b(s, len(s))) a >= b ? "" : substr(s, a, b);

// A letter map is nothing but letters, dots, spaces and |, so a slip in the widths text (which has numbers) is never taken for one
function is_letter(c) = (ord(c) >= 65 && ord(c) <= 90) || (ord(c) >= 97 && ord(c) <= 122);
function is_map(s) = len([for (c = s) if (is_letter(c)) 1]) > 0 && len([for (c = s) if (!(is_letter(c) || is_space(c) || c == "." || c == "," || c == "|")) 1]) == 0;
function map_cells(s) = [for (row = split(s, "|")) let(cells = [for (c = row) if (is_letter(c) || c == ".") c]) if (len(cells) > 0) cells];
function map_width(m) = max([for (r = m) len(r)]);
function cell(m, r, c) = c < len(m[r]) ? m[r][c] : ".";
// Bins of a map of nr x nc squares, front-left first: [column, row, columns, rows, letter]. A letter that isn't a filled rectangle splits into its squares.
function map_bins(m, nr, nc) = [for (r = [0:nr - 1]) for (c = [0:nc - 1])
  let(ch = cell(m, r, c),
      same = ch == "." ? [] : [for (j = [0:nr - 1]) for (i = [0:nc - 1]) if (cell(m, j, i) == ch) [i, j]],
      is = [for (q = same) q[0]], js = [for (q = same) q[1]],
      full = len(same) > 0 && len(same) == (max(is) - min(is) + 1) * (max(js) - min(js) + 1))
  if (!full) [c, r, 1, 1, ch]
  else if (c == min(is) && r == min(js)) [c, r, max(is) - min(is) + 1, max(js) - min(js) + 1, ch]];
function map_messages(m, nr, nc) =
  let(b = map_bins(m, nr, nc),
      split_up = [for (i = [0:len(b) - 1]) if (b[i][4] != "." && len([for (j = [0:len(b) - 1]) if (b[j][4] == b[i][4]) 1]) > 1 && len([for (j = [0:1:i - 1]) if (b[j][4] == b[i][4]) 1]) == 0) b[i][4]])
  concat([for (ch = split_up) str("Bins map: the ", ch, " squares don't make one filled rectangle, so each is its own bin.")],
         len([for (r = m) if (len(r) != map_width(m)) 1]) > 0 ? ["Bins map: the rows have different lengths, so the missing squares are single bins."] : []);

function digit(c) = ord(c) >= 48 && ord(c) <= 57 ? ord(c) - 48 : undef;
function digits_ok(s, i = 0, dots = 0, n = 0) =
  i >= len(s) ? n > 0 && dots <= 1 :
  s[i] == "." ? digits_ok(s, i + 1, dots + 1, n) :
  is_undef(digit(s[i])) ? false : digits_ok(s, i + 1, dots, n + 1);
function digits_val(s, i = 0, v = 0, scale = 0) =
  i >= len(s) ? v :
  s[i] == "." ? digits_val(s, i + 1, v, 1) :
  scale == 0 ? digits_val(s, i + 1, v * 10 + digit(s[i]), 0) :
  digits_val(s, i + 1, v + digit(s[i]) / pow(10, scale), scale + 1);
// A positive number, or undef
function number(s) = let(t = trim(s)) len(t) > 0 && len(t) < 9 && digits_ok(t) && digits_val(t) > 0 ? digits_val(t) : undef;

// [value, is_mm, ok]
function size_token(s) =
  let(t = trim(s), n = len(t), mm = n > 2 && (t[n - 2] == "m" || t[n - 2] == "M") && (t[n - 1] == "m" || t[n - 1] == "M"),
      v = number(mm ? substr(t, 0, n - 2) : t))
  is_undef(v) ? [1, false, false] : [v, mm, true];

// Rows of the bins text: [depth token, width tokens, complaints]
function parse_row(s, r) =
  let(parts = split(s, ":"), has = len(parts) > 1,
      depth = has ? size_token(parts[0]) : [1, false, true],
      body = has ? parts[len(parts) - 1] : parts[0],
      tokens = [for (t = split(body, ",")) if (trim(t) != "") t],
      sizes = [for (t = tokens) size_token(t)],
      msgs = concat(
        depth[2] && len(parts) <= 2 ? [] : [str("Bins row ", r, ": could not read the row depth, so it is 1.")],
        [for (i = [0:1:len(sizes) - 1]) if (!sizes[i][2]) str("Bins row ", r, ": \"", trim(tokens[i]), "\" is not a number, so it counts as 1.")],
        len(tokens) == 0 && has ? [str("Bins row ", r, " has no widths, so it is one bin.")] : []))
  [depth, len(sizes) ? sizes : (has ? [[1, false, true]] : []), msgs];

function parse_rows(s) =
  let(texts = split(s, "|"), rows = [for (i = [0:len(texts) - 1]) if (trim(texts[i]) != "") parse_row(texts[i], i + 1)]) rows;

// Clear sizes in mm of tokens [value, is_mm] sharing `room` with walls between them: [sizes, complaint]
function share(tokens, room, what) =
  let(n = len(tokens), free = room - WALL * (n - 1),
      fixed = sum([for (t = tokens) t[1] ? t[0] : 0]),
      parts = sum([for (t = tokens) t[1] ? 0 : t[0]]),
      nrel = len([for (t = tokens) if (!t[1]) 1]),
      rest = free - fixed,
      over = nrel > 0 && rest < 8 * nrel,
      scale = nrel == 0 ? free / fixed : over ? max(0, free - 8 * nrel) / fixed : 1,
      left = free - fixed * scale,
      sizes = [for (t = tokens) t[1] ? t[0] * scale : left * t[0] / parts],
      msg = fixed > 0 && abs(scale - 1) > 0.002 ? [str(what, ": the mm sizes add up to ", fixed, " but there is room for ", free, ", so they are scaled to fit.")] : [])
  [sizes, msg];

function starts(sizes, x0) = [for (i = [0:len(sizes) - 1]) x0 + sum([for (j = [0:1:i - 1]) sizes[j] + WALL])];

DEFAULT_ROWS = [for (r = [0:3]) [[1, false, true], [for (c = [0:4]) [1, false, true]], []]];

// Organizer bins from widths: [letter, row, column, x, y, w, d, cw, rh]
typed_rows = ORG_MAP ? [] : parse_rows(bins);
typed_count = sum([for (r = typed_rows) len(r[1])]);
function too_small(rows) =
  let(iw = C_L - 2 * WALL, id = C_W - 2 * WALL, d = share([for (r = rows) r[0]], id, "")[0])
  min(concat(d, [for (r = rows) each share(r[1], iw, "")[0]])) < 3;
use_default = !gf && !ORG_MAP && (len(typed_rows) == 0 || typed_count > 80 || too_small(typed_rows));
org_rows = use_default || ORG_MAP ? DEFAULT_ROWS : typed_rows;
org_depths = share([for (r = org_rows) r[0]], C_W - 2 * WALL, "Row depths");
org_widths = [for (i = [0:len(org_rows) - 1]) share(org_rows[i][1], C_L - 2 * WALL, str("Bins row ", i + 1))];
org_bins = let(ys = starts(org_depths[0], -C_W / 2 + WALL))
  [for (r = [0:len(org_rows) - 1]) let(ws = org_widths[r][0], xs = starts(ws, -C_L / 2 + WALL))
    for (c = [0:len(ws) - 1]) [0, r, c, xs[c] + ws[c] / 2, ys[r] + org_depths[0][r] / 2, ws[c], org_depths[0][r], 0, 0]];

// Organizer bins from a letter map
MAP_NC = ORG_MAP ? map_width(ORG_CELLS) : 1;
MAP_NR = ORG_MAP ? len(ORG_CELLS) : 1;
// widths typed for the map's columns or rows, filled up with 1: [tokens, complaints]
function map_sizes(s, n, what) =
  let(t = [for (u = split(s, ",")) if (trim(u) != "") u], v = [for (u = t) size_token(u)])
  [[for (i = [0:n - 1]) i < len(v) ? v[i] : [1, false, true]],
   concat([for (i = [0:1:len(v) - 1]) if (!v[i][2]) str(what, ": \"", trim(t[i]), "\" is not a number, so it counts as 1.")],
          len(v) > 0 && len(v) != n ? [str(what, ": the map has ", n, " but ", len(v), " sizes are given.")] : [])];
map_cols_in = map_sizes(map_column_widths, MAP_NC, "Map column widths");
map_rows_in = map_sizes(map_row_depths, MAP_NR, "Map row depths");
map_w = share(map_cols_in[0], C_L - 2 * WALL, "Map column widths");
map_d = share(map_rows_in[0], C_W - 2 * WALL, "Map row depths");
map_bad = ORG_MAP && (MAP_NC > 12 || MAP_NR > 12 || min(concat(map_w[0], map_d[0])) < 3);
map_org_bins = !ORG_MAP || map_bad ? [] :
  let(xs = starts(map_w[0], -C_L / 2 + WALL), ys = starts(map_d[0], -C_W / 2 + WALL), list = map_bins(ORG_CELLS, MAP_NR, MAP_NC))
  [for (i = [0:len(list) - 1]) let(b = list[i], c = b[0], r = b[1],
      w = xs[c + b[2] - 1] + map_w[0][c + b[2] - 1] - xs[c], d = ys[r + b[3] - 1] + map_d[0][r + b[3] - 1] - ys[r])
    [b[4], r, c, xs[c] + w / 2, ys[r] + d / 2, w, d, 0, 0, map_label(b[4], i)]];
// Gridfinity bins from widths: each row of text is a row of bins with one depth; squares left over become 1 x 1 bins
gf_rows_in = GF_MAP || len(trim(gridfinity_bins)) == 0 ? [] : parse_rows(gridfinity_bins);
function whole(t) = max(1, round(t[0]));
gf_row_h = [for (r = gf_rows_in) whole(r[0])];
gf_row_y = [for (i = [0:1:len(gf_rows_in) - 1]) sum([for (j = [0:1:i - 1]) gf_row_h[j]])];
gf_typed = [for (i = [0:1:len(gf_rows_in) - 1])
  let(ws = [for (t = gf_rows_in[i][1]) whole(t)])
  for (c = [0:1:len(ws) - 1]) let(x = sum([for (j = [0:1:c - 1]) ws[j]]))
    if (x + ws[c] <= G_COLS && gf_row_y[i] + gf_row_h[i] <= G_ROWS) [i, c, x, gf_row_y[i], ws[c], gf_row_h[i]]];
gf_dropped = sum([for (r = gf_rows_in) len(r[1])]) - len(gf_typed);
function covered(c, r) = len([for (b = gf_typed) if (c >= b[2] && c < b[2] + b[4] && r >= b[3] && r < b[3] + b[5]) 1]) > 0;
// squares no text row claims: their labels follow the grid's own rows and columns
gf_fill = [for (r = [0:G_ROWS - 1]) for (c = [0:G_COLS - 1]) if (!covered(c, r)) [r, c, c, r, 1, 1]];
gf_bins = [for (b = concat(gf_typed, gf_fill)) [0, b[0], b[1],
  (b[2] + b[4] / 2 - G_COLS / 2) * PITCH, (b[3] + b[5] / 2 - G_ROWS / 2) * PITCH,
  b[4] * PITCH - 2 * GFGAP - 2 * WALL, b[5] * PITCH - 2 * GFGAP - 2 * WALL, b[4], b[5]]];

map_gf_bins = !GF_MAP ? [] : let(list = map_bins(GF_CELLS, G_ROWS, G_COLS))
  [for (i = [0:len(list) - 1]) let(b = list[i]) [b[4], b[1], b[0],
    (b[0] + b[2] / 2 - G_COLS / 2) * PITCH, (b[1] + b[3] / 2 - G_ROWS / 2) * PITCH,
    b[2] * PITCH - 2 * GFGAP - 2 * WALL, b[3] * PITCH - 2 * GFGAP - 2 * WALL, b[2], b[3], map_label(b[4], i)]];

label_rows = [for (r = split(labels, "|")) [for (t = split(r, ",")) trim(t)]];
function row_label(b) = b[1] < len(label_rows) && b[2] < len(label_rows[b[1]]) ? label_rows[b[1]][b[2]] : "";
raw_bins = GF_MAP ? map_gf_bins : gf ? gf_bins : ORG_MAP && !map_bad ? map_org_bins : org_bins;
// [number, row, column, x, y, w, d, cw, rh, label]
BINS = [for (i = [0:len(raw_bins) - 1]) let(b = raw_bins[i]) [i + 1, b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], USE_MAP ? (is_undef(b[9]) ? "" : b[9]) : row_label(b)]];
function label_of(b) = b[9];
// A label's lines: split at ; or a new line or a typed \n
function marks_from(s, i, acc) = i >= len(s) ? acc :
  s[i] == "\\" && i + 1 < len(s) && s[i + 1] == "n" ? marks_from(s, i + 2, str(acc, ";")) :
  marks_from(s, i + 1, str(acc, s[i] == "\n" ? ";" : s[i]));
function words(s) = [for (w = split(s, " ")) if (w != "") w];
function join(v, a = 0, b = undef, acc = "") = let(e = is_undef(b) ? len(v) : b) a >= e ? acc : join(v, a + 1, e, acc == "" ? v[a] : str(acc, " ", v[a]));
function lines_of(label) = [for (l = split(marks_from(label, 0, ""), ";")) let(t = join(words(l))) if (t != "") t];

// ---------------------------------------------------------------- 2D helpers

function rrpts(w, d, r, x = 0, y = 0) =
  let(rs = is_list(r) ? r : [r, r, r, r], at = [[-1, -1], [1, -1], [1, 1], [-1, 1]])
  flat([for (i = [0:3]) let(q = max(0, min(rs[i], w / 2, d / 2)), cx = at[i][0] * (w / 2 - q), cy = at[i][1] * (d / 2 - q), a0 = 180 + 90 * i)
    q < 0.01 ? [[x + cx, y + cy]] : [for (j = [0:12]) let(a = a0 + j * 90 / 12) [x + cx + q * cos(a), y + cy + q * sin(a)]]]);
module rrect(w, d, r = 0, x = 0, y = 0) polygon(rrpts(w, d, r, x, y));
module crect(w, d, x = 0, y = 0) translate([x, y]) square([w, d], center = true);
module up(h, z = 0) translate([0, 0, z]) linear_extrude(h, convexity = 6) children();
module box(x0, y0, z0, x1, y1, z1) translate([x0, y0, z0]) cube([x1 - x0, y1 - y0, z1 - z0]);
// Extrude an (x, z) outline along Y, or a (y, z) outline along X
module along_y(y0, y1) translate([0, y1, 0]) rotate([90, 0, 0]) linear_extrude(y1 - y0, convexity = 6) children();
module along_x(x0, x1) translate([x0, 0, 0]) rotate([90, 0, 90]) linear_extrude(x1 - x0, convexity = 6) children();
// A solid through [points, z] outlines from the bottom up, all with the same number of points, straight from one to the next.
// Built face by face: hull() fails on such shapes in some OpenSCAD versions.
module loft(layers) {
  n = len(layers[0][0]); m = len(layers);
  polyhedron(points = [for (l = layers) for (p = l[0]) [p[0], p[1], l[1]]],
    faces = concat([[for (i = [0:n - 1]) i]], [[for (i = [n - 1:-1:0]) (m - 1) * n + i]],
      // two triangles a side, since four corners need not lie in one plane
      [for (k = [0:m - 2], i = [0:n - 1]) let(j = (i + 1) % n) each [[k * n + i, (k + 1) * n + i, (k + 1) * n + j], [k * n + i, (k + 1) * n + j, k * n + j]]]),
    convexity = 4);
}
// A rounded rectangle for a loft: every corner keeps its points, even a square one
function ring(w, d, r, x = 0, y = 0) = rrpts(w, d, max(0.01, r), x, y);

// Keep the part of a convex polygon where n * p <= c
function clip_half(P, n, c) = len(P) == 0 ? [] : [for (i = [0:len(P) - 1])
  let(a = P[i], b = P[(i + 1) % len(P)], da = n * a - c, db = n * b - c)
  each concat(da <= 0 ? [a] : [], (da < 0 && db > 0) || (da > 0 && db < 0) ? [a + (b - a) * (da / (da - db))] : [])];
function clip_rect(P, x0, x1, y0, y1) = clip_half(clip_half(clip_half(clip_half(P, [-1, 0], -x0), [1, 0], x1), [0, -1], -y0), [0, 1], y1);
function spin(turn, p) = let(c = round(cos(turn)), s = round(sin(turn))) [p[0] * c - p[1] * s, p[0] * s + p[1] * c];

// ---------------------------------------------------------------- openings and hinge sides
// Opening: [bin, plan, radii [fl, fr, br, bl]]; lid: [turn, hinge, plan, fit]
// fit: [w, d, opening, rl, rr, tabX, hand, yo, bumpAt, half, front, tabW]

IW = C_L - 2 * WALL; ID = C_W - 2 * WALL; IR = max(0, C_CORNER - WALL);
function corner_cut(x, y) = let(qx = abs(x) - (IW / 2 - IR), qy = abs(y) - (ID / 2 - IR)) qx > 0 && qy > 0 && norm([qx, qy]) - IR > 0.35 ? IR : 0;
function opening(b) =
  let(x = b[3], y = b[4], w = b[5], d = b[6], x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2)
  gf ? [b, rrpts(w, d, [GFR - WALL, GFR - WALL, HINGE_R, HINGE_R], x, y), [GFR - WALL, GFR - WALL, 0, 0]]
     : [b, IR > 0 ? clip_rect(rrpts(IW, ID, IR), x0, x1, y0, y1) : rrpts(w, d, 0, x, y),
        [corner_cut(x0, y0), corner_cut(x1, y0), corner_cut(x1, y1), corner_cut(x0, y1)]];

// How far the wall behind the hinge has to come forward until the organizer's round corners clear the lid's barrel
function thicken(o, i = 0) =
  let(b = o[0], e = i * 0.05, reach = abs(b[3]) + b[5] / 2, u = b[4] + b[6] / 2 - e - (ID / 2 - IR),
      half = u <= 0 ? IW / 2 : IW / 2 - IR + sqrt(max(0, IR * IR - u * u)))
  e >= b[6] ? b[6] : reach - half <= 0.2 ? e : thicken(o, i + 1);

function lid_fit(w, d, open, rl, rr) =
  let(hand = rl > 0 && !(rr > 0) ? 1 : -1, rnd = hand < 0 ? rl : rr, yo = d - BACK,
      bumpAt = rnd > 0 ? max(BUMP_AT, rnd + 1.3) : BUMP_AT)
  w < MIN_OPENING - 1e-6 || d < MIN_OPENING - 1e-6 || yo - bumpAt < 5 || max(rl, rr) > yo - 1.6 ? undef
  : [w, d, open, rl, rr, 0, hand, yo, bumpAt, w / 2 - LGAP, yo - LGAP, w > 60 ? min(14, 8 + (w - 60) * 0.2) : 8];

FRONTS = [[0, [2, 3], [0, 1]], [180, [0, 1], [2, 3]], [90, [0, 3], [1, 2]], [-90, [1, 2], [3, 0]]];
function fitted(o, turn, e = 0) =
  let(s = turn == 0 ? FRONTS[0] : turn == 180 ? FRONTS[1] : turn == 90 ? FRONTS[2] : FRONTS[3], a = s[2][0], b = s[2][1], bn = o[0],
      side = turn % 180 != 0, d = (side ? bn[5] : bn[6]) - e, w = side ? bn[6] : bn[5],
      c = [bn[3], bn[4] - e / 2], hinge = spin(turn, [0, d / 2 - BACK]) + c,
      plan = e > 0 ? clip_rect(o[1], c[0] - bn[5] / 2, c[0] + bn[5] / 2, c[1] - (bn[6] - e) / 2, c[1] + (bn[6] - e) / 2) : o[1],
      local = [for (p = plan) spin(-turn, p - hinge)],
      fit = lid_fit(w, d, local, o[2][a], o[2][b]))
  is_undef(fit) ? undef : [turn, hinge, plan, fit];

function round_at(o, ids) = o[2][ids[0]] > 0 || o[2][ids[1]] > 0;
function try_side(o, i = 0) =
  i >= 4 ? undef :
  round_at(o, FRONTS[i][1]) ? try_side(o, i + 1) :
  let(l = fitted(o, FRONTS[i][0])) is_undef(l) ? try_side(o, i + 1) : l;
function hinge_for(o) =
  let(l = try_side(o))
  !is_undef(l) ? l :
  len([for (s = FRONTS) if (round_at(o, s[1])) 1]) == 4 ? fitted(o, 0, thicken(o)) : undef;

opens = [for (b = BINS) opening(b)];
first_hinges = [for (o = opens) lids && len(o[1]) > 2 ? hinge_for(o) : undef];
// Hinges in a row face one way: if one bin of a row must hinge at the front, its neighbors that can, do too
leaders = [for (i = [0:len(opens) - 1]) if (!is_undef(first_hinges[i]) && first_hinges[i][0] == 180) opens[i][0]];
function same_row(a, b) = abs(a[4] - b[4]) < 0.05 && abs(a[6] - b[6]) < 0.05;
function aligned(i) =
  let(l = first_hinges[i], o = opens[i])
  is_undef(l) || l[0] != 0 || o[2][0] > 0 || o[2][1] > 0 || len([for (q = leaders) if (same_row(o[0], q)) 1]) == 0 ? l :
  let(f = fitted(o, 180)) is_undef(f) ? l : f;
hinged = [for (i = [0:len(opens) - 1]) aligned(i)];

// ---------------------------------------------------------------- notch and tab

// Lowest edge of the opening at x
function edge_at(open, x, yo) =
  let(ys = [for (i = [0:len(open) - 1]) let(a = open[i], b = open[(i + 1) % len(open)]) if ((a[0] - x) * (b[0] - x) <= 0 && a[0] != b[0]) a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])])
  len(ys) ? min(ys) : -yo;
// How far behind the front face the opening starts under the tab's corners: more than 0 by a round corner
function sag(f, tabX) = max(0, edge_at(f[2], tabX - f[11] / 2 + 0.05, f[7]) + f[7], edge_at(f[2], tabX + f[11] / 2 - 0.05, f[7]) + f[7]);
function notch_box(f, tabX) =
  let(y = -f[7] - WALL / 2, h = (WALL + 1.6) / 2, s = sag(f, tabX))
  [tabX - (f[11] + 1) / 2, y - h, tabX + (f[11] + 1) / 2, y + h + max(0, s - 0.3)];
function hole_boxes(f) = [for (s = [-1, 1]) [min(s * f[0] / 2, s * (f[0] / 2 + HOLE_DEPTH)), -HOLE / 2, max(s * f[0] / 2, s * (f[0] / 2 + HOLE_DEPTH)), HOLE / 2]];
function to_world(l, q) =
  let(a = spin(l[0], [q[0], q[1]]), c = spin(l[0], [q[2], q[3]]), h = l[1])
  [min(a[0], c[0]) + h[0], min(a[1], c[1]) + h[1], max(a[0], c[0]) + h[0], max(a[1], c[1]) + h[1]];
function overlaps(a, b) = a[0] < b[2] - 0.01 && b[0] < a[2] - 0.01 && a[1] < b[3] - 0.01 && b[1] < a[3] - 0.01;

// Slide each tab along its edge until its notch opens no other bin's pin hole: the tab's x, or undef
all_holes = [for (i = [0:len(hinged) - 1]) if (!is_undef(hinged[i])) for (q = hole_boxes(hinged[i][3])) [i, to_world(hinged[i], q)]];
function first_clear(l, holes, xs, k = 0) =
  k >= len(xs) ? undef :
  let(q = to_world(l, notch_box(l[3], xs[k])))
  len([for (h = holes) if (overlaps(q, h[1])) 1]) == 0 ? xs[k] : first_clear(l, holes, xs, k + 1);
function tab_x(i) =
  let(l = hinged[i], f = l[3], reach = f[9] - f[11] / 2 - 2.6,
      xs = [if (reach >= -1e-9) for (k = [0:floor((reach + 1e-9) / 0.5)]) each (k == 0 ? [0] : [-k * 0.5, k * 0.5])],
      // only holes near this bin can matter
      far = max(f[0], f[1]) + 8,
      near = [for (h = all_holes) if (h[0] != i && abs(h[1][0] - l[1][0]) < far && abs(h[1][1] - l[1][1]) < far) h])
  first_clear(l, near, xs);
tabs_x = [for (i = [0:len(hinged) - 1]) is_undef(hinged[i]) ? undef : tab_x(i)];
function with_tab(f, x) = [f[0], f[1], f[2], f[3], f[4], x, f[6], f[7], f[8], f[9], f[10], f[11]];
LIDS = [for (i = [0:len(hinged) - 1]) let(l = hinged[i])
  is_undef(l) ? undef : [l[0], l[1], l[2], with_tab(l[3], is_undef(tabs_x[i]) ? 0 : tabs_x[i])]];
LID_IDS = [for (i = [0:len(LIDS) - 1]) if (!is_undef(LIDS[i])) i];

// ---------------------------------------------------------------- the lid (hinge along local X, tab toward -Y, top at z = 2)

module opening_2d(f) polygon(f[2]);
module lid_solid(f) {
  w = f[0]; hand = f[6]; yo = f[7]; half = f[9]; front = f[10]; tabX = f[5]; tabW = f[11];
  pin_end = w / 2 + REACH; step = HINGE_GAP - LGAP; by = -(yo - f[8]); r = PIN / 2; side = -hand;
  a0 = atan2(-1.4, -1.4283) + 360; a1 = 90 + 360;
  arc = [for (i = [0:47]) let(a = a0 + (a1 - a0) * i / 48) [TOP * cos(a), TOP * sin(a)]];
  // side view: rounded behind the hinge line, so it swings past the wall, and thick in front to carry the pins
  profile = concat([[0, TOP], [-front, TOP], [-front, TOP - THICK], [-4, TOP - THICK], [-2.6, -1.4]], arc);
  tab_back = -front + 1 + max(0, sag(f, tabX) - 0.5);
  slit_x = hand * (half - CLICK_W - 0.55); y0 = -front - 5; y1 = min(-3, by + FINGER) - 0.55;
  tilt = half - step - 0.17; keep = half + LGAP - KEEP_GAP; bz = TOP - 1;
  round_other = hand < 0 ? f[4] : f[3];
  pad_y = round_other > 0 ? max(5, front - max(4.8, 0.8 * (round_other - LGAP))) : -by;
  union() {
    difference() {
      union() {
        difference() {
          union() {
            difference() {
              union() {
                intersection() {
                  along_x(-half, half) polygon(profile);
                  up(20, -10) intersection() { offset(delta = -LGAP) opening_2d(f); rrect(2 * half, front + 20, [0.6, 0.6, 0, 0], 0, (20 - front) / 2); }
                }
                // tab to lift with a fingernail
                up(1, TOP - 1) rrect(tabW, tab_back + front + 0.65, [0.4, 0.4, 0, 0], tabX, (tab_back - front - 0.65) / 2);
              }
              // slit that frees the click finger
              up(20, -10) { crect(1.1, y1 - y0, slit_x, (y0 + y1) / 2); translate([slit_x, y1]) circle(d = 1.1, $fn = 48); }
              for (s = [-1, 1]) box(s > 0 ? half - step : -half - 1, -2, -5, s > 0 ? half + 1 : -half + step, 4, 5);
              box(hand > 0 ? tilt : -half - 1, 0.6, -5, hand > 0 ? half + 1 : -tilt, 4.6, 5);
            }
            // keeper pads and the two pins
            box(-keep, -3.25, 0.35, keep, -2.25, 1.65);
            along_x(-pin_end, pin_end) circle(d = PIN, $fn = 48);
          }
          up(4, -2) polygon([[side * (pin_end - REACH), r + 0.1], [side * (pin_end - REACH), r], [side * pin_end, 0.1], [side * (pin_end + 0.4), 0.1], [side * (pin_end + 0.4), r + 0.1]]);
        }
        // the bump that clicks into the side groove
        along_y(by - 1.3, by + 1.3) polygon([[hand * (half - 0.3), bz + 0.8], [hand * half, bz + 0.8], [hand * (half + BUMP), bz + 0.1], [hand * (half + BUMP), bz - 0.1], [hand * half, bz - 0.8], [hand * (half - 0.3), bz - 0.8]]);
      }
      for (e = [-1, 1]) up(THICK + 0.1, TOP - THICK) polygon([[hand * half, by + e * 1.4], [hand * half, by + e * 1.3], [hand * (half + 1.1), by + e * 0.4], [hand * (half + 1.1), by + e * 1.4]]);
    }
    // a pad opposite the click, almost touching the wall
    up(THICK - 0.8, TOP - THICK + 0.5) intersection() { offset(delta = -(LGAP - GUIDE)) opening_2d(f); crect(1.3, 2.6, -hand * (half - 0.25), -pad_y); }
  }
}

// What to cut from the bin's walls for one lid: holes, bevel, fingernail notch and grooves
module lid_walls(f) {
  w = f[0]; hand = f[6]; half = w / 2; face = -f[7]; q = notch_box(f, f[5]);
  cz = TOP - 1.18; gy = face + f[8] + 0.05;
  for (s = [-1, 1]) along_x(s > 0 ? w / 2 - 0.5 : -w / 2 - HOLE_DEPTH, s > 0 ? w / 2 + HOLE_DEPTH : -w / 2 + 0.5) circle(d = HOLE, $fn = 48);
  along_x(-half, half) polygon([[BACK - 0.1, TOP - 1], [BACK, TOP - 1], [BACK + 0.5, TOP], [BACK + 0.5, TOP + 0.1], [BACK - 0.1, TOP + 0.1]]);
  box(q[0], q[1], TOP - 2.4, q[2], q[3], TOP + 1);
  for (s = [-1, 1]) if (!((s < 0 ? f[3] : f[4]) > 0 && s != hand))
    along_y(gy - 1.5, gy + 1.5) polygon([for (p = [[-0.5, cz + 0.7], [0, cz + 0.7], [0.55, cz + 0.2], [0.55, cz - 0.2], [0, cz - 0.7], [-0.5, cz - 0.7]]) [s * (half + p[0]), p[1]]]);
}

module place(l) translate([l[1][0], l[1][1], C_H - TOP]) rotate([0, 0, l[0]]) children();

// The flat part of a lid's top that can carry a label: [y, w, d] in the lid's frame
function room_has(f, p) =
  abs(p[0]) <= f[9] - 0.8 + 0.02 && p[1] >= -f[10] + 0.8 - 0.02 && p[1] <= -0.8 + 0.02 &&
  len([for (i = [0:len(f[2]) - 1]) let(a = f[2][i], e = f[2][(i + 1) % len(f[2])] - a) if (norm(e) > 1e-6 && (e[0] * (p[1] - a[1]) - e[1] * (p[0] - a[0])) / norm(e) < LGAP + 0.8 - 0.02) 1]) == 0;
function shrink_area(f, y, w, d, i = 0) =
  i >= 20 || len([for (s = [-1, 1], t = [-1, 1]) if (!room_has(f, [s * w / 2, y + t * d / 2])) 1]) == 0 ? [y, w, d] : shrink_area(f, y, w * 0.93, d * 0.93, i + 1);
function label_area(f) =
  let(mx = STYLE == "embossed" ? 3.8 : 2.86) shrink_area(f, -f[10] / 2, 2 * (f[9] - mx), f[10] - 3.6);

// ---------------------------------------------------------------- text
// textmetrics() is used where this OpenSCAD has it; otherwise widths are estimated, on the wide side, from a bold font

// Advance widths of characters 32 to 126, per capital height
ADV = [0.48,0.63,0.71,1.15,0.95,1.37,1.2,0.42,0.63,0.63,0.72,1.15,0.52,0.57,0.52,0.5,0.95,0.95,0.95,0.95,0.95,0.95,0.95,0.95,0.95,0.95,0.55,0.55,1.15,1.15,1.15,0.8,1.37,1.06,1.05,1.01,1.14,0.94,0.94,1.13,1.15,0.51,0.51,1.06,0.87,1.37,1.15,1.17,1.01,1.17,1.06,0.99,0.94,1.11,1.06,1.51,1.06,0.99,0.99,0.63,0.5,0.63,1.15,0.69,0.69,0.93,0.98,0.81,0.98,0.93,0.6,0.98,0.98,0.47,0.47,0.91,0.47,1.43,0.98,0.94,0.98,0.98,0.68,0.82,0.66,0.98,0.89,1.27,0.88,0.89,0.8,0.98,0.5,0.98,1.15];
tm_probe = textmetrics("H", size = 10, font = font);
HAS_TM = !is_undef(tm_probe) && !is_undef(tm_probe.size);
// capital height per unit of text() size
CAP = HAS_TM ? tm_probe.size[1] / 10 : 1.02;
function advance(c) = ord(c) >= 32 && ord(c) < 127 ? ADV[ord(c) - 32] : 1.4;
function has_any(s, set) = len([for (c = s) if (len(search(c, set)) > 0) 1]) > 0;
// Ink box of one line at capital height 1: [left, bottom, width, height], x from the line's left end
function ink(s) =
  HAS_TM ? let(m = textmetrics(s, size = 1 / CAP, font = font)) [m.position[0], m.position[1], m.size[0], m.size[1]] :
  let(low = has_any(s, "gjpqy,;()[]{}|_$@Q") ? 0.3 : 0.02,
      high = has_any(s, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789bdfhijklt!#$%&'()/?@[]{|}") ? 1.08 : 0.8)
  [0, -low, 1.04 * sum([for (c = s) advance(c)]), high + low];

// Lines stacked and centered, at capital height 1: [lines with their x, baseline y], width, height
function stacked(lines) =
  let(inks = [for (l = lines) ink(l)], n = len(lines),
      ys = [for (i = [0:n - 1]) -i * 1.45],
      top = max([for (i = [0:n - 1]) ys[i] + inks[i][1] + inks[i][3]]),
      bottom = min([for (i = [0:n - 1]) ys[i] + inks[i][1]]),
      width = max([for (q = inks) q[2]]),
      mid = (top + bottom) / 2)
  [[for (i = [0:n - 1]) [lines[i], -inks[i][0] - inks[i][2] / 2, ys[i] - mid]], width, top - bottom];

// [lines, capital height, width, height] of a label in a w x d area, or undef. One line may break in two at any space.
function plan(lines, w, d) =
  len(lines) == 0 || w <= 0 || d <= 0 ? undef :
  let(ws = len(lines) == 1 ? words(lines[0]) : [],
      options = concat([lines], [for (i = [1:1:len(ws) - 1]) [join(ws, 0, i), join(ws, i)]]),
      laid = [for (o = options) stacked(o)],
      size = text_size > 0 ? clamp(text_size, 2, 12) : MAX_CAP,
      hs = [for (q = laid) min(w / q[1], d / q[2], size)],
      top = max(hs),
      best = [for (i = [0:len(hs) - 1]) if (hs[i] >= top - 1e-9) i][0], mm = hs[best])
  [laid[best][0], mm, laid[best][1] * mm, laid[best][2] * mm];

// The letters, clipped to their own box so nothing can stray outside the area planned for them
module letters(p, x, y) translate([x, y]) intersection() {
  union() for (q = p[0]) translate([q[1] * p[1], q[2] * p[1]]) text(q[0], size = p[1] / CAP, font = font, halign = "left", valign = "baseline", $fn = 24);
  square([p[2] + 0.2, p[3] + 0.2], center = true);
}
module panel(p, x, y) rrect(p[2] + 2 * PANEL, p[3] + 2 * PANEL, PANEL, x, y);

// Depth of the letters in a face `thick` mm thick, keeping SKIN under the deepest cut
function deep(thick) =
  let(under = STYLE == "engraved" && label_second_color ? INLAY : 0)
  min(clamp(text_depth, 0.4, 0.8), floor((thick - SKIN - under) * 10 + 1e-6) / 10);
module text_cut(p, x, y, top, thick) {
  t = deep(thick); fl = top - t;
  if (STYLE == "embossed") {
    if (label_second_color) up(t + 1, fl) panel(p, x, y);
    else difference() { up(t + 1, fl) panel(p, x, y); up(t + 1.2, fl - 0.1) letters(p, x, y); }
  } else {
    up(t + 1, fl) letters(p, x, y);
    if (STYLE == "engraved" && label_second_color) up(INLAY + 0.001, fl - INLAY) letters(p, x, y);
  }
}
// The second color's body, or nothing
module text_inlay(p, x, y, top, thick) {
  t = deep(thick); fl = top - t;
  if (label_second_color) {
    if (STYLE == "engraved") up(INLAY, fl - INLAY) letters(p, x, y);
    else up(t, fl) letters(p, x, y);
  }
}

// ---------------------------------------------------------------- labels on lids

// [plan, x, y] of bin i's label, or undef
function lid_label(i) =
  let(l = LIDS[i])
  is_undef(l) ? undef :
  let(lines = lines_of(label_of(BINS[i])))
  len(lines) == 0 ? undef :
  let(a = label_area(l[3]), side = l[0] % 180 != 0, c = spin(l[0], [0, a[0]]) + l[1],
      p = plan(lines, side ? a[2] : a[1], side ? a[1] : a[2]))
  is_undef(p) ? undef : [p, c[0], c[1]];
LABELS = [for (i = [0:len(BINS) - 1]) lid_label(i)];

// Bin i's lid and label inlay, in place on the organizer
module lid_body(i) difference() {
  place(LIDS[i]) lid_solid(LIDS[i][3]);
  if (!is_undef(LABELS[i])) text_cut(LABELS[i][0], LABELS[i][1], LABELS[i][2], C_H, THICK);
}
module lid_text(i) if (!is_undef(LABELS[i])) text_inlay(LABELS[i][0], LABELS[i][1], LABELS[i][2], C_H, THICK);

// ---------------------------------------------------------------- tray and Gridfinity bins

function far_apart(P) = [for (i = [0:1:len(P) - 1]) if (norm(P[i] - P[(i + len(P) - 1) % len(P)]) > 1e-4) P[i]];
// A convex, counterclockwise polygon moved in by r on every side, corners kept sharp
function shrink(P, r, i = 0, Q = undef) =
  let(q = is_undef(Q) ? [[-500, -500], [500, -500], [500, 500], [-500, 500]] : Q)
  i >= len(P) ? far_apart(q) :
  let(e = P[(i + 1) % len(P)] - P[i], n = [e[1], -e[0]] / norm(e))
  shrink(P, r, i + 1, clip_half(q, n, n * P[i] - r));
function same_way(a, b) = a * b > 0 && abs(a[0] * b[1] - a[1] * b[0]) < 1e-6 * norm(a) * norm(b);
// The solid from P moved in by SCOOP at height 0 to P itself at height SCOOP
module scoop(P) {
  A = shrink(P, SCOOP); na = len(A); nb = len(P);
  function ea(k) = A[(k + 1) % na] - A[k % na];
  function eb(j) = P[(j + 1) % nb] - P[j % nb];
  // start at a side that both have, then walk round: a side of P gets a quad if the inner one has it too, else a triangle
  first = [for (j = [0:nb - 1]) if (same_way(eb(j), ea(0))) j][0];
  matched = [for (s = [0:nb - 1]) len([for (k = [0:na - 1]) if (same_way(eb(first + s), ea(k))) 1]) > 0];
  at = [for (s = [0:nb - 1]) len([for (t = [0:1:s - 1]) if (matched[t]) 1])];
  function a(k) = k % na;
  function b(j) = na + j % nb;
  polyhedron(points = concat([for (p = A) [p[0], p[1], 0]], [for (p = P) [p[0], p[1], SCOOP]]),
    faces = concat([[for (i = [0:na - 1]) i]], [[for (i = [nb - 1:-1:0]) na + i]],
      [for (s = [0:nb - 1]) matched[s] ? [a(at[s]), b(first + s), b(first + s + 1), a(at[s] + 1)] : [a(at[s]), b(first + s), b(first + s + 1)]]),
    convexity = 4);
}
module cavity(P0, flo) {
  P = far_apart(P0); xs = [for (p = P) p[0]]; ys = [for (p = P) p[1]];
  if (min(max(xs) - min(xs), max(ys) - min(ys)) < 2 * SCOOP + 1) up(C_H + 1 - flo, flo) polygon(P);
  else {
    translate([0, 0, flo]) scoop(P);
    up(C_H + 1 - flo - SCOOP + 0.001, flo + SCOOP - 0.001) polygon(P);
  }
}
module hollow(ids, flo) difference() {
  children();
  for (i = ids) if (len(opens[i][1]) > 2) cavity(is_undef(LIDS[i]) ? opens[i][1] : LIDS[i][2], flo);
  for (i = ids) if (!is_undef(LIDS[i])) place(LIDS[i]) lid_walls(LIDS[i][3]);
}
module tray() hollow([0:len(BINS) - 1], FLOOR) loft([
  [ring(C_L - 2 * BOTTOM_BEVEL, C_W - 2 * BOTTOM_BEVEL, C_CORNER - BOTTOM_BEVEL), 0],
  [ring(C_L, C_W, C_CORNER), BOTTOM_BEVEL],
  [ring(C_L, C_W, C_CORNER), C_H - RIM_BEVEL],
  [ring(C_L - 2 * RIM_BEVEL, C_W - 2 * RIM_BEVEL, C_CORNER - RIM_BEVEL), C_H]]);

// One solid through [width, radius, z] rounded squares, bevel by bevel
module tapered(levels) loft([for (l = levels) [ring(l[0], l[0], l[1]), l[2]]]);
module squares(cols, rows) for (c = [0:cols - 1], r = [0:rows - 1]) translate([(c + 0.5 - cols / 2) * PITCH, (r + 0.5 - rows / 2) * PITCH, 0]) children();
TOPW = PITCH - 2 * GFGAP;
module feet(cols, rows) squares(cols, rows) tapered([[35.6, 0.8, 0], [37.2, 1.6, 0.8], [37.2, 1.6, 2.6], [TOPW, GFR, FOOT + 0.001]]);
module pockets(cols, rows) squares(cols, rows) tapered([[36.3, 1.15, 0], [37.7, 1.85, 0.7], [37.7, 1.85, 2.5], [PITCH, 4, PLATE_H], [PITCH, 4, PLATE_H + 0.01]]);

module gf_bin(i) {
  b = BINS[i]; cw = b[7]; rh = b[8]; ow = cw * PITCH - 2 * GFGAP; od = rh * PITCH - 2 * GFGAP;
  hollow([i], BIN_FLOOR) union() {
    loft([[ring(ow, od, GFR, b[3], b[4]), FOOT], [ring(ow, od, GFR, b[3], b[4]), C_H - BIN_RIM_BEVEL],
          [ring(ow - 2 * BIN_RIM_BEVEL, od - 2 * BIN_RIM_BEVEL, GFR - BIN_RIM_BEVEL, b[3], b[4]), C_H]]);
    translate([b[3], b[4], 0]) feet(cw, rh);
  }
}

// ---------------------------------------------------------------- the case
// Built in its own frame (latch side +X, hinges at x = 0, long side along Y, floor underside at z = 0),
// then turned so that the latches face the organizer's front.

T = 1.6; RIB = 2.8; SLOPE = 8; KR = 3.2; RIB_W = 9;
AXLE = 2.12; UP_HOLE = 2.15; HINGE_HALF = 17.4; HINGE_ROOM = 18; LATCH_HALF = 19.4;
LATCH_W = 28; PIVOT_OUT = 0.9; THROW = 4.3; PAST = 1;
HOOK_W = 16; GROOVE = 4; CATCH = 6.5; HOOK_T = 3;
FULL_ZS = 37; MIN_ZS = 15.8;  // base heights for the full-size latch and for the smallest one
LOW_LID = 14; MIN_GRIP = 8; LOW_GRIP = 6;
LID_GAP = 0.15; CRUSH = 0.12; CRUSH_R = 1; PIN_X = -T - RIB - 2;

PLAY = clamp(case_snugness, 0.1, 0.6);
LIDH_MAX = clamp(case_lid_height, 18, 30);
LONG = C_L + 2 * PLAY;
ROUND_R = max(6, min(22.5, C_CORNER + PLAY + T, (LONG + 2 * T - 31) / 2));
IN_R = min(ROUND_R - T, C_CORNER + PLAY);
EXTRA = max(0, ROUND_R - T - IN_R - (ROUND_R - 1.2 - IN_R) / S2);
// The organizer stands up into the lid as far as the lid's inner bevel allows, and the lid's flat underside stops just above it
SLACK = max(0.3 - PLAY - EXTRA, (0.2929 * (ROUND_R - T - C_CORNER) - PLAY - EXTRA + 0.2) / 0.7071);
// The case is as high as the organizer needs. A low one gets a lower lid and a smaller latch; only under MIN_ZS is it raised.
OVER = SLOPE + (S2 - 1) * T - RIB + SLACK;
MOST = max(MIN_GRIP, min(LIDH_MAX - OVER, C_H - 8));
GRIP = T + C_H - MOST >= FULL_ZS ? MOST
  : T + C_H - MIN_GRIP >= MIN_ZS ? min(MOST, max(MIN_GRIP, T + C_H - FULL_ZS))
  : max(LOW_GRIP, T + C_H - MIN_ZS);
ZS = max(MIN_ZS, T + C_H - GRIP);
LIDH = min(LIDH_MAX, max(LOW_LID, GRIP + OVER));
DROP = ZS >= FULL_ZS ? 13.5 : 5 + 8.5 * max(0, (ZS - 20.5) / (FULL_ZS - 20.5));  // rim to the lever's pivot
LREACH = min(23, ZS - 0.5 - DROP);                // pivot to the lever's end, 0.5 above the table
SQUEEZE = 0.4 * min(1, max(0.65, LREACH / 16));   // a short lever has less leverage
RISE = ZS + GRIP - C_H - T;
FAR = C_W + PLAY + EXTRA - PIN_X;
THICKEN = max(0, 1.6 - PLAY - EXTRA + sqrt(FAR * FAR + GRIP * GRIP - 4.3 * 4.3) - FAR + 0.2);
IN_X = C_W + 2 * (PLAY + EXTRA) + THICKEN;
IN_Y = LONG + 2 * EXTRA;
CASE_H = ZS + LIDH;
FLAT = ZS + GRIP + LID_GAP;                       // where the lid's inside ends in one plain face
TWO = IN_Y >= 120;
CR = ROUND_R - T;
latch_c = min(70, IN_Y * 70 / 214.6, (IN_Y - 43) / 2);
hinge_c = min(66, IN_Y * 66 / 214.6);
LATCH_YS = TWO ? [latch_c, IN_Y - latch_c] : [IN_Y / 2];
HINGE_YS = TWO ? [hinge_c, IN_Y - hinge_c] : [IN_Y / 2];
// long-side ribs: two from each end, where no latch or hinge is in the way
taken = concat([for (y = LATCH_YS) [y - LATCH_HALF, y + LATCH_HALF]], [for (y = HINGE_YS) [y - HINGE_ROOM, y + HINGE_ROOM]]);
function rib_fits(y) = y - RIB_W / 2 >= CR - 0.5 && y <= IN_Y / 2 - 5 && len([for (t = taken) if (!(y + RIB_W / 2 + 1 <= t[0] || y - RIB_W / 2 - 1 >= t[1])) 1]) == 0;
low_ribs = [for (y = [20, 42]) if (rib_fits(y)) y];
first_taken = min([for (t = taken) t[0]]);
low2 = len(low_ribs) == 0 && first_taken - CR >= RIB_W + 2 ? [(first_taken + CR) / 2] : low_ribs;
inner_taken = max([for (t = taken) if (t[0] < IN_Y / 2) t[1]]);
RIB_YS = concat(low2, [for (y = low2) IN_Y - y], IN_Y - 2 * inner_taken >= 60 ? [IN_Y / 2] : []);
RIB_XS = IN_X * 0.25 - RIB_W / 2 >= CR - 1 ? [IN_X * 0.25, IN_X * 0.75] : IN_X >= RIB_W + 2 * CR - 2 ? [IN_X / 2] : [];
RIM_X = IN_X + T + RIB;
PIVOT_X = RIM_X + PIVOT_OUT;
PIVOT_Z = ZS - DROP;

// The inside outline grown by `o`, corners following
function rr_pts(o) = rrpts(IN_X + 2 * o, IN_Y + 2 * o, max(0.01, ROUND_R - T + o), IN_X / 2, IN_Y / 2);
module rr(o) polygon(rr_pts(o));
// A solid through [out, z] outlines from the bottom up
module rr_loft(layers) loft([for (l = layers) [rr_pts(l[0]), l[1]]]);
// A block whose edges at the z0 end are bevelled by c; z1 may be below z0
module bevelled(x0, x1, y0, y1, c, z0, z1) {
  end = [[x0 + c, y0 + c], [x1 - c, y0 + c], [x1 - c, y1 - c], [x0 + c, y1 - c]];
  full = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  loft(z1 > z0 ? [[end, z0], [full, z0 + c], [full, z1]] : [[full, z1], [full, z0 - c], [end, z0]]);
}
// The outer ribs as tabs at both ends of each bar; they stop `off` outside the inside outline
module rib_tabs(off, c, z0, z1) {
  o = T + RIB;
  for (x = RIB_XS) for (p = [[-o, -off], [IN_Y + off, IN_Y + o]]) bevelled(x - RIB_W / 2, x + RIB_W / 2, p[0], p[1], c, z0, z1);
  for (y = RIB_YS) for (p = [[-o, -off], [IN_X + off, IN_X + o]]) bevelled(p[0], p[1], y - RIB_W / 2, y + RIB_W / 2, c, z0, z1);
}
// A cone or cylinder along Y at (x, z), from radius r0 at y0 to r1 at y1
module cone_y(x, z, y0, y1, r0, r1) translate([x, y0, z]) rotate([-90, 0, 0]) cylinder(h = y1 - y0, r1 = r0, r2 = r1, $fn = 64);
// Axle hole outline with a sloped top that ends in a narrow flat; s = -1 points it down
module tear(d, x, z, s) {
  translate([x, z]) circle(d = d, $fn = 64);
  polygon([[x - d * 0.35355, z + s * d * 0.35355], [x - d * 0.2071 + 0.05, z + s * (d / 2 + 0.05)], [x + d * 0.2071 - 0.05, z + s * (d / 2 + 0.05)], [x + d * 0.35355, z + s * d * 0.35355], [x, z]]);
}
// Hinge knuckle outline: a round with a 45 degree brace to the wall
module knuckle(x, z, wall, s) {
  translate([x, z]) circle(d = 2 * KR, $fn = 64);
  polygon([[wall, z], [x, z], [x - KR * S2 / 2, z + s * KR * S2 / 2], [wall, z + s * (KR * S2 + abs(x - wall))]]);
}

module lug_side(lug) intersection() { polygon(lug); translate([RIM_X - 20, 0]) square([40, ZS - 0.3]); }
module base_shell() {
  in_foot = 2.4 - T + T * S2; side_x = IN_X + T;
  lug = [[side_x - 0.8, 2.4], [side_x + 0.6, 0], [RIM_X - 1.2, 0], [RIM_X, 1.2], [RIM_X, PIVOT_Z - 4.8 - PIVOT_OUT], [PIVOT_X + 2.4, PIVOT_Z - 2.4], [PIVOT_X + 2.4, PIVOT_Z + 2.4], [RIM_X - 0.2, PIVOT_Z + 5.7], [RIM_X - 0.2, ZS - 5], [side_x - 0.8, ZS - 5]];
  difference() {
    union() {
      difference() {
        union() {
          difference() {
            union() {
              // block with a bevelled foot, hollowed; rim band; ribs; lugs; lip
              difference() {
                rr_loft([[T - 2.4, 0], [T, 2.4], [T, ZS]]);
                rr_loft([[T - in_foot, T], [0, 2.4 + T * S2 - T], [0, ZS + 1]]);
              }
              difference() {
                rr_loft([[T + 0.3, ZS - 9], [T + RIB, ZS - 9 + RIB - 0.3], [T + RIB, ZS]]);
                up(12, ZS - 10) rr(T / 2);
                // a low base has the lever in front of this band, which makes room for it under a 45 degree ceiling
                for (y = LATCH_YS) along_y(y - LATCH_W / 2 - 0.4, y + LATCH_W / 2 + 0.4)
                  polygon([[side_x, -1], [RIM_X + 1, -1], [RIM_X + 1, PIVOT_Z + 5.6], [side_x, PIVOT_Z + 0.9]]);
              }
              rib_tabs(T / 2, 1.2, 0, ZS - 1);
              for (y = LATCH_YS) {
                along_y(y - LATCH_HALF, y - LATCH_W / 2 - 0.4) lug_side(lug);
                along_y(y + LATCH_W / 2 + 0.4, y + LATCH_HALF) lug_side(lug);
              }
              up(2.4, ZS - 0.4) difference() { rr(RIB - 0.3); rr(RIB - 1.7); }
            }
            for (y = HINGE_YS) {
              along_y(y - 7.4, y + 7.4) { translate([PIN_X, ZS]) circle(d = 2 * KR + 0.8, $fn = 64); crect(5, 4, -2.7, ZS + 2); }
              box(-5.2, y - 18, ZS, -0.2, y + 18, ZS + 4);
            }
          }
          for (y = HINGE_YS) {
            along_y(y - HINGE_HALF, y - 7.4) knuckle(PIN_X, ZS, -T / 2, -1);
            along_y(y + 7.4, y + HINGE_HALF) knuckle(PIN_X, ZS, -T / 2, -1);
          }
        }
        for (y = HINGE_YS) {
          along_y(y - 18, y + 16.2) tear(AXLE, PIN_X, ZS, 1);
          cone_y(PIN_X, ZS, y - 17.5, y - 16.6, AXLE / 2 + 0.7, AXLE / 2 - 0.1);
        }
      }
    }
    // latch axles go in from the middle of the case and stop at a closed end
    for (i = [0:len(LATCH_YS) - 1]) {
      y = LATCH_YS[i]; m = i == 0 ? 1 : -1;
      a = y - m * (LATCH_HALF - 0.7); b = y + m * (LATCH_HALF + 0.1); end = y + m * (LATCH_HALF - 0.8);
      along_y(min(a, b), max(a, b)) tear(AXLE, PIVOT_X, PIVOT_Z, 1);
      if (m > 0) cone_y(PIVOT_X, PIVOT_Z, end, b, AXLE / 2 - 0.1, AXLE / 2 + 0.7);
      else cone_y(PIVOT_X, PIVOT_Z, b, end, AXLE / 2 + 0.7, AXLE / 2 - 0.1);
    }
  }
}

INNER = CASE_H - SLOPE - (S2 - 1) * T;
module lid_shell() {
  back_x = RIM_X - GROOVE - 2; cz = ZS + CATCH;
  backing = [[RIM_X - 1, cz - 3.7], [back_x + 1.5, cz - 3.7], [back_x, cz - 2.2], [back_x, CASE_H - SLOPE + GROOVE + 0.4], [RIM_X - 1, CASE_H - SLOPE]];
  pocket = [[RIM_X - GROOVE, cz - 0.16 * GROOVE], [RIM_X, cz], [RIM_X + 2, cz + 0.32], [RIM_X + 2, CASE_H - SLOPE + GROOVE + 0.3], [RIM_X - GROOVE, CASE_H - SLOPE + GROOVE + 0.3]];
  difference() {
    union() {
      difference() {
        union() {
          difference() {
            union() {
              rr_loft([[T + RIB, ZS], [T + RIB, CASE_H - SLOPE], [T + RIB - SLOPE, CASE_H]]);
              rib_tabs(T + RIB - SLOPE - 0.8, 1.2, CASE_H, INNER);
            }
            intersection() {
              rr_loft([[RIB, ZS - 1], [RIB, INNER], [T + RIB - SLOPE - (S2 - 1) * T, CASE_H - T]]);
              box(-50, -50, ZS - 2, IN_X + 50, IN_Y + 50, FLAT);
            }
          }
          for (y = HINGE_YS) box(PIN_X + 2.5, y - 17.5, ZS, PIN_X + 5.5, y + 17.5, ZS + min(8, LIDH - SLOPE));
        }
        for (y = HINGE_YS) along_y(y - HINGE_ROOM, y + HINGE_ROOM) translate([PIN_X, ZS]) circle(d = 2 * KR + 0.8, $fn = 64);
      }
      for (y = HINGE_YS) difference() {
        along_y(y - 7.15, y + 7.15) knuckle(PIN_X, ZS, -T - RIB + 1, 1);
        along_y(y - 8, y + 8) tear(AXLE, PIN_X, ZS, -1);
      }
      // each hook drops into a pocket in the band, backed by a pad inside
      for (y = LATCH_YS) along_y(y - HOOK_W / 2 - 3.5, y + HOOK_W / 2 + 3.5) polygon(backing);
    }
    for (y = LATCH_YS) along_y(y - HOOK_W / 2 - 0.5, y + HOOK_W / 2 + 0.5) polygon(pocket);
  }
}

// Lever: drawn closed about its pivot, x pointing away from the case
LEVER_FRONT = 2.3; LEVER_BACK = 0.1 - RIB - PIVOT_OUT;
module axle_point(d, x, z) {
  translate([x, z]) circle(d = d, $fn = 64);
  polygon([for (p = [[-0.35355, 0.35355], [-0.5 - 0.05 / d, 0.2071 - 0.05 / d], [-0.5 - 0.05 / d, -0.2071 + 0.05 / d], [-0.35355, -0.35355], [0, 0]]) [x + p[0] * d, z + p[1] * d]]);
}
module lever() {
  half = LATCH_W / 2; gap = HOOK_W + 0.8;
  difference() {
    along_y(-half, half) polygon([[LEVER_FRONT, 0.6 - LREACH], [LEVER_FRONT, 1.3], [1.3, 2.3], [-1.6, 2.3], [-2.5, 1.5], [LEVER_BACK, -1.6], [LEVER_BACK, -THROW - 2.4], [-0.5, -THROW - 5.5], LREACH > THROW + 11.5 ? [-0.5, 6 - LREACH] : [0.25, -(THROW + 5.5 + LREACH) / 2], [1, -LREACH], [LEVER_FRONT - 0.6, -LREACH]]);
    box(-6, -gap / 2, 10 - THROW - 13.6, 6, gap / 2, 10 - THROW + 6.4);
    along_y(-half - 1, half + 1) axle_point(AXLE, 0, 0);
    along_y(-half + 0.7, half + 0.7) axle_point(AXLE, -PAST, -THROW);
    cone_y(-PAST, -THROW, half - 0.8, half + 0.1, AXLE / 2 - 0.1, AXLE / 2 + 0.7);
  }
}

// A polyline with a width: mitred joints, flat ends
function normal(a, b) = let(v = b - a) [-v[1], v[0]] / norm(v);
function stroke_side(pts, h) = [for (i = [0:len(pts) - 1])
  let(n = len(pts) - 1, a = i > 0 ? normal(pts[i - 1], pts[i]) : normal(pts[i], pts[i + 1]),
      b = i < n ? normal(pts[i], pts[i + 1]) : a)
  pts[i] + (a + b) * (h / (1 + a * b))];
function reversed(v) = [for (i = [len(v) - 1:-1:0]) v[i]];

// Hook: drawn closed about its axle on the lever. It bows out round the case's axle, and that bow is the spring.
HK_RIM = PAST - PIVOT_OUT; HK_UP = CATCH + DROP + THROW - SQUEEZE; HK_LIP = GROOVE - 0.4;
HK_BOW = PAST + 1.3 + HOOK_T / 2; HK_RUN = HK_RIM + 0.5 + HOOK_T / 2;
HK_BAR = [[0, 0], [HK_BOW, THROW - 1], [HK_BOW, THROW + 1.2], [HK_RUN, THROW + 4.3], [HK_RUN, HK_UP + 0.6]];
HK_TIP = let(h = HOOK_T / 2, run = HK_RUN, u = HK_UP, rim = HK_RIM, lip = HK_LIP)
  [[run + h, u - 1], [run + h, u + 1.8], [run + h - 1.2, u + 3], [rim - lip + 1, u + 3], [rim - lip, u + 2], [rim - lip, u - 0.16 * lip], [rim, u], [run - h, u - 0.3], [run, u - 1]];
HK_OUTLINE = concat(stroke_side(HK_BAR, HOOK_T / 2), reversed(stroke_side(HK_BAR, -HOOK_T / 2)));
module hook() difference() {
  along_y(-HOOK_W / 2, HOOK_W / 2) { circle(d = 4.8, $fn = 64); polygon(HK_OUTLINE); polygon(HK_TIP); }
  along_y(-HOOK_W / 2 - 1, HOOK_W / 2 + 1) circle(d = UP_HOLE, $fn = 64);
  // the dot that marks the size
  translate([HK_RUN + HOOK_T / 2 - 0.6, 0, HK_UP - 4]) rotate([0, 90, 0]) cylinder(h = 1.6, r = 0.8, $fn = 32);
}

// Reference frame -> organizer frame: (x, y, z) -> (y - YC, XC - x, z - DOWN)
XC = PLAY + EXTRA + C_W / 2; YC = IN_Y / 2; DOWN = T + RISE;
module in_case_frame() translate([-YC, XC, -DOWN]) rotate([0, 0, -90]) children();
CAV = [-C_L / 2 - PLAY, C_L / 2 + PLAY, -C_W / 2 - PLAY, C_W / 2 + PLAY];
OUTER = [CAV[0] - EXTRA, CAV[1] + EXTRA, CAV[2] - EXTRA - THICKEN, CAV[3] + EXTRA];
module outline(q, r) rrect(q[1] - q[0], q[3] - q[2], r, (q[0] + q[1]) / 2, (q[2] + q[3]) / 2);
RIM_AT = ZS - DOWN;
TOP_AT = CASE_H - DOWN;

// Thin walls on a grid that hold the organizer over a floor RISE below it
module support_wall(along, at, lo, hi) {
  w = 0.6; flare = max(at - w - lo, hi - at - w, 0);
  pts = [[at - w, -RISE - 0.1], [at + w, -RISE - 0.1], [at + w, -flare], [hi, -flare + (hi - at - w)], [hi, 0], [lo, 0], [lo, -flare + (at - w - lo)], [at - w, -flare]];
  if (along) along_x(CAV[0], CAV[1]) polygon(pts); else along_y(CAV[2], CAV[3]) polygon(pts);
}
module supports() if (RISE <= 4) up(RISE, -RISE) outline(CAV, IN_R);
  else intersection() {
    up(RISE, -RISE) outline(CAV, IN_R);
    union() for (q = [[false, C_L, CAV[0], CAV[1]], [true, C_W, CAV[2], CAV[3]]]) {
      along = q[0]; size = q[1]; a = q[2]; b = q[3];
      if (gf) {
        // under each square's middle for the foot, under each grid line for the baseplate's ridge
        n = round(size / PITCH); ridge = 2.85;
        for (i = [0:n - 1]) support_wall(along, -size / 2 + (i + 0.5) * PITCH, -size / 2 + (i + 0.5) * PITCH - 0.6, -size / 2 + (i + 0.5) * PITCH + 0.6);
        for (i = [1:1:n - 1]) support_wall(along, -size / 2 + i * PITCH, -size / 2 + i * PITCH - ridge, -size / 2 + i * PITCH + ridge);
        support_wall(along, a + 0.6, a, -size / 2 + ridge);
        support_wall(along, b - 0.6, size / 2 - ridge, b);
      } else {
        n = max(2, round(size / 20));
        for (i = [1:n - 1]) support_wall(along, -size / 2 + i * size / n, -size / 2 + i * size / n - 0.6, -size / 2 + i * size / n + 0.6);
      }
    }
  }

// Positions for crush ribs along a wall of this length, clear of the corners
function spread(length, corner) =
  gf ? let(n = round(length / PITCH), ids = n > 2 ? [0, floor((n - 1) / 2), n - 1] : n == 2 ? [0, 1] : [0]) [for (i = ids) -length / 2 + (i + 0.5) * PITCH] :
  let(free = length - 2 * corner - 3, a = min(free / 2, length * 0.3)) free < 8 ? [0] : free < 90 ? [-a, a] : [-a, 0, a];

CRUSH_OUT = PLAY + (gf ? GFGAP : 0) + CRUSH;
// The rib's outline with the round slid `back` into the wall: the arc from 0.4 behind the wall's face, up and over
function crush_half(back) = let(cy = CRUSH_OUT - CRUSH_R - back, a0 = asin((-0.4 - cy) / CRUSH_R))
  [for (i = [0:16]) let(a = a0 + (180 - 2 * a0) * i / 16) [CRUSH_R * cos(a), cy + CRUSH_R * sin(a)]];
// A half-round rib drawn on a wall at y = 0 facing +Y, with a lead-in at the top
module crush_rib() {
  bottom = gf ? PLATE_H : -RISE; top = ZS - T - RISE + 2.5;
  full = crush_half(0); gone = crush_half(CRUSH_OUT - 0.02);
  loft(concat(gf ? [[gone, bottom], [full, bottom + 1]] : [[full, bottom]], [[full, top - 2.5], [gone, top]]));
}
module crush_ribs() {
  corner = max(C_CORNER, IN_R);
  for (x = spread(C_L, corner)) { translate([x, CAV[2], 0]) crush_rib(); translate([x, CAV[3], 0]) rotate([0, 0, 180]) crush_rib(); }
  for (y = spread(C_W, corner)) { translate([CAV[0], y, 0]) rotate([0, 0, -90]) crush_rib(); translate([CAV[1], y, 0]) rotate([0, 0, 90]) crush_rib(); }
}

module case_base() {
  difference() {
    union() {
      in_case_frame() base_shell();
      // a case much squarer or rounder than the organizer is deeper, so the inside is lined back to the organizer
      if (ROUND_R - T - IN_R > 1e-6 || EXTRA > 0 || THICKEN > 0) difference() {
        up(RIM_AT + RISE, -RISE) outline(OUTER, ROUND_R - T);
        up(RIM_AT + RISE + 2, -RISE - 1) outline(CAV, IN_R);
      }
    }
    if (EXTRA > 0) up(RIM_AT + RISE, -RISE) outline(CAV, IN_R);
  }
  if (RISE > 0.05) supports();
  if (gf) difference() {
    up(PLATE_H) outline(CAV, IN_R);
    pockets(G_COLS, G_ROWS);
  }
  crush_ribs();
}

// Title on the lid's flat top, reading from the latch side
TITLE = let(flat = 2 * (SLOPE - T - RIB) + 2, lines = lines_of(case_title))
  case_on && len(lines) > 0 ? plan(lines, IN_Y - flat, IN_X - flat) : undef;
TITLE_Y = (OUTER[2] + OUTER[3]) / 2;
TITLE_FACE = max(T, CASE_H - FLAT);
module case_lid() difference() {
  in_case_frame() lid_shell();
  if (!is_undef(TITLE)) text_cut(TITLE, 0, TITLE_Y, TOP_AT, TITLE_FACE);
}
module case_title_inlay() if (!is_undef(TITLE)) text_inlay(TITLE, 0, TITLE_Y, TOP_AT, TITLE_FACE);

// ---------------------------------------------------------------- plates
// Each item: [kind, index, width, depth] of its footprint as printed

N_LATCH = len(LATCH_YS);
HINGE_MIN_X = PIN_X - KR;
HOOK_XS = concat([-2.4, 2.4], [for (p = HK_OUTLINE) p[0]], [for (p = HK_TIP) p[0]]);
HOOK_Z0 = -2.4; HOOK_Z1 = HK_UP + 3;
function lever_item(i) = ["lever", i, LATCH_W, 2.3 + LREACH];
function hook_item(i) = ["hook", i, HOOK_Z1 - HOOK_Z0, max(HOOK_XS) - min(HOOK_XS)];
function lid_item(i) = let(l = LIDS[i], f = l[3], w = f[0] + 2 * REACH, d = f[7] + 2.45)
  ["lid", i, l[0] % 180 != 0 ? d : w, l[0] % 180 != 0 ? w : d];

GROUPS = [
  gf ? [for (b = BINS) ["bin", b[0] - 1, b[7] * PITCH - 2 * GFGAP, b[8] * PITCH - 2 * GFGAP]] : [["tray", 0, C_L, C_W]],
  [for (i = LID_IDS) lid_item(i)],
  case_on ? [["base", 0, IN_Y + 2 * (T + RIB), PIVOT_X + 2.4 - HINGE_MIN_X]] : [],
  case_on ? [["caselid", 0, IN_Y + 2 * (T + RIB), RIM_X - HINGE_MIN_X]] : [],
  case_on ? concat([for (i = [0:N_LATCH - 1]) lever_item(i)], [for (i = [0:N_LATCH - 1]) hook_item(i)]) : [],
];

function quicksort(v) = len(v) <= 1 ? v :
  let(p = v[floor(len(v) / 2)])
  concat(quicksort([for (q = v) if (q[0] < p[0] || (q[0] == p[0] && q[1] < p[1])) q]),
         [for (q = v) if (q[0] == p[0] && q[1] == p[1]) q],
         quicksort([for (q = v) if (q[0] > p[0] || (q[0] == p[0] && q[1] > p[1])) q]));

// Shelf packing, deepest first. Shelf: [plate, y, depth, used width]. Result: [item, plate, x, y, w, d, turned]
function shelves(list, W, P, i = 0, sh = [], used = [], out = []) =
  i >= len(list) ? out :
  let(q = list[i], w = q[1], d = q[2],
      s = [for (j = [0:1:len(sh) - 1]) if (sh[j][3] + PGAP + w <= W + 1e-6 && d <= sh[j][2] + 1e-6) j],
      pl = len(s) ? [] : [for (j = [0:1:len(used) - 1]) if (used[j] + PGAP + d <= P + 1e-6) j])
  len(s) ? let(j = s[0], h = sh[j]) shelves(list, W, P, i + 1,
      [for (k = [0:len(sh) - 1]) k == j ? [h[0], h[1], h[2], h[3] + PGAP + w] : sh[k]], used,
      concat(out, [[q[0], h[0], h[3] + PGAP, h[1], w, d, q[3]]])) :
  let(n = len(pl) ? pl[0] : len(used), y = len(pl) ? used[n] + PGAP : 0)
  shelves(list, W, P, i + 1, concat(sh, [[n, y, d, w]]),
      len(pl) ? [for (k = [0:len(used) - 1]) k == n ? y + d : used[k]] : concat(used, [d]),
      concat(out, [[q[0], n, 0, y, w, d, q[3]]]));

// mode 0: as they lie; 1: long sides along X; 2: long sides along Y
function oriented(items, mode) = [for (i = [0:len(items) - 1])
  let(w = items[i][2], d = items[i][3], t = (mode == 1 && d > w) || (mode == 2 && w > d))
  [i, t ? d : w, t ? w : d, t]];
function deepest_first(v) = let(k = quicksort([for (i = [0:len(v) - 1]) [-v[i][2] * 1000 - v[i][1], i]])) [for (q = k) v[q[1]]];
function plate_count(r) = max([for (q = r) q[1]]) + 1;
function extent(r, p) = let(m = [for (q = r) if (q[1] == p) q]) [max([for (q = m) q[2] + q[4]]), max([for (q = m) q[3] + q[5]])];
function cost(r) = let(n = plate_count(r), e = [for (p = [0:n - 1]) extent(r, p)])
  n * 1e7 + sum([for (q = e) max(q)]) * 1000 + sum([for (q = e) q[0] * q[1]]) / 1000;
function cheapest(costs) = let(low = min(costs)) [for (i = [0:len(costs) - 1]) if (costs[i] <= low + 1e-6) i][0];
// Fewest plates of at least 180 mm, or as big as the biggest part, each packed close and centered
function pack(items) =
  len(items) == 0 ? [] :
  let(P = max(PLATE, max([for (q = items) max(q[2], q[3])])),
      tries = [for (mode = [0:2]) let(v = deepest_first(oriented(items, mode)), lo = max([for (q = v) q[1]]), deep_P = max(P, max([for (q = v) q[2]])),
        // only widths that a whole row of parts fills, and the full plate, are worth trying
        widths = concat([for (k = [1:len(v)]) let(W = sum([for (j = [0:k - 1]) v[j][1] + PGAP]) - PGAP) if (W >= lo && W <= P) W], [max(lo, P)]))
        for (i = [0:len(widths) - 1]) if (i == 0 || widths[i] - widths[i - 1] > 0.5) shelves(v, widths[i], deep_P)],
      r = tries[cheapest([for (t = tries) cost(t)])], n = plate_count(r))
  [for (p = [0:n - 1]) let(e = extent(r, p))
    [for (q = r) if (q[1] == p) [items[q[0]][0], items[q[0]][1], q[2] + q[4] / 2 - e[0] / 2, q[3] + q[5] / 2 - e[1] / 2, q[4], q[5], q[6]]]];

PLATES = [for (g = GROUPS) each pack(g)];

// Undo in_case_frame, so parts built around the organizer can be laid on the bed
module from_organizer() rotate([0, 0, 90]) translate([YC, -XC, DOWN]) children();

// One part as it lies on the bed, centered on the origin, lowest point on z = 0
module bed(kind, i) {
  if (kind == "tray") color(body_color) tray();
  if (kind == "bin") color(body_color) translate([-BINS[i][3], -BINS[i][4], 0]) gf_bin(i);
  if (kind == "lid") {
    l = LIDS[i]; c = spin(l[0], [0, (1.55 - l[3][7]) / 2]) + l[1];
    // face down
    translate([-c[0], c[1], C_H]) rotate([180, 0, 0]) {
      color(lid_color) lid_body(i);
      color(text_color) lid_text(i);
    }
  }
  if (kind == "base") color(case_color) rotate([0, 0, -90])
    translate([-(PIVOT_X + 2.4 + HINGE_MIN_X) / 2, -IN_Y / 2, 0]) from_organizer() case_base();
  if (kind == "caselid") rotate([0, 0, 90]) rotate([180, 0, 0])
    translate([-(RIM_X + HINGE_MIN_X) / 2, -IN_Y / 2, -CASE_H]) {
      color(case_color) from_organizer() case_lid();
      color(text_color) from_organizer() case_title_inlay();
    }
  // the lever prints on its front, the hook on its side so that the layers run round it
  if (kind == "lever") color(latch_color) translate([0, (2.3 - LREACH) / 2, LEVER_FRONT]) rotate([90, 0, 0]) rotate([0, 0, -90]) lever();
  if (kind == "hook") color(latch_color)
    translate([(HOOK_Z0 + HOOK_Z1) / 2, (max(HOOK_XS) + min(HOOK_XS)) / 2, HOOK_W / 2]) rotate([0, -90, 0]) rotate([0, 0, -90]) hook();
}

module plate(n) if (n <= len(PLATES)) for (q = PLATES[n - 1])
  translate([q[2], q[3], 0]) rotate([0, 0, q[6] ? 90 : 0]) bed(q[0], q[1]);

// ---------------------------------------------------------------- messages

BIN_MSGS = !lids ? [] : [for (i = [0:len(BINS) - 1]) if (is_undef(LIDS[i]))
  min(BINS[i][5], BINS[i][6]) >= MIN_OPENING && max(opens[i][2]) > 0
  ? str("Bin ", i + 1, " is left open: the organizer's corner is too round there for a lid. Use a smaller corner radius or a bigger bin.")
  : str("Bin ", i + 1, " is too small for a lid (it needs ", MIN_OPENING, " x ", MIN_OPENING, " mm clear), so it is left open.")];
NOTCH_MSGS = [for (i = [0:len(LIDS) - 1]) if (!is_undef(LIDS[i]) && is_undef(tabs_x[i])) str("Bin ", i + 1, ": its fingernail notch opens a neighbor's hinge hole. Make the two bins' sizes differ less.")];
BARE = len([for (i = [0:len(BINS) - 1]) if (is_undef(LIDS[i]) && len(lines_of(label_of(BINS[i]))) > 0) 1]);
LETTERS = [for (b = raw_bins) b[0]];
UNUSED = !USE_MAP ? len([for (r = [0:len(label_rows) - 1]) for (c = [0:len(label_rows[r]) - 1])
    if (label_rows[r][c] != "" && len([for (b = BINS) if (b[1] == r && b[2] == c) 1]) == 0) 1])
  : len(LABEL_PAIRS) > 0 ? len([for (p = LABEL_PAIRS) if (len([for (l = LETTERS) if (l == p[0]) 1]) == 0) 1])
  : len([for (i = [0:len(LABEL_LIST) - 1]) if (i >= len(BINS) && LABEL_LIST[i] != "") 1]);
TEXT_MSGS = concat(
  BARE > 0 ? [str(BARE, " label(s) not printed: labels go on lids, and those bins have none.")] : [],
  UNUSED > 0 ? [str(UNUSED, " label(s) have no bin. Labels follow the bins (commas between bins, | between rows), or name a map's letters: A = Nuts.")] : [],
  [for (i = [0:len(LABELS) - 1]) if (!is_undef(LABELS[i])) let(mm = LABELS[i][0][1])
    if (mm < MIN_CAP) str("Lid ", i + 1, ": the letters are too small to print clearly. Use fewer letters.")
    else if (text_size > 0 && mm < text_size - 0.001) str("Lid ", i + 1, ": ", text_size, " mm does not fit, so the letters are ", round(mm * 10) / 10, " mm.")]);
BIGGEST = max([for (g = GROUPS) for (q = g) max(q[2], q[3])]);
MESSAGES = concat(
  gf ? [] : flat([for (r = typed_rows) r[2]]),
  use_default ? ["The bins text could not be used (empty, or too many bins for this size), so the organizer has 5 x 4 bins."] : [],
  gf || use_default || ORG_MAP ? [] : concat(org_depths[1], flat([for (q = org_widths) q[1]])),
  ORG_MAP && map_bad ? ["The letter map is too fine for this size, so the organizer has 5 x 4 bins."] : [],
  ORG_MAP && !map_bad ? concat(map_messages(ORG_CELLS, MAP_NR, MAP_NC), map_cols_in[1], map_rows_in[1], map_w[1], map_d[1]) : [],
  GF_MAP ? map_messages(GF_CELLS, len(GF_CELLS), map_width(GF_CELLS)) : [],
  GF_MAP && (map_width(GF_CELLS) > 6 || len(GF_CELLS) > 6) ? ["Gridfinity is at most 6 x 6 squares, so the rest of the map is left out."] : [],
  gf ? flat([for (r = gf_rows_in) r[2]]) : [],
  gf && gf_dropped > 0 ? [str(gf_dropped, " bin(s) in the Gridfinity text do not fit in ", G_COLS, " x ", G_ROWS, " squares and are left out.")] : [],
  BIN_MSGS, NOTCH_MSGS, TEXT_MSGS,
  BIGGEST > PLATE ? [str("The biggest part is ", ceil(BIGGEST), " mm: choose a printer whose plate is bigger than that.")] : [],
  len(PLATES) > 24 ? ["There are more than 24 plates, so some parts are missing. Use bigger bins."] : []);
// Normal for some sizes, so only in the log
INFO = concat(
  case_on && RISE > 0.05 ? [str("The organizer stands ", round(RISE * 10) / 10, " mm above the case floor, so that the latch fits below it.")] : [],
  case_on && N_LATCH == 1 ? ["The case is short, so it has one latch and one hinge."] : []);
for (m = concat(MESSAGES, INFO)) echo(str("NOTE: ", m));
if (case_on) echo(str("Cut from 1.75 mm filament: hinges ", N_LATCH, " x 33 mm, latch levers ", N_LATCH, " x 38 mm, latch hooks ", N_LATCH, " x 27 mm."));

// ---------------------------------------------------------------- assembly view

module organizer_assembled() {
  color(body_color) if (gf) { for (i = [0:len(BINS) - 1]) gf_bin(i); } else tray();
  for (i = [0:len(LIDS) - 1]) if (!is_undef(LIDS[i])) { color(lid_color) lid_body(i); color(text_color) lid_text(i); }
}
module assembly() {
  organizer_assembled();
  if (case_on) {
    color(case_color) case_base();
    // the case lid stands open about its hinge
    hinge = [HINGE_YS[0] - YC, XC - PIN_X, ZS - DOWN];
    translate(hinge) rotate(a = 105, v = [-1, 0, 0]) translate(-hinge) {
      color(case_color) case_lid();
      color(text_color) case_title_inlay();
    }
    color(latch_color) for (y = LATCH_YS) in_case_frame() {
      translate([PIVOT_X, y, PIVOT_Z]) lever();
      translate([PIVOT_X - PAST, y, PIVOT_Z - THROW]) hook();
    }
  }
  // notes are written in front of the model, in the preview only
  for (i = [0:1:len(MESSAGES) - 1]) color("#c00000")
    translate([-C_L / 2, -C_W / 2 - 35 - 8 * i, case_on ? -DOWN : 0]) linear_extrude(0.4) text(MESSAGES[i], size = 4, font = font);
}

module mw_assembly_view() assembly();
module mw_plate_1() plate(1);
module mw_plate_2() plate(2);
module mw_plate_3() plate(3);
module mw_plate_4() plate(4);
module mw_plate_5() plate(5);
module mw_plate_6() plate(6);
module mw_plate_7() plate(7);
module mw_plate_8() plate(8);
module mw_plate_9() plate(9);
module mw_plate_10() plate(10);
module mw_plate_11() plate(11);
module mw_plate_12() plate(12);
module mw_plate_13() plate(13);
module mw_plate_14() plate(14);
module mw_plate_15() plate(15);
module mw_plate_16() plate(16);
module mw_plate_17() plate(17);
module mw_plate_18() plate(18);
module mw_plate_19() plate(19);
module mw_plate_20() plate(20);
module mw_plate_21() plate(21);
module mw_plate_22() plate(22);
module mw_plate_23() plate(23);
module mw_plate_24() plate(24);

// Local use only. A full render (which is how files are made) gets nothing from here, so the plates stay clean.
if (show == "" && $preview) assembly();
if (show == "assembly") assembly();
if (show == "plate") plate(show_n);
if (show == "tray") tray();
if (show == "bin") gf_bin(show_n - 1);
if (show == "lid") lid_body(LID_IDS[show_n - 1]);
if (show == "text") lid_text(LID_IDS[show_n - 1]);
if (show == "base") case_base();
if (show == "caselid") case_lid();
if (show == "title") case_title_inlay();
if (show == "lever") in_case_frame() translate([PIVOT_X, LATCH_YS[show_n - 1], PIVOT_Z]) lever();
if (show == "hook") in_case_frame() translate([PIVOT_X - PAST, LATCH_YS[show_n - 1], PIVOT_Z - THROW]) hook();
if (show == "info") {
  echo(plates = [for (p = PLATES) [for (q = p) [q[0], q[1], q[2], q[3], q[4], q[5], q[6]]]]);
  echo(lids = len(LID_IDS), bins = len(BINS), latches = case_on ? N_LATCH : 0, textmetrics = HAS_TM);
  cube(1);
}
