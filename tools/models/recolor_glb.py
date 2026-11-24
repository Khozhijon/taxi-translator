# Rewrite baseColorFactor / roughness of named materials in a GLB (JSON chunk only).
import json, struct, sys
src, dst, spec = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
rest = b[20 + jl:]
for m in j.get('materials', []):
    s = spec.get(m.get('name'))
    if not s: continue
    pbr = m.setdefault('pbrMetallicRoughness', {})
    if 'color' in s: pbr['baseColorFactor'] = s['color'] + [1.0]
    if 'rough' in s: pbr['roughnessFactor'] = s['rough']
    pbr['metallicFactor'] = s.get('metal', 0.0)
js = json.dumps(j, separators=(',', ':')).encode()
js += b' ' * ((4 - len(js) % 4) % 4)
out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest
open(dst, 'wb').write(out)
print('wrote', dst, len(out))
