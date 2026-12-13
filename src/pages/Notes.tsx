import React, { useState, useEffect, useRef, useMemo } from 'react';
import Markdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import rehypeRaw from 'rehype-raw';
import remarkGfm from 'remark-gfm';
import {
  Sparkles,
  Loader2,
  Check,
  Trash,
  Folder,
  FileText,
  Brain,
  Plus,
  Upload,
  Search,
  X,
  Eye,
  Pencil,
  Layers,
  HelpCircle,
  Dna,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import SpacedReviewModal from '../components/flashcards/SpacedReviewModal';
import { createStudyCard, loadFSRSCards, saveFSRSCards } from '../lib/spacedRepetition';
import type { StudyCard } from '../lib/spacedRepetition';
import { simulateAiResponse, generateFlashcards, extractTextFromDocument } from '../lib/aiService';
import { apiFetch, getValidToken } from '../lib/apiClient';
import { cn } from '../lib/utils';
import { useAuth } from '../lib/AuthContext';
import { NotesSkeleton } from '../components/skeletons/PageSkeletons';

type Note = {
  id: string;
  title: string;
  content: string;
  folder?: string;
  tags?: string[] | string;
  updated_at?: string;
};

type MobileView = 'list' | 'editor' | 'ai';

const EMPTY_NOTE: Note = { id: 'new', title: '', content: '' };

function normalizeTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((t) => String(t).trim()).filter(Boolean);
        }
      } catch {
        // Fallback to comma splitting
      }
    }
    return trimmed
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
}

function getNoteSnapshot(note: Note): string {
  return JSON.stringify({
    title: note.title || '',
    content: note.content || '',
    folder: note.folder || 'General',
    tags: normalizeTags(note.tags),
  });
}

function stripMarkdownPreview(content: string): string {
  if (!content) return 'No content yet';
  const cleaned = content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[.*?\]\(.*?\)/g, ' ')
    .replace(/\[([^\]]+)\]\(.*?\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>-]+/g, ' ')
    .replace(/\$\$?[\s\S]*?\$\$?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'No content yet';
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function Notes() {
  const [notesList, setNotesList] = useState<Note[]>([{ id: 'new', title: '', content: '' }]);
  const [activeNoteId, setActiveNoteId] = useState<string>('new');
  const [mobileView, setMobileView] = useState<MobileView>('editor');
  const [isEditing, setIsEditing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [summary, setSummary] = useState('');
  const [aiError, setAiError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [flashcards, setFlashcards] = useState<{ front: string; back: string }[]>([]);
  const [fsrsCards, setFsrsCards] = useState<StudyCard[]>([]);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'Saved' | 'Saving...' | 'Error'>('Saved');
  const [isLoading, setIsLoading] = useState(true);

  // Quiz State
  const [quizActive, setQuizActive] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState<any[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [quizScore, setQuizScore] = useState<{ correct: number; total: number } | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [quizFinished, setQuizFinished] = useState(false);

  const { user } = useAuth();
  const userContext = user?.class_level && user?.board ? `${user.class_level} - ${user.board}` : undefined;

  const activeNote = useMemo(
    () =>
      notesList.find((n) => n && String(n.id) === String(activeNoteId)) ||
      notesList[0] ||
      EMPTY_NOTE,
    [notesList, activeNoteId]
  );

  const activeTags = useMemo(() => normalizeTags(activeNote.tags), [activeNote.tags]);

  const savedSnapshotsRef = useRef<Record<string, string>>({});
  const lastSyncedTagsIdRef = useRef<string | null>(null);
  const latestNoteRef = useRef<Note>(activeNote);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    latestNoteRef.current = activeNote;
  }, [activeNote]);

  // Keep raw tags input synced when switching active note without overwriting live typing
  useEffect(() => {
    const idStr = String(activeNote.id || '');
    if (lastSyncedTagsIdRef.current !== idStr) {
      lastSyncedTagsIdRef.current = idStr;
      setTagsInput(normalizeTags(activeNote.tags).join(', '));
    }
  }, [activeNote.id, activeNote.tags]);

  // Reload saved FSRS flashcards whenever the selected note changes
  useEffect(() => {
    const idStr = String(activeNoteId || '');
    if (!idStr || idStr === 'new' || idStr === 'temp') {
      setFsrsCards([]);
      return;
    }
    const saved = loadFSRSCards(idStr);
    if (saved && saved.length > 0) {
      setFsrsCards(saved);
      setFlashcards(saved.map((s) => ({ front: s.front, back: s.back })));
    } else {
      setFsrsCards([]);
    }
  }, [activeNoteId]);

  // Auto-size title textarea so long mobile titles wrap cleanly without clipping
  useEffect(() => {
    const el = titleTextareaRef.current;
    if (!el || !isEditing) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [activeNote.title, isEditing, mobileView]);

  const updateNoteFields = (noteId: string, patch: Partial<Note>) => {
    setNotesList((prev) =>
      prev.map((n) => (String(n?.id) === String(noteId) ? { ...n, ...patch } : n))
    );
  };

  async function createNewNote() {
    try {
      const res = await apiFetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Untitled Note', content: '' }),
      });
      if (res.ok) {
        const newNote = await res.json();
        if (newNote && typeof newNote === 'object' && newNote.id) {
          savedSnapshotsRef.current[String(newNote.id)] = getNoteSnapshot(newNote);
          setNotesList((prev) => {
            const cleaned = prev.filter(
              (n) => n && String(n.id) !== 'new' && String(n.id) !== 'temp'
            );
            return [newNote, ...cleaned];
          });
          setActiveNoteId(String(newNote.id));
          setTagsInput('');
          setIsEditing(true);
          setMobileView('editor');
          setSummary('');
          setAiError('');
          setStatusNotice('');
          setFlashcards([]);
          setQuizActive(false);
          setQuizFinished(false);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }

  // Fetch notes on mount
  useEffect(() => {
    const fetchNotes = async () => {
      try {
        const token = await getValidToken();
        if (!token) return;

        const res = await apiFetch('/api/notes');
        if (res.ok) {
          const raw = await res.json();
          const data: Note[] = Array.isArray(raw)
            ? raw
            : Array.isArray(raw?.data)
            ? raw.data
            : [];
          if (data.length > 0) {
            const snapshots: Record<string, string> = {};
            data.forEach((item) => {
              if (item && item.id) {
                snapshots[String(item.id)] = getNoteSnapshot(item);
              }
            });
            savedSnapshotsRef.current = snapshots;
            setNotesList(data);
            setActiveNoteId(String(data[0].id));
          } else {
            await createNewNote();
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    };

    fetchNotes();
  }, []);

  // Flush dirty note changes synchronously on unmount
  useEffect(() => {
    return () => {
      const note = latestNoteRef.current;
      const token = localStorage.getItem('token');
      if (
        note &&
        note.id &&
        String(note.id) !== 'new' &&
        String(note.id) !== 'temp' &&
        token
      ) {
        const currentSnapshot = getNoteSnapshot(note);
        if (savedSnapshotsRef.current[String(note.id)] === currentSnapshot) {
          return;
        }
        fetch(`/api/notes/${note.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: note.title,
            content: note.content,
            folder: note.folder || 'General',
            tags: normalizeTags(note.tags),
          }),
          keepalive: true,
        }).catch(() => {});
      }
    };
  }, []);

  // Debounced autosave only when active note content actually differs from saved snapshot
  useEffect(() => {
    if (!activeNote || !activeNote.id) return;
    const noteId = String(activeNote.id);
    if (noteId === 'new' || noteId === 'temp') return;

    const currentSnapshot = getNoteSnapshot(activeNote);
    if (savedSnapshotsRef.current[noteId] === currentSnapshot) {
      return;
    }

    setSaveStatus('Saving...');
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/notes/${noteId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: activeNote.title,
            content: activeNote.content,
            folder: activeNote.folder || 'General',
            tags: normalizeTags(activeNote.tags),
          }),
        });
        if (res.ok) {
          savedSnapshotsRef.current[noteId] = currentSnapshot;
          setSaveStatus('Saved');
        } else {
          setSaveStatus('Error');
        }
      } catch (e) {
        console.error('Autosave failed:', e);
        setSaveStatus('Error');
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [activeNote]);

  const selectNote = (note: Note) => {
    setActiveNoteId(String(note.id));
    setSummary('');
    setAiError('');
    setStatusNotice('');
    setFlashcards([]);
    setQuizActive(false);
    setQuizFinished(false);
    setMobileView('editor');
  };

  const deleteNote = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const idStr = String(id);
    try {
      if (idStr !== 'new' && idStr !== 'temp') {
        const res = await apiFetch(`/api/notes/${idStr}`, { method: 'DELETE' });
        if (!res.ok) return;
      }

      delete savedSnapshotsRef.current[idStr];
      const updatedNotes = notesList.filter((n) => n && String(n.id) !== idStr);
      if (updatedNotes.length > 0) {
        setNotesList(updatedNotes);
        if (String(activeNoteId) === idStr) {
          setActiveNoteId(String(updatedNotes[0].id));
          setSummary('');
          setAiError('');
          setStatusNotice('');
          setFlashcards([]);
          setQuizActive(false);
          setQuizFinished(false);
        }
      } else {
        const blankNote: Note = { id: 'temp', title: '', content: '' };
        setNotesList([blankNote]);
        setActiveNoteId('temp');
        await createNewNote();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerateSummary = async () => {
    if (!activeNote.content.trim()) return;
    setIsGenerating(true);
    setAiError('');
    setFlashcards([]);
    setQuizActive(false);
    setMobileView('ai');
    try {
      const result = await simulateAiResponse(
        `Summarize this clearly with structured headings and key takeaways:\n\n${activeNote.content}`,
        undefined,
        userContext
      );
      if (typeof result === 'string' && result.startsWith('[Error]')) {
        setAiError(result.replace(/^\[Error\]\s*/i, ''));
      } else {
        setSummary(result);
      }
    } catch (err: any) {
      setAiError(err?.message || 'Failed to generate summary.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateFlashcards = async () => {
    if (!activeNote.content.trim()) return;
    setIsGenerating(true);
    setAiError('');
    setSummary('');
    setQuizActive(false);
    setMobileView('ai');
    try {
      const result = await generateFlashcards(activeNote.content, userContext);
      setFlashcards(result);
      if (result && result.length > 0) {
        const activeIdStr = String(activeNote?.id || 'new');
        const newFsrs = result.map((fc) => createStudyCard(fc.front, fc.back, activeIdStr));
        setFsrsCards(newFsrs);
        saveFSRSCards(activeIdStr, newFsrs);
      } else {
        setAiError('Could not extract flashcards from this note. Add more detail and try again.');
      }
    } catch (err: any) {
      setAiError(err?.message || 'Failed to generate flashcards.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateQuiz = async () => {
    if (!activeNote.content.trim()) return;
    setIsGenerating(true);
    setAiError('');
    setSummary('');
    setFlashcards([]);

    try {
      const res = await apiFetch('/api/ai/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: activeNote.content, userContext }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setQuizQuestions(data);
          setCurrentQuestionIndex(0);
          setQuizScore(null);
          setSelectedAnswer(null);
          setShowExplanation(false);
          setQuizFinished(false);
          setQuizActive(true);
          // Switch mobile straight into the active quiz pane
          setMobileView('editor');
        } else {
          setAiError('Not enough study material in this note to generate quiz questions.');
        }
      } else {
        setAiError('Failed to generate AI quiz. Please try again.');
      }
    } catch (e: any) {
      console.error(e);
      setAiError(e?.message || 'Failed to generate AI quiz.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCompileDNA = async () => {
    if (!activeNote.content.trim()) return;
    setIsGenerating(true);
    setAiError('');
    setSummary('');
    setFlashcards([]);

    try {
      const res = await apiFetch('/api/dna/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: activeNote.content, source_id: activeNote.id }),
      });
      if (res.ok) {
        setSummary('Knowledge DNA successfully extracted and compiled into your Genome.');
      } else {
        setAiError('Failed to compile Knowledge DNA.');
      }
    } catch (e: any) {
      console.error(e);
      setAiError(e?.message || 'Failed to compile Knowledge DNA.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingPdf(true);
    setAiError('');
    setStatusNotice(`Extracting content from "${file.name}"...`);
    setMobileView('editor');

    try {
      const extracted = await extractTextFromDocument(file);
      const extractedText = `--- Imported from ${file.name} ---\n\n${extracted}`;
      const existing = activeNote.content.trim();
      updateNoteFields(String(activeNote.id), {
        content: existing ? `${existing}\n\n${extractedText}` : extractedText,
      });
      setStatusNotice(`Imported text from "${file.name}" into your note.`);
    } catch (err: any) {
      console.error(err);
      setStatusNotice('');
      setAiError(err?.message || 'Failed to process document.');
    } finally {
      setIsUploadingPdf(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAnswerSubmit = (answer: string) => {
    setSelectedAnswer(answer);
    setShowExplanation(true);

    const currentQ = quizQuestions[currentQuestionIndex];
    if (answer === currentQ?.correctAnswer) {
      setQuizScore((prev) =>
        prev
          ? { ...prev, correct: prev.correct + 1 }
          : { correct: 1, total: quizQuestions.length }
      );
    } else {
      setQuizScore((prev) => prev || { correct: 0, total: quizQuestions.length });
    }
  };

  const nextQuestion = () => {
    if (currentQuestionIndex < quizQuestions.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
      setSelectedAnswer(null);
      setShowExplanation(false);
    } else {
      setQuizFinished(true);
    }
  };

  // Filtered and folder-grouped notes for sidebar
  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notesList.filter((note) => {
      if (!note) return false;
      if (!q) return true;
      const inTitle = (note.title || '').toLowerCase().includes(q);
      const inFolder = (note.folder || 'General').toLowerCase().includes(q);
      const inTags = normalizeTags(note.tags).some((t) => t.toLowerCase().includes(q));
      const inContent = (note.content || '').toLowerCase().includes(q);
      return inTitle || inFolder || inTags || inContent;
    });
  }, [notesList, searchQuery]);

  const groupedNotes = useMemo(() => {
    return filteredNotes.reduce((acc: Record<string, Note[]>, note) => {
      const folder = note.folder?.trim() || 'General';
      if (!acc[folder]) acc[folder] = [];
      acc[folder].push(note);
      return acc;
    }, {});
  }, [filteredNotes]);

  const renderSaveBadge = (compact = false) => (
    <div
      className={cn(
        'inline-flex items-center text-xs font-medium rounded-full px-2.5 py-1',
        saveStatus === 'Error'
          ? 'bg-destructive/10 text-destructive'
          : 'bg-muted/80 text-muted-foreground'
      )}
    >
      {saveStatus === 'Saving...' ? (
        <Loader2 className="w-3 h-3 mr-1 animate-spin text-primary" />
      ) : saveStatus === 'Error' ? (
        <AlertCircle className="w-3 h-3 mr-1" />
      ) : (
        <Check className="w-3 h-3 mr-1 text-emerald-500" />
      )}
      {!compact && <span>{saveStatus}</span>}
    </div>
  );

  if (isLoading) {
    return <NotesSkeleton />;
  }

  const aiHasOutput = Boolean(summary || flashcards.length > 0 || aiError || isGenerating);

  return (
    <div className="flex-none flex flex-col min-h-0 w-full max-w-6xl mx-auto md:px-8 md:py-6 mt-1 md:mt-0 h-[calc(100dvh-4.25rem-env(safe-area-inset-top))] max-h-[calc(100dvh-4.25rem-env(safe-area-inset-top))] md:h-[100dvh] md:max-h-[100dvh] overflow-hidden">
      {/* Shared Hidden Document Input (works on mobile & desktop) */}
      <input
        type="file"
        accept="application/pdf,image/*"
        className="hidden"
        ref={fileInputRef}
        onChange={handlePdfUpload}
      />

      {/* Desktop Header */}
      <div className="hidden md:flex mb-5 flex-row items-center justify-between gap-4 flex-shrink-0">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">AI Notes</h1>
          <div className="flex items-center space-x-2 mt-1">
            <p className="text-muted-foreground text-sm">
              Capture ideas, generate flashcards, and learn.
            </p>
            <span className="text-muted-foreground/50">•</span>
            {renderSaveBadge()}
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setIsEditing(!isEditing)}
            className="border bg-background text-foreground px-4 py-2 rounded-lg font-medium text-sm hover:bg-muted transition-colors inline-flex items-center gap-2"
          >
            {isEditing ? <Eye className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
            <span>{isEditing ? 'Preview' : 'Edit'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingPdf}
            className="border bg-background text-foreground px-4 py-2 rounded-lg font-medium text-sm hover:bg-muted transition-colors inline-flex items-center gap-2 disabled:opacity-50"
          >
            {isUploadingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>Import PDF</span>
          </button>

          <button
            type="button"
            onClick={createNewNote}
            className="bg-primary text-primary-foreground px-4 py-2 rounded-lg font-medium text-sm hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>New Note</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="border-0 md:border md:rounded-2xl shadow-none md:shadow-sm flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden bg-card">
        {/* Mobile Unified Top Navigation & Action Bar */}
        <div className="md:hidden flex-shrink-0 bg-card/95 backdrop-blur-md border-b">
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            {/* Segmented Mode Switcher */}
            <div
              role="tablist"
              aria-label="Notes view"
              className="inline-flex items-center p-0.5 bg-muted/70 rounded-xl border border-border/50"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mobileView === 'list'}
                onClick={() => setMobileView('list')}
                className={cn(
                  'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1',
                  mobileView === 'list'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Folder className="w-3.5 h-3.5" />
                <span>Notes</span>
                <span className="text-[10px] opacity-75">({notesList.length})</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mobileView === 'editor'}
                onClick={() => setMobileView('editor')}
                className={cn(
                  'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1',
                  mobileView === 'editor'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{quizActive ? 'Quiz' : 'Note'}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mobileView === 'ai'}
                onClick={() => setMobileView('ai')}
                className={cn(
                  'relative px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1',
                  mobileView === 'ai'
                    ? 'bg-background text-primary shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span>AI</span>
                {aiHasOutput && mobileView !== 'ai' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                )}
              </button>
            </div>

            {/* Always-accessible Mobile Actions */}
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingPdf}
                aria-label="Import PDF or document"
                title="Import PDF or image scan"
                className="h-8 w-8 rounded-lg border border-border/70 bg-background text-foreground flex items-center justify-center hover:bg-muted active:scale-95 transition-all disabled:opacity-50"
              >
                {isUploadingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={createNewNote}
                className="h-8 px-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1 shadow-sm hover:opacity-90 active:scale-95 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>
            </div>
          </div>

          {/* Mobile Contextual Editor Sub-bar */}
          {mobileView === 'editor' && !quizActive && (
            <div className="px-3 py-1.5 border-t border-border/50 bg-muted/20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {renderSaveBadge()}
                <span className="text-xs text-muted-foreground truncate">
                  {activeNote.folder?.trim() || 'General'}
                </span>
              </div>

              <div
                className="inline-flex items-center p-0.5 bg-muted/80 rounded-lg border border-border/50 flex-shrink-0"
                role="group"
                aria-label="Note mode"
              >
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-all',
                    !isEditing
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Eye className="w-3 h-3" />
                  <span>Read</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-all',
                    isEditing
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar - Searchable & Folder-Grouped Note List */}
        <div
          className={cn(
            'w-full md:w-64 lg:w-72 flex-1 md:flex-none md:h-auto border-r-0 md:border-r bg-muted/15 flex-col min-h-0',
            mobileView === 'list' ? 'flex' : 'hidden md:flex'
          )}
        >
          {/* Search Input */}
          <div className="p-3 border-b border-border/60 flex-shrink-0 bg-card/40">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes, folders, #tags..."
                aria-label="Search notes"
                className="w-full pl-8 pr-8 py-2 text-xs md:text-sm bg-background border border-border/70 rounded-xl outline-none focus:border-primary/60 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3 pb-36 md:pb-6 space-y-5">
            {Object.keys(groupedNotes).length === 0 ? (
              <div className="text-center py-10 px-4">
                <p className="text-sm font-medium text-muted-foreground mb-3">
                  No matching notes found.
                </p>
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Clear filter
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={createNewNote}
                    className="bg-primary text-primary-foreground px-3.5 py-2 rounded-lg text-xs font-medium"
                  >
                    + Create First Note
                  </button>
                )}
              </div>
            ) : (
              Object.keys(groupedNotes).map((folder) => (
                <div key={folder}>
                  <div className="flex items-center justify-between px-2 mb-1.5">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider truncate">
                      {folder}
                    </p>
                    <span className="text-[11px] text-muted-foreground/70 font-medium">
                      {groupedNotes[folder].length}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {groupedNotes[folder].map((note: Note) => {
                      const isActive = String(note.id) === String(activeNoteId);
                      const noteDate = formatShortDate(note.updated_at);
                      return (
                        <div
                          key={note.id}
                          className={cn(
                            'group relative flex items-start gap-2 rounded-xl border transition-all',
                            isActive
                              ? 'bg-primary/10 border-primary/25 text-foreground shadow-sm'
                              : 'bg-card/50 md:bg-transparent border-border/40 md:border-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => selectNote(note)}
                            className="flex-1 min-w-0 text-left px-3 py-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={cn(
                                  'truncate text-sm font-medium',
                                  isActive ? 'text-primary font-semibold' : 'text-foreground'
                                )}
                              >
                                {note.title || 'Untitled Note'}
                              </span>
                              {noteDate && (
                                <span className="text-[10px] text-muted-foreground/70 flex-shrink-0">
                                  {noteDate}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                              {stripMarkdownPreview(note.content)}
                            </p>
                          </button>

                          <button
                            type="button"
                            aria-label={`Delete ${note.title || 'Untitled Note'}`}
                            onClick={(e) => deleteNote(String(note.id), e)}
                            className={cn(
                              'mt-2 mr-2 p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all flex-shrink-0',
                              'opacity-80 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100',
                              isActive && 'md:opacity-100'
                            )}
                          >
                            <Trash className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Editor / Preview / Quiz Pane */}
        <div
          className={cn(
            'flex-1 flex-col relative min-h-0 overflow-hidden',
            mobileView === 'editor' ? 'flex' : 'hidden md:flex'
          )}
        >
          {/* Inline Document Upload / Status Banner */}
          {(isUploadingPdf || statusNotice || (aiError && mobileView === 'editor')) && (
            <div
              className={cn(
                'px-4 py-2 text-xs font-medium border-b flex items-center justify-between gap-2 flex-shrink-0',
                aiError && !statusNotice
                  ? 'bg-destructive/10 text-destructive border-destructive/20'
                  : 'bg-primary/10 text-primary border-primary/20'
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                {isUploadingPdf && <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />}
                <span className="truncate">{statusNotice || aiError}</span>
              </div>
              {!isUploadingPdf && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusNotice('');
                    setAiError('');
                  }}
                  aria-label="Dismiss notice"
                  className="p-0.5 hover:opacity-70 flex-shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {quizActive ? (
              <div className="w-full flex-1 min-h-0 p-4 md:p-8 pb-36 md:pb-8 overflow-y-auto flex flex-col">
                <div className="max-w-2xl w-full my-auto mx-auto bg-card border rounded-2xl shadow-sm p-5 md:p-8">
                  {quizFinished ? (
                    <div className="text-center py-8 md:py-12">
                      <h2 className="text-2xl md:text-3xl font-bold mb-3">Quiz Complete!</h2>
                      <p className="text-lg md:text-xl text-muted-foreground mb-8">
                        You scored {quizScore?.correct ?? 0} out of{' '}
                        {quizScore?.total ?? quizQuestions.length}
                      </p>
                      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentQuestionIndex(0);
                            setQuizScore(null);
                            setSelectedAnswer(null);
                            setShowExplanation(false);
                            setQuizFinished(false);
                          }}
                          className="w-full sm:w-auto border bg-background text-foreground px-5 py-2.5 rounded-xl font-medium hover:bg-muted transition-colors"
                        >
                          Retry Quiz
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQuizActive(false);
                            setQuizFinished(false);
                          }}
                          className="w-full sm:w-auto bg-primary text-primary-foreground px-6 py-2.5 rounded-xl font-medium hover:opacity-90 transition-opacity"
                        >
                          Back to Note
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-4 mb-6">
                        <span className="text-xs font-semibold text-muted-foreground tracking-widest uppercase">
                          Question {currentQuestionIndex + 1} of {quizQuestions.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setQuizActive(false);
                            setQuizFinished(false);
                          }}
                          className="text-xs md:text-sm text-muted-foreground hover:text-foreground underline"
                        >
                          Exit Quiz
                        </button>
                      </div>
                      <h2 className="text-lg md:text-xl font-medium mb-6 leading-relaxed">
                        {quizQuestions[currentQuestionIndex]?.question}
                      </h2>
                      <div className="space-y-2.5">
                        {quizQuestions[currentQuestionIndex]?.options.map(
                          (opt: string, i: number) => {
                            const isSelected = selectedAnswer === opt;
                            const isCorrect =
                              opt === quizQuestions[currentQuestionIndex].correctAnswer;
                            const showStatus = showExplanation;

                            let optionStyle = 'bg-background hover:border-primary/50';
                            if (showStatus) {
                              if (isCorrect) {
                                optionStyle =
                                  'bg-emerald-500/10 border-emerald-500/50 text-emerald-600 dark:text-emerald-400';
                              } else if (isSelected) {
                                optionStyle =
                                  'bg-destructive/10 border-destructive/50 text-destructive';
                              } else {
                                optionStyle = 'bg-background opacity-50';
                              }
                            } else if (isSelected) {
                              optionStyle = 'bg-primary/10 border-primary';
                            }

                            return (
                              <button
                                key={i}
                                type="button"
                                disabled={showExplanation}
                                onClick={() => handleAnswerSubmit(opt)}
                                className={cn(
                                  'w-full text-left p-3.5 md:p-4 rounded-xl border transition-all duration-200 text-sm md:text-base font-medium',
                                  optionStyle
                                )}
                              >
                                {opt}
                              </button>
                            );
                          }
                        )}
                      </div>

                      {showExplanation && (
                        <div className="mt-6 animate-in fade-in slide-in-from-bottom-4">
                          <div className="bg-muted p-4 md:p-5 rounded-xl text-sm leading-relaxed mb-5 border">
                            <span className="font-semibold block mb-1.5">Explanation:</span>
                            {quizQuestions[currentQuestionIndex].explanation}
                          </div>
                          <button
                            type="button"
                            onClick={nextQuestion}
                            className="w-full bg-primary text-primary-foreground py-3 rounded-xl font-medium hover:opacity-90 transition-opacity"
                          >
                            {currentQuestionIndex < quizQuestions.length - 1
                              ? 'Next Question'
                              : 'Finish Quiz'}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ) : isEditing ? (
              <div className="w-full flex-1 flex flex-col min-h-0 bg-card">
                {/* Compact Metadata Grid */}
                <div className="px-4 md:px-8 pt-3 md:pt-5 pb-2.5 border-b border-border/40 bg-muted/10 grid grid-cols-2 gap-2 flex-shrink-0">
                  <div className="relative">
                    <Folder className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={activeNote.folder || ''}
                      onChange={(e) =>
                        updateNoteFields(String(activeNote.id), { folder: e.target.value })
                      }
                      aria-label="Folder"
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs md:text-sm font-medium bg-background border border-border/70 rounded-lg outline-none focus:border-primary/60 transition-colors"
                      placeholder="Folder (e.g., Physics)"
                    />
                  </div>
                  <div className="relative">
                    <span className="text-xs font-semibold text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      #
                    </span>
                    <input
                      type="text"
                      value={tagsInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setTagsInput(raw);
                        updateNoteFields(String(activeNote.id), {
                          tags: normalizeTags(raw),
                        });
                      }}
                      aria-label="Tags"
                      className="w-full pl-7 pr-2.5 py-1.5 text-xs md:text-sm bg-background border border-border/70 rounded-lg outline-none focus:border-primary/60 transition-colors"
                      placeholder="Tags (comma separated)"
                    />
                  </div>
                </div>

                {/* Wrapping Auto-Height Title Input */}
                <textarea
                  ref={titleTextareaRef}
                  rows={1}
                  value={activeNote.title}
                  onChange={(e) =>
                    updateNoteFields(String(activeNote.id), { title: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                    }
                  }}
                  aria-label="Note title"
                  className="w-full px-4 md:px-8 pt-3.5 pb-2 text-xl sm:text-2xl md:text-3xl font-bold leading-snug bg-transparent outline-none resize-none overflow-hidden placeholder:text-muted-foreground/35 flex-shrink-0"
                  placeholder="Note Title..."
                />

                <textarea
                  className="w-full flex-1 px-4 md:px-8 pt-1 pb-36 md:pb-10 resize-none bg-transparent outline-none font-mono text-sm md:text-base leading-relaxed overflow-y-auto"
                  value={activeNote.content}
                  onChange={(e) =>
                    updateNoteFields(String(activeNote.id), { content: e.target.value })
                  }
                  aria-label="Note content"
                  placeholder="Start typing your markdown or LaTeX notes here..."
                />
              </div>
            ) : (
              <div className="w-full flex-1 min-h-0 px-4 py-5 md:p-8 pb-36 md:pb-10 overflow-y-auto overflow-x-hidden bg-card">
                <div className="mb-5 md:mb-7">
                  <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
                    <span className="text-xs font-semibold px-2.5 py-1 bg-primary/10 text-primary rounded-md">
                      {activeNote.folder?.trim() || 'General'}
                    </span>
                    {activeTags.map((tag: string) => (
                      <span
                        key={tag}
                        className="text-xs text-muted-foreground bg-muted px-2.5 py-1 rounded-md"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight break-words">
                    {activeNote.title || 'Untitled Note'}
                  </h2>
                </div>

                {activeNote.content.trim() ? (
                  <div className="prose prose-sm md:prose-base dark:prose-invert max-w-none break-words prose-headings:font-semibold prose-a:text-primary prose-pre:overflow-x-auto prose-table:block prose-table:overflow-x-auto [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1">
                    <Markdown
                      remarkPlugins={[remarkGfm, remarkMath]}
                      rehypePlugins={[rehypeRaw, rehypeKatex]}
                    >
                      {activeNote.content}
                    </Markdown>
                  </div>
                ) : (
                  <div className="border border-dashed border-border rounded-2xl p-6 text-center bg-muted/20 my-4">
                    <p className="text-sm text-muted-foreground mb-4">
                      This note is empty. Start writing or import a PDF/image scan to build study
                      notes.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsEditing(true)}
                        className="bg-primary text-primary-foreground px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Write Note</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="border bg-background text-foreground px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Import PDF</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* AI Sidebar / Mobile AI Tab */}
        <div
          className={cn(
            'w-full md:w-72 lg:w-80 flex-1 md:flex-none md:h-auto border-l-0 md:border-l bg-muted/10 p-4 md:p-6 pb-36 md:pb-8 flex-col min-h-0 overflow-y-auto',
            mobileView === 'ai' ? 'flex' : 'hidden md:flex'
          )}
        >
          {/* Mobile AI Header */}
          <div className="md:hidden mb-4 pb-3 flex items-center justify-between border-b flex-shrink-0">
            <div className="min-w-0">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary flex-shrink-0" />
                <span>AI Tools</span>
              </h2>
              <p className="text-xs text-muted-foreground truncate mt-0.5">
                {activeNote.title || 'Untitled Note'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileView('editor')}
              className="border bg-background px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 hover:bg-muted flex-shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Note</span>
            </button>
          </div>

          <h3 className="hidden md:flex font-semibold mb-5 items-center space-x-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <span>AI Tools</span>
          </h3>

          {/* 2x2 Compact Grid on Mobile, Stacked Cards on Desktop */}
          <div className="grid grid-cols-2 md:grid-cols-1 gap-2.5 mb-6 flex-shrink-0">
            <button
              type="button"
              onClick={handleGenerateSummary}
              disabled={isGenerating || !activeNote.content.trim()}
              className="border bg-background text-xs md:text-sm font-medium py-2.5 px-3 rounded-xl hover:border-primary/50 transition-colors disabled:opacity-50 inline-flex items-center justify-center md:justify-start gap-2"
            >
              <FileText className="w-4 h-4 text-primary flex-shrink-0" />
              <span>Summarize</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateFlashcards}
              disabled={isGenerating || !activeNote.content.trim()}
              className="border bg-background text-xs md:text-sm font-medium py-2.5 px-3 rounded-xl hover:border-primary/50 transition-colors disabled:opacity-50 inline-flex items-center justify-center md:justify-start gap-2"
            >
              <Layers className="w-4 h-4 text-primary flex-shrink-0" />
              <span>Flashcards</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateQuiz}
              disabled={isGenerating || !activeNote.content.trim()}
              className="bg-primary text-primary-foreground text-xs md:text-sm font-medium py-2.5 px-3 rounded-xl hover:opacity-90 transition-opacity shadow-sm disabled:opacity-50 inline-flex items-center justify-center md:justify-start gap-2"
            >
              <HelpCircle className="w-4 h-4 flex-shrink-0" />
              <span>AI Quiz</span>
            </button>

            <button
              type="button"
              onClick={handleCompileDNA}
              disabled={isGenerating || !activeNote.content.trim()}
              className="bg-purple-600 text-white text-xs md:text-sm font-medium py-2.5 px-3 rounded-xl hover:opacity-90 transition-opacity shadow-sm disabled:opacity-50 inline-flex items-center justify-center md:justify-start gap-2"
            >
              <Dna className="w-4 h-4 flex-shrink-0" />
              <span className="truncate">Knowledge DNA</span>
            </button>
          </div>

          {!activeNote.content.trim() && !isGenerating && (
            <div className="border border-dashed rounded-xl p-4 text-center text-xs text-muted-foreground mb-4">
              Add content to your note first to unlock AI summaries, flashcards, quizzes, and
              Knowledge DNA.
            </div>
          )}

          {isGenerating && (
            <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="w-7 h-7 animate-spin mb-3 text-primary" />
              <p className="text-sm font-medium">AI is thinking...</p>
            </div>
          )}

          {!isGenerating && aiError && (
            <div className="bg-destructive/10 border border-destructive/25 text-destructive p-3.5 rounded-xl text-xs md:text-sm mb-4">
              {aiError}
            </div>
          )}

          {!isGenerating && summary && (
            <div className="bg-primary/5 border-primary/20 border p-4 rounded-xl text-sm leading-relaxed mb-4">
              <p className="font-semibold text-primary mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Summary</span>
              </p>
              <div className="prose prose-sm dark:prose-invert max-w-none break-words">
                <Markdown
                  remarkPlugins={[remarkGfm, remarkMath]}
                  rehypePlugins={[rehypeRaw, rehypeKatex]}
                >
                  {summary}
                </Markdown>
              </div>
            </div>
          )}

          {!isGenerating && flashcards.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-primary text-sm sm:text-base">
                  Flashcards ({flashcards.length})
                </p>
                <button
                  type="button"
                  onClick={() => setIsReviewModalOpen(true)}
                  className="px-3 py-1.5 bg-primary text-primary-foreground text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 shadow-sm"
                  title="Start FSRS scientific spaced repetition review session"
                >
                  <Brain className="w-3.5 h-3.5" />
                  <span>FSRS Review</span>
                </button>
              </div>
              {flashcards.map((fc, i) => (
                <div key={i} className="bg-card border p-3.5 rounded-xl shadow-sm">
                  <p className="text-[11px] font-semibold text-muted-foreground mb-1 uppercase tracking-wider">
                    Front
                  </p>
                  <p className="text-sm font-medium mb-2.5">{fc.front}</p>
                  <p className="text-[11px] font-semibold text-muted-foreground mb-1 uppercase tracking-wider">
                    Back
                  </p>
                  <p className="text-sm text-muted-foreground">{fc.back}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <SpacedReviewModal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        noteId={String(activeNote?.id || 'new')}
        noteTitle={activeNote?.title || 'Untitled Note'}
        cards={
          fsrsCards.length > 0
            ? fsrsCards
            : flashcards.map((fc) =>
                createStudyCard(fc.front, fc.back, String(activeNote?.id || 'new'))
              )
        }
        onUpdateCards={(updated) => setFsrsCards(updated)}
      />
    </div>
  );
}
