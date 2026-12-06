'use client';

import { useState } from 'react';
import { X } from 'lucide-react';

interface FilterModalProps {
  initialName?: string;
  initialDescription?: string;
  mode: 'create' | 'rename';
  saving: boolean;
  onClose: () => void;
  onSubmit: (name: string, description: string) => void;
}

export function FilterModal({
  initialName = '',
  initialDescription = '',
  mode,
  saving,
  onClose,
  onSubmit,
}: FilterModalProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim(), description.trim());
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="panel-title">
            {mode === 'create' ? 'Save New QARP Filter' : 'Edit Filter Details'}
          </h3>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <label className="field-label">
              Filter Name
              <input
                id="filter-modal-name"
                type="text"
                className="input"
                placeholder="e.g., Cash-Rich Software Compounders"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
                maxLength={60}
              />
            </label>

            <label className="field-label">
              Investment Thesis / Notes
              <textarea
                id="filter-modal-desc"
                className="ai-textarea"
                placeholder="Describe the quality and valuation thesis behind this screen..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={240}
              />
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              id="filter-modal-submit"
              type="submit"
              className="btn btn-primary"
              disabled={saving || !name.trim()}
            >
              {saving ? 'Saving...' : mode === 'create' ? 'Save Filter' : 'Update Filter'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
