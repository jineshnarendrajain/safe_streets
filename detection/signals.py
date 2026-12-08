"""Mapillary Vistas class map -> the aggregate-area signals the rulebook needs.

Classes per facebook/mask2former-swin-large-mapillary-vistas-semantic config
(65-class Mapillary Vistas v1.2 label set).
"""
import numpy as np

SIDEWALK = {15, 11, 9}        # Sidewalk, Pedestrian Area, Curb Cut
ROAD = {13, 14, 7}            # Road, Service Lane, Bike Lane
BUFFER = {2, 5, 4, 6, 30}     # Curb, Barrier, Guard Rail, Wall, Vegetation
CROSSING = {8, 23}            # Crosswalk - Plain, Lane Marking - Crosswalk
PERSON = {19, 20, 21, 22}     # Person, Bicyclist, Motorcyclist, Other Rider
VEHICLE = {55, 57, 52, 54, 56, 59, 60, 61}  # Car, Motorcycle, Bicycle, Bus, Caravan, Other, Trailer, Truck
LIGHT_POLE = {44, 48}         # Street Light, Traffic Light

LOWER_BAND_START = 0.35  # fraction of image height where the "walkable zone" starts


def _mask(cls_map, ids):
    return np.isin(cls_map, list(ids))


def _col_zone(mask_lower, min_col_frac=0.02):
    """Columns where `mask_lower` (rows x cols bool) is present often enough
    to count as that feature's "zone" — an aggregate-area column mask, not a
    per-pixel decision."""
    h = mask_lower.shape[0]
    col_counts = mask_lower.sum(axis=0)
    return col_counts >= max(1, int(h * min_col_frac))


def compute_signals(cls_map: np.ndarray) -> dict:
    h, w = cls_map.shape
    lower_start = int(h * LOWER_BAND_START)
    lower = cls_map[lower_start:, :]
    lower_n = lower.size

    sidewalk_lower = _mask(lower, SIDEWALK)
    road_lower = _mask(lower, ROAD)
    buffer_lower = _mask(lower, BUFFER)
    vehicle_lower = _mask(lower, VEHICLE)
    person_lower = _mask(lower, PERSON)

    sidewalk_frac_lower = sidewalk_lower.sum() / lower_n
    buffer_frac_lower = buffer_lower.sum() / lower_n
    vehicle_frac_lower = vehicle_lower.sum() / lower_n

    footpath_zone = _col_zone(sidewalk_lower)
    if footpath_zone.any():
        zone_n = footpath_zone.sum() * lower.shape[0]
        vehicle_frac_on_footpath_zone = vehicle_lower[:, footpath_zone].sum() / zone_n
    else:
        vehicle_frac_on_footpath_zone = 0.0

    road_zone = _col_zone(road_lower)
    if road_zone.any():
        zone_n = road_zone.sum() * lower.shape[0]
        person_frac_on_road_zone = person_lower[:, road_zone].sum() / zone_n
    else:
        person_frac_on_road_zone = 0.0

    # Crossing markings and street lights can sit further up the frame
    # (mid-distance), so judge those over the whole image, not just the
    # near-camera lower band.
    crossing_frac = _mask(cls_map, CROSSING).sum() / cls_map.size
    light_frac = _mask(cls_map, LIGHT_POLE).sum() / cls_map.size

    return {
        "sidewalk_frac_lower": float(sidewalk_frac_lower),
        "buffer_frac_lower": float(buffer_frac_lower),
        "vehicle_frac_lower": float(vehicle_frac_lower),
        "vehicle_frac_on_footpath_zone": float(vehicle_frac_on_footpath_zone),
        "person_frac_on_road_zone": float(person_frac_on_road_zone),
        "crossing_frac": float(crossing_frac),
        "light_frac": float(light_frac),
    }
