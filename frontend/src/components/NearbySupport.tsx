import { useState } from 'react';
import { ArrowUpRight, MapPin } from 'lucide-react';
import { fetchFacilities } from '../api';
import type { Coordinates, NearbyFacility } from '../types';

export default function NearbySupport({ needId, coords }: { needId: string; coords: Coordinates }) {
  const [facilities, setFacilities] = useState<NearbyFacility[] | null>(null);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState('');
  async function lookup() {
    setFinding(true); setError('');
    try { setFacilities(await fetchFacilities(needId)); }
    catch (e) { setError(e instanceof Error ? e.message : 'The facility directory could not be reached. Use a map search below.'); }
    finally { setFinding(false); }
  }
  // Only send the coarse area to an external map after a deliberate link click.
  const area = `${coords.lat.toFixed(2)},${coords.lng.toFixed(2)}`;
  return <section className="detail-section facilities-section" aria-label="Nearby medical support">
    <button className="text-button" disabled={finding} onClick={() => void lookup()}><MapPin size={14} />{finding ? 'Looking up support…' : facilities || error ? 'Retry nearby facility lookup' : 'Find nearby hospitals & pharmacies'}</button>
    <p className="hint">OpenStreetMap directory within 5 km of the report pin. Distances are straight-line estimates; confirm opening hours and services locally.</p>
    <div aria-live="polite" aria-busy={finding}>
      {error && <p className="warning-note">{error}</p>}
      {facilities && <div className="facility-results">{facilities.length ? facilities.map((facility, i) => <a key={`${facility.name}-${i}`} href={`https://www.google.com/maps/dir/?api=1&destination=${facility.lat},${facility.lng}`} target="_blank" rel="noreferrer">
        <span><strong>{facility.name}</strong><small>{facility.kind || 'Medical facility'}{facility.distance_meters !== undefined ? ` · ${(facility.distance_meters / 1000).toFixed(1)} km` : ''}{facility.address ? ` · ${facility.address}` : ''}</small></span><ArrowUpRight size={15} />
      </a>) : <p className="hint">No named facilities were mapped within 5 km. This does not mean no services exist. Try a map search.</p>}</div>}
    </div>
    <div className="facility-search-links">{['Hospitals', 'Pharmacies', 'Emergency departments'].map(label => <a key={label} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${label} near ${area}`)}`} target="_blank" rel="noreferrer">Search {label.toLowerCase()} on maps<ArrowUpRight size={13} /></a>)}</div>
    <p className="hint">Map searches open an external directory. Seva does not contact facilities or dispatch emergency services.</p>
  </section>;
}
