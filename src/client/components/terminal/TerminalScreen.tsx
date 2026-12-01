import React from 'react';
import { styles } from '../../ui/styles';
import { EDITOR_BASE_FONT_WEIGHT, EDITOR_TERMINAL_FONT_STACK } from '../editor/editor-style-model';
import {
  copyTerminalText,
  createTerminalLinkProvider,
  directTerminalShortcut,
  handleTerminalPasteEvent,
  loadXterm,
  readEventStream,
  terminalMatches,
  terminalLastBlockSelection,
  writeTerminalText,
  type TerminalEmulator,
} from '../../find-tool';
import {
  appendTerminalLiveBuffer,
  callTerminal,
  cwdFromOsc7,
  resetTerminalLiveBuffer,
  takeTerminalRestoreBuffer,
  terminalSnapshotMetadata,
  terminalTheme,
} from '../../terminal';
import { currentEditorWorkspaceId, currentSessionId } from '../editor/editor-path-model';

export interface TerminalFindState {
  query: string;
  index: number;
}

export interface TerminalScreenProps {
  terminalId: string | null;
  t: (key: string, params?: Record<string, unknown>) => string;
  terminals?: unknown[];
  fontSize: number;
  find: TerminalFindState | null;
  onGrid?: (size: { cols: number; rows: number }) => void;
  onError?: (message: string) => void;
  onExit?: (code: number | null) => void;
  onEmulator?: (emulator: TerminalEmulator | null) => void;
  onInput?: (data: string) => void;
  onTitle?: (title: string) => void;
  onCwd?: (cwd: string) => void;
  onClipboardNotice?: (message: string) => void;
  onPastedText?: (text: string) => void;
  getCwd: () => string;
  focusGeneration?: number;
  reclaimFocus?: boolean;
}

interface TerminalScreenHandlers {
  onGrid?: (size: { cols: number; rows: number }) => void;
  onError?: (message: string) => void;
  onExit?: (code: number | null) => void;
  onEmulator?: (emulator: TerminalEmulator | null) => void;
  onInput?: (data: string) => void;
  onTitle?: (title: string) => void;
  onCwd?: (cwd: string) => void;
  onClipboardNotice?: (message: string) => void;
  onPastedText?: (text: string) => void;
}

interface XtermFitAddon {
  fit: () => void;
}

/**
 * Install IDEA's macOS terminal clipboard and clear keys at xterm's own key
 * boundary.
 *
 * The desktop shell owns Command+C/V accelerators, so an async Clipboard API
 * branch in a React listener can lose the event before it reaches the PTY.
 * This handler is attached to every xterm, including a terminal moved into the
 * editor area.
 * @param emulator - opened xterm instance.
 * @param getTerminalId - reads the live PTY identity for the current tab.
 * @param getTranslation - reads the current localizer without remounting xterm.
 * @param onClipboardNotice - transient clipboard failure/report callback.
 * @returns whether this build exposes xterm's custom key handler.
 */
function installTerminalKeyHandler(
  emulator: TerminalEmulator,
  getTerminalId: () => string | null,
  getTranslation: () => (key: string, params?: Record<string, unknown>) => string,
  onClipboardNotice?: (message: string) => void,
): boolean {
  if (typeof emulator.attachCustomKeyEventHandler !== 'function') return false;
  emulator.attachCustomKeyEventHandler((event) => {
    if (event.type !== 'keydown') return true;
    const selection = typeof emulator.getSelection === 'function' ? emulator.getSelection() : '';
    const action = directTerminalShortcut(event, selection !== '');
    if (action === 'copy') {
      event.preventDefault();
      event.stopPropagation();
      copyTerminalText(emulator, selection, getTranslation(), onClipboardNotice);
      return false;
    }
    if (action === 'copyBlock') {
      event.preventDefault();
      event.stopPropagation();
      const range = terminalLastBlockSelection(emulator.buffer?.active);
      if (range === null) return false;
      emulator.selectLines?.(range.start, range.end);
      emulator.focus?.();
      const text = typeof emulator.getSelection === 'function' ? emulator.getSelection() : '';
      copyTerminalText(emulator, text, getTranslation(), onClipboardNotice);
      return false;
    }
    if (action === 'paste') {
      /* Let the browser deliver the native paste event. Its clipboardData is
         available in Web over plain HTTP where navigator.clipboard is not. */
      return true;
    }
    if (action === 'clear') {
      event.preventDefault();
      event.stopPropagation();
      emulator.clear();
      emulator.clearSelection();
      return false;
    }
    return true;
  });
  return true;
}

function TerminalScreen({
  terminalId,
  t,
  fontSize,
  find,
  onGrid,
  onError,
  onExit,
  onEmulator,
  onInput,
  onTitle,
  onClipboardNotice,
  onPastedText,
  /* The shell's own directory reports (OSC 7); without it here the emulator
     would call an `undefined` name and take the pane down. */
  onCwd,
  getCwd,
  focusGeneration = 0,
  reclaimFocus = true,
}: TerminalScreenProps) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const emulatorRef = React.useRef<TerminalEmulator | null>(null);
  const fitRef = React.useRef<XtermFitAddon | null>(null);
  const [ready, setReady] = React.useState(false);
  /* The dock is hidden by CSS rather than unmounted, so the terminal must
     reclaim the caret when it becomes visible again. */
  const [visible, setVisible] = React.useState(false);
  const sizeRef = React.useRef({
    cols: 80,
    rows: 24,
  });
  const replayingRef = React.useRef(false);
  const replayQueueRef = React.useRef<string[]>([]);
  const replayMetadataRef = React.useRef<ReturnType<typeof terminalSnapshotMetadata>>({});
  const suppressMetadataRef = React.useRef(false);
  const handlersRef = React.useRef<TerminalScreenHandlers>({});
  const terminalIdRef = React.useRef(terminalId);
  const translationRef = React.useRef(t);
  terminalIdRef.current = terminalId;
  translationRef.current = t;
  /* Every callback the emulator mount may call must be registered here; a new one
     that is passed in but not listed stays `undefined` and fails silently (round
     122: `onCwd` was missing, so OSC 7 never reached the terminal state). */
  handlersRef.current = {
    onGrid,
    onError,
    onExit,
    onEmulator,
    onInput,
    onTitle,
    onCwd,
    onClipboardNotice,
    onPastedText,
  };
  const measureGrid = React.useCallback((): void => {
    const node = hostRef.current;
    const emulator = emulatorRef.current;
    const fit = fitRef.current;
    if (!ready || node === null || emulator === null || fit === null) return;
    /* FitAddon needs a laid-out element; skip the frame where it has none. */
    if (node.clientWidth === 0 || node.clientHeight === 0) return;
    fit.fit();
    const cols = Math.max(2, Math.min(500, emulator.cols));
    const rows = Math.max(1, Math.min(200, emulator.rows));
    /* A measuring screen has no PTY yet: it still REPORTS the size, which is
       how a fresh shell is spawned at the real width instead of a guess. */
    if (cols === sizeRef.current.cols && rows === sizeRef.current.rows) return;
    sizeRef.current = {
      cols,
      rows,
    };
    handlersRef.current.onGrid?.({
      cols,
      rows,
    });
    if (terminalId !== null)
      void callTerminal({
        op: 'resize',
        id: terminalId,
        cols,
        rows,
      }).catch(() => {});
  }, [ready, terminalId]);
  const setHostNode = React.useCallback((node: HTMLDivElement | null) => {
    hostRef.current?.__dshTerminalVisibilityObserver?.disconnect?.();
    hostRef.current = node;
    if (node === null) {
      setVisible(false);
      return;
    }
    const update = () => {
      const rect = node.getBoundingClientRect();
      setVisible(rect.width > 0 && rect.height > 0 && node.offsetParent !== null);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    node.__dshTerminalVisibilityObserver?.disconnect?.();
    node.__dshTerminalVisibilityObserver = observer;
  }, []);

  /* Create the emulator once the screen node exists. */
  React.useEffect(() => {
    const node = hostRef.current;
    if (node === null) return;
    let disposed = false;
    let removePaste = (): void => {};
    loadXterm().then(
      ({ Terminal, FitAddon }) => {
        if (disposed || node === null) return;
        const emulator = new Terminal({
          fontFamily: EDITOR_TERMINAL_FONT_STACK,
          fontSize,
          fontWeight: EDITOR_BASE_FONT_WEIGHT,
          lineHeight: 1.25,
          cursorBlink: true,
          scrollback: 2000,
          theme: terminalTheme(node),
        });
        const fit = new FitAddon();
        emulator.loadAddon(fit);
        emulator.open(node);
        installTerminalKeyHandler(
          emulator,
          () => terminalIdRef.current,
          () => translationRef.current,
          (message) => handlersRef.current.onClipboardNotice?.(message),
        );
        const paste = (event: ClipboardEvent): void => {
          handleTerminalPasteEvent(event, (text) => {
            const currentTerminalId = terminalIdRef.current;
            if (currentTerminalId !== null) {
              void writeTerminalText(
                emulator,
                { id: currentTerminalId, state: 'running' },
                text,
                translationRef.current,
              ).then((written) => {
                if (written) {
                  handlersRef.current.onPastedText?.(text);
                  if (text.trimEnd().includes('\n')) {
                    handlersRef.current.onClipboardNotice?.(translationRef.current('editor.terminalPasted'));
                  }
                }
              });
            }
          });
        };
        node.addEventListener('paste', paste, true);
        removePaste = () => node.removeEventListener('paste', paste, true);
        emulator.onData((data) => handlersRef.current.onInput?.(data));
        /* Shells publish their title over OSC 0/2; follow it like IDEA's terminal tabs. */
        emulator.onTitleChange((title) => {
          if (suppressMetadataRef.current) return;
          handlersRef.current.onTitle?.(title);
        });
        /* OSC 7 is how a shell reports `cd`; without it every menu action kept
         pointing at the tab's original directory. */
        /* `parser.registerOscHandler` exists on xterm 5.x; guard anyway, because a
         missing method here would take the whole emulator mount down. */
        if (typeof emulator.parser?.registerOscHandler === 'function') {
          emulator.parser.registerOscHandler(7, (payload) => {
            if (suppressMetadataRef.current) return true;
            const cwd = cwdFromOsc7(payload);
            if (cwd !== null) handlersRef.current.onCwd?.(cwd);
            return true;
          });
        }
        /* IDEA underlines URLs and existing workspace files; both open on ⌘/Ctrl+click. */
        const linkDisposable = emulator.registerLinkProvider(createTerminalLinkProvider(emulator, () => getCwd()));
        emulatorRef.current = emulator;
        fitRef.current = fit;
        handlersRef.current.onEmulator?.(emulator);
        setReady(true);
        return () => linkDisposable.dispose();
      },
      (failure) => {
        if (!disposed) handlersRef.current.onError?.(failure instanceof Error ? failure.message : String(failure));
      },
    );
    return () => {
      disposed = true;
      removePaste();
      emulatorRef.current?.dispose();
      emulatorRef.current = null;
      fitRef.current = null;
      handlersRef.current.onEmulator?.(null);
    };
  }, []);

  /* Follow this terminal's output stream, replaying its retained screen. */
  React.useEffect(() => {
    const emulator = emulatorRef.current;
    if (!ready || terminalId === null || emulator === null) return;
    const controller = new AbortController();
    emulator.reset();
    const finishReplay = (): void => {
      if (!replayingRef.current) return;
      replayingRef.current = false;
      suppressMetadataRef.current = false;
      const metadata = replayMetadataRef.current;
      replayMetadataRef.current = {};
      if (metadata.title !== undefined) handlersRef.current.onTitle?.(metadata.title);
      if (metadata.cwd !== undefined) handlersRef.current.onCwd?.(metadata.cwd);
      const queued = replayQueueRef.current;
      replayQueueRef.current = [];
      for (const data of queued) emulator.write(data);
    };
    const sessionId = currentSessionId();
    const workspaceId = currentEditorWorkspaceId();
    const url = `api/dsh-editor/terminal/stream?sessionId=${encodeURIComponent(sessionId)}&workspaceId=${encodeURIComponent(workspaceId)}&id=${encodeURIComponent(terminalId)}`;
    fetch(url, {
      signal: controller.signal,
      headers: {
        accept: 'text/event-stream',
      },
    })
      .then((response) => {
        if (!response.ok) throw new Error(`terminal stream HTTP ${response.status}`);
        return readEventStream(
          response,
          (event) => {
            if (event.type === 'snapshot') {
              const restored = takeTerminalRestoreBuffer(terminalId);
              resetTerminalLiveBuffer(terminalId, event.data, restored);
              emulator.reset();
              replayingRef.current = true;
              suppressMetadataRef.current = true;
              replayQueueRef.current = [];
              replayMetadataRef.current = terminalSnapshotMetadata(event.data);
              if (restored !== '') emulator.write(restored);
              if (event.data === '') finishReplay();
              else emulator.write(event.data, finishReplay);
            } else if (event.type === 'data') {
              appendTerminalLiveBuffer(terminalId, event.data);
              if (replayingRef.current) {
                replayQueueRef.current.push(event.data);
                return;
              }
              emulator.write(event.data);
            } else if (event.type === 'exit') {
              const exitText = `\r\n[process exited${event.code === null ? '' : ` with code ${event.code}`}]\r\n`;
              appendTerminalLiveBuffer(terminalId, exitText);
              if (replayingRef.current) replayQueueRef.current.push(exitText);
              else emulator.write(exitText);
              handlersRef.current.onExit?.(event.code ?? null);
            } else if (event.type === 'error') {
              handlersRef.current.onError?.(event.message);
            }
          },
          controller.signal,
        );
      })
      .catch((failure) => {
        if (controller.signal.aborted) return;
        handlersRef.current.onError?.(failure instanceof Error ? failure.message : String(failure));
      });
    return () => {
      controller.abort();
      replayingRef.current = false;
      suppressMetadataRef.current = false;
      replayQueueRef.current = [];
      replayMetadataRef.current = {};
    };
  }, [terminalId, ready]);

  /* Keep the PTY grid in step with the pane's real size. */
  React.useEffect(() => {
    const node = hostRef.current;
    if (!ready || node === null) return;
    measureGrid();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measureGrid);
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [measureGrid, ready]);

  /* Font size changes the xterm cell grid, so fit and report the new PTY size. */
  React.useEffect(() => {
    const emulator = emulatorRef.current;
    if (!ready || emulator === null) return;
    emulator.options.fontSize = fontSize;
    measureGrid();
  }, [fontSize, measureGrid, ready]);

  /* IDEA focuses the terminal when it is raised with Alt+F12, and restores
     focus when the dock comes back after another tool window or a diff. */
  React.useEffect(() => {
    if (!ready || reclaimFocus !== true) return;
    emulatorRef.current?.focus();
  }, [ready, reclaimFocus, visible, focusGeneration]);

  /* Follow the app's color scheme without restarting the shell. */
  React.useEffect(() => {
    if (!ready) return;
    const node = hostRef.current;
    const emulator = emulatorRef.current;
    if (node === null || emulator === null) return;
    const apply = () => {
      emulator.options.theme = terminalTheme(node);
    };
    const observer = new MutationObserver(apply);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-ds-dark-theme', 'class', 'style'],
    });
    return () => observer.disconnect();
  }, [ready]);

  /* Highlight and scroll to the requested find match inside this pane. */
  React.useEffect(() => {
    const emulator = emulatorRef.current;
    if (!ready || emulator === null || find === null) return;
    if (find.query === '') {
      emulator.clearSelection();
      return;
    }
    const hits = terminalMatches(emulator, find.query);
    if (hits.length === 0) {
      emulator.clearSelection();
      return;
    }
    const hit = hits[Math.min(find.index, hits.length - 1)];
    emulator.select(hit.column, hit.row, find.query.length);
    emulator.scrollToLine(hit.row - Math.floor(emulator.rows / 2));
  }, [ready, find?.query, find?.index]);
  return (
    <div
      ref={setHostNode}
      style={styles.xtermHost}
      data-dsh-terminal-pane=''
      onClick={() => emulatorRef.current?.focus()}
    />
  );
}

export { TerminalScreen };
