import {useEffect, useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Delete,
  Loader2,
  QrCode,
  RefreshCw,
  SmartphoneNfc,
  XCircle,
} from 'lucide-react';
import type {
  PaymentMethodType,
  PixChargeState,
  PointDevice,
  PointIntentState,
} from '../types';
import {
  formatCents,
  formatDurationSeconds,
  formatPointState,
  formatShortDeviceId,
} from '../utils/format';

interface ChargeViewProps {
  configured: boolean;
  statusLoading: boolean;
  amountCents: number;
  onAmountChange: (nextCents: number) => void;
  paymentMethod: PaymentMethodType;
  onPaymentMethodChange: (method: PaymentMethodType) => void;
  installments: number;
  onInstallmentsChange: (count: number) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  devices: PointDevice[];
  selectedDeviceId: string;
  onOpenTerminalTab: () => void;
  activeIntent: PointIntentState | null;
  activePix: PixChargeState | null;
  submitting: boolean;
  cancelling: boolean;
  chargeError: string | null;
  onDismissError: () => void;
  onStartCharge: () => void;
  onCancelActive: () => void;
  onRefreshActive: () => void;
  onNewCharge: () => void;
}

const MAX_AMOUNT_CENTS = 99_999_999; // R$ 999.999,99
const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function ChargeView({
  configured,
  statusLoading,
  amountCents,
  onAmountChange,
  paymentMethod,
  onPaymentMethodChange,
  installments,
  onInstallmentsChange,
  description,
  onDescriptionChange,
  devices,
  selectedDeviceId,
  onOpenTerminalTab,
  activeIntent,
  activePix,
  submitting,
  cancelling,
  chargeError,
  onDismissError,
  onStartCharge,
  onCancelActive,
  onRefreshActive,
  onNewCharge,
}: ChargeViewProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [copiedPix, setCopiedPix] = useState(false);

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) || null;
  const hasActiveCharge = activeIntent !== null || activePix !== null;

  const isMinValid = paymentMethod === 'pix' ? amountCents >= 1 : amountCents >= 100;
  const canSubmit =
    configured &&
    !statusLoading &&
    !submitting &&
    isMinValid &&
    (paymentMethod === 'pix' || Boolean(selectedDeviceId));

  const appendDigits = (digits: string) => {
    if (hasActiveCharge) return;
    let next = amountCents;
    for (const ch of digits) {
      if (ch < '0' || ch > '9') continue;
      const candidate = next * 10 + Number(ch);
      if (candidate <= MAX_AMOUNT_CENTS) {
        next = candidate;
      }
    }
    onAmountChange(next);
  };

  const backspace = () => {
    if (hasActiveCharge) return;
    onAmountChange(Math.floor(amountCents / 10));
  };

  const clearAmount = () => {
    if (hasActiveCharge) return;
    onAmountChange(0);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (hasActiveCharge) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (event.key >= '0' && event.key <= '9') {
        event.preventDefault();
        appendDigits(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        backspace();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        clearAmount();
      } else if (event.key === 'Enter' && canSubmit) {
        event.preventDefault();
        onStartCharge();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  useEffect(() => {
    const createdIso = activeIntent?.createdAt || activePix?.createdAt;
    if (!createdIso) {
      setElapsedSeconds(0);
      return;
    }

    const updateElapsed = () => {
      const diff = (Date.now() - new Date(createdIso).getTime()) / 1000;
      setElapsedSeconds(Math.max(0, Math.floor(diff)));
    };
    updateElapsed();
    const timer = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(timer);
  }, [activeIntent?.createdAt, activePix?.createdAt]);

  const handleCopyPix = async () => {
    if (!activePix?.qrCode) return;
    try {
      await navigator.clipboard.writeText(activePix.qrCode);
      setCopiedPix(true);
      window.setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      setCopiedPix(false);
    }
  };

  const formattedAmount = formatCents(amountCents);
  const displayAmountNumber = formattedAmount.replace(/^R\$\s?/, '');

  const pixIsApproved = activePix?.status === 'approved';
  const pixIsCancelled = activePix?.status === 'cancelled' || activePix?.status === 'rejected';
  const pixIsPending = activePix !== null && !pixIsApproved && !pixIsCancelled;

  const pointUi = activeIntent ? formatPointState(activeIntent.state, activeIntent.paymentStatus) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
      {/* Left: Numeric Amount Display & Keypad */}
      <section
        aria-label="Valor da cobrança"
        className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8"
      >
        <div className="flex items-center justify-between gap-4 mb-2">
          <span className="text-sm font-medium text-slate-500">Valor a cobrar</span>
          {amountCents > 0 && !hasActiveCharge && (
            <button
              type="button"
              onClick={clearAmount}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              Limpar
            </button>
          )}
        </div>

        <div className="py-5 sm:py-6 border-b border-slate-100 flex items-baseline justify-between gap-3 overflow-hidden">
          <span className="text-2xl sm:text-3xl font-medium text-slate-400 select-none shrink-0">
            R$
          </span>
          <output
            aria-live="polite"
            className="font-mono tabular-nums font-semibold tracking-tight text-slate-900 text-right leading-none truncate"
            style={{fontSize: 'clamp(2.5rem, 6vw, 4.25rem)'}}
          >
            {displayAmountNumber}
          </output>
        </div>

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 mt-6" role="group" aria-label="Teclado numérico">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={hasActiveCharge}
              onClick={() => appendDigits(digit)}
              className="h-14 sm:h-16 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none text-slate-900 font-mono text-2xl font-medium tabular-nums transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070E0]"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={hasActiveCharge}
            onClick={() => appendDigits('00')}
            className="h-14 sm:h-16 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none text-slate-600 font-mono text-xl font-medium tabular-nums transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070E0]"
          >
            00
          </button>
          <button
            type="button"
            disabled={hasActiveCharge}
            onClick={() => appendDigits('0')}
            className="h-14 sm:h-16 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none text-slate-900 font-mono text-2xl font-medium tabular-nums transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070E0]"
          >
            0
          </button>
          <button
            type="button"
            disabled={hasActiveCharge || amountCents === 0}
            onClick={backspace}
            aria-label="Apagar último dígito"
            className="h-14 sm:h-16 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none text-slate-700 flex items-center justify-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070E0]"
          >
            <Delete className="w-6 h-6" strokeWidth={1.75} />
          </button>
        </div>

        {/* Optional quiet reference note */}
        <div className="mt-5 pt-5 border-t border-slate-100">
          <label htmlFor="charge-note" className="sr-only">
            Descrição opcional
          </label>
          <input
            id="charge-note"
            type="text"
            maxLength={60}
            disabled={hasActiveCharge}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Descrição opcional (ex: Balcão)"
            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-transparent focus:bg-white focus:border-[#0070E0] focus:outline-none text-sm text-slate-900 placeholder:text-slate-400 disabled:opacity-60 transition-colors"
          />
        </div>
      </section>

      {/* Right: Payment Controls or Live Active Charge State */}
      <aside className="lg:col-span-5 space-y-4">
        {activeIntent && pointUi ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7">
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <p className="text-xs font-medium text-slate-500">Cobrança na maquininha</p>
                <p className="mt-1 font-mono tabular-nums text-3xl font-semibold text-slate-900">
                  {formatCents(activeIntent.amountCents)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {activeIntent.paymentType === 'debit_card'
                    ? 'Débito'
                    : activeIntent.installments > 1
                      ? `Crédito ${activeIntent.installments}x`
                      : 'Crédito à vista'}
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono">{formatShortDeviceId(activeIntent.deviceId)}</span>
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-400 shrink-0">
                {formatDurationSeconds(elapsedSeconds)}
              </span>
            </div>

            <div className="py-6 flex flex-col items-start gap-3">
              <div className="flex items-center gap-2.5">
                {pointUi.tone === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                ) : pointUi.tone === 'danger' ? (
                  <XCircle className="w-5 h-5 text-red-700 shrink-0" />
                ) : pointUi.tone === 'neutral' ? (
                  <AlertCircle className="w-5 h-5 text-slate-600 shrink-0" />
                ) : (
                  <Loader2 className="w-5 h-5 text-[#0070E0] animate-spin shrink-0" />
                )}
                <h2
                  className={`text-base font-semibold ${
                    pointUi.tone === 'success'
                      ? 'text-emerald-800'
                      : pointUi.tone === 'danger'
                        ? 'text-red-800'
                        : 'text-slate-900'
                  }`}
                >
                  {pointUi.label}
                </h2>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{pointUi.description}</p>
              {activeIntent.paymentId && (
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  Pagamento #{activeIntent.paymentId}
                </p>
              )}
            </div>

            <div className="pt-2 flex flex-col gap-2.5">
              {pointUi.terminal ? (
                <button
                  type="button"
                  onClick={onNewCharge}
                  className="w-full h-12 rounded-xl bg-[#0070E0] hover:bg-[#005BB8] active:scale-[0.99] text-white text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Nova cobrança</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onRefreshActive}
                    className="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Atualizar status</span>
                  </button>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={onCancelActive}
                    className="w-full h-11 rounded-xl border border-slate-200 hover:border-red-300 hover:text-red-700 text-slate-600 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelando...' : 'Cancelar na maquininha'}
                  </button>
                </>
              )}
            </div>
          </div>
        ) : activePix ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7">
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <p className="text-xs font-medium text-slate-500">Cobrança Pix</p>
                <p className="mt-1 font-mono tabular-nums text-3xl font-semibold text-slate-900">
                  {formatCents(activePix.amountCents)}
                </p>
                <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                  ID #{activePix.id}
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-400 shrink-0">
                {formatDurationSeconds(elapsedSeconds)}
              </span>
            </div>

            <div className="py-5">
              {pixIsApproved ? (
                <div className="flex flex-col items-start gap-2.5 py-2">
                  <div className="flex items-center gap-2 text-emerald-800">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                    <h2 className="text-base font-semibold">Pix recebido</h2>
                  </div>
                  <p className="text-sm text-slate-600">
                    O pagamento foi confirmado pelo Mercado Pago.
                  </p>
                </div>
              ) : pixIsCancelled ? (
                <div className="flex flex-col items-start gap-2.5 py-2">
                  <div className="flex items-center gap-2 text-slate-900">
                    <XCircle className="w-5 h-5 text-red-700" />
                    <h2 className="text-base font-semibold">
                      {activePix.status === 'rejected' ? 'Pix recusado' : 'Pix cancelado'}
                    </h2>
                  </div>
                  <p className="text-sm text-slate-600">
                    Gere uma nova cobrança se precisar receber este valor.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center text-center gap-4">
                  {activePix.qrCodeBase64 ? (
                    <div className="p-3 bg-white border border-slate-200 rounded-xl">
                      <img
                        src={`data:image/png;base64,${activePix.qrCodeBase64}`}
                        alt={`QR Code Pix de ${formatCents(activePix.amountCents)}`}
                        className="w-48 h-48 object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-48 h-48 rounded-xl bg-slate-50 flex flex-col items-center justify-center gap-2 text-slate-500">
                      <QrCode className="w-10 h-10" />
                      <span className="text-xs">Use o código abaixo</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-sm text-slate-700">
                    <Loader2 className="w-4 h-4 text-[#0070E0] animate-spin" />
                    <span>Aguardando pagamento</span>
                  </div>

                  {activePix.qrCode && (
                    <button
                      type="button"
                      onClick={handleCopyPix}
                      className="w-full h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2"
                    >
                      {copiedPix ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-700" />
                          <span>Código Pix copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Copiar Pix Copia e Cola</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 flex flex-col gap-2.5">
              {pixIsPending ? (
                <>
                  <button
                    type="button"
                    onClick={onRefreshActive}
                    className="w-full h-11 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Verificar pagamento</span>
                  </button>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={onCancelActive}
                    className="w-full h-11 rounded-xl border border-slate-200 hover:border-red-300 hover:text-red-700 text-slate-600 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelando...' : 'Cancelar Pix'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onNewCharge}
                  className="w-full h-12 rounded-xl bg-[#0070E0] hover:bg-[#005BB8] text-white text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Nova cobrança</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7 space-y-6">
            {/* Payment Method Segmented Control */}
            <div>
              <span className="block text-sm font-medium text-slate-700 mb-2.5">
                Forma de recebimento
              </span>
              <div
                className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl"
                role="tablist"
                aria-label="Forma de pagamento"
              >
                {(
                  [
                    {id: 'credit_card', label: 'Crédito'},
                    {id: 'debit_card', label: 'Débito'},
                    {id: 'pix', label: 'Pix'},
                  ] as const
                ).map((item) => {
                  const active = paymentMethod === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onPaymentMethodChange(item.id)}
                      className={`h-10 rounded-lg text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Installments when Credit Card */}
            {paymentMethod === 'credit_card' && (
              <div>
                <label
                  htmlFor="installments-select"
                  className="block text-sm font-medium text-slate-700 mb-2"
                >
                  Parcelamento
                </label>
                <select
                  id="installments-select"
                  value={installments}
                  onChange={(e) => onInstallmentsChange(Number(e.target.value))}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:border-[#0070E0] focus:outline-none cursor-pointer"
                >
                  {INSTALLMENT_OPTIONS.map((count) => {
                    const partCents = Math.round(amountCents / count);
                    return (
                      <option key={count} value={count}>
                        {count === 1
                          ? `1x à vista${amountCents > 0 ? ` — ${formattedAmount}` : ''}`
                          : `${count}x${amountCents > 0 ? ` de ${formatCents(partCents)}` : ''}`}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {/* Selected Maquininha */}
            {paymentMethod !== 'pix' && (
              <div className="pt-1 pb-1 border-t border-slate-100">
                <div className="flex items-center justify-between gap-3 pt-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">Maquininha selecionada</p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900 truncate flex items-center gap-2">
                      <SmartphoneNfc className="w-4 h-4 text-slate-500 shrink-0" />
                      <span className="truncate font-mono text-xs sm:text-sm">
                        {selectedDevice
                          ? formatShortDeviceId(selectedDevice.id)
                          : selectedDeviceId
                            ? formatShortDeviceId(selectedDeviceId)
                            : 'Nenhuma selecionada'}
                      </span>
                    </p>
                    {selectedDevice && (
                      <p className="mt-0.5 text-xs text-slate-500">
                        Modo {selectedDevice.operating_mode === 'PDV' ? 'PDV (integrado)' : 'Standalone'}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onOpenTerminalTab}
                    className="text-xs font-medium text-[#0070E0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {selectedDeviceId ? 'Trocar' : 'Configurar'}
                  </button>
                </div>

                {selectedDevice && selectedDevice.operating_mode !== 'PDV' && (
                  <p className="mt-3 text-xs text-amber-800 leading-relaxed">
                    Esta maquininha está em modo Standalone. Ative o modo PDV na aba Maquininha para receber cobranças enviadas daqui.
                  </p>
                )}
              </div>
            )}

            {/* Minimum hint */}
            {amountCents > 0 && !isMinValid && (
              <p className="text-xs text-amber-800">
                O valor mínimo para cobrar na maquininha é R$ 1,00.
              </p>
            )}

            {/* Error message */}
            {chargeError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-red-200 bg-red-50/70 text-sm text-red-800"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                  <p className="leading-snug">{chargeError}</p>
                </div>
                <button
                  type="button"
                  onClick={onDismissError}
                  className="text-xs font-medium text-red-700 hover:underline shrink-0 cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            )}

            {/* Primary CTA */}
            <button
              type="button"
              disabled={!canSubmit}
              onClick={onStartCharge}
              className="w-full h-14 px-5 rounded-xl bg-[#0070E0] hover:bg-[#005BB8] active:scale-[0.99] disabled:bg-slate-200 disabled:text-slate-500 disabled:pointer-events-none text-white text-base font-semibold transition-all cursor-pointer flex items-center justify-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070E0] focus-visible:ring-offset-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{paymentMethod === 'pix' ? 'Gerando Pix...' : 'Enviando...'}</span>
                </>
              ) : paymentMethod === 'pix' ? (
                <>
                  <QrCode className="w-5 h-5" />
                  <span className="truncate">
                    {amountCents > 0 ? `Gerar Pix ${formattedAmount}` : 'Gerar Pix'}
                  </span>
                </>
              ) : (
                <>
                  <CreditCard className="w-5 h-5" />
                  <span className="truncate">
                    {amountCents > 0
                      ? `Cobrar ${formattedAmount} na maquininha`
                      : 'Cobrar na maquininha'}
                  </span>
                </>
              )}
            </button>

            {/* Honest unconfigured state */}
            {!statusLoading && !configured && (
              <div className="pt-3 border-t border-slate-100 flex items-start justify-between gap-3">
                <p className="text-xs text-slate-500 leading-relaxed">
                  Conta Mercado Pago ainda não conectada. Adicione{' '}
                  <code className="font-mono text-slate-700">MERCADO_PAGO_ACCESS_TOKEN</code> nas
                  variáveis de ambiente para ativar cobranças reais.
                </p>
                <button
                  type="button"
                  onClick={onOpenTerminalTab}
                  className="text-xs font-medium text-[#0070E0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ver guia
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
