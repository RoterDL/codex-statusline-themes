"""从 unicode-width 0.2.1 和 unicode-linebreak 0.1.5 的 Rust 源码生成 src/render 下的两张 JS 表。

生成 src/render/width-table.js 和 src/render/linebreak-table.js，数据行和仓库里提交的一致；
查表函数在 src/render/width.js 和 src/render/linebreak.js 里手写，不由本脚本生成。

输入：两个 crate 的源码目录，版本和 Codex 0.172.0 的 Cargo.lock 一致。脚本不联网，需要先自己取得源码，
例如 `cargo vendor`，或者 `~/.cargo/registry/src/*/` 下已有的副本，或者从 crates.io 下载 .crate 包后解压：
  https://crates.io/api/v1/crates/unicode-width/0.2.1/download
  https://crates.io/api/v1/crates/unicode-linebreak/0.1.5/download
unicode-width 只读 src/tables.rs；unicode-linebreak 读 src/tables.rs，以及同目录的 shared.rs 和 lib.rs。

用法（在仓库根目录运行，第三个参数是输出目录）：
  python3 scripts/gen-tables.py <unicode-width-0.2.1>/src/tables.rs <unicode-linebreak-0.1.5>/src/tables.rs src/render

Codex 升级这两个 crate 后，改下面的版本号和表头说明，再重新生成。
"""
import re, sys, json

uw_path, lb_path, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]

def arr_body(src, name):
    m = re.search(r'static %s:[^=]*= (?:Align\d+\()?\[' % re.escape(name), src)
    assert m, name
    i = m.end(); depth = 1; j = i
    while depth:
        c = src[j]
        if c == '[': depth += 1
        elif c == ']': depth -= 1
        j += 1
    return src[i:j-1]

def nums(s):
    return [int(x, 16) if x.startswith('0x') else int(x) for x in re.findall(r'0x[0-9A-Fa-f]+|\b\d+\b', s)]

def sub_tables(body):
    # 按 [ ... ] 拆分子表；cfg 属性行被忽略（cjk 子表追加在末尾，不影响非 cjk 索引）
    return [nums(x) for x in re.findall(r'\[([^\[\]]*)\]', body)]

uw = open(uw_path, encoding='utf-8').read()
root = nums(arr_body(uw, 'WIDTH_ROOT'))
assert len(root) == 256
middle = sub_tables(arr_body(uw, 'WIDTH_MIDDLE'))
leaves = sub_tables(arr_body(uw, 'WIDTH_LEAVES'))
emo = sub_tables(arr_body(uw, 'EMOJI_PRESENTATION_LEAVES'))

def lookup_width(cp):
    t1 = root[cp >> 13]
    t2 = middle[t1][(cp >> 7) & 0x3F]
    packed = leaves[t2][(cp >> 2) & 0x1F]
    w = (packed >> (2 * (cp & 3))) & 3
    if w < 3:
        return w
    # 对应 tables.rs lookup_width 里 width==3 的 match 分支（只取宽度）
    if cp == 0xA: return 1
    if cp == 0x5DC: return 1
    if 0x622 <= cp <= 0x882: return 1
    if 0x1780 <= cp <= 0x17AF: return 1
    if cp == 0x17D8: return 3
    if cp == 0x1A10: return 1
    if 0x2D31 <= cp <= 0x2D6F: return 1
    if 0xA4FC <= cp <= 0xA4FD: return 1
    if cp in (0xFE01, 0xFE0E, 0xFE0F): return 0
    if cp == 0x10C03: return 1
    if cp in (0x16D67, 0x16D68): return 1
    if 0x1F1E6 <= cp <= 0x1F1FF: return 1
    if 0x1F3FB <= cp <= 0x1F3FF: return 2
    return 2

def str_ctx_width(cp):
    # width_in_str 对 c <= U+00A0 一律返回 1（含 C0/C1 控制符；ratatui 会先过滤含控制符的字素）
    if cp <= 0xA0: return 1
    return lookup_width(cp)

def emoji_seq(cp):
    top = cp >> 10
    idx = {0x0:0, 0x8:1, 0x9:2, 0xA:3, 0xC:4, 0x7C:5, 0x7D:6}.get(top)
    if idx is None: return False
    b = emo[idx][(cp >> 3) & 0x7F]
    return (b >> (cp & 7)) & 1 == 1

def text_seq_ranges():
    out = []
    tops = {0:0x23,1:0x25,2:0x26,3:0x27,4:0x2B,5:0x1F0,6:0x1F3,7:0x1F4,8:0x1F5,9:0x1F6}
    for k, top in tops.items():
        pairs = nums(arr_body(uw, 'TEXT_PRESENTATION_LEAF_%d' % k))
        for lo, hi in zip(pairs[0::2], pairs[1::2]):
            out.append([(top << 8) | lo, (top << 8) | hi])
    return out

def ranges(pred_val):
    res = []; cur = None
    for cp in range(0x110000):
        if 0xD800 <= cp <= 0xDFFF:
            v = None
        else:
            v = pred_val(cp)
        if cur and v == cur[2] and cp == cur[1] + 1:
            cur[1] = cp
        else:
            if cur and cur[2] is not None: res.append(cur)
            cur = [cp, cp, v]
    if cur and cur[2] is not None: res.append(cur)
    return res

w_all = ranges(str_ctx_width)
w_non1 = [r for r in w_all if r[2] != 1]
emo_r = [[a, b] for a, b, v in ranges(lambda c: True if emoji_seq(c) else None)]
txt_r = text_seq_ranges()
ver = re.search(r'UNICODE_VERSION: \(u8, u8, u8\) = \((\d+), (\d+), (\d+)\)', uw).groups()

USAGE = 'python3 scripts/gen-tables.py <unicode-width>/src/tables.rs <unicode-linebreak>/src/tables.rs src/render'

with open(out_dir + '/width-table.js', 'w', encoding='utf-8') as f:
    f.write('// @ts-check\n')
    f.write('// 字符宽度表：由 Rust crate unicode-width 0.2.1（Unicode %s）的 src/tables.rs 生成，\n' % '.'.join(ver))
    f.write('// 即 Codex 0.172.0 经 ratatui-core 0.1.2 使用的版本。取非 CJK 的 `width()`（ambiguous 算 1）。\n')
    f.write('// unicode-width 的许可证：MIT OR Apache-2.0（The Rust Project Developers）；\n')
    f.write('// 表中数据来自 Unicode 字符数据库（Unicode License v3）。\n')
    f.write('// 数据行由 scripts/gen-tables.py 解析 lookup_width 的三级表得到，原样保留，不要手改；Codex 升级 unicode-width 后重新生成：\n')
    f.write('// %s（输入说明见脚本开头）\n' % USAGE)
    f.write("export const UNICODE_VERSION = '%s';\n" % '.'.join(ver))
    f.write('/** Sorted, non-overlapping [lo, hi, width] for width != 1. */\n')
    f.write('export const WIDTH_RANGES = ' + json.dumps(w_non1, separators=(',', ':')) + ';\n')
    f.write('/** Code points that form a width-2 emoji presentation sequence when followed by U+FE0F. */\n')
    f.write('export const EMOJI_PRESENTATION_SEQ = ' + json.dumps(emo_r, separators=(',', ':')) + ';\n')
    f.write('/** Default-emoji code points that become width 1 when followed by U+FE0E (non-ideographic). */\n')
    f.write('export const TEXT_PRESENTATION_SEQ = ' + json.dumps(txt_r, separators=(',', ':')) + ';\n')

# ---------- unicode-linebreak ----------
lb = open(lb_path, encoding='utf-8').read()
shared = open(lb_path.replace('tables.rs', 'shared.rs'), encoding='utf-8').read()
enum_body = re.search(r'pub enum BreakClass \{(.*?)\n\}', shared, re.S).group(1)
variants = re.findall(r'^\s*([A-Z][A-Za-z]+),', enum_body, re.M)
alias = dict((b, a) for a, b in re.findall(r'([A-Za-z]+) as ([A-Z0-9]+)', re.search(r'use BreakClass::\{(.*?)\};', shared, re.S).group(1)))
abbr = {}
for ab, full in alias.items(): abbr[ab] = variants.index(full)
short = [None] * len(variants)
for ab, i in abbr.items(): short[i] = ab
index = nums(arr_body(lb, 'BREAK_PROP_TRIE_INDEX'))
data = [abbr[x] for x in re.findall(r'[A-Z][A-Z0-9]*', arr_body(lb, 'BREAK_PROP_TRIE_DATA'))]
high_start = int(re.search(r'BREAK_PROP_TRIE_HIGH_START: u32 = (\d+)', lb).group(1))
pair = sub_tables(arr_body(lb, 'PAIR_TABLE'))
SHIFT_3 = 4; SHIFT_2 = 5 + SHIFT_3; SHIFT_1 = 5 + SHIFT_2; BMP_SHIFT = 6; BMP_LIMIT = 0x10000
I2 = 1 << (SHIFT_1 - SHIFT_2); I3 = 1 << (SHIFT_2 - SHIFT_3); SMALL = 1 << SHIFT_3; BMPB = 1 << BMP_SHIFT
XX = abbr['XX']
def break_property(cp):
    if cp < BMP_LIMIT:
        pos = index[cp >> BMP_SHIFT] + (cp & (BMPB - 1))
    elif cp < high_start:
        i1 = cp >> SHIFT_1
        i2 = index[i1 + (BMP_LIMIT >> BMP_SHIFT) - (BMP_LIMIT >> SHIFT_1)] + ((cp >> SHIFT_2) & (I2 - 1))
        i3b = index[i2]; i3p = (cp >> SHIFT_3) & (I3 - 1)
        pos = index[i3b + i3p] + (cp & (SMALL - 1))
    else:
        return XX
    return data[pos]
cls_r = []; cur = None
for cp in range(0x110000):
    v = break_property(cp)
    if cur and v == cur[2]: cur[1] = cp
    else:
        if cur and cur[2] != XX: cls_r.append(cur)
        cur = [cp, cp, v]
if cur and cur[2] != XX: cls_r.append(cur)
lver = re.search(r'UNICODE_VERSION: \(u8, u8, u8\) = \((\d+), (\d+), (\d+)\)', open(lb_path.replace('tables.rs', 'lib.rs')).read()).groups()
eot = int(re.search(r'const eot: u8 = (\d+)', shared).group(1)); sot = int(re.search(r'const sot: u8 = (\d+)', shared).group(1))
with open(out_dir + '/linebreak-table.js', 'w', encoding='utf-8') as f:
    f.write('// @ts-check\n')
    f.write('// UAX #14 断行表：由 Rust crate unicode-linebreak 0.1.5（Unicode %s，SA 按 AL 处理）的\n' % '.'.join(lver))
    f.write('// src/shared.rs 和 src/tables.rs 生成，即 Codex 0.172.0 Cargo.lock 中的版本。\n')
    f.write('// unicode-linebreak 的许可证：Apache-2.0（Axel Forsman）；表中数据来自 Unicode 字符数据库（Unicode License v3）。\n')
    f.write('// 数据行由 scripts/gen-tables.py 生成，原样保留，不要手改；Codex 升级 unicode-linebreak 后重新生成：\n')
    f.write('// %s（输入说明见脚本开头）\n' % USAGE)
    f.write("export const UNICODE_VERSION = '%s';\n" % '.'.join(lver))
    f.write('/** Break class abbreviations, index = class id (BreakClass repr(u8)). */\n')
    f.write('export const CLASSES = ' + json.dumps(short) + ';\n')
    f.write('/** Sorted [lo, hi, classId] ranges; missing => XX. */\n')
    f.write('export const CLASS_RANGES = ' + json.dumps(cls_r, separators=(',', ':')) + ';\n')
    f.write('/** PAIR_TABLE[state][class] => next state | ALLOWED_BREAK_BIT | MANDATORY_BREAK_BIT. */\n')
    f.write('export const PAIR_TABLE = ' + json.dumps(pair, separators=(',', ':')) + ';\n')
    f.write('export const ALLOWED_BREAK_BIT = 0x80;\nexport const MANDATORY_BREAK_BIT = 0x40;\n')
    f.write('export const EOT = %d;\nexport const SOT = %d;\nexport const ZWJ = %d;\nexport const XX = %d;\n' % (eot, sot, abbr['ZWJ'], XX))
print('width ranges', len(w_non1), 'emoji', len(emo_r), 'text', len(txt_r), 'lb ranges', len(cls_r), 'pair', len(pair), len(pair[0]))
