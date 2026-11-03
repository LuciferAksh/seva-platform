export const helpOptions = [
  { id: 'water', label: 'Clean water', skills: ['distribution'] },
  { id: 'food', label: 'Food & essentials', skills: ['distribution'] },
  { id: 'medical', label: 'Medicine & medical logistics', skills: ['medical-logistics'] },
  { id: 'emergency', label: 'Emergency support', skills: ['emergency-support'] },
  { id: 'shelter', label: 'Shelter', skills: ['logistics'] },
  { id: 'education', label: 'Education & care', skills: ['teaching'] },
  { id: 'logistics', label: 'Transport & coordination', skills: ['logistics', 'coordination'] },
] as const;

export function preferenceSkills(preferences: string[]) {
  return [...new Set(helpOptions.filter(option => preferences.includes(option.id)).flatMap(option => [...option.skills]))];
}

export default function HelpPreferences({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  return <fieldset className="help-preferences">
    <legend>How would you like to help?</legend>
    <p className="hint">Choose one or more areas. Medical and emergency roles depend on your training and coordinator approval.</p>
    <div className="help-preference-options">{helpOptions.map(option => <label key={option.id}>
      <input type="checkbox" checked={value.includes(option.id)} onChange={event => onChange(event.target.checked ? [...value, option.id] : value.filter(id => id !== option.id))} />
      <span>{option.label}</span>
    </label>)}</div>
  </fieldset>;
}
