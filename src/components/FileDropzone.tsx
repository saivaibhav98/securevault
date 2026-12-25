import { useRef, useState, type DragEvent, type ChangeEvent } from 'react';
import { UploadCloud, FolderOpen, Lock } from 'lucide-react';

interface FileDropzoneProps {
  onFileSelect: (file: File) => void;
  accept?: string;
  title: string;
  subtitle: string;
  buttonLabel?: string;
  variant?: 'encrypt' | 'decrypt';
  disabled?: boolean;
}

export function FileDropzone({
  onFileSelect,
  accept,
  title,
  subtitle,
  buttonLabel = 'Browse Files',
  variant = 'encrypt',
  disabled = false,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const related = e.relatedTarget as Node | null;
    if (!related || !e.currentTarget.contains(related)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelect(file);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelect(file);
    }
    // Reset value so picking the same file again still fires onChange
    e.target.value = '';
  };

  const accentBorder =
    variant === 'encrypt'
      ? isDragging
        ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_32px_-8px_rgba(34,211,238,0.5)]'
        : 'border-slate-700/80 hover:border-cyan-400/55 hover:bg-cyan-500/[0.04]'
      : isDragging
        ? 'border-purple-400 bg-purple-500/10 shadow-[0_0_32px_-8px_rgba(168,85,247,0.5)]'
        : 'border-slate-700/80 hover:border-purple-400/55 hover:bg-purple-500/[0.04]';

  const iconTint =
    variant === 'encrypt'
      ? 'bg-cyan-500/12 text-cyan-300 border-cyan-400/30'
      : 'bg-purple-500/12 text-purple-300 border-purple-400/30';

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={title}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:px-10 sm:py-14 ${accentBorder} ${
        disabled ? 'cursor-not-allowed opacity-50' : ''
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={handleInputChange}
        className="sr-only"
      />

      <div
        className={`mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border transition-transform duration-200 group-hover:scale-105 ${iconTint}`}
      >
        {variant === 'decrypt' ? (
          <Lock className="h-7 w-7" aria-hidden="true" />
        ) : (
          <UploadCloud className="h-7 w-7" aria-hidden="true" />
        )}
      </div>

      <p className="text-base font-semibold text-white sm:text-lg">{title}</p>
      <p className="mt-1.5 max-w-md text-xs text-slate-400 sm:text-sm">{subtitle}</p>

      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          inputRef.current?.click();
        }}
        className="btn-secondary mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium text-white"
      >
        <FolderOpen className="h-4 w-4 text-cyan-300" aria-hidden="true" />
        {buttonLabel}
      </button>

      <p className="mt-4 font-mono text-[11px] text-slate-500">
        {variant === 'decrypt'
          ? 'Supports SecureVault (.svault) files — processed locally'
          : 'Any file type (PDF, DOCX, TXT, JPG, PNG, ZIP, MP4, etc.) — never uploaded'}
      </p>
    </div>
  );
}
