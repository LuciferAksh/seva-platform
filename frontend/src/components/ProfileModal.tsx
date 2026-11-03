import { useEffect, useState } from 'react';
import { Check, MapPin } from 'lucide-react';
import { createVolunteer } from '../api';
import { supabase } from '../auth';
import Modal from './Modal';
import HelpPreferences, { helpOptions, preferenceSkills } from './HelpPreferences';

export default function ProfileModal({ email, onClose, onSave }: {
  email: string; onClose: () => void; onSave: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [preferences, setPreferences] = useState<string[]>([]);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [locating, setLocating] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase?.auth.getSession().then(({ data }) => {
      if (!active) return;
      const metadata = data.session?.user.user_metadata;
      setName(typeof metadata?.display_name === 'string' ? metadata.display_name : '');
      const saved: unknown = metadata?.help_preferences;
      if (Array.isArray(saved)) setPreferences(helpOptions.filter(option => saved.includes(option.id)).map(option => option.id));
    });
    return () => { active = false; };
  }, []);
  function locate() {
    setError('');
    if (!navigator.geolocation) { setError('Location is unavailable. Enter coordinates below.'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(position => {
      setLat(String(position.coords.latitude)); setLng(String(position.coords.longitude)); setLocating(false);
    }, () => { setError('Could not access location. You can enter coordinates below.'); setLocating(false); }, { timeout: 15000 });
  }
  return <Modal title="Complete your volunteer profile." onClose={onClose}>
    <p className="modal-intro">Your email is verified. Add your response area so coordinators can find the right missions for you.</p>
    <form className="form-stack" onSubmit={async event => {
      event.preventDefault(); setBusy(true); setError('');
      const values = new FormData(event.currentTarget);
      try {
        if (!preferences.length) throw new Error('Choose at least one way to help.');
        const additional = String(values.get('skills') || '').split(',').map(skill => skill.trim()).filter(Boolean);
        await createVolunteer({
          email, name: name.trim(), locality: String(values.get('locality')).trim(),
          help_preferences: preferences, skills: [...new Set([...preferenceSkills(preferences), ...additional])],
          languages: String(values.get('languages')).split(',').map(language => language.trim()).filter(Boolean),
          lat: Number(lat), lng: Number(lng),
        });
        await onSave();
      } catch (error) { setError(error instanceof Error ? error.message : 'Could not save profile.'); }
      finally { setBusy(false); }
    }}>
      <label className="field">Name<input name="name" required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className="field">City or locality<input name="locality" required maxLength={120} placeholder="Your usual response area" /></label>
      <HelpPreferences value={preferences} onChange={setPreferences} />
      <label className="field">Additional skills or qualifications (optional)<input name="skills" maxLength={300} placeholder="For example: first-aid, driving, nursing" /></label>
      <label className="field">Languages<input name="languages" required maxLength={200} placeholder="English, Tamil" /></label>
      <button type="button" className="button secondary" disabled={locating} onClick={locate}><MapPin size={16} />{locating ? 'Finding your location…' : 'Use my current location'}</button>
      <p className="hint">Your location helps coordinators match nearby missions. You can also enter coordinates for your response area.</p>
      <div className="form-grid">
        <label className="field">Latitude<input name="lat" type="number" step="any" min="-90" max="90" required value={lat} onChange={event => setLat(event.target.value)} /></label>
        <label className="field">Longitude<input name="lng" type="number" step="any" min="-180" max="180" required value={lng} onChange={event => setLng(event.target.value)} /></label>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      <button className="button primary full" disabled={busy}>{busy ? 'Saving…' : 'Join the response network'}<Check size={16} /></button>
    </form>
  </Modal>;
}
