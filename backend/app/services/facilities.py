"""On-demand OSM lookup. Never substitute invented facilities for an outage."""
from functools import lru_cache
import logging
import math
import time
import httpx
from fastapi import HTTPException
from ..matching import haversine_km

logger = logging.getLogger(__name__)
ENDPOINTS = (
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass-api.de/api/interpreter',
)
RADIUS_METERS = 5000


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
    raise HTTPException(503, 'Facility directory is temporarily unavailable. Try again or use the map searches below.')


def nearby_facilities(lat, lng):
    items = _lookup(round(lat, 2), round(lng, 2), int(time.time() // 3600))
    ranked = [dict(item, distance_meters=round(haversine_km(lat, lng, item['lat'], item['lng']) * 1000)) for item in items]
    ranked = sorted((item for item in ranked if item['distance_meters'] <= RADIUS_METERS), key=lambda item: item['distance_meters'])
    # Keep hospitals visible even when many nearer pharmacies are mapped.
    return sorted([item for kind in ('hospital', 'clinic', 'pharmacy')
                   for item in [r for r in ranked if r['kind'] == kind][:3]], key=lambda item: item['distance_meters'])
