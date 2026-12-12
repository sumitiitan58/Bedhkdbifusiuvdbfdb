import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ClipboardCheck,
  FileArchive,
  FileUp,
  Folder,
  FolderPlus,
  Link2,
  Loader2,
  Rows3,
  X,
} from 'lucide-react';
import { useMoreVault } from '../../context/MoreVaultContext';
import { usePlatformData } from '../../context/PlatformDataContext';
import {
  inspectMoreVaultZipFile,
  type InspectedMoreZip,
  type NestedZipImportProgress,
} from '../../services/moreVaultService';
import { getNodePathLabel, type MoreVaultNode } from '../../utils/moreVaultTree';
import { playSuccess } from '../../utils/soundEffects';

export type ActiveAdminToolPanel =
  | null
  | 'new-folder'
  | 'new-row'
  | 'upload-pdf'
  | 'import-mock'
  | 'import-zip';

interface MoreVaultAdminToolsProps {
  activePanel: ActiveAdminToolPanel;
  activeFolderId: string | null;
  availableRows: MoreVaultNode[];
  defaultRowId: string | null;
  onClose: () => void;
  onFeedback: (fb: { type: 'ok' | 'err'; text: string }) => void;
}

export function MoreVaultAdminTools({
  activePanel,
  activeFolderId,
  availableRows,
  defaultRowId,
  onClose,
  onFeedback,
}: MoreVaultAdminToolsProps) {
  const {
    nodes,
    busy,
    createRow,
    createFolder,
    uploadPdfsToFolder,
    addPdfLinkToFolder,
    linkExistingMockTestToFolder,
    importMockZipToFolder,
    importNestedZipToFolder,
  } = useMoreVault();
  const { mockTests } = usePlatformData();

  const [targetRowId, setTargetRowId] = useState<string>(defaultRowId || '');

  // New Folder state
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');

  // New Row state
  const [newRowName, setNewRowName] = useState('');
  const [newRowDesc, setNewRowDesc] = useState('');

  // Upload PDF state
  const [uploadMode, setUploadMode] = useState<'file' | 'url'>('file');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pdfCustomTitle, setPdfCustomTitle] = useState('');
  const [pdfDescription, setPdfDescription] = useState('');
  const [pdfExternalUrl, setPdfExternalUrl] = useState('');
  const [pdfProgress, setPdfProgress] = useState<{ percent: number; fileName: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Import Mock Test state
  const [mockImportMode, setMockImportMode] = useState<'zip' | 'existing'>('zip');
  const [mockZipFile, setMockZipFile] = useState<File | null>(null);
  const [mockCustomTitle, setMockCustomTitle] = useState('');
  const [mockDuration, setMockDuration] = useState('60');
  const [selectedExistingMockId, setSelectedExistingMockId] = useState('');
  const [mockProgress, setMockProgress] = useState<{ label: string; percent: number } | null>(null);

  // Nested ZIP Archive state
  const [zipFiles, setZipFiles] = useState<File[]>([]);
  const [inspectedZips, setInspectedZips] = useState<InspectedMoreZip[]>([]);
  const [stripRootWrapper, setStripRootWrapper] = useState(false);
  const [zipInspecting, setZipInspecting] = useState(false);
  const [zipProgress, setZipProgress] = useState<
    (NestedZipImportProgress & { fileName: string }) | null
  >(null);

  if (!activePanel) return null;

  const activeLocationLabel = getNodePathLabel(nodes, activeFolderId);
  const resolvedRowId = targetRowId || defaultRowId || null;

  const publishedMocks = mockTests.filter((m) => m.status === 'published');

  const rowSelector =
    availableRows.length > 0 && activePanel !== 'new-row' ? (
      <div className="space-y-1">
        <label className="block text-xs font-semibold preps-text-secondary">
          Place inside Row (optional)
        </label>
        <select
          value={targetRowId || defaultRowId || ''}
          onChange={(e) => setTargetRowId(e.target.value)}
          className="w-full sm:w-72 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm preps-text-primary"
        >
          <option value="">No Row (Standard Grid)</option>
          {availableRows.map((row) => (
            <option key={row.id} value={row.id}>
              Row: {row.name}
            </option>
          ))}
        </select>
      </div>
    ) : null;

  const handleCreateRow = async (e: FormEvent) => {
    e.preventDefault();
    if (!newRowName.trim()) return;
    try {
      const res = await createRow({
        name: newRowName,
        parentId: activeFolderId,
        description: newRowDesc,
      });
      if (res.ok) {
        playSuccess();
        onFeedback({ type: 'ok', text: res.message });
        setNewRowName('');
        setNewRowDesc('');
        onClose();
      } else {
        onFeedback({ type: 'err', text: res.message });
      }
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create row.',
      });
    }
  };

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      const res = await createFolder({
        name: newFolderName,
        parentId: activeFolderId,
        rowId: resolvedRowId,
        description: newFolderDesc,
      });
      if (res.ok) {
        playSuccess();
        onFeedback({ type: 'ok', text: res.message });
        setNewFolderName('');
        setNewFolderDesc('');
        onClose();
      } else {
        onFeedback({ type: 'err', text: res.message });
      }
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create folder.',
      });
    }
  };

  const handlePdfFilesChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    setSelectedFiles(picked);
    if (picked.length === 1 && !pdfCustomTitle.trim()) {
      setPdfCustomTitle(
        picked[0].name
          .replace(/\.pdf$/i, '')
          .replace(/[_-]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      );
    }
  };

  const handleUploadPdfSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (uploadMode === 'url') {
        const res = await addPdfLinkToFolder({
          title: pdfCustomTitle,
          fileUrl: pdfExternalUrl,
          parentId: activeFolderId,
          rowId: resolvedRowId,
          description: pdfDescription,
        });
        if (res.ok) {
          playSuccess();
          onFeedback({ type: 'ok', text: res.message });
          onClose();
        } else {
          onFeedback({ type: 'err', text: res.message });
        }
        return;
      }

      if (selectedFiles.length === 0) {
        onFeedback({ type: 'err', text: 'Please select at least one PDF file.' });
        return;
      }

      const res = await uploadPdfsToFolder({
        files: selectedFiles,
        parentId: activeFolderId,
        rowId: resolvedRowId,
        customTitle: pdfCustomTitle,
        description: pdfDescription,
        onProgress: (percent, fileName) => setPdfProgress({ percent, fileName }),
      });

      setPdfProgress(null);
      if (res.ok) {
        playSuccess();
        onFeedback({ type: 'ok', text: res.message });
        setSelectedFiles([]);
        setPdfCustomTitle('');
        setPdfDescription('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        onClose();
      } else {
        onFeedback({ type: 'err', text: res.message });
      }
    } catch (err) {
      setPdfProgress(null);
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'PDF upload failed.',
      });
    }
  };

  const handleMockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (mockImportMode === 'existing') {
      const picked = publishedMocks.find((m) => m.id === selectedExistingMockId);
      if (!picked) {
        onFeedback({ type: 'err', text: 'Select a Mock Test to add into this folder.' });
        return;
      }
      const res = await linkExistingMockTestToFolder({
        mockTest: picked,
        parentId: activeFolderId,
        rowId: resolvedRowId,
      });
      if (res.ok) {
        playSuccess();
        onFeedback({ type: 'ok', text: res.message });
        onClose();
      } else {
        onFeedback({ type: 'err', text: res.message });
      }
      return;
    }

    if (!mockZipFile) {
      onFeedback({ type: 'err', text: 'Choose a CBT Question Bank .zip bundle first.' });
      return;
    }

    const res = await importMockZipToFolder({
      file: mockZipFile,
      parentId: activeFolderId,
      rowId: resolvedRowId,
      customTitle: mockCustomTitle.trim() || undefined,
      durationMinutes: Number(mockDuration) > 0 ? Number(mockDuration) : undefined,
      onProgress: (label, percent) => setMockProgress({ label, percent }),
    });
    setMockProgress(null);
    if (res.ok) {
      playSuccess();
      onFeedback({ type: 'ok', text: res.message });
      onClose();
    } else {
      onFeedback({ type: 'err', text: res.message });
    }
  };

  const inspectSelectedZips = async (files: File[], stripFlag: boolean) => {
    setZipInspecting(true);
    try {
      const inspected: InspectedMoreZip[] = [];
      for (const f of files) {
        inspected.push(await inspectMoreVaultZipFile(f, { stripSingleRootWrapper: stripFlag }));
      }
      setInspectedZips(inspected);
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not inspect ZIP file.',
      });
      setInspectedZips([]);
    } finally {
      setZipInspecting(false);
    }
  };

  const handleZipSelection = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).filter((f) =>
      f.name.toLowerCase().endsWith('.zip')
    );
    setZipFiles(picked);
    if (picked.length > 0) {
      await inspectSelectedZips(picked, stripRootWrapper);
    } else {
      setInspectedZips([]);
    }
  };

  const handleToggleStripWrapper = async (next: boolean) => {
    setStripRootWrapper(next);
    if (zipFiles.length > 0) {
      await inspectSelectedZips(zipFiles, next);
    }
  };

  const handleNestedZipImportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (zipFiles.length === 0) {
      onFeedback({ type: 'err', text: 'Choose one or more .zip archives to import.' });
      return;
    }

    const res = await importNestedZipToFolder({
      files: zipFiles,
      parentId: activeFolderId,
      rowId: resolvedRowId,
      stripSingleRootWrapper: stripRootWrapper,
      onProgress: (p) => setZipProgress(p),
    });

    setZipProgress(null);
    if (res.ok) {
      playSuccess();
      onFeedback({ type: 'ok', text: res.message });
      setZipFiles([]);
      setInspectedZips([]);
      onClose();
    } else {
      onFeedback({ type: 'err', text: res.message });
    }
  };

  if (activePanel === 'new-row') {
    return (
      <form
        onSubmit={handleCreateRow}
        data-testid="more-new-row-form"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 space-y-3 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Rows3 className="w-4 h-4 preps-text-accent" />
            <h2 className="text-sm font-bold preps-text-primary">
              Create Row Section inside <span className="preps-text-accent">{activeLocationLabel}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new row form"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs preps-text-secondary">
          Rows group related folders, PDFs, or Mock Tests into clean horizontal bands side-by-side (e.g. &ldquo;JEE 2027 Guess Papers&rdquo;, &ldquo;Full-Length CBT Mock Series&rdquo;).
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={newRowName}
            onChange={(e) => setNewRowName(e.target.value)}
            placeholder="Row title (e.g. Mock Test Series, Class 12 Boards)"
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
          />
          <input
            type="text"
            value={newRowDesc}
            onChange={(e) => setNewRowDesc(e.target.value)}
            placeholder="Optional row subtitle"
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!newRowName.trim() || busy}
            className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50"
          >
            Create Row
          </button>
        </div>
      </form>
    );
  }

  if (activePanel === 'new-folder') {
    return (
      <form
        onSubmit={handleCreateFolder}
        data-testid="more-new-folder-form"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 space-y-3 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderPlus className="w-4 h-4 preps-text-accent" />
            <h2 className="text-sm font-bold preps-text-primary">
              Create Nested Folder inside <span className="preps-text-accent">{activeLocationLabel}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new folder form"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Folder name (e.g. JEE Main Mock Tests, Physics 2027)"
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
          />
          <input
            type="text"
            value={newFolderDesc}
            onChange={(e) => setNewFolderDesc(e.target.value)}
            placeholder="Optional short description"
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
          />
        </div>

        {rowSelector}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!newFolderName.trim() || busy}
            className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50"
          >
            Create Folder
          </button>
        </div>
      </form>
    );
  }

  if (activePanel === 'upload-pdf') {
    return (
      <form
        onSubmit={handleUploadPdfSubmit}
        data-testid="more-upload-pdf-form"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 space-y-4 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold preps-text-primary">
            Add PDF into <span className="preps-text-accent">{activeLocationLabel}</span>
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUploadMode('file')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                uploadMode === 'file'
                  ? 'border-slate-900 dark:border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 preps-text-secondary'
              }`}
            >
              <FileUp className="w-3.5 h-3.5 inline mr-1" />
              Upload PDF File(s)
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('url')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                uploadMode === 'url'
                  ? 'border-slate-900 dark:border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 preps-text-secondary'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 inline mr-1" />
              Paste PDF Link
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close upload PDF panel"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {uploadMode === 'file' ? (
          <div className="space-y-3">
            <label className="block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-5 text-center cursor-pointer hover:border-[var(--accent-primary)] transition-colors">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                onChange={handlePdfFilesChange}
                className="sr-only"
              />
              <FileUp className="w-6 h-6 mx-auto mb-2 preps-text-accent" />
              <p className="text-sm font-semibold preps-text-primary">
                {selectedFiles.length > 0
                  ? `${selectedFiles.length} PDF file${selectedFiles.length === 1 ? '' : 's'} ready: ${selectedFiles.map((f) => f.name).join(', ')}`
                  : 'Click to choose one or multiple PDF files (up to 50 MB each)'}
              </p>
              <p className="text-xs preps-text-secondary mt-1">
                Uploads directly to Firebase Storage and publishes live for all students.
              </p>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={pdfCustomTitle}
                onChange={(e) => setPdfCustomTitle(e.target.value)}
                placeholder={
                  selectedFiles.length > 1
                    ? 'Multi-PDF upload uses clean filenames automatically'
                    : 'PDF Display Title (optional)'
                }
                disabled={selectedFiles.length > 1}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary disabled:opacity-50"
              />
              <input
                type="text"
                value={pdfDescription}
                onChange={(e) => setPdfDescription(e.target.value)}
                placeholder="Short note (optional)"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={pdfCustomTitle}
              onChange={(e) => setPdfCustomTitle(e.target.value)}
              placeholder="PDF Title"
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
            />
            <input
              type="url"
              required
              value={pdfExternalUrl}
              onChange={(e) => setPdfExternalUrl(e.target.value)}
              placeholder="https://... (direct PDF URL)"
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
            />
            <input
              type="text"
              value={pdfDescription}
              onChange={(e) => setPdfDescription(e.target.value)}
              placeholder="Short note (optional)"
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
            />
          </div>
        )}

        {rowSelector}

        {pdfProgress && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs preps-text-secondary">
              <span className="truncate">Uploading {pdfProgress.fileName}...</span>
              <span className="font-mono font-bold">{pdfProgress.percent}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all duration-200"
                style={{ width: `${pdfProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
            <span>{uploadMode === 'file' ? 'Upload & Publish PDF' : 'Save PDF Link'}</span>
          </button>
        </div>
      </form>
    );
  }

  if (activePanel === 'import-mock') {
    return (
      <form
        onSubmit={handleMockSubmit}
        data-testid="more-import-mock-form"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 space-y-4 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-bold preps-text-primary">
              Import CBT Mock Test into <span className="preps-text-accent">{activeLocationLabel}</span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMockImportMode('zip')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                mockImportMode === 'zip'
                  ? 'border-slate-900 dark:border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 preps-text-secondary'
              }`}
            >
              Import Mock ZIP Bundle
            </button>
            <button
              type="button"
              onClick={() => setMockImportMode('existing')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                mockImportMode === 'existing'
                  ? 'border-slate-900 dark:border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 preps-text-secondary'
              }`}
            >
              Link Existing CBT Mock ({publishedMocks.length})
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close import mock panel"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {mockImportMode === 'zip' ? (
          <div className="space-y-3">
            <label className="block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-5 text-center cursor-pointer hover:border-emerald-500 transition-colors">
              <input
                type="file"
                accept=".zip,application/zip"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setMockZipFile(f);
                  if (f && !mockCustomTitle.trim()) {
                    setMockCustomTitle(f.name.replace(/\.zip$/i, '').replace(/[_-]+/g, ' ').trim());
                  }
                }}
                className="sr-only"
              />
              <ClipboardCheck className="w-6 h-6 mx-auto mb-2 text-emerald-600 dark:text-emerald-400" />
              <p className="text-sm font-semibold preps-text-primary">
                {mockZipFile
                  ? `Selected Mock ZIP: ${mockZipFile.name}`
                  : 'Click to pick a Question Bank / CBT Mock .zip (questions.json + images/*.webp)'}
              </p>
              <p className="text-xs preps-text-secondary mt-1">
                Publishes a playable NTA CBT Mock Test directly inside {activeLocationLabel}.
              </p>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={mockCustomTitle}
                onChange={(e) => setMockCustomTitle(e.target.value)}
                placeholder="Mock Test Title (optional — auto-fills from bundle)"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
              />
              <input
                type="number"
                min={5}
                max={300}
                value={mockDuration}
                onChange={(e) => setMockDuration(e.target.value)}
                placeholder="Duration in minutes (e.g. 60 or 180)"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="block text-xs font-semibold preps-text-secondary">
              Choose an existing published CBT Mock Test
            </label>
            <select
              required
              value={selectedExistingMockId}
              onChange={(e) => setSelectedExistingMockId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
            >
              <option value="">-- Select a CBT Mock Test --</option>
              {publishedMocks.map((test) => (
                <option key={test.id} value={test.id}>
                  {test.title} ({test.totalQuestions} Qs · {test.durationMinutes} min)
                </option>
              ))}
            </select>
          </div>
        )}

        {rowSelector}

        {mockProgress && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs preps-text-secondary">
              <span className="truncate">{mockProgress.label}</span>
              <span className="font-mono font-bold">{mockProgress.percent}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-200"
                style={{ width: `${mockProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ClipboardCheck className="w-3.5 h-3.5" />}
            <span>{mockImportMode === 'zip' ? 'Import & Publish Mock Test' : 'Add Mock Test to Folder'}</span>
          </button>
        </div>
      </form>
    );
  }

  // activePanel === 'import-zip'
  const totalPreviewFolders = inspectedZips.reduce((s, z) => s + z.plan.folderPaths.length, 0);
  const totalPreviewPdfs = inspectedZips.reduce((s, z) => s + z.plan.pdfItems.length, 0);
  const totalPreviewMocks = inspectedZips.reduce((s, z) => s + z.plan.mockBundles.length, 0);

  return (
    <form
      onSubmit={handleNestedZipImportSubmit}
      data-testid="more-import-zip-form"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 space-y-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileArchive className="w-4 h-4 preps-text-accent" />
          <h2 className="text-sm font-bold preps-text-primary">
            Import Multi-Folder ZIP into <span className="preps-text-accent">{activeLocationLabel}</span>
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close ZIP archive importer"
          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs preps-text-secondary">
        Upload any <strong>.zip</strong> containing nested folders, PDFs, or CBT Mock Test bundles. Every subfolder inside the ZIP is automatically recreated in the exact same hierarchy inside <strong>{activeLocationLabel}</strong>.
      </p>

      <label className="block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-5 text-center cursor-pointer hover:border-[var(--accent-primary)] transition-colors">
        <input
          type="file"
          accept=".zip,application/zip"
          multiple
          onChange={handleZipSelection}
          className="sr-only"
        />
        <FileArchive className="w-6 h-6 mx-auto mb-2 preps-text-accent" />
        <p className="text-sm font-semibold preps-text-primary">
          {zipFiles.length > 0
            ? `${zipFiles.length} ZIP archive${zipFiles.length === 1 ? '' : 's'} selected: ${zipFiles.map((f) => f.name).join(', ')}`
            : 'Click to select one or multiple .zip files (nested folders + PDFs + Mock bundles)'}
        </p>
        <p className="text-xs preps-text-secondary mt-1">
          Example: Archive.zip → Physics / Class 11 / Notes.pdf, Chemistry / Organic / Sheet.pdf
        </p>
      </label>

      <label className="inline-flex items-center gap-2 text-xs preps-text-secondary cursor-pointer">
        <input
          type="checkbox"
          checked={stripRootWrapper}
          onChange={(e) => handleToggleStripWrapper(e.target.checked)}
          className="rounded border-slate-300"
        />
        <span>Unwrap single top-level folder inside ZIP (if all folders sit under one outer wrapper)</span>
      </label>

      {zipInspecting && (
        <div className="flex items-center gap-2 text-xs preps-text-secondary">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Scanning nested folders inside ZIP...</span>
        </div>
      )}

      {inspectedZips.length > 0 && !zipInspecting && (
        <div
          data-testid="more-zip-structure-preview"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3.5 space-y-2.5"
        >
          <p className="text-xs font-mono font-bold preps-text-primary">
            Detected structure: {totalPreviewFolders} nested folder{totalPreviewFolders === 1 ? '' : 's'} ·{' '}
            {totalPreviewPdfs} PDF{totalPreviewPdfs === 1 ? '' : 's'} ·{' '}
            {totalPreviewMocks} CBT Mock Test{totalPreviewMocks === 1 ? '' : 's'}
          </p>

          <div className="max-h-40 overflow-y-auto space-y-1 text-xs font-mono preps-text-secondary">
            {inspectedZips.flatMap((z) => [
              ...z.plan.folderPaths.slice(0, 20).map((chain) => (
                <div key={`${z.fileName}-f-${chain.join('/')}`} className="flex items-center gap-1.5">
                  <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span className="truncate">{chain.join(' / ')}</span>
                </div>
              )),
              ...z.plan.mockBundles.map((m) => (
                <div
                  key={`${z.fileName}-m-${m.bundleRootPrefix}`}
                  className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    Mock Test: {m.folderSegments.length > 0 ? `${m.folderSegments.join(' / ')} / ` : ''}
                    {m.suggestedTitle}
                  </span>
                </div>
              )),
            ])}
          </div>
        </div>
      )}

      {rowSelector}

      {zipProgress && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs preps-text-secondary">
            <span className="truncate">
              [{zipProgress.fileName}] {zipProgress.statusLabel}
            </span>
            <span className="font-mono font-bold">{zipProgress.percent}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-200"
              style={{ width: `${zipProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-secondary"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={zipFiles.length === 0 || busy || zipInspecting}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileArchive className="w-3.5 h-3.5" />}
          <span>Import ZIP &amp; Preserve Folders</span>
        </button>
      </div>
    </form>
  );
}
