"""Offline skinning for the CC0 cat in CREDITS.md. Usage: python rig.py file.glb temp-dir."""
from pathlib import Path
import json
import struct
import sys
import zlib
import numpy as np

TARGET = Path(__file__).resolve().parents[2] / "src/assets"


def glb(file):
    data = Path(file).read_bytes()
    size = int.from_bytes(data[12:16], "little")
    doc = json.loads(data[20:20 + size])
    binary = memoryview(data)[28 + size:]

    def view(i):
        v = doc["bufferViews"][i]
        start = v.get("byteOffset", 0)
        return binary[start:start + v["byteLength"]]

    def get(i):
        a = doc["accessors"][i]
        kind = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
        array = np.frombuffer(view(a["bufferView"]), kind[a["componentType"]], offset=a.get("byteOffset", 0))
        return array.reshape(a["count"], -1).astype(float)

    return doc, get, view


def smooth(lo, hi, v):
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def export(file, points, normals, uv, tris, influences, scale):
    # Aligned arrays. Only the normalisation constant varies between characters.
    idx = np.argsort(-influences, 1)[:, :4]
    w = np.take_along_axis(influences, idx, axis=1)
    w /= np.sum(w, 1, keepdims=True)
    assert np.isfinite(w).all() and len(points) < 65536
    payload = b"".join([
        struct.pack("<IIf", len(points), tris.size, scale),
        np.rint(points * scale).astype("<i2").tobytes(),
        np.rint(uv * 65535).astype("<u2").tobytes(),
        tris.astype("<u2").tobytes(),
        np.rint(normals * 127).astype("i1").tobytes(),
        idx.astype("u1").tobytes(),
        np.rint(w * 255).astype("u1").tobytes(),
    ])
    file.write_bytes(zlib.compress(payload, level=9, wbits=-15))
    print(file.name, len(points), len(tris), file.stat().st_size)


def cat(file, cache):
    doc, get, view = glb(file)
    primitive = doc["meshes"][0]["primitives"][0]
    attrs = primitive["attributes"]
    pos = get(attrs["POSITION"])
    normal = get(attrs["NORMAL"])
    uv = get(attrs["TEXCOORD_0"])
    tris = get(primitive["indices"]).astype(int).reshape(-1, 3)
    (cache / "cat.jpg").write_bytes(view(doc["images"][0]["bufferView"]))
    pos[:, (0, 2)] *= -1
    normal[:, (0, 2)] *= -1
    pos[:, 1] -= pos[:, 1].min()
    pos[:, 2] += .16
    pos *= 339
    x, y, z = pos.T
    # The source has a stiff half-length tail. Remove it below the root of the new
    # overlapping, tapered flexible tail. Preserve both hocks.
    cut = (z > 237) & ((y > 123) | (z > 260) | (abs(x) < 22))
    tris = tris[~cut[tris].any(1)]
    remap, tris = np.unique(tris.ravel(), return_inverse=True)
    pos, normal, uv = pos[remap], normal[remap], uv[remap]
    pos[:, 2] -= 26
    pos[:, 0] *= 1.085
    normal[:, 0] /= 1.085
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    x, y, z = pos.T
    ax = np.abs(x)
    root = smooth(186, 208, z) * smooth(132, 202, y) * smooth(28, 19, ax)
    y += (265 - y) * root
    z += (195 - z) * root
    x *= 1 - .65 * root
    # Smooth the creases where the source muzzle was pinched outward.
    # Without this the normals turn inward and catch the key light as a
    # bright, disconnected streak under the whiskers at close range.
    cheek = (smooth(22, 35, ax) * smooth(61, 48, ax)
             * smooth(341, 355, y) * smooth(390, 376, y)
             * smooth(249, 278, -z))
    z += cheek * np.maximum(-291 + .0131 * x * x - z, 0)
    shape = np.column_stack((x * .024, (y - 365) * .035, np.full(len(x), -1.)))
    shape /= np.linalg.norm(shape, axis=1, keepdims=True)
    normal += (shape - normal) * (cheek * .973)[:, None]
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    # All distances are millimetres in bind pose. Blend the ribs into a flexible
    # lumbar region. The pads, jaw, ears and shoulder blades move independently.
    weights = np.zeros((len(pos), 24))
    pelvis = smooth(5, 136, z)
    chest = smooth(-5, -138, z)
    weights[:, 0] = chest
    weights[:, 1] = 1 - pelvis - chest
    weights[:, 2] = pelvis

    def overlay(index, strength):
        weights[:] *= 1 - strength[:, None]
        weights[:, index] += strength

    overlay(3, smooth(219, 343, y) * smooth(-65, -211, z))
    overlay(4, smooth(281, 361, y - .38 * (z + 195)) * smooth(-102, -190, z + .35 * (368 - y)))
    for side in range(2):
        right = ((x >= 0) == bool(side))
        overlay(5 + side, right * smooth(409, 453, y) * smooth(18, 50, ax))
        # Proximal muscles share the torso surface. Weight the exterior of each
        # thigh lower down to avoid stretching the groin when the knee advances.
        for rear in range(2):
            start = 7 + rear * 8 + side * 4
            joint = smooth(8, 53, ax)
            if rear:
                limb = smooth(16, 92, z) * smooth(205 + joint * 83, 127 + joint * 73, y)
                knee = smooth(190, 116, y + .4 * (z - 125))
                hock = smooth(107, 67, y - .12 * (z - 180))
                wrist = smooth(45, 18, y + .25 * (z - 167))
            else:
                limb = smooth(-29, -101, z) * smooth(203 + joint * 82, 139 + joint * 48, y)
                knee = smooth(183, 111, y)
                hock = smooth(85, 44, y)
                wrist = smooth(43, 19, y + .27 * (z + 145))
            strength = right * limb * smooth(1, 20, ax)
            overlay(start, strength)
            overlay(start + 1, strength * knee)
            overlay(start + 2, strength * hock)
            overlay(start + 3, strength * wrist)
    overlay(23, smooth(364, 351, y) * smooth(-227, -275, z) * smooth(40, 16, ax))

    # Diffuse on the welded surface, never through nearby but unrelated limbs.
    _, ids = np.unique(np.round(pos, 4), axis=0, return_inverse=True)
    faces = tris.reshape(-1, 3)
    edges = faces[:, [0, 1, 1, 2, 2, 0, 1, 0, 2, 1, 0, 2]].reshape(-1, 2)
    links = ids[edges]
    n = np.bincount(links[:, 0], minlength=ids.max() + 1).clip(1)
    for _ in range(3):
        summed = np.zeros((len(n), weights.shape[1]))
        np.add.at(summed, links[:, 0], weights[edges[:, 1]])
        weights += .45 * (summed[ids] / n[ids, None] - weights)
    export(TARGET / "cat.bin", pos * .001, normal, uv, tris.reshape(-1, 3), weights, 65536)


if __name__ == "__main__":
    cat(sys.argv[1], Path(sys.argv[2]))
