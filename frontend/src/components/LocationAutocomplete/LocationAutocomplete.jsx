import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Loader2, X } from 'lucide-react';
import { searchPlaces, extractApiError } from '../../api/client';
import styles from './LocationAutocomplete.module.css';

export default function LocationAutocomplete({
  id,
  label,
  placeholder,
  value,
  onChange,
  onSelect,
  error,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lookupError, setLookupError] = useState(null);
  const containerRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleInputChange = (e) => {
    const next = e.target.value;
    onChange(next);
    setLookupError(null);

    if (timerRef.current) clearTimeout(timerRef.current);
    if (next.trim().length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }

    timerRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const results = await searchPlaces(next.trim(), 5);
        setSuggestions(results);
        setOpen(true);
      } catch (err) {
        setLookupError(extractApiError(err, 'Autocomplete unavailable'));
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 300);
  };

  const handleChoose = (item) => {
    onSelect({
      name: item.place_name,
      coordinates: item.coordinates,
    });
    setOpen(false);
    setSuggestions([]);
  };

  const handleClear = () => {
    onChange('');
    onSelect({ name: '', coordinates: null });
    setSuggestions([]);
    setOpen(false);
  };

  return (
    <div className={styles.field} ref={containerRef}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.inputWrap}>
        <MapPin size={16} className={styles.iconLeft} aria-hidden="true" />
        <input
          id={id}
          type="text"
          className={`${styles.input} ${error ? styles.inputError : ''}`}
          placeholder={placeholder}
          value={value}
          onChange={handleInputChange}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          autoComplete="off"
          aria-invalid={Boolean(error)}
        />
        {loading && <Loader2 size={15} className={styles.spinner} aria-label="Searching" />}
        {!loading && value && (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={handleClear}
            aria-label={`Clear ${label}`}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && suggestions.length > 0 && (
        <ul className={styles.dropdown} role="listbox" aria-label={`${label} suggestions`}>
          {suggestions.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={styles.option}
                onClick={() => handleChoose(item)}
              >
                <span className={styles.optionTitle}>{item.text}</span>
                <span className={styles.optionSub}>{item.place_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {lookupError && <div className={styles.hintError}>{lookupError}</div>}
      {error && <div className={styles.errorText}>{error}</div>}
    </div>
  );
}
