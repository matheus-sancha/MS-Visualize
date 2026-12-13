import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { MONOCHROME_TOKENS, glbPart } from "./engine-a.ts";

/** Pack a glTF JSON document and a binary buffer into GLB bytes. */
function packGlb(json: object, bin: Uint8Array): Uint8Array {
  const pad = (n: number) => (4 - (n % 4)) % 4;
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = jsonBytes.length + pad(jsonBytes.length);
  const binLen = bin.length + pad(bin.length);
  const total = 12 + 8 + jsonLen + 8 + binLen;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonLen);
  dv.setUint32(20 + jsonLen, binLen, true);
  dv.setUint32(24 + jsonLen, 0x004e4942, true);
  out.set(bin, 28 + jsonLen);
  return out;
}

/** One triangle node "plate", child of a translated parent "arm". */
function triangleGlb(extra: Record<string, unknown> = {}): Uint8Array {
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const nrm = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const idx = new Uint16Array([0, 1, 2, 0]);
  const bin = new Uint8Array(36 + 36 + 8);
  bin.set(new Uint8Array(pos.buffer), 0);
  bin.set(new Uint8Array(nrm.buffer), 36);
  bin.set(new Uint8Array(idx.buffer), 72);
  return packGlb(
    {
      asset: { version: "2.0" },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [
        { name: "arm", translation: [0, 2, 0], children: [1] },
        { name: "plate", mesh: 0, rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2] },
      ],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2 }] }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
        { bufferView: 1, componentType: 5126, count: 3, type: "VEC3" },
        { bufferView: 2, componentType: 5123, count: 3, type: "SCALAR" },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: 36 },
        { buffer: 0, byteOffset: 36, byteLength: 36 },
        { buffer: 0, byteOffset: 72, byteLength: 6 },
      ],
      buffers: [{ byteLength: 80 }],
      ...extra,
    },
    bin,
  );
}

const VALVE = new Uint8Array(
  readFileSync(new URL("../../examples/subsea-gate-valve/assets/gate-valve.glb", import.meta.url)),
);
const VALVE_NODES = ["body", "bonnet", "gate", "stem", "actuator", "flange_in", "flange_out"];

describe("glbPart", () => {
  it("loads inlined bytes synchronously, with no network request", () => {
    const g = globalThis as Record<string, unknown>;
    const saved = { fetch: g.fetch, XMLHttpRequest: g.XMLHttpRequest };
    const calls: string[] = [];
    g.fetch = () => {
      calls.push("fetch");
      throw new Error("network");
    };
    g.XMLHttpRequest = function () {
      calls.push("xhr");
      throw new Error("network");
    };
    try {
      const part = glbPart(VALVE);
      assert.ok(part.group instanceof THREE.Group, "returns the group at once, not a promise");
      assert.deepEqual(calls, []);
    } finally {
      g.fetch = saved.fetch;
      g.XMLHttpRequest = saved.XMLHttpRequest;
    }
  });

  it("returns every named node of the gate valve, with real geometry", () => {
    const part = glbPart(VALVE, { expectNodes: VALVE_NODES });
    for (const name of VALVE_NODES) {
      const node = part.nodes[name];
      assert.ok(node, `node ${name} is returned`);
      let tris = 0;
      node.traverse((o) => {
        if (o instanceof THREE.Mesh) tris += (o.geometry.index?.count ?? 0) / 3;
      });
      assert.ok(tris > 10, `${name} has geometry (${tris} triangles)`);
    }
  });

  it("keeps node transforms and hierarchy", () => {
    const part = glbPart(triangleGlb());
    const arm = part.nodes.arm;
    const plate = part.nodes.plate;
    assert.ok(arm && plate);
    assert.equal(plate.parent, arm);
    assert.deepEqual(arm.position.toArray(), [0, 2, 0]);
    plate.updateWorldMatrix(true, false);
    // (1,0,0) rotated 90° about Z lands on (0,1,0), then lifted by the arm.
    const p = new THREE.Vector3(1, 0, 0).applyMatrix4(plate.matrixWorld);
    assert.ok(p.distanceTo(new THREE.Vector3(0, 3, 0)) < 1e-6, `got ${p.toArray()}`);
  });

  it("throws when an expected node is missing", () => {
    assert.throws(() => glbPart(triangleGlb(), { expectNodes: ["plate", "gate"] }), /gate/);
  });

  it("refuses compressed meshes it cannot decode", () => {
    assert.throws(
      () => glbPart(triangleGlb({ extensionsRequired: ["KHR_draco_mesh_compression"] })),
      /KHR_draco_mesh_compression/,
    );
  });

  it("refuses bytes that are not GLB", () => {
    assert.throws(() => glbPart(new Uint8Array(16)), /GLB/);
  });

  it("gives every mesh an Engine A clay material by node name, with contour edges", () => {
    const part = glbPart(VALVE, { tones: { stem: "graphite", gate: "clayMid" }, defaultTone: "clayLight" });
    const toneOf = (name: string) => {
      const meshes: THREE.Mesh[] = [];
      part.nodes[name]?.traverse((o) => {
        if (o instanceof THREE.Mesh) meshes.push(o);
      });
      assert.ok(meshes.length > 0, `${name} has meshes`);
      for (const m of meshes) {
        const mat = m.material as THREE.MeshStandardMaterial;
        assert.ok(mat instanceof THREE.MeshStandardMaterial);
        // The same userData Engine A's own primitives carry: Dim & Illuminate and the
        // stage's light/dark lighting act on it exactly as on a cutawayCylinder.
        assert.equal(mat.userData.baseColorHex, mat.color.getHex());
        assert.equal(mat.userData.baseOpacity, 1);
        assert.ok(m.children.some((c) => c.userData.isArchitecturalEdge), `${name} has contour edges`);
      }
      return (meshes[0]!.material as THREE.MeshStandardMaterial).userData.tone;
    };
    assert.equal(toneOf("stem"), "graphite");
    assert.equal(toneOf("gate"), "clayMid");
    assert.equal(toneOf("body"), "clayLight");
    const stemMat = (part.nodes.stem as THREE.Mesh).material as THREE.MeshStandardMaterial;
    assert.equal(stemMat.color.getHex(), MONOCHROME_TOKENS.graphite);
  });

  it("gives each mesh its own material so Dim & Illuminate can treat parts apart", () => {
    const part = glbPart(VALVE);
    const mats = new Set<THREE.Material>();
    part.group.traverse((o) => {
      if (o instanceof THREE.Mesh) mats.add(o.material as THREE.Material);
    });
    let meshes = 0;
    part.group.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes++;
    });
    assert.equal(mats.size, meshes);
  });
});
