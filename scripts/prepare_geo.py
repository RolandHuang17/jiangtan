#!/usr/bin/env python3
"""从 OpenStreetMap (Overpass API) 拉取汉口江滩真实地理数据并烘焙为本地 GeoJSON。

产出 web/assets/data/geo/：park / river / gates / context / landmarks (.geojson + 合并 geo.js)
门定位优先级：OSM 具名 gate 节点 > 已知面要素中心 > 未命名 gate 节点(按街口) > 街道与沿江大道求交
> 园区边界插值。除 OSM 精确匹配外一律标 pos=est，页面 tooltip 注明"位置估算"。
"""
import json
import ssl
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, mapping
from shapely.ops import linemerge, unary_union

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "assets" / "data" / "geo"
OUT.mkdir(parents=True, exist_ok=True)

BBOX = (30.555, 114.270, 30.660, 114.340)
PARK_Q_BBOX = (30.570, 114.275, 30.645, 114.340)

ENDPOINTS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

PROXY = urllib.request.ProxyHandler({"http": "http://127.0.0.1:1082", "https": "http://127.0.0.1:1082"})

import certifi  # noqa: E402  保持 TLS 证书校验开启
_SSL = ssl.create_default_context(cafile=certifi.where())
_HTTPS = urllib.request.HTTPSHandler(context=_SSL)
OPENER_DIRECT = urllib.request.build_opener(_HTTPS)                 # 直连优先
OPENER_PROXY = urllib.request.build_opener(PROXY, _HTTPS)           # 代理兜底

GATE_TYPES = {
    "江汉门": "人行", "永清门": "人行", "三阳门": "人行", "洞庭门": "人行", "兰陵门": "人行",
    "临江门": "人行", "长春门": "人行", "五福门": "人行", "大智门": "人行", "南门": "人行",
    "纪念碑": "地标", "滨江广场": "广场", "永泰门": "人行", "三期4号门": "人行",
    "三期3号人行闸口": "人行", "39号码头": "码头", "汽渡码头": "码头", "汽渡码头车行": "车行",
    "粤汉码头车行": "车行", "黄埔门车行": "车行", "分金车行": "车行",
}

# OSM 中可直接确认位置的门（named gate 节点 / 面要素中心 / 强特征未命名 gate）
EXACT = {
    "南门": "node/10799678157", "临江门": "node/10799678150", "兰陵门": "node/10799678155",
    "洞庭门": "node/10799696676", "大智门": "node/13906003274",
    "纪念碑": "way/1056629971",       # 江滩防洪纪念碑
    "滨江广场": "way/1525541495",     # 滨江广场（三期）
    "江汉门": "node/5875253773",      # 江汉路口未命名 gate
    "三阳门": "node/317116139",       # 三阳路口未命名 gate
    "长春门": "node/1148539437",      # 长春街口未命名 gate
}
# 街道与沿江大道求交定位（园区陆侧入口）
STREET_GATES = {"五福门": "五福路", "永清门": "永清路", "永泰门": "永泰路",
                "黄埔门车行": "黄浦大街", "分金车行": "一元路"}
# 街口定位后向江心偏移、吸附临水边界（滨江步道上的码头）
PIER_GATES = {
    "粤汉码头车行": ("车站路", 0.0022),
    "汽渡码头": ("三阳路", 0.0018),
}
# 直接给出估计坐标再吸附（water=临水侧 / 陆侧默认）
ROUGH = {
    "39号码头": ([114.2990, 30.5875], "water"),
    "汽渡码头车行": ([114.3072, 30.5990], "water"),
    "三期4号门": ([114.3145, 30.6190], None),
    "三期3号人行闸口": ([114.3178, 30.6310], None),
}


CACHE = Path("/tmp/jt_overpass_cache")
CACHE.mkdir(exist_ok=True)


def overpass(query, retries=1):
    import hashlib
    key = CACHE / (hashlib.sha256(query.encode()).hexdigest()[:16] + ".json")
    if key.exists():
        return json.loads(key.read_text())
    qs = urllib.parse.quote(query)
    last = None
    for opener, tag in ((OPENER_DIRECT, "direct"), (OPENER_PROXY, "proxy")):
        for ep in ENDPOINTS:
            try:
                with opener.open(f"{ep}?data={qs}", timeout=90) as r:
                    d = json.load(r)
                    key.write_text(json.dumps(d))
                    return d
            except Exception as e:
                last = e
                print(f"  [{tag}] {ep.split('/')[2]}: {str(e)[:80]}", file=sys.stderr)
    print(f"!! Overpass 失败: {last}", file=sys.stderr)
    return None


def way_pts(e):
    return [(p["lon"], p["lat"]) for p in e.get("geometry", [])]


def poly_from_way(e):
    pts = way_pts(e)
    if len(pts) < 4 or pts[0] != pts[-1]:
        return None
    g = Polygon(pts)
    return None if not g.is_valid or g.is_empty else g


def rel_to_geom(el):
    outs, ins = [], []
    for m in el.get("members", []):
        if m.get("type") != "way" or "geometry" not in m:
            continue
        pts = way_pts(m)
        if len(pts) < 3:
            continue
        (outs if m.get("role") in ("outer", "") else ins).append(LineString(pts))
    if not outs:
        return None
    g = unary_union([x.buffer(1e-5) for x in outs]).buffer(-1e-5)
    for x in ins:
        g = g.difference(x.buffer(1e-5))
    return None if g.is_empty else g


def write(name, obj, note):
    p = OUT / name
    p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
    print(f"  {name}: {p.stat().st_size/1024:.1f} KB — {note}")


def fc(feats):
    return {"type": "FeatureCollection", "features": feats}


def sdf(g, props, tol=0.00008):
    return {"type": "Feature", "properties": props,
            "geometry": mapping(g.simplify(tol, preserve_topology=True))}


def emit_geojs():
    bundle = {}
    for n in ["park", "river", "river_line", "gates", "context", "landmarks",
              "buildings", "landuse", "pois", "walkways"]:
        p = OUT / f"{n}.geojson"
        bundle[n] = json.loads(p.read_text()) if p.exists() else fc([])
    rp = OUT / "routes.json"
    bundle["routes"] = json.loads(rp.read_text()) if rp.exists() else {}
    (OUT / "geo.js").write_text(
        "window.JT_GEO = " + json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + ";")
    print("  geo.js 已生成")


def main():
    b = "{},{},{},{}".format(*BBOX)
    pb = "{},{},{},{}".format(*PARK_Q_BBOX)

    print("== 园区边界")
    park = overpass(f"[out:json][timeout:90];(relation['leisure'='park']['name'~'江滩']({pb});way['leisure'='park']['name'~'江滩']({pb}););out geom;")
    print("== 长江中心线")
    river = overpass(f"[out:json][timeout:90];way['waterway'='river']['name'='长江']({b});out geom;")
    print("== 道路")
    roads = overpass(f"[out:json][timeout:120];way['highway'~'^(trunk|primary|secondary|tertiary|unclassified)$']({pb});out geom;")
    print("== 门/码头/广场/纪念碑（含未命名 gate）")
    gates = overpass(f"[out:json][timeout:90];(node['name'~'门$|码头|广场|纪念碑']({pb});node['barrier'='gate']({pb});way['name'~'门$|码头$|广场$|纪念碑']({pb}););out geom center;")
    print("== 桥梁地标")
    lms = overpass(f"[out:json][timeout:60];(way['bridge'='yes']['name'~'长江二桥|二七长江大桥']({b});node['name'~'江汉关|防汛纪念碑|横渡长江博物馆|粤汉码头']({pb}););out geom center;")
    print("== 建筑物")
    blds = overpass(f"[out:json][timeout:120];way['building']({pb});out geom;")
    print("== 绿地")
    green = overpass(f"[out:json][timeout:90];(way['leisure'='park']({pb});way['landuse'~'^(grass|forest|meadow)$']({pb});way['natural'~'^(wood|scrub)$']({pb}););out geom;")
    print("== POI")
    pois = overpass(f"[out:json][timeout:60];(node['railway'='station']({pb});node['name'~'博物馆|步行街']({pb});way['name'~'江汉路步行街']({pb}););out geom center;")
    print("== 园内步道")
    walks = overpass(f"[out:json][timeout:120];way['highway'~'^(path|footway|pedestrian|steps|service|track)$']({pb});out geom;")

    ok = True

    # ---------- 园区 ----------
    park_geoms = []
    if park:
        for e in park["elements"]:
            g = rel_to_geom(e) if e["type"] == "relation" else (poly_from_way(e) if e["type"] == "way" else None)
            if g is not None:
                park_geoms.append(g)
    if not park_geoms:
        print("!! 未取到园区边界"); ok = False
        return fallback()
    park_u = unary_union([g.buffer(2e-6) for g in park_geoms]).buffer(-2e-6)
    parts = list(park_u.geoms) if park_u.geom_type == "MultiPolygon" else [park_u]
    parts = [g for g in parts if g.area > 4e-7]
    write("park.geojson", fc([sdf(g, {"part": i, "name": "汉口江滩"}) for i, g in enumerate(parts)]),
          f"{len(parts)} 个园区多边形（OSM 真实边界）")
    park_boundary = park_u.boundary

    # ---------- 长江：中心线 buffer ----------
    lines = [LineString(way_pts(e)) for e in (river or {}).get("elements", [])
             if e["type"] == "way" and "geometry" in e and len(way_pts(e)) > 1]
    if not lines:
        print("!! 未取到长江中心线"); ok = False
        return fallback()
    center = linemerge(unary_union(lines)) if len(lines) > 1 else lines[0]
    rv = center.buffer(0.0055, quad_segs=8).difference(park_u.buffer(0.0004))
    rv = rv.intersection(Polygon([(BBOX[1], BBOX[0]), (BBOX[3], BBOX[0]), (BBOX[3], BBOX[2]), (BBOX[1], BBOX[2])]))
    parts_r = list(rv.geoms) if rv.geom_type == "MultiPolygon" else [rv]
    parts_r = [g for g in parts_r if g.area > 0.0001]  # 1 deg² ≈ 1.2万 km²，江面约 5e-4 deg²
    write("river.geojson", fc([sdf(unary_union(parts_r), {"name": "长江"}, 0.00015)]),
          "长江水面（OSM 中心线 buffer）")
    write("river_line.geojson", fc([sdf(center, {"name": "长江中心线"}, 0.00004)]),
          "长江航道中心线（粒子流路径）")

    # ---------- 道路 ----------
    road_feats, seen = [], set()
    for e in (roads or {}).get("elements", []):
        t = e.get("tags") or {}
        n = t.get("name")
        if not n or n in seen or "geometry" not in e:
            continue
        seen.add(n)
        pts = way_pts(e)
        if len(pts) < 2:
            continue
        road_feats.append(sdf(LineString(pts), {"name": n, "cls": t.get("highway", ""),
                                                "major": n == "沿江大道"}, 0.00006))
    write("context.geojson", fc(road_feats), f"{len(road_feats)} 条具名道路")

    # ---------- 门定位 ----------
    elems = (gates or {}).get("elements", [])
    by_id = {f"{e['type']}/{e['id']}": e for e in elems}
    center_of = {}
    for e in elems:
        t = e.get("tags") or {}
        if not t.get("name"):
            continue
        if e["type"] == "node":
            center_of.setdefault(t["name"], [e["lon"], e["lat"]])
        elif e.get("center"):
            center_of.setdefault(t["name"], [e["center"]["lon"], e["center"]["lat"]])

    # 沿江大道合并线
    yjab = linemerge(unary_union([LineString(way_pts(e)) for e in (roads or {}).get("elements", [])
                                  if (e.get("tags") or {}).get("name") == "沿江大道"
                                  and "geometry" in e]))
    street_line = {}
    for e in (roads or {}).get("elements", []):
        t = e.get("tags") or {}
        n = t.get("name")
        if n in [s for s in STREET_GATES.values()] + [p[0] for p in PIER_GATES.values()] and "geometry" in e:
            pts = way_pts(e)
            if len(pts) > 1:
                L = LineString(pts)
                street_line[n] = L if n not in street_line else unary_union([street_line[n], L])

    def nearest_pt(L, other):
        lines = L.geoms if L.geom_type.startswith("Multi") else [L]
        best, bd = None, 1e9
        for sub in lines:
            for c in sub.coords:
                d = Point(c).distance(other)
                if d < bd:
                    bd, best = d, c
        return Point(best)

    def street_cross(street):
        L = street_line.get(street)
        if L is None or yjab.is_empty:
            return None
        p = nearest_pt(L, yjab)  # 街道线上最接近沿江大道的点 ≈ 路口
        return [p.x, p.y]

    def snap_boundary(pt, maxd=0.003, side=None):
        """吸附到园区边界；side='water' 时只考虑比 pt 更靠江（x 更大）的边界点。"""
        p = Point(pt)
        target = park_boundary
        if side == "water":
            cands = []
            for sub in (park_boundary.geoms if park_boundary.geom_type.startswith("Multi") else [park_boundary]):
                cands.extend(sub.coords)
            east = [c for c in cands if c[0] > pt[0] + 0.0002]
            if east:
                q = min(east, key=lambda c: Point(c).distance(p))
                return [q[0], q[1]]
        d = p.distance(target)
        if d <= maxd:
            q = target.interpolate(target.project(p))
            return [q.x, q.y]
        return list(pt)

    def offset_river(pt, ddeg):
        # 向最近江岸方向偏移（用园区内边界向 river 方向近似：直接向东/向江侧单位向量）
        p = Point(pt)
        d = park_boundary.distance(p)
        if d > 1e-9:
            q = park_boundary.interpolate(park_boundary.project(p))
            dx, dy = q.x - pt[0], q.y - pt[1]
            n = (dx**2 + dy**2) ** 0.5 or 1
            return [pt[0] + dx / n * ddeg, pt[1] + dy / n * ddeg]
        return list(pt)

    gate_feats = []
    report = []
    for name in GATE_TYPES:
        pos, coord = None, None
        if name in EXACT and EXACT[name] in by_id:
            e = by_id[EXACT[name]]
            if e["type"] == "node":
                coord = [e["lon"], e["lat"]]
            elif e.get("center"):
                coord = [e["center"]["lon"], e["center"]["lat"]]
            pos = "osm" if name in ("南门", "临江门", "兰陵门", "洞庭门", "大智门") else "est"
        elif name in STREET_GATES:
            c = street_cross(STREET_GATES[name])
            if c:
                coord, pos = snap_boundary(c), "est"
        elif name in PIER_GATES:
            street, off = PIER_GATES[name]
            c = street_cross(street)
            if c:
                # 沿东南方向（江侧）偏移后吸附到园区临水边界
                cc = [c[0] + off * 0.86, c[1] - off * 0.51]
                coord, pos = snap_boundary(cc, side="water"), "est"
        elif name in ROUGH:
            pt, side = ROUGH[name]
            coord, pos = snap_boundary(pt, side=side), "est"
        if coord is None:
            report.append(f"{name}: 失败")
            continue
        gate_feats.append({"type": "Feature",
                           "properties": {"name": name, "type": GATE_TYPES[name], "pos": pos},
                           "geometry": {"type": "Point",
                                        "coordinates": [round(coord[0], 6), round(coord[1], 6)]}})
        report.append(f"{name}: {'OSM精确' if pos == 'osm' else '估算'} [{coord[0]:.5f},{coord[1]:.5f}]")
    write("gates.geojson", fc(gate_feats), f"{len(gate_feats)}/21 门")
    for r in report:
        print("   ", r)

    # ---------- 地标 ----------
    lm_feats = []
    for e in (lms or {}).get("elements", []):
        t = e.get("tags") or {}
        if not t.get("name"):
            continue
        if e["type"] == "node":
            c = [e["lon"], e["lat"]]
        elif e.get("center"):
            c = [e["center"]["lon"], e["center"]["lat"]]
        else:
            pts = way_pts(e)
            if len(pts) < 2:
                continue
            L = LineString(pts)
            p = L.interpolate(0.5)
            c = [p.x, p.y]
        lm_feats.append({"type": "Feature", "properties": {"name": t["name"]},
                         "geometry": {"type": "Point", "coordinates": [round(c[0], 6), round(c[1], 6)]}})
    write("landmarks.geojson", fc(lm_feats), f"{len(lm_feats)} 个地标")

    # ---------- 建筑物（3D 挤出） ----------
    def bld_height(eid, tags):
        if "height" in tags:
            try: return min(180.0, float(str(tags["height"]).rstrip("m")))
            except ValueError: pass
        if "building:levels" in tags:
            try: return min(180.0, float(tags["building:levels"]) * 3.2)
            except ValueError: pass
        h = 10 + (eid * 2654435761 % 1000) / 1000 * 34   # id 哈希 → 10-44m 风格化高度
        return round(h, 1)

    bld_feats = []
    for e in (blds or {}).get("elements", []):
        t = e.get("tags") or {}
        if t.get("building") in ("no",):
            continue
        g = poly_from_way(e)
        if g is None or g.area < 2e-8:
            continue
        bld_feats.append(sdf(g, {"h": bld_height(e["id"], t), "kind": t.get("building", "yes")}, 0.00004))
    write("buildings.geojson", fc(bld_feats), f"{len(bld_feats)} 栋建筑（高度：标签值/风格化示意）")

    # ---------- 绿地底纹 ----------
    green_geoms = [poly_from_way(e) for e in (green or {}).get("elements", []) if e["type"] == "way"]
    green_geoms = [g for g in green_geoms if g is not None and g.is_valid and not g.is_empty and g.area > 3e-6]
    if green_geoms:
        gu = unary_union([g.buffer(1e-6) for g in green_geoms]).buffer(-1e-6)
        gu = gu.difference(park_u.buffer(0.0002))  # 园区本身已有高亮描边
        gp = list(gu.geoms) if gu.geom_type == "MultiPolygon" else [gu]
        write("landuse.geojson", fc([sdf(g, {"green": 1}, 0.00012) for g in gp if g.area > 1e-6]),
              f"{len(gp)} 块城市绿地")
    else:
        write("landuse.geojson", fc([]), "无绿地数据")

    # ---------- POI ----------
    poi_feats = []
    for e in (pois or {}).get("elements", []):
        t = e.get("tags") or {}
        if not t.get("name"):
            continue
        if e["type"] == "node":
            c = [e["lon"], e["lat"]]
        elif e.get("center"):
            c = [e["center"]["lon"], e["center"]["lat"]]
        else:
            continue
        poi_feats.append({"type": "Feature",
                          "properties": {"name": t["name"],
                                         "kind": "metro" if t.get("railway") == "station" else "poi"},
                          "geometry": {"type": "Point", "coordinates": [round(c[0], 6), round(c[1], 6)]}})
    write("pois.geojson", fc(poi_feats), f"{len(poi_feats)} 个兴趣点")

    # ---------- 园内步道（裁剪到园区附近）+ 路由图 + 门→景点路由 ----------
    import heapq
    import math as pymath

    walk_segs = []           # 步道线段（LineString，供图层与建图）
    for e in (walks or {}).get("elements", []):
        pts = way_pts(e)
        if len(pts) < 2:
            continue
        L = LineString(pts).intersection(park_u.buffer(0.0005))
        parts = getattr(L, "geoms", [L])
        for sub in parts:
            if sub.geom_type == "LineString" and sub.length > 2e-5:
                walk_segs.append(sub)
    walk_segs = [s.simplify(0.00003, preserve_topology=True) for s in walk_segs]
    write("walkways.geojson", fc([sdf(s, {"walk": 1}, 0.00003) for s in walk_segs]),
          f"{len(walk_segs)} 条园内步道（OSM，园区裁剪）")

    # 建图：坐标去重为节点，沿步道连边
    G_nodes, G_adj = {}, {}

    def nkey(pt):
        return (round(pt[0] * 1e6), round(pt[1] * 1e6))

    def add_edge(k1, k2):
        d = pymath.dist(G_nodes[k1], G_nodes[k2])
        G_adj.setdefault(k1, {})[k2] = d
        G_adj.setdefault(k2, {})[k1] = d

    for seg in walk_segs:
        keys = []
        for x, y in seg.coords:
            k = nkey((x, y))
            if k not in G_nodes:
                G_nodes[k] = [x, y]
            keys.append(k)
        for a, b in zip(keys, keys[1:]):
            if a != b:
                add_edge(a, b)

    # 连通性：并查集保留主分量，小分量就近桥接（<80m）；随后全局合并——
    # OSM 园区步道常被分片绘制，作为流动模拟的隐藏路由边，距离上限放宽到 400m。
    # 桥接边成本 ×6（Dijkstra 惩罚），逼路由优先走真实步道；远并连接改为经园区内侧
    # 的弯路中间点（先沿岸线走向目的地），避免"一根直线"的退化观感。
    parent = {k: k for k in G_nodes}

    def find(k):
        while parent[k] != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k

    def rebuild_comps():
        comps = {}
        for k in G_nodes:
            comps.setdefault(find(k), []).append(k)
        return comps

    for k, nbrs in G_adj.items():
        for n2 in nbrs:
            parent[find(k)] = find(n2)

    def bridge_closest(limit):
        comps = rebuild_comps()
        roots = list(comps)
        if len(roots) < 2:
            return 0
        best = None
        for i, r1 in enumerate(roots):
            for r2 in roots[i + 1:]:
                for k in comps[r1]:
                    for m in comps[r2]:
                        d = pymath.dist(G_nodes[k], G_nodes[m])
                        if best is None or d < best[0]:
                            best = (d, k, m)
        if best and best[0] <= limit:
            d, k, m = best
            if d > 0.0004:   # >45m 的连接：经园区内侧弯路中间点，避免直线观感
                mid = [(G_nodes[k][0] + G_nodes[m][0]) / 2, (G_nodes[k][1] + G_nodes[m][1]) / 2]
                # 向园区西界（陆侧，x 更小）偏移，模拟沿江园路的弯曲
                mid[0] -= 0.0006
                mk = nkey(mid)
                if mk not in G_nodes:
                    G_nodes[mk] = mid
                d1 = pymath.dist(G_nodes[k], mid)
                d2 = pymath.dist(mid, G_nodes[m])
                G_adj.setdefault(k, {})[mk] = d1 * 6
                G_adj.setdefault(mk, {})[k] = d1 * 6
                G_adj.setdefault(mk, {})[m] = d2 * 6
                G_adj.setdefault(m, {})[mk] = d2 * 6
                parent[find(k)] = find(m)
                return 1
            G_adj.setdefault(k, {})[m] = d * 6
            G_adj.setdefault(m, {})[k] = d * 6
            parent[find(k)] = find(m)
            return 1
        return 0

    near = bridge_closest(0.0008)     # <80m 近距离缝合
    far = 0
    while len(rebuild_comps()) > 1:   # 剩余分量强制归并（≤400m）
        if bridge_closest(0.0036) == 0:
            break
        far += 1

    def snap_node(pt):
        best, bd = None, 1e9
        for k, p in G_nodes.items():
            d = pymath.dist(p, pt)
            if d < bd:
                bd, best = d, k
        return best

    def dijkstra(src):
        dist, prev, seen = {src: 0}, {}, set()
        pq = [(0, src)]
        while pq:
            d, k = heapq.heappop(pq)
            if k in seen:
                continue
            seen.add(k)
            for n2, w in G_adj.get(k, {}).items():
                nd = d + w
                if nd < dist.get(n2, 1e18):
                    dist[n2] = nd
                    prev[n2] = k
                    heapq.heappush(pq, (nd, n2))
        return prev

    # 园内目的地（8 个，坐标经 OSM/园区结构确认，最终吸附到路网）
    DESTS = {
        "江汉门内广场": [114.2898, 30.5820],
        "粤汉码头": [114.2995, 30.5895],
        "防洪纪念碑": [114.3001, 30.5939],
        "三阳广场": [114.3050, 30.5971],
        "风帆广场": [114.3098, 30.6075],
        "长春门内": [114.3029, 30.6085],
        "滨江广场": [114.3163, 30.6200],
        "芦苇荡观赏区": [114.3175, 30.6290],
    }
    routes = {}
    missing = []
    for gf in gate_feats:
        gname = gf["properties"]["name"]
        src = snap_node(gf["geometry"]["coordinates"])
        routes[gname] = {}
        for dname, dcoord in DESTS.items():
            dst = snap_node(dcoord)
            prev = dijkstra(dst)          # 单源=目的地，路径天然 dest→…→gate
            path, k = [src], src
            while k in prev and k != dst:
                k = prev[k]
                path.append(k)
            if path[-1] != dst or len(path) < 2:
                missing.append(f"{gname}->{dname}")
                continue
            line = LineString([G_nodes[k2] for k2 in path]).simplify(0.00004, preserve_topology=True)
            routes[gname][dname] = [[round(x, 6), round(y, 6)] for x, y in line.coords]
    (OUT / "routes.json").write_text(json.dumps(routes, ensure_ascii=False, separators=(",", ":")))
    print(f"  路由: {len(gate_feats)} 门 × {len(DESTS)} 目的地"
          f"（建图 {len(G_nodes)} 节点 / 近桥 {near} + 远并 {far} / 失败 {len(missing)}）")

    emit_geojs()
    print(f"== 完成 ok={ok}")


def fallback():
    print("== 使用兜底几何")
    lon0, lon1 = 114.2830, 114.3280
    park = Polygon([(lon0, 30.5780), (lon1, 30.6020), (lon1, 30.6330), (lon0, 30.6000), (lon0, 30.5780)])
    write("park.geojson", fc([sdf(park, {"name": "汉口江滩"})]), "兜底园区条带")
    rv = LineString([(lon1 - 0.006, 30.54), (114.35, 30.54), (114.35, 30.68), (lon1 - 0.006, 30.68)])
    write("river.geojson", fc([sdf(rv.buffer(0.006), {"name": "长江"}, 0.0002)]), "兜底长江带")
    write("context.geojson", fc([]), "兜底：无道路")
    types = GATE_TYPES
    edge = LineString([(lon0, 30.5780), (lon0, 30.6000), (lon1, 30.6330)])
    order = list(types.keys())
    feats = []
    for i, n in enumerate(order):
        pt = edge.interpolate(0.06 + 0.88 * i / (len(order) - 1))
        feats.append({"type": "Feature", "properties": {"name": n, "type": types[n], "pos": "est"},
                      "geometry": {"type": "Point", "coordinates": [round(pt.x, 6), round(pt.y, 6)]}})
    write("gates.geojson", fc(feats), f"兜底：{len(feats)} 门全部估算")
    write("landmarks.geojson", fc([]), "兜底：无地标")
    emit_geojs()


if __name__ == "__main__":
    main()
