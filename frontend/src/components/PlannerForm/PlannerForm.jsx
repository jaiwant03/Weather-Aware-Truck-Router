import React, { useState } from 'react';
import { Navigation, Loader2, AlertCircle } from 'lucide-react';
import LocationAutocomplete from '../LocationAutocomplete/LocationAutocomplete';
import styles from './PlannerForm.module.css';

function defaultDepartureLocal() {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  now.setHours(now.getHours() + 1);
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
}

export default function PlannerForm({ onSubmit, loading, apiError, compact = false }) {
  const [originName, setOriginName] = useState('');
  const [originCoords, setOriginCoords] = useState(null);
  const [destName, setDestName] = useState('');
  const [destCoords, setDestCoords] = useState(null);
  const [departureLocal, setDepartureLocal] = useState(defaultDepartureLocal);
  const [loadWeight, setLoadWeight] = useState('35000');
  const [intervalMiles, setIntervalMiles] = useState(25);
  const [errors, setErrors] = useState({});

  const validate = () => {
    const nextErrors = {};
    if (!originName.trim() || originName.trim().length < 2) {
      nextErrors.origin = 'Enter a valid origin city or address.';
    }
    if (!destName.trim() || destName.trim().length < 2) {
      nextErrors.destination = 'Enter a valid destination city or address.';
    }
    if (
      originName.trim() &&
      destName.trim() &&
      originName.trim().toLowerCase() === destName.trim().toLowerCase()
    ) {
      nextErrors.destination = 'Destination must differ from origin.';
    }
    if (!departureLocal) {
      nextErrors.departure = 'Select departure date and time.';
    }
    const weightNum = Number(loadWeight);
    if (!loadWeight || Number.isNaN(weightNum) || weightNum < 1000 || weightNum > 160000) {
      nextErrors.loadWeight = 'Load weight must be between 1,000 and 160,000 lb.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const depIso = new Date(departureLocal).toISOString();
    onSubmit({
      origin_name: originName.trim(),
      origin_coordinates: originCoords,
      destination_name: destName.trim(),
      destination_coordinates: destCoords,
      departure_time: depIso,
      load_weight_lb: Number(loadWeight),
      sampling_interval_miles: Number(intervalMiles),
    });
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={`${styles.grid} ${compact ? styles.gridCompact : ''}`}>
        <LocationAutocomplete
          id="origin-input"
          label="Origin"
          placeholder="e.g., Chicago, IL"
          value={originName}
          onChange={(val) => {
            setOriginName(val);
            setOriginCoords(null);
          }}
          onSelect={({ name, coordinates }) => {
            setOriginName(name);
            setOriginCoords(coordinates);
          }}
          error={errors.origin}
        />

        <LocationAutocomplete
          id="destination-input"
          label="Destination"
          placeholder="e.g., Denver, CO"
          value={destName}
          onChange={(val) => {
            setDestName(val);
            setDestCoords(null);
          }}
          onSelect={({ name, coordinates }) => {
            setDestName(name);
            setDestCoords(coordinates);
          }}
          error={errors.destination}
        />

        <div className={styles.field}>
          <label className={styles.label} htmlFor="departure-input">
            Departure Date &amp; Time
          </label>
          <input
            id="departure-input"
            type="datetime-local"
            className={`${styles.input} ${errors.departure ? styles.inputError : ''}`}
            value={departureLocal}
            onChange={(e) => setDepartureLocal(e.target.value)}
          />
          {errors.departure && <div className={styles.errorText}>{errors.departure}</div>}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="weight-input">
            Truck Load Weight (lb)
          </label>
          <input
            id="weight-input"
            type="number"
            min="1000"
            max="160000"
            step="500"
            className={`${styles.input} ${errors.loadWeight ? styles.inputError : ''}`}
            value={loadWeight}
            onChange={(e) => setLoadWeight(e.target.value)}
          />
          {errors.loadWeight && <div className={styles.errorText}>{errors.loadWeight}</div>}
        </div>

        <div className={styles.field}>
          <span className={styles.label}>Checkpoint Sampling Interval</span>
          <div className={styles.intervalGroup} role="radiogroup" aria-label="Sampling interval">
            {[10, 25, 50].map((val) => (
              <button
                key={val}
                type="button"
                className={`${styles.intervalBtn} ${
                  intervalMiles === val ? styles.intervalBtnActive : ''
                }`}
                onClick={() => setIntervalMiles(val)}
                aria-pressed={intervalMiles === val}
              >
                {val} mi
              </button>
            ))}
          </div>
        </div>
      </div>

      {apiError && (
        <div className={styles.apiError} role="alert">
          <AlertCircle size={16} />
          <span>{apiError}</span>
        </div>
      )}

      <div className={styles.actions}>
        <button type="submit" className={styles.submitBtn} disabled={loading}>
          {loading ? (
            <>
              <Loader2 size={16} className={styles.spin} />
              <span>Analyzing Routes &amp; Weather...</span>
            </>
          ) : (
            <>
              <Navigation size={16} />
              <span>Generate Routes</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
