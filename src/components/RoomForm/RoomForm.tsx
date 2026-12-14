import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import type { Room } from '../../types';
import {
  MAX_ROOMS,
  ROOM_TYPES,
  ROOM_TYPE_LABELS,
  applyChange,
  createDraft,
  draftArea,
  formatNumber,
  nextRoomType,
  recalculate,
  toRoom,
  validateDraft,
} from './roomDraft';
import type { DraftField, Mode, RoomDraft } from './roomDraft';
import styles from './RoomForm.module.scss';

export interface RoomFormProps {
  onGenerate: (rooms: Room[]) => void;
}

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'room', label: 'Кімната' },
  { mode: 'apartment', label: 'Квартира' },
];

const FIELDS: { field: DraftField; label: string }[] = [
  { field: 'width', label: 'Ширина, м' },
  { field: 'length', label: 'Довжина, м' },
  { field: 'area', label: 'Площа, м²' },
];

export default function RoomForm({ onGenerate }: RoomFormProps) {
  const formId = useId();
  const [mode, setMode] = useState<Mode>('room');
  const [drafts, setDrafts] = useState<RoomDraft[]>(() => [
    createDraft('living', 1),
  ]);
  const [nextNumber, setNextNumber] = useState(2);
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);

  const visibleDrafts = mode === 'room' ? drafts.slice(0, 1) : drafts;
  const totalArea = visibleDrafts.reduce(
    (sum, draft) => sum + (draftArea(draft) ?? 0),
    0,
  );

  const inputId = (key: string, field: DraftField | 'type') =>
    `${formId}-${key}-${field}`;

  function changeType(key: string, value: string) {
    const type = ROOM_TYPES.find((roomType) => roomType === value);
    if (!type) {
      return;
    }
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, type } : draft)),
    );
  }

  function changeField(key: string, field: DraftField, value: string) {
    setDrafts((current) =>
      current.map((draft) =>
        draft.key === key ? applyChange(draft, field, value) : draft,
      ),
    );
  }

  function leaveField(key: string, field: DraftField) {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? recalculate(draft) : draft)),
    );
    setTouched((current) => new Set(current).add(`${key}.${field}`));
  }

  function addRoom() {
    setDrafts((current) => [
      ...current,
      createDraft(nextRoomType(current), nextNumber),
    ]);
    setNextNumber((number) => number + 1);
  }

  function removeRoom(key: string) {
    setDrafts((current) => current.filter((draft) => draft.key !== key));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const recalculated = drafts.map(recalculate);
    setDrafts(recalculated);
    setSubmitted(true);

    const active = mode === 'room' ? recalculated.slice(0, 1) : recalculated;
    for (const draft of active) {
      const errors = validateDraft(draft);
      const invalid = FIELDS.find(({ field }) => errors[field]);
      if (invalid) {
        document.getElementById(inputId(draft.key, invalid.field))?.focus();
        return;
      }
    }
    onGenerate(active.map(toRoom));
  }

  return (
    <form className={styles.roomForm} onSubmit={handleSubmit} noValidate>
      <fieldset className={styles.modeSwitch}>
        <legend className={styles.legend}>Що плануємо</legend>
        <div className={styles.segmented}>
          {MODES.map(({ mode: value, label }) => (
            <label key={value} className={styles.segment}>
              <input
                type="radio"
                name={`${formId}-mode`}
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className={styles.hint}>
        Введіть ширину й довжину або тільки площу: решту форма порахує сама.
      </p>

      <ol className={styles.roomList}>
        {visibleDrafts.map((draft, index) => {
          const errors = validateDraft(draft);
          const headingId = inputId(draft.key, 'type') + '-heading';
          const heading =
            mode === 'apartment' ? `Кімната ${index + 1}` : 'Розміри кімнати';

          return (
            <li key={draft.key} className={styles.roomCard}>
              <div className={styles.roomHeader}>
                <h3 id={headingId} className={styles.roomTitle}>
                  {heading}
                </h3>
                {mode === 'apartment' && drafts.length > 1 && (
                  <button
                    type="button"
                    className={styles.removeButton}
                    aria-label={`Видалити кімнату ${index + 1}`}
                    onClick={() => removeRoom(draft.key)}
                  >
                    Видалити
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-labelledby={headingId}
                className={styles.roomFields}
              >
                <div className={styles.field}>
                  <label htmlFor={inputId(draft.key, 'type')}>
                    Тип кімнати
                  </label>
                  <select
                    id={inputId(draft.key, 'type')}
                    value={draft.type}
                    onChange={(event) =>
                      changeType(draft.key, event.target.value)
                    }
                  >
                    {ROOM_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {ROOM_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.sizeFields}>
                  {FIELDS.map(({ field, label }) => {
                    const id = inputId(draft.key, field);
                    const error =
                      submitted || touched.has(`${draft.key}.${field}`)
                        ? errors[field]
                        : undefined;
                    return (
                      <div key={field} className={styles.field}>
                        <label htmlFor={id}>{label}</label>
                        <input
                          id={id}
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          value={draft[field]}
                          aria-invalid={error ? true : undefined}
                          aria-describedby={error ? `${id}-error` : undefined}
                          onChange={(event) =>
                            changeField(draft.key, field, event.target.value)
                          }
                          onBlur={() => leaveField(draft.key, field)}
                        />
                        {error && (
                          <p id={`${id}-error`} className={styles.error}>
                            {error}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {mode === 'apartment' && (
        <div className={styles.apartmentActions}>
          {drafts.length < MAX_ROOMS ? (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={addRoom}
            >
              Додати кімнату
            </button>
          ) : (
            <p className={styles.hint}>
              У квартирі може бути до {MAX_ROOMS} кімнат.
            </p>
          )}
          <p className={styles.total}>
            Загальна площа: <strong>{formatNumber(totalArea)} м²</strong>
          </p>
        </div>
      )}

      <button type="submit" className={styles.primaryButton}>
        Згенерувати план
      </button>
    </form>
  );
}
