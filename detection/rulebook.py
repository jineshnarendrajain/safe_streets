"""The safe-street rulebook: segmentation signals -> pass/fail/needs-review -> score.

Single source of truth for the 9 safe-street criteria (see
frontend/src/data/safe-street-criteria.md). Both detect.py (batch) and any
future live endpoint import this module, so the cut-offs are defined once.

Each criterion is judged on AGGREGATE REGION AREA (pixel-fraction of a zone),
never on a single pixel's confidence — robust to per-pixel segmentation noise.
A criterion is "needs_review" (not forced to pass/fail) when the evidence is
genuinely ambiguous: that is an honest output, not a shortcut.
"""

PASS, FAIL, NEEDS_REVIEW = "pass", "fail", "needs_review"
_VALUE = {PASS: 1.0, NEEDS_REVIEW: 0.5, FAIL: 0.0}

# Road class — stands in for an OSM `highway=*` lookup by geolocation (the
# live system's source, per README.md "Going live"). This POC has no
# geolocation per image, so detect.py supplies it as per-image metadata
# instead (see detect.py's ROAD_CONTEXT) — same gate, different input.
CARRIAGEWAY = "carriageway"        # ordinary trafficked road (default)
SHARED_SURFACE = "shared_surface"  # pedestrian-priority / traffic-calmed street (OSM highway=pedestrian/living_street) — walking on it is by design, not exposure

# weight = how much each criterion counts toward the 0-100 score, re-derived
# from iRAP Star Rating logic rather than chosen by feel. iRAP's own pedestrian
# methodology treats operating SPEED as the master variable (a street is
# effectively 5-star regardless of other features at <=30 km/h, because the
# human body tolerates ~30 km/h impacts) and SEPARATION as the mechanism that
# offsets speed risk when speed itself can't be lowered — see
# frontend/src/data/safe-street-criteria.md ("The master variable is speed...
# Full physical separation ... can offset speed") and WHO/Rosén & Sander 2009
# (+1% mean speed -> ~+4% fatal crashes). Those two are weighted highest; the
# rest follow iRAP's pedestrian factsheet ordering (crossing > presence >
# exposure > obstruction > width > sight-lines), with lighting weighted to the
# confidence of this POC's signal (a weak daytime proxy), not to lighting's
# real-world importance at night. Sums to 100.
CRITERIA = [
    {
        "id": "speed_lanes",
        "name": "Speed / lane count",
        "source": "iRAP — from OSM road class, not this image",
        "weight": 22,
        "weight_rationale": "iRAP's master variable: operating speed is the single strongest "
            "predictor of pedestrian fatality risk (WHO 2004; Rosen & Sander 2009: +1% mean "
            "speed -> ~+4% fatal crashes). Weighted highest even though this POC can't assess "
            "it from one image (needs OSM speed limit/road class) -- always needs_review here, "
            "never fabricated as pass/fail; the weight records how much it would dominate once "
            "wired to real OSM data.",
    },
    {
        "id": "separation",
        "name": "Separation from fast traffic",
        "source": "iRAP",
        "weight": 20,
        "weight_rationale": "iRAP: physical separation (footpath + kerb/buffer/barrier) is the "
            "primary mechanism that offsets speed risk when speed can't be reduced -- second "
            "only to speed in the Star Rating logic.",
    },
    {
        "id": "safe_crossing",
        "name": "Safe crossing marking present",
        "source": "iRAP / IRC:103",
        "weight": 14,
        "weight_rationale": "iRAP's crossing factor: unsafe or absent crossings at desire lines "
            "are a major share of pedestrian deaths at junctions and mid-block, per the iRAP "
            "pedestrian factsheet.",
    },
    {
        "id": "footpath_present",
        "name": "Continuous footpath",
        "source": "IRC:103 / iRAP",
        "weight": 13,
        "weight_rationale": "IRC:103 / iRAP 'along' factor: the prerequisite for separation to "
            "mean anything -- no footpath forces pedestrians into the carriageway regardless of "
            "speed.",
    },
    {
        "id": "people_on_road",
        "name": "People not walking in carriageway",
        "source": "risk signal",
        "weight": 11,
        "weight_rationale": "A direct exposure signal, strongly correlated with footpath "
            "absence -- weighted just below the infrastructure criteria above it so the same "
            "underlying failure isn't counted twice, while still carrying enough weight to "
            "trigger the critical-fail cap below.",
    },
    {
        "id": "not_obstructed",
        "name": "Footpath not obstructed",
        "source": "IRC:103",
        "weight": 8,
        "weight_rationale": "IRC:103: an obstructed footpath functions like no footpath for the "
            "blocked segment, but partial obstruction is more a usability than a fatality "
            "factor, so it sits below footpath presence itself.",
    },
    {
        "id": "footpath_width",
        "name": "Adequate footpath width (proxy)",
        "source": "IRC:103 §6.1.5.2",
        "weight": 5,
        "weight_rationale": "IRC:103 §6.1.5.2: primarily a capacity/comfort (LOS) criterion -- a "
            "narrow but present, separated footpath is still far safer than none, so width is "
            "weighted lower than presence or separation.",
    },
    {
        "id": "sight_lines",
        "name": "Clear sight lines at crossing (vehicle clutter)",
        "source": "iRAP",
        "weight": 4,
        "weight_rationale": "iRAP's sight-distance factor: matters mainly at the crossing point "
            "itself, a narrower failure mode than general separation or crossing provision.",
    },
    {
        "id": "lighting",
        "name": "Lighting (street-light presence, daytime proxy)",
        "source": "IS 1944 — partial, needs night imagery",
        "weight": 3,
        "weight_rationale": "IS 1944 / iRAP: genuinely important at night, but this POC only has "
            "a weak daytime proxy (pole/light visibility, not lux) -- weighted to the confidence "
            "of this signal, not to lighting's real-world importance.",
    },
]
WEIGHT_BY_ID = {c["id"]: c["weight"] for c in CRITERIA}
assert sum(WEIGHT_BY_ID.values()) == 100

# POC cut-offs. Tuned so blackspot_* images read unsafe and good_* images read
# safe on the comparison set in input_images/ (see detection/README.md).
CUTOFFS = {
    "footpath_present": {"pass": 0.03, "fail": 0.01},       # sidewalk frac of lower-frame
    "footpath_width": {"pass": 0.07, "fail": 0.03},         # sidewalk frac (wider band = more width)
    "not_obstructed": {"pass": 0.15, "fail": 0.35},         # vehicle frac within the footpath column-zone
    "separation": {"pass": 0.01, "fail": 0.002},            # buffer-class frac of lower-frame
    "safe_crossing": {"pass": 0.0006},                      # crossing-marking frac, whole frame
    "people_on_road": {"pass": 0.01, "fail": 0.04},         # person frac within the road column-zone
    "lighting": {"pass": 0.0008},                           # street-light/pole frac, whole frame
    "sight_lines": {"pass": 0.25, "fail": 0.45},            # vehicle frac of lower-frame (clutter proxy)
}


def _band(value, pass_cut, fail_cut, higher_is_safer=True):
    """pass/fail/needs_review from a value against two cut-offs."""
    if higher_is_safer:
        if value >= pass_cut:
            return PASS
        if value <= fail_cut:
            return FAIL
        return NEEDS_REVIEW
    else:
        if value <= pass_cut:
            return PASS
        if value >= fail_cut:
            return FAIL
        return NEEDS_REVIEW


def apply_rulebook(signals: dict, road_class: str = CARRIAGEWAY) -> dict:
    """signals -> {criterion_id: {status, detail, value}}, plus score + band.

    `signals` is the dict produced by signals.compute_signals(). `road_class`
    gates criterion 6 (see CARRIAGEWAY/SHARED_SURFACE above) — defaults to
    the conservative "ordinary road" assumption when no context is supplied.
    """
    results = {}

    c = CUTOFFS["footpath_present"]
    v = signals["sidewalk_frac_lower"]
    results["footpath_present"] = {
        "status": _band(v, c["pass"], c["fail"]),
        "detail": f"sidewalk pixels = {v*100:.1f}% of lower frame",
        "value": v,
    }

    c = CUTOFFS["footpath_width"]
    v = signals["sidewalk_frac_lower"]
    results["footpath_width"] = {
        "status": _band(v, c["pass"], c["fail"]),
        "detail": f"sidewalk pixel share (width proxy) = {v*100:.1f}%",
        "value": v,
    }

    c = CUTOFFS["not_obstructed"]
    v = signals["vehicle_frac_on_footpath_zone"]
    if signals["sidewalk_frac_lower"] < CUTOFFS["footpath_present"]["fail"]:
        results["not_obstructed"] = {
            "status": NEEDS_REVIEW,
            "detail": "no footpath detected to assess obstruction on",
            "value": v,
        }
    else:
        results["not_obstructed"] = {
            "status": _band(v, c["pass"], c["fail"], higher_is_safer=False),
            "detail": f"vehicle pixels in footpath zone = {v*100:.1f}%",
            "value": v,
        }

    c = CUTOFFS["separation"]
    v = signals["buffer_frac_lower"]
    results["separation"] = {
        "status": _band(v, c["pass"], c["fail"]),
        "detail": f"kerb/buffer/vegetation pixels = {v*100:.1f}% of lower frame",
        "value": v,
    }

    c = CUTOFFS["safe_crossing"]
    v = signals["crossing_frac"]
    results["safe_crossing"] = {
        "status": PASS if v >= c["pass"] else NEEDS_REVIEW,
        "detail": (
            f"crossing-marking pixels = {v*100:.2f}% of frame"
            if v >= c["pass"]
            else "no crossing marking visible in this frame (may exist elsewhere)"
        ),
        "value": v,
    }

    c = CUTOFFS["people_on_road"]
    v = signals["person_frac_on_road_zone"]
    if road_class == SHARED_SURFACE:
        # Gated: on a pedestrian-priority/traffic-calmed surface, people on
        # the "road" pixels are the point of the design, not exposure to
        # traffic — without this gate a car-free street reads as dangerous
        # for the same reason it's actually safe.
        results["people_on_road"] = {
            "status": NEEDS_REVIEW,
            "detail": f"pedestrian pixels on carriageway = {v*100:.1f}% of road zone, "
                      f"but road_class={SHARED_SURFACE!r} (pedestrian-priority surface) — not scored as exposure",
            "value": v,
        }
    else:
        results["people_on_road"] = {
            "status": _band(v, c["pass"], c["fail"], higher_is_safer=False),
            "detail": f"pedestrian pixels on carriageway = {v*100:.1f}% of road zone",
            "value": v,
        }

    c = CUTOFFS["lighting"]
    v = signals["light_frac"]
    results["lighting"] = {
        "status": PASS if v >= c["pass"] else NEEDS_REVIEW,
        "detail": (
            f"street-light/pole pixels = {v*100:.2f}% of frame (daytime proxy — partial)"
        ),
        "value": v,
    }

    results["speed_lanes"] = {
        "status": NEEDS_REVIEW,
        "detail": "not assessable from a single image — needs OSM road class/speed limit",
        "value": None,
    }

    c = CUTOFFS["sight_lines"]
    v = signals["vehicle_frac_lower"]
    results["sight_lines"] = {
        "status": _band(v, c["pass"], c["fail"], higher_is_safer=False),
        "detail": f"vehicle clutter = {v*100:.1f}% of lower frame",
        "value": v,
    }

    score = sum(_VALUE[results[cid]["status"]] * w for cid, w in WEIGHT_BY_ID.items())

    if score >= 70:
        band = "Safe"
    elif score >= 40:
        band = "At-risk"
    else:
        band = "Unsafe"

    # Critical-fail cap (iRAP-style): pedestrians already forced into the
    # carriageway is the primary pedestrian-death mechanism, so it caps the
    # band regardless of what else passes — a stray median strip shouldn't
    # read as "Safe" when people are walking in traffic. Combined with no
    # footpath at all, that's as bad as this rulebook gets.
    if results["people_on_road"]["status"] == FAIL:
        if results["footpath_present"]["status"] == FAIL:
            band = "Unsafe"
        elif band == "Safe":
            band = "At-risk"

    return {"criteria": results, "score": round(score, 1), "band": band}
