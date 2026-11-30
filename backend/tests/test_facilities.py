"""Facility provider boundaries: deterministic, no public-server load."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
import httpx
from fastapi import HTTPException

sys.path.insert(0, str(Path('backend').resolve()))
from app.services.facilities import _lookup, nearby_facilities


class FacilitiesBoundary(unittest.TestCase):
    def setUp(self):
        _lookup.cache_clear()

    def response(self, payload, status=200):
        return httpx.Response(status, json=payload, request=httpx.Request('GET', 'https://provider.example'))

    def test_provider_failure_retries_and_success_is_cached(self):
        item = {'tags': {'name': 'QA hospital', 'amenity': 'hospital'}, 'center': {'lat': 28.46, 'lon': 77.51}}
        with patch('app.services.facilities.httpx.get', side_effect=[self.response({}, 503), self.response({'elements': [item]})]) as call:
            first = nearby_facilities(28.458, 77.507)
            self.assertEqual(first, nearby_facilities(28.458, 77.507))
        self.assertEqual(call.call_count, 2)
        self.assertEqual(first[0]['kind'], 'hospital')
        self.assertGreater(first[0]['distance_meters'], 0)
        self.assertIn('28.46,77.51', call.call_args.kwargs['params']['data'])
        self.assertNotIn('28.458', call.call_args.kwargs['params']['data'])

    def test_runtime_error_is_not_an_empty_success_and_failures_can_retry(self):
        with patch('app.services.facilities.httpx.get', return_value=self.response({'elements': [], 'remark': 'runtime error'})) as call, patch('app.services.facilities._hospital_search', side_effect=ValueError):
            for _ in range(2):
                with self.assertRaises(HTTPException) as caught:
                    nearby_facilities(28.46, 77.51)
                self.assertEqual(caught.exception.status_code, 503)
        self.assertEqual(call.call_count, 4)

    def test_hospital_search_fallback_is_labelled_and_cached(self):
        places = [{'name': 'QA hospital', 'lat': '28.46', 'lon': '77.51'}]
        with patch('app.services.facilities.httpx.get', side_effect=[self.response({},503), self.response({},503), self.response(places)]) as call:
            result = nearby_facilities(28.46,77.51)
            self.assertEqual(result,nearby_facilities(28.46,77.51))
        self.assertEqual(call.call_count,3)
        self.assertEqual(result[0]['source'],'nominatim')

    def test_nearest_of_each_kind_and_radius_filter(self):
        items = [{'name': f'Pharmacy {i}', 'kind': 'pharmacy', 'lat': 28.46 + i / 10000, 'lng': 77.51} for i in range(6)]
        items += [{'name': 'Hospital', 'kind': 'hospital', 'lat': 28.47, 'lng': 77.51},
                  {'name': 'Too far', 'kind': 'hospital', 'lat': 29, 'lng': 77.51}]
        with patch('app.services.facilities._lookup', return_value=items):
            result = nearby_facilities(28.46, 77.51)
        self.assertEqual(len(result), 4)
        self.assertIn('Hospital', [r['name'] for r in result])
        self.assertNotIn('Too far', [r['name'] for r in result])
        self.assertEqual(result, sorted(result, key=lambda r: r['distance_meters']))

    def test_healthcare_tags_deduplication_and_bad_coordinates(self):
        item = {'tags': {'name:en': 'QA clinic', 'healthcare': 'clinic'}, 'lat': 28.46, 'lon': 77.51}
        invalid = {'tags': {'name': 'Invalid', 'amenity': 'hospital'}, 'lat': 'NaN', 'lon': 0}
        with patch('app.services.facilities.httpx.get', return_value=self.response({'elements': [item, item, invalid]})):
            self.assertEqual(len(nearby_facilities(28.46, 77.51)), 1)

    def test_empty_directory_is_success(self):
        with patch('app.services.facilities.httpx.get', return_value=self.response({'elements': []})) as call:
            self.assertEqual(nearby_facilities(28.46, 77.51), [])
        self.assertEqual(call.call_count, 1)

    def test_duplicate_hospital_building_and_poi_do_not_use_two_slots(self):
        items = [{'name': 'Yatharth Hospital', 'kind': 'hospital', 'lat': 28.45166, 'lng': 77.50964},
                 {'name': 'Yatharth Wellness Hospital', 'kind': 'hospital', 'lat': 28.45171, 'lng': 77.50966},
                 {'name': 'Separate Hospital', 'kind': 'hospital', 'lat': 28.46, 'lng': 77.51}]
        with patch('app.services.facilities._lookup', return_value=items):
            self.assertEqual(len(nearby_facilities(28.46, 77.51)),2)
