// Convert a .glb into an equivalent glTF JSON with the binary buffer embedded
// as a base64 data URI (GLTFLoader reads both). Usage: node tools/glb2json.mjs in.glb out.json
import { readFileSync, writeFileSync } from 'fs';
const [inp, out] = process.argv.slice(2);
const b = readFileSync(inp);
if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
let off = 12, json, bin;
while (off < b.length) {
  const len = b.readUInt32LE(off), type = b.readUInt32LE(off + 4);
  const chunk = b.subarray(off + 8, off + 8 + len);
  if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8'));
  else if (type === 0x004e4942) bin = chunk;
  off += 8 + len;
}
json.buffers[0].uri = 'data:application/octet-stream;base64,' + bin.toString('base64');
writeFileSync(out, JSON.stringify(json));
console.log(`${out}: ${(JSON.stringify(json).length / 1e6).toFixed(2)} MB`);
