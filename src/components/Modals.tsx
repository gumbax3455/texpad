import React, { useState } from 'react';
import { Archive, Check, Copy, Download, FileDown, X } from 'lucide-react';
import { Project, TemplateId } from '../types';
import { ACADEMIC_TEMPLATES } from '../utils/templates';

interface NewProjectModalProps {
  defaultAcademicMode: boolean;
  onClose: () => void;
  onCreate: (name: string, templateId: TemplateId, academicMode: boolean) => void;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  defaultAcademicMode,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('Untitled Manuscript');
  const [academicMode, setAcademicMode] = useState(defaultAcademicMode);
  const [templateId, setTemplateId] = useState<TemplateId>(
    defaultAcademicMode ? 'ieee' : 'blank'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim() || 'Untitled Project';
    onCreate(clean, academicMode ? templateId : 'blank', academicMode);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Create New Project">
        <div className="modal-head">
          <h3>Create New Project</h3>
          <button type="button" className="icon-btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <label className="field-label">
            Project Name
            <input
              type="text"
              className="text-input"
              value={name}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Quantum Error Mitigation Notes"
            />
          </label>

          <div className="mode-toggle-box">
            <div>
              <div className="setting-label">Academic Mode</div>
              <div className="setting-desc">
                Includes starter templates, <code>.bib</code> citations, snapshots, and <code>.zip</code> workflows.
              </div>
            </div>
            <button
              type="button"
              className={`toggle-switch ${academicMode ? 'on' : ''}`}
              onClick={() => setAcademicMode((v) => !v)}
            >
              <span>{academicMode ? 'Academic' : 'Normal'}</span>
            </button>
          </div>

          {academicMode ? (
            <div className="template-grid">
              {ACADEMIC_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className={`template-card ${templateId === tpl.id ? 'selected' : ''}`}
                  onClick={() => setTemplateId(tpl.id)}
                >
                  <div className="tpl-top">
                    <span className="tpl-name">{tpl.name}</span>
                    <span className="tpl-badge">{tpl.badge}</span>
                  </div>
                  <p className="tpl-desc">{tpl.description}</p>
                </button>
              ))}
            </div>
          ) : (
            <div className="normal-mode-note">
              Normal Mode creates a clean, streamlined <code>main.tex</code> workspace without bibliography or snapshot overhead.
            </div>
          )}

          <div className="modal-foot">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary-green">
              Create Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ShareExportModalProps {
  project: Project;
  onClose: () => void;
  onExportPdf: () => void;
  onExportZip: () => void;
  onDownloadMainTex: () => void;
}

export const ShareExportModal: React.FC<ShareExportModalProps> = ({
  project,
  onClose,
  onExportPdf,
  onExportZip,
  onDownloadMainTex,
}) => {
  const [copied, setCopied] = useState(false);
  const mainTex = project.files.find((f) => f.path === project.activeFilePath) ?? project.files[0];

  const copySource = async () => {
    try {
      await navigator.clipboard.writeText(mainTex?.content ?? '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Share and Export">
        <div className="modal-head">
          <h3>Share & Export — {project.name}</h3>
          <button type="button" className="icon-btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body share-actions-list">
          <button
            type="button"
            className="share-action-card"
            onClick={() => {
              onClose();
              onExportPdf();
            }}
          >
            <FileDown size={18} />
            <div>
              <div className="sa-title">Export / Print PDF</div>
              <div className="sa-desc">Prints clean paginated pages without workspace UI chrome.</div>
            </div>
          </button>

          {project.academicMode && (
            <button
              type="button"
              className="share-action-card"
              onClick={() => {
                onClose();
                onExportZip();
              }}
            >
              <Archive size={18} />
              <div>
                <div className="sa-title">Export Project Archive (.zip)</div>
                <div className="sa-desc">
                  Packages all {project.files.length} source file(s) and {project.assets.length} asset(s) via JSZip.
                </div>
              </div>
            </button>
          )}

          <button
            type="button"
            className="share-action-card"
            onClick={() => {
              onClose();
              onDownloadMainTex();
            }}
          >
            <Download size={18} />
            <div>
              <div className="sa-title">Download Active File ({mainTex?.path})</div>
              <div className="sa-desc">Save the raw LaTeX/BibTeX source directly to disk.</div>
            </div>
          </button>

          <button type="button" className="share-action-card" onClick={copySource}>
            {copied ? <Check size={18} /> : <Copy size={18} />}
            <div>
              <div className="sa-title">{copied ? 'Copied to Clipboard!' : `Copy ${mainTex?.path} Source`}</div>
              <div className="sa-desc">Copy current file contents to share in another tool.</div>
            </div>
          </button>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

interface AddBibModalProps {
  onClose: () => void;
  onAdd: (type: string, key: string, fields: Record<string, string>) => void;
}

export const AddBibModal: React.FC<AddBibModalProps> = ({ onClose, onAdd }) => {
  const [type, setType] = useState('article');
  const [key, setKey] = useState('smith2026');
  const [author, setAuthor] = useState('');
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [year, setYear] = useState('2026');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim()) return;
    const fields: Record<string, string> = {
      author: author.trim() || 'Author Name',
      title: title.trim() || 'Untitled Paper',
      year: year.trim() || '2026',
    };
    if (venue.trim()) {
      fields[type === 'book' ? 'publisher' : type === 'inproceedings' ? 'booktitle' : 'journal'] =
        venue.trim();
    }
    onAdd(type, key.trim().replace(/\s+/g, ''), fields);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Add BibTeX Entry">
        <div className="modal-head">
          <h3>Add Bibliography Entry</h3>
          <button type="button" className="icon-btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="modal-body">
          <div className="form-row-2">
            <label className="field-label">
              Entry Type
              <select
                className="text-input"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                <option value="article">@article</option>
                <option value="inproceedings">@inproceedings</option>
                <option value="book">@book</option>
                <option value="misc">@misc</option>
              </select>
            </label>
            <label className="field-label">
              Citation Key
              <input
                type="text"
                className="text-input"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                required
              />
            </label>
          </div>
          <label className="field-label">
            Author(s)
            <input
              type="text"
              className="text-input"
              placeholder="e.g., Ada Lovelace and Alan Turing"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              autoFocus
            />
          </label>
          <label className="field-label">
            Title
            <input
              type="text"
              className="text-input"
              placeholder="Title of paper or book"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="form-row-2">
            <label className="field-label">
              {type === 'book' ? 'Publisher' : 'Journal / Conference'}
              <input
                type="text"
                className="text-input"
                placeholder="e.g., Nature / NeurIPS"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
              />
            </label>
            <label className="field-label">
              Year
              <input
                type="text"
                className="text-input"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </label>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary-green">
              Append to .bib
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface PromptModalProps {
  title: string;
  label: string;
  initialValue: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (value: string) => void;
}

export const PromptModal: React.FC<PromptModalProps> = ({
  title,
  label,
  initialValue,
  confirmLabel,
  onClose,
  onConfirm,
}) => {
  const [val, setVal] = useState(initialValue);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = val.trim();
    if (!clean) return;
    onConfirm(clean);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="modal-body">
          <label className="field-label">
            {label}
            <input
              type="text"
              className="text-input"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              autoFocus
            />
          </label>
          <div className="modal-foot">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary-green">
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
