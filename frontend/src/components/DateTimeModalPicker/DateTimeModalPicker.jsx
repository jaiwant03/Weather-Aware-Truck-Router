import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import styles from './DateTimeModalPicker.module.css';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MINUTE_OPTIONS = ['00', '15', '30', '45'];

function parseLocalValue(val) {
  const dt = val ? new Date(val) : new Date();
  if (Number.isNaN(dt.getTime())) return new Date();
  return dt;
}

function toLocalInputString(dt) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
    dt.getHours()
  )}:${pad(dt.getMinutes())}`;
}

export default function DateTimeModalPicker({ id, value, onChange, error }) {
  const [open, setOpen] = useState(false);

  const committedDate = useMemo(() => parseLocalValue(value), [value]);
  const [draftDate, setDraftDate] = useState(committedDate);
  const [viewYear, setViewYear] = useState(committedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(committedDate.getMonth());

  const openModal = () => {
    const base = parseLocalValue(value);
    setDraftDate(base);
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    setOpen(true);
  };

  const displayLabel = useMemo(() => {
    if (!value) return 'Select departure date & time';
    return committedDate.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [value, committedDate]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDayOfMonth; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(d);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const hours24 = draftDate.getHours();
  const isPm = hours24 >= 12;
  const hour12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minuteStr = String(Math.floor(draftDate.getMinutes() / 15) * 15).padStart(2, '0');

  const updateDay = (day) => {
    const next = new Date(draftDate);
    next.setFullYear(viewYear, viewMonth, day);
    setDraftDate(next);
  };

  const updateHour12 = (h12) => {
    const next = new Date(draftDate);
    const next24 = isPm ? (h12 === 12 ? 12 : h12 + 12) : h12 === 12 ? 0 : h12;
    next.setHours(next24);
    setDraftDate(next);
  };

  const updateMinute = (minStr) => {
    const next = new Date(draftDate);
    next.setMinutes(Number(minStr), 0, 0);
    setDraftDate(next);
  };

  const toggleAmPm = (targetPm) => {
    const next = new Date(draftDate);
    if (targetPm && hours24 < 12) next.setHours(hours24 + 12);
    if (!targetPm && hours24 >= 12) next.setHours(hours24 - 12);
    setDraftDate(next);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleApply = () => {
    onChange(toLocalInputString(draftDate));
    setOpen(false);
  };

  const handleSetSoon = () => {
    const next = new Date();
    next.setMinutes(0, 0, 0);
    next.setHours(next.getHours() + 1);
    setDraftDate(next);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <>
      <button
        id={id}
        type="button"
        className={`${styles.trigger} ${error ? styles.triggerError : ''}`}
        onClick={openModal}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Calendar size={16} className={styles.triggerIcon} />
        <span className={styles.triggerText}>{displayLabel}</span>
      </button>

      {open && (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Select Departure Date and Time"
          onClick={() => setOpen(false)}
        >
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <h3>Schedule Departure</h3>
                <p>Select departure date and local time</p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setOpen(false)}
                aria-label="Close schedule picker"
              >
                <X size={18} />
              </button>
            </div>

            <div className={styles.modalBody}>
              {/* Calendar Section */}
              <div className={styles.calendarBox}>
                <div className={styles.monthNav}>
                  <button
                    type="button"
                    className={styles.navBtn}
                    onClick={handlePrevMonth}
                    aria-label="Previous month"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <strong>{monthLabel}</strong>
                  <button
                    type="button"
                    className={styles.navBtn}
                    onClick={handleNextMonth}
                    aria-label="Next month"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>

                <div className={styles.weekdays}>
                  {WEEKDAYS.map((w) => (
                    <span key={w}>{w}</span>
                  ))}
                </div>

                <div className={styles.daysGrid}>
                  {calendarDays.map((day, idx) => {
                    if (day === null) {
                      return <span key={`empty-${idx}`} />;
                    }
                    const isSelected =
                      draftDate.getFullYear() === viewYear &&
                      draftDate.getMonth() === viewMonth &&
                      draftDate.getDate() === day;
                    return (
                      <button
                        key={day}
                        type="button"
                        className={`${styles.dayBtn} ${isSelected ? styles.daySelected : ''}`}
                        onClick={() => updateDay(day)}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Section */}
              <div className={styles.timeBox}>
                <div className={styles.timeTitle}>
                  <Clock size={14} />
                  <span>Departure Time</span>
                </div>

                <div className={styles.ampmRow}>
                  <button
                    type="button"
                    className={`${styles.ampmBtn} ${!isPm ? styles.ampmActive : ''}`}
                    onClick={() => toggleAmPm(false)}
                  >
                    AM
                  </button>
                  <button
                    type="button"
                    className={`${styles.ampmBtn} ${isPm ? styles.ampmActive : ''}`}
                    onClick={() => toggleAmPm(true)}
                  >
                    PM
                  </button>
                </div>

                <div className={styles.subLabel}>Hour</div>
                <div className={styles.hoursGrid}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => (
                    <button
                      key={h}
                      type="button"
                      className={`${styles.timeBtn} ${hour12 === h ? styles.timeBtnActive : ''}`}
                      onClick={() => updateHour12(h)}
                    >
                      {String(h).padStart(2, '0')}
                    </button>
                  ))}
                </div>

                <div className={styles.subLabel}>Minute</div>
                <div className={styles.minsGrid}>
                  {MINUTE_OPTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`${styles.timeBtn} ${minuteStr === m ? styles.timeBtnActive : ''}`}
                      onClick={() => updateMinute(m)}
                    >
                      :{m}
                    </button>
                  ))}
                </div>

                <button type="button" className={styles.soonBtn} onClick={handleSetSoon}>
                  Set to Next Hour
                </button>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <button type="button" className={styles.cancelBtn} onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className={styles.applyBtn} onClick={handleApply}>
                Apply Schedule
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
