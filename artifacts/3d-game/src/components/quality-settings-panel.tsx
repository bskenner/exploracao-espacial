import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import './quality-settings-panel.css';

export type GraphicsQuality = 'baixa' | 'media' | 'alta';

export interface QualitySettingsPanelProps {
  quality: GraphicsQuality;
  sensitivity: number;
  volume: number;
  onQualityChange: (quality: GraphicsQuality) => void;
  onSensitivityChange: (sensitivity: number) => void;
  onVolumeChange: (volume: number) => void;
  onClose: () => void;
}

const qualityOptions: {
  value: GraphicsQuality;
  label: string;
  description: string;
  detail: string;
  bars: number;
}[] = [
  { value: 'baixa', label: 'Baixa', description: 'Mais fluidez', detail: 'SEM SOMBRAS', bars: 1 },
  { value: 'media', label: 'Média', description: 'Equilíbrio', detail: 'SOMBRAS', bars: 2 },
  { value: 'alta', label: 'Alta', description: 'Mais detalhes', detail: 'RESOLUÇÃO+', bars: 3 },
];

export default function QualitySettingsPanel({
  quality,
  sensitivity,
  volume,
  onQualityChange,
  onSensitivityChange,
  onVolumeChange,
  onClose,
}: QualitySettingsPanelProps) {
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    closeButtonRef.current?.focus();

    return () => previousFocusRef.current?.focus();
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const currentOption = (event.target as HTMLElement).closest<HTMLElement>('[role="radio"]');
      if (currentOption) {
        event.preventDefault();
        const options = Array.from(
          dialogRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [],
        );
        const currentIndex = options.indexOf(currentOption as HTMLButtonElement);
        const step = event.key === 'ArrowRight' ? 1 : -1;
        const next = options[(currentIndex + step + options.length) % options.length];
        if (next) {
          next.focus();
          const nextQuality = next.dataset.testid?.replace('quality-', '') as GraphicsQuality | undefined;
          if (nextQuality) onQualityChange(nextQuality);
        }
      }
      return;
    }

    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const safeSensitivity = Math.min(2, Math.max(0.5, sensitivity));
  const sensitivityLabel = `${safeSensitivity.toFixed(1).replace('.', ',')}×`;
  const safeVolume = Math.min(1, Math.max(0, volume));
  const volumeLabel = `${Math.round(safeVolume * 100)}%`;

  return (
    <div
      className="ma-settings-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-testid="settings-backdrop"
    >
      <section
        ref={dialogRef}
        className="ma-settings-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ma-settings-title"
        aria-describedby="ma-settings-description"
        onKeyDown={handleKeyDown}
        data-testid="settings-dialog"
      >
        <div className="ma-panel-topline" aria-hidden="true">
          <span className="ma-panel-coordinate">NAVE · ÍCARO</span>
          <span className="ma-panel-signal"><i /> SISTEMAS ESTÁVEIS</span>
        </div>

        <header className="ma-settings-header">
          <div className="ma-settings-heading">
            <span className="ma-settings-index">AJUSTES DE CAMPO / 02</span>
            <h2 id="ma-settings-title">Configurações</h2>
            <p id="ma-settings-description">Ajuste a leitura visual e a resposta dos controles da nave.</p>
          </div>
          <button
            ref={closeButtonRef}
            className="ma-settings-close"
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            data-testid="button-close-settings"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
            <span>ESC</span>
          </button>
        </header>

        <div className="ma-settings-divider" aria-hidden="true">
          <span />
        </div>

        <fieldset className="ma-settings-group ma-quality-group">
          <legend>
            <span className="ma-setting-number">01</span>
            <span className="ma-setting-title">Qualidade gráfica</span>
            <span className="ma-setting-unit">RENDERIZAÇÃO</span>
          </legend>
          <div className="ma-quality-options" role="radiogroup" aria-label="Qualidade gráfica">
            {qualityOptions.map((option) => {
              const selected = quality === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`ma-quality-option${selected ? ' is-selected' : ''}`}
                  onClick={() => onQualityChange(option.value)}
                  data-testid={`quality-${option.value}`}
                >
                  <span className="ma-quality-top">
                    <span className="ma-quality-label">{option.label}</span>
                    <span className="ma-radio-mark" aria-hidden="true"><i /></span>
                  </span>
                  <span className="ma-quality-description">{option.description}</span>
                  <span className="ma-quality-meter" aria-hidden="true">
                    {[0, 1, 2].map((bar) => (
                      <i key={bar} className={bar < option.bars ? 'is-lit' : ''} />
                    ))}
                    <small>{option.detail}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="ma-settings-group ma-sensitivity-group">
          <legend>
            <span className="ma-setting-number">02</span>
            <span className="ma-setting-title">Sensibilidade do mouse</span>
            <span className="ma-setting-unit">MIRA E CÂMERA</span>
          </legend>
          <div className="ma-sensitivity-readout">
            <span>Resposta de movimento</span>
            <output htmlFor="ma-sensitivity" aria-live="polite">{sensitivityLabel}</output>
          </div>
          <div className="ma-range-wrap">
            <span className="ma-range-end ma-range-low" aria-hidden="true">0,5×</span>
            <input
              id="ma-sensitivity"
              className="ma-sensitivity-range"
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={safeSensitivity}
              onChange={(event) => onSensitivityChange(Number(event.currentTarget.value))}
              aria-label="Sensibilidade do mouse"
              aria-valuetext={`${sensitivityLabel} de sensibilidade`}
              data-testid="input-mouse-sensitivity"
              style={{ '--ma-range-progress': `${((safeSensitivity - 0.5) / 1.5) * 100}%` } as CSSProperties}
            />
            <span className="ma-range-end ma-range-high" aria-hidden="true">2,0×</span>
          </div>
          <div className="ma-range-caption" aria-hidden="true">
            <span>PRECISA</span>
            <span>ÁGIL</span>
          </div>
        </fieldset>

        <fieldset className="ma-settings-group ma-audio-group">
          <legend>
            <span className="ma-setting-number">03</span>
            <span className="ma-setting-title">Volume do áudio</span>
            <span className="ma-setting-unit">SOM</span>
          </legend>
          <div className="ma-sensitivity-readout">
            <span>Efeitos e ambiente</span>
            <output htmlFor="ma-volume" aria-live="polite">{volumeLabel}</output>
          </div>
          <div className="ma-range-wrap">
            <span className="ma-range-end ma-range-low" aria-hidden="true">0%</span>
            <input
              id="ma-volume"
              className="ma-sensitivity-range"
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={safeVolume}
              onChange={(event) => onVolumeChange(Number(event.currentTarget.value))}
              aria-label="Volume dos efeitos e do ambiente"
              aria-valuetext={`${volumeLabel} de volume`}
              data-testid="input-audio-volume"
              style={{ '--ma-range-progress': `${safeVolume * 100}%` } as CSSProperties}
            />
            <span className="ma-range-end ma-range-high" aria-hidden="true">100%</span>
          </div>
          <div className="ma-range-caption" aria-hidden="true">
            <span>MUDO</span>
            <span>IMERSIVO</span>
          </div>
        </fieldset>

        <footer className="ma-settings-footer">
          <span className="ma-footer-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M12 2.8 20 7v10l-8 4.2L4 17V7l8-4.2Z" /><path d="m8.2 12 2.4 2.4 5.3-5.3" /></svg>
          </span>
          <span className="ma-footer-copy">
            <strong>Ajustes em tempo real</strong>
            <small>As mudanças entram em vigor imediatamente.</small>
          </span>
          <span className="ma-footer-status" aria-label="Painel operacional"><i /> ONLINE</span>
        </footer>
        <div className="ma-panel-corner ma-panel-corner-a" aria-hidden="true" />
        <div className="ma-panel-corner ma-panel-corner-b" aria-hidden="true" />
      </section>
    </div>
  );
}
