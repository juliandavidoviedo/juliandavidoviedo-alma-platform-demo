import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { api } from '../../../lib/api';
import type { EnrollmentCandidate } from '../../../lib/api';
import { Button } from '../../../components/ui/Button';
import { Field, Notice } from '../../../components/mvp/shared';
import { INPUT_CLASS, errorText } from '../../../components/mvp/labels';

/** Find a student by cédula (`enrollment.search`). Used by every Gestión panel that needs a studentId. */
export function StudentLookup({
  onResult,
  label = 'Cédula del estudiante',
}: {
  onResult: (candidate: EnrollmentCandidate | null) => void;
  label?: string;
}) {
  const [doc, setDoc] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    const clean = doc.replace(/\D/g, '');
    if (!clean) return;
    setSearching(true);
    setError(null);
    onResult(null);
    try {
      onResult(await api.enrollment.search(clean));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSearching(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field label={label}>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={doc}
              onChange={(e) => setDoc(e.target.value)}
              className={INPUT_CLASS}
            />
          </Field>
        </div>
        <Button type="submit" variant="secondary" disabled={searching || !doc.trim()} aria-label="Buscar">
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{searching ? 'Buscando…' : 'Buscar'}</span>
        </Button>
      </div>
      {error ? <Notice tone="warning">{error}</Notice> : null}
    </form>
  );
}
