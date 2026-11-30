"""On-demand OSM lookup. Never substitute invented facilities for an outage."""
from functools import lru_cache
import logging
import math
import os
import time
from threading import Lock
import httpx
from fastapi import HTTPException
from ..matching import haversine_km

logger = logging.getLogger(__name__)
ENDPOINTS = (
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass-api.de/api/interpreter',
)
RADIUS_METERS = 5000
_search_lock = Lock()
_last_search = 0.0


def _hospital_search(lat, lng):
    """Limited best-match search, never a complete POI download.

    Single-instance global 1 request/second limit; enclosing cache is hourly.
    Operator can disable/switch the provider through NOMINATIM_SEARCH_URL.
    """
    global _last_search
    url = os.getenv('NOMINATIM_SEARCH_URL', 'https://nominatim.openstreetmap.org/search')
    if not url:
        raise ValueError('Hospital search disabled')
    dy = 6000 / 111320
    dx = min(180, dy / max(.01, math.cos(math.radians(lat))))
    with _search_lock:
        pause = 1.05 - (time.monotonic() - _last_search)
        if pause > 0:
            time.sleep(pause)
        _last_search = time.monotonic()
        response = httpx.get(url, params={
            'amenity': 'hospital', 'format': 'jsonv2', 'limit': 10, 'bounded': 1,
            'viewbox': f'{max(-180,lng-dx)},{min(90,lat+dy)},{min(180,lng+dx)},{max(-90,lat-dy)}',
        }, headers={'User-Agent': 'SevaCommunityCoordination/0.3 (https://seva-community-demo.onrender.com)'},
            timeout=httpx.Timeout(8, connect=3))
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, list):
        raise ValueError('Invalid hospital search response')
    items = []
    for place in payload:
        try:
            y, x = float(place['lat']), float(place['lon'])
        except (KeyError, TypeError, ValueError):
            continue
        if not math.isfinite(y) or not math.isfinite(x) or not -90 <= y <= 90 or not -180 <= x <= 180:
            continue
        if place.get('name'):
            items.append({'name': str(place['name'])[:200], 'lat': y, 'lng': x,
                          'kind': 'hospital', 'source': 'nominatim', 'address': None})
    return items


@lru_cache(maxsize=128)
def _lookup(lat, lng, window):
    # Rounding moves the centre by ~800 m. Expand, then filter against actual GPS.
    query = (f'[out:json][timeout:8];('
             f'nwr(around:6000,{lat},{lng})["amenity"~"^(hospital|clinic|pharmacy)$"];'
             f'nwr(around:6000,{lat},{lng})["healthcare"~"^(hospital|clinic|pharmacy)$"];'
             ');out center tags;')
    for endpoint in ENDPOINTS:
        try:
            response = httpx.get(endpoint, params={'data': query}, headers={
                'User-Agent': 'SevaCommunityCoordination/0.3', 'Accept': 'application/json',
            }, timeout=httpx.Timeout(10, connect=3))
            response.raise_for_status()
            payload = response.json()
            # Overpass can return HTTP 200 with a runtime-error remark.
            if not isinstance(payload, dict) or payload.get('remark') or not isinstance(payload.get('elements'), list):
                raise ValueError('Incomplete Overpass response')
            items, seen = [], set()
            for item in payload['elements']:
                tags = item.get('tags', {})
                point = item.get('center', item)
                kind = tags.get('amenity') or tags.get('healthcare')
                name = tags.get('name') or tags.get('name:en')
                if not name or kind not in {'hospital', 'clinic', 'pharmacy'}:
                    continue
                try:
                    y, x = float(point['lat']), float(point['lon'])
                except (KeyError, TypeError, ValueError):
                    continue
                if not math.isfinite(y) or not math.isfinite(x) or not -90 <= y <= 90 or not -180 <= x <= 180:
                    continue
                key = (str(name).casefold(), round(y, 4), round(x, 4))
                if key in seen:
                    continue
                seen.add(key)
                address = ' '.join(str(tags[k]) for k in ('addr:housenumber', 'addr:street', 'addr:city') if tags.get(k))
                items.append({'name': str(name)[:200], 'lat': y, 'lng': x,
                              'kind': kind, 'address': address[:200] or None})
            return items
        except (httpx.HTTPError, ValueError, TypeError):
            logger.warning('Facility provider unavailable: %s', endpoint)
    try:
        return _hospital_search(lat, lng)
    except (httpx.HTTPError, ValueError, TypeError):
        logger.warning('Hospital search fallback unavailable')
    raise HTTPException(503, 'Facility directory is temporarily unavailable. Try again or use the map searches below.')


def nearby_facilities(lat, lng):
    items = _lookup(round(lat, 2), round(lng, 2), int(time.time() // 3600))
    ranked = [dict(item, distance_meters=round(haversine_km(lat, lng, item['lat'], item['lng']) * 1000)) for item in items]
    ranked = sorted((item for item in ranked if item['distance_meters'] <= RADIUS_METERS), key=lambda item: item['distance_meters'])
    unique = []
    for item in ranked:
        # Some hospitals are mapped as both a building and a separate POI.
        if any(item['kind'] == other['kind']
               and item['name'].split()[0].casefold() == other['name'].split()[0].casefold()
               and haversine_km(item['lat'], item['lng'], other['lat'], other['lng']) < .02 for other in unique):
            continue
        unique.append(item)
    # Keep hospitals visible even when many nearer pharmacies are mapped.
    return sorted([item for kind in ('hospital', 'clinic', 'pharmacy')
                   for item in [r for r in unique if r['kind'] == kind][:3]], key=lambda item: item['distance_meters'])
