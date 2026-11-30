import React, { useRef, useState } from 'react';
import { X, Link2, Code, Upload } from 'lucide-react';
import { GameEntry, NavSection } from '../types/game';

interface AddGameModalProps {
  onClose: () => void;
  onAddGame: (game: GameEntry) => void;
}

const SAMPLE_HTML = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        background: #130c21;
        color: #f3e8ff;
        font-family: system-ui, sans-serif;
      }
    </style>
  </head>
  <body>
    <h1>My Custom Game</h1>
  </body>
</html>`;

export const AddGameModal: React.FC<AddGameModalProps> = ({
  onClose,
  onAddGame,
}) => {
  const [tab, setTab] = useState<'link' | 'html'>('link');
  const [title, setTitle] = useState('');
  const [section, setSection] = useState<Exclude<NavSection, 'Home'>>('Games');
  const [category, setCategory] = useState('Arcade');
  const [linkUrl, setLinkUrl] = useState('');
  const [controls, setControls] = useState('');
  const [description, setDescription] = useState('');
  const [htmlCode, setHtmlCode] = useState(SAMPLE_HTML);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const makeId = (rawTitle: string) =>
    (rawTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'custom') +
    '-' +
    Date.now().toString().slice(-4);

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanTitle = title.trim();
    const rawLink = linkUrl.trim();
    if (!cleanTitle || !rawLink) {
      setError('Title and Link URL are required.');
      return;
    }

    let normalizedUrl = rawLink;
    let extractedSandbox: string | undefined;

    if (rawLink.toLowerCase().includes('<iframe')) {
      const srcMatch = rawLink.match(/src=["']([^"']+)["']/i);
      const sandboxMatch = rawLink.match(/sandbox=["']([^"']+)["']/i);
      if (srcMatch?.[1]) {
        normalizedUrl = srcMatch[1];
      }
      if (sandboxMatch?.[1]) {
        extractedSandbox = sandboxMatch[1];
      }
    }

    if (
      !normalizedUrl.startsWith('/') &&
      !normalizedUrl.startsWith('http://') &&
      !normalizedUrl.startsWith('https://')
    ) {
      normalizedUrl = `https://${normalizedUrl}`;
    }

    if (
      (/atari-embeds\.googleusercontent\.com/i.test(normalizedUrl) &&
        /inner-frame-minified\.html/i.test(normalizedUrl)) ||
      (/gstatic\.com\/atari\/embeds/i.test(normalizedUrl) &&
        /intermediate-frame-minified\.html/i.test(normalizedUrl))
    ) {
      setError(
        'That Google Sites embed wrapper (inner/intermediate-frame-minified.html) is an empty container with no game inside. Open DevTools inside #userHtmlFrame on the Google Site and copy either the inner game URL (By Link) or its <html> code (By HTML).'
      );
      return;
    }

    onAddGame({
      id: makeId(cleanTitle),
      title: cleanTitle,
      section,
      category: category.trim() || 'Custom',
      description: description.trim() || 'Added via link.',
      controls: controls.trim() || 'Mouse & Keyboard',
      iframeUrl: normalizedUrl,
      sandbox: extractedSandbox,
      accentColor: '#7C3AED',
      iconType: 'custom',
      isCustom: true,
    });
    onClose();
  };

  const handleHtmlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanTitle = title.trim();
    const cleanHtml = htmlCode.trim();
    if (!cleanTitle || !cleanHtml) {
      setError('Title and HTML code are required.');
      return;
    }

    onAddGame({
      id: makeId(cleanTitle),
      title: cleanTitle,
      section,
      category: category.trim() || 'Custom',
      description: description.trim() || 'Custom HTML entry.',
      controls: controls.trim() || 'Mouse & Keyboard',
      iframeUrl: '',
      htmlContent: cleanHtml,
      accentColor: '#7C3AED',
      iconType: 'custom',
      isCustom: true,
    });
    onClose();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!title.trim()) {
      setTitle(file.name.replace(/\.(html?|txt)$/i, ''));
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setHtmlCode(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#DDD6FE] bg-white p-6 text-[#1E1033] shadow-2xl dark:border-[#4C2E82] dark:bg-[#1E1433] dark:text-[#F3E8FF]">
        <div className="flex items-center justify-between gap-4 border-b border-[#EDE9FE] pb-3.5 dark:border-[#3B2663]">
          <h2 id="modal-title" className="text-base font-semibold">
            Add to Noventra
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#6B5B8A] hover:bg-[#F3E8FF] dark:text-[#C4B5FD] dark:hover:bg-[#322056]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <div className="mb-4 inline-flex rounded-lg bg-[#F3E8FF] p-1 dark:bg-[#120B21]">
            <button
              type="button"
              onClick={() => {
                setTab('link');
                setError('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'link'
                  ? 'bg-[#7C3AED] text-white shadow-sm'
                  : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              By Link
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('html');
                setError('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'html'
                  ? 'bg-[#7C3AED] text-white shadow-sm'
                  : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
              }`}
            >
              <Code className="h-3.5 w-3.5" />
              By HTML
            </button>
          </div>

          {error && (
            <p className="mb-3 rounded-lg bg-[#FCE8E6] px-3 py-2 text-xs font-medium text-[#C5221F] dark:bg-[#5C1B18] dark:text-[#F6AEA9]">
              {error}
            </p>
          )}

          <form
            onSubmit={tab === 'link' ? handleLinkSubmit : handleHtmlSubmit}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B5B8A] dark:text-[#C4B5FD]">
                  Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="My Game"
                  className="w-full rounded-lg border border-[#DDD6FE] bg-white px-3 py-2 text-sm outline-none focus:border-[#7C3AED] dark:border-[#4C2E82] dark:bg-[#120B21]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B5B8A] dark:text-[#C4B5FD]">
                  Section
                </label>
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value as Exclude<NavSection, 'Home'>)}
                  className="w-full rounded-lg border border-[#DDD6FE] bg-white px-3 py-2 text-sm outline-none focus:border-[#7C3AED] dark:border-[#4C2E82] dark:bg-[#120B21]"
                >
                  <option value="Games">Games</option>
                  <option value="Movies">Movies</option>
                  <option value="Apps">Apps</option>
                  <option value="Anime">Anime</option>
                  <option value="AI">AI</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B5B8A] dark:text-[#C4B5FD]">
                  Category
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Arcade"
                  className="w-full rounded-lg border border-[#DDD6FE] bg-white px-3 py-2 text-sm outline-none focus:border-[#7C3AED] dark:border-[#4C2E82] dark:bg-[#120B21]"
                />
              </div>
            </div>

            {tab === 'link' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B5B8A] dark:text-[#C4B5FD]">
                  Game / App Link (URL)
                </label>
                <input
                  type="text"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com/game"
                  className="w-full rounded-lg border border-[#DDD6FE] bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#7C3AED] dark:border-[#4C2E82] dark:bg-[#120B21]"
                />
              </div>
            ) : (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-[#6B5B8A] dark:text-[#C4B5FD]">
                    HTML Code
                  </label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FF] px-2.5 py-1 text-[11px] font-semibold text-[#5B21B6] hover:bg-[#E9D5FF] dark:bg-[#2E1D50] dark:text-[#E9D5FF]"
                  >
                    <Upload className="h-3 w-3" />
                    Upload .html file
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".html,.htm"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>
                <textarea
                  value={htmlCode}
                  onChange={(e) => setHtmlCode(e.target.value)}
                  rows={7}
                  placeholder="<!doctype html>..."
                  className="w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] p-3 font-mono text-xs leading-relaxed outline-none focus:border-[#7C3AED] dark:border-[#4C2E82] dark:bg-[#120B21]"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B5B8A] dark:text-[#C4B5FD]">
                  Controls (optional)
                </label>
                <input
                  type="text"
                  value={controls}
                  onChange={(e) => setControls(e.target.value)}
                  placeholder="Arrow keys · Space"
                  className="w-full rounded-lg border border-[#DDD6FE] bg-white px-3 py-2 text-sm outline-none focus:border-[#7C3AED] dark:border-[#4C2E82] dark:bg-[#120B21]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B5B8A] dark:text-[#C4B5FD]">
                  Description (optional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description"
                  className="w-full rounded-lg border border-[#DDD6FE] bg-white px-3 py-2 text-sm outline-none focus:border-[#7C3AED] dark:border-[#4C2E82] dark:bg-[#120B21]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#DDD6FE] px-4 py-2 text-xs font-medium hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:hover:bg-[#2E1D50]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#7C3AED] px-5 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
              >
                {tab === 'link' ? 'Add Link' : 'Add HTML'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
