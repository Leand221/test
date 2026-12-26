import {useCallback, useEffect, useState} from 'react';
import {Calculator, History, SmartphoneNfc} from 'lucide-react';
import {ChargeView} from './components/ChargeView';
import {HistoryView} from './components/HistoryView';
import {TerminalView} from './components/TerminalView';
import type {
  AppTab,
  DevicesResponse,
  MerchantAccount,
  MpStatusResponse,
  PaymentHistoryItem,
  PaymentMethodType,
  PaymentsListResponse,
  PixChargeState,
  PointDevice,
  PointIntentState,
} from './types';
import {formatPointState} from './utils/format';

const SELECTED_DEVICE_STORAGE_KEY = 'caixa_direto_selected_device';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('charge');

  const [configured, setConfigured] = useState(false);
  const [account, setAccount] = useState<MerchantAccount | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [devices, setDevices] = useState<PointDevice[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(SELECTED_DEVICE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [payments, setPayments] = useState<PaymentHistoryItem[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);

  const [amountCents, setAmountCents] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('credit_card');
  const [installments, setInstallments] = useState(1);
  const [description, setDescription] = useState('');

  const [activeIntent, setActiveIntent] = useState<PointIntentState | null>(null);
  const [activePix, setActivePix] = useState<PixChargeState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [chargeError, setChargeError] = useState<string | null>(null);

  const persistSelectedDevice = useCallback((deviceId: string) => {
    setSelectedDeviceId(deviceId);
    try {
      if (deviceId) {
        window.localStorage.setItem(SELECTED_DEVICE_STORAGE_KEY, deviceId);
      } else {
        window.localStorage.removeItem(SELECTED_DEVICE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, []);

  const loadDevices = useCallback(
    async (envDefaultDeviceId: string | null) => {
      setDevicesLoading(true);
      setDevicesError(null);
      try {
        const res = await fetch('/api/mp/devices');
        const data = (await res.json()) as DevicesResponse;
        if (!res.ok) {
          setDevicesError(data.error || 'Erro ao carregar maquininhas.');
          return;
        }
        const list = Array.isArray(data.devices) ? data.devices : [];
        setDevices(list);

        setSelectedDeviceId((current) => {
          const currentExists = current && list.some((d) => d.id === current);
          if (currentExists) return current;
          const envId = envDefaultDeviceId || data.defaultDeviceId;
          if (envId && list.some((d) => d.id === envId)) {
            persistSelectedDevice(envId);
            return envId;
          }
          if (list.length > 0) {
            const preferred = list.find((d) => d.operating_mode === 'PDV') || list[0];
            persistSelectedDevice(preferred.id);
            return preferred.id;
          }
          return envId || '';
        });
      } catch {
        setDevicesError('Falha de conexão ao listar maquininhas.');
      } finally {
        setDevicesLoading(false);
      }
    },
    [persistSelectedDevice],
  );

  const loadPayments = useCallback(async () => {
    setPaymentsLoading(true);
    setPaymentsError(null);
    try {
      const res = await fetch('/api/mp/payments');
      const data = (await res.json()) as PaymentsListResponse;
      if (!res.ok) {
        setPaymentsError(data.error || 'Erro ao buscar histórico.');
        return;
      }
      setPayments(Array.isArray(data.payments) ? data.payments : []);
    } catch {
      setPaymentsError('Falha de conexão ao carregar o histórico.');
    } finally {
      setPaymentsLoading(false);
    }
  }, []);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/mp/status');
      const data = (await res.json()) as MpStatusResponse;
      setConfigured(Boolean(data.configured));
      setAccount(data.account || null);
      if (data.error) {
        setStatusError(data.error);
      }
      if (data.configured) {
        await Promise.all([loadDevices(data.defaultDeviceId), loadPayments()]);
      } else {
        setDevices([]);
        setPayments([]);
        if (data.defaultDeviceId) {
          persistSelectedDevice(data.defaultDeviceId);
        }
      }
    } catch {
      setStatusError('Não foi possível verificar o status do servidor.');
    } finally {
      setStatusLoading(false);
    }
  }, [loadDevices, loadPayments, persistSelectedDevice]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const refreshActiveIntent = useCallback(
    async (intent: PointIntentState) => {
      try {
        const res = await fetch(`/api/mp/point/intents/${encodeURIComponent(intent.id)}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          state: string;
          paymentId: string | null;
          paymentStatus: string | null;
          paymentStatusDetail: string | null;
        };
        setActiveIntent((current) => {
          if (!current || current.id !== intent.id) return current;
          return {
            ...current,
            state: data.state || current.state,
            paymentId: data.paymentId ?? current.paymentId,
            paymentStatus: data.paymentStatus ?? current.paymentStatus,
            paymentStatusDetail: data.paymentStatusDetail ?? current.paymentStatusDetail,
          };
        });
        const nextUi = formatPointState(data.state, data.paymentStatus);
        if (nextUi.terminal) {
          void loadPayments();
        }
      } catch {
        // Silently retry on next polling interval
      }
    },
    [loadPayments],
  );

  const refreshActivePix = useCallback(
    async (pix: PixChargeState) => {
      try {
        const res = await fetch(`/api/mp/payments/${encodeURIComponent(pix.id)}`);
        if (!res.ok) return;
        const data = (await res.json()) as {status: string; statusDetail: string | null};
        setActivePix((current) => {
          if (!current || current.id !== pix.id) return current;
          return {
            ...current,
            status: data.status || current.status,
            statusDetail: data.statusDetail ?? current.statusDetail,
          };
        });
        if (data.status === 'approved' || data.status === 'cancelled' || data.status === 'rejected') {
          void loadPayments();
        }
      } catch {
        // Silently retry on next polling interval
      }
    },
    [loadPayments],
  );

  useEffect(() => {
    if (!activeIntent) return;
    const stateInfo = formatPointState(activeIntent.state, activeIntent.paymentStatus);
    if (stateInfo.terminal) return;

    const timer = window.setInterval(() => {
      void refreshActiveIntent(activeIntent);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [activeIntent, refreshActiveIntent]);

  useEffect(() => {
    if (!activePix) return;
    if (
      activePix.status === 'approved' ||
      activePix.status === 'cancelled' ||
      activePix.status === 'rejected'
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      void refreshActivePix(activePix);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activePix, refreshActivePix]);

  const handleStartCharge = async () => {
    setChargeError(null);
    setSubmitting(true);

    try {
      if (paymentMethod === 'pix') {
        const res = await fetch('/api/mp/pix', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            amountCents,
            description,
          }),
        });
        const data = (await res.json()) as PixChargeState & {error?: string};
        if (!res.ok) {
          setChargeError(data.error || 'Não foi possível gerar o Pix.');
          return;
        }
        setActivePix(data);
        setActiveIntent(null);
      } else {
        const res = await fetch('/api/mp/point/intents', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            deviceId: selectedDeviceId,
            amountCents,
            paymentType: paymentMethod,
            installments: paymentMethod === 'credit_card' ? installments : 1,
            description,
          }),
        });
        const data = (await res.json()) as PointIntentState & {error?: string};
        if (!res.ok) {
          setChargeError(data.error || 'Não foi possível enviar a cobrança para a maquininha.');
          return;
        }
        setActiveIntent(data);
        setActivePix(null);
      }
    } catch {
      setChargeError('Falha de rede ao comunicar com o servidor.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelActive = async () => {
    setCancelling(true);
    setChargeError(null);
    try {
      if (activeIntent) {
        const res = await fetch(
          `/api/mp/point/devices/${encodeURIComponent(activeIntent.deviceId)}/intents/${encodeURIComponent(activeIntent.id)}`,
          {method: 'DELETE'},
        );
        if (!res.ok) {
          const data = (await res.json()) as {error?: string};
          setChargeError(data.error || 'Não foi possível cancelar na maquininha.');
          return;
        }
        setActiveIntent((prev) => (prev ? {...prev, state: 'CANCELED'} : null));
        void loadPayments();
      } else if (activePix) {
        const res = await fetch(`/api/mp/payments/${encodeURIComponent(activePix.id)}/cancel`, {
          method: 'POST',
        });
        if (!res.ok) {
          const data = (await res.json()) as {error?: string};
          setChargeError(data.error || 'Não foi possível cancelar o Pix.');
          return;
        }
        setActivePix((prev) => (prev ? {...prev, status: 'cancelled'} : null));
        void loadPayments();
      }
    } catch {
      setChargeError('Falha de rede ao cancelar a cobrança.');
    } finally {
      setCancelling(false);
    }
  };

  const handleNewCharge = () => {
    setActiveIntent(null);
    setActivePix(null);
    setChargeError(null);
    setAmountCents(0);
    setDescription('');
    setInstallments(1);
    setActiveTab('charge');
  };

  const handleToggleDeviceMode = async (deviceId: string, targetMode: 'PDV' | 'STANDALONE') => {
    const res = await fetch(`/api/mp/devices/${encodeURIComponent(deviceId)}/mode`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({operatingMode: targetMode}),
    });
    const data = (await res.json()) as {id?: string; operating_mode?: string; error?: string};
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao atualizar modo da maquininha.');
    }
    setDevices((prev) =>
      prev.map((d) =>
        d.id === deviceId ? {...d, operating_mode: data.operating_mode || targetMode} : d,
      ),
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex flex-col">
      {/* 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('charge')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Caixa Direto
          </button>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            {(
              [
                {id: 'charge', label: 'Cobrar'},
                {id: 'history', label: 'Histórico'},
                {id: 'terminal', label: 'Maquininha'},
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id === 'history' && configured) {
                      void loadPayments();
                    }
                  }}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-slate-900 border-[#0070E0]'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleNewCharge}
            className="h-9 px-4 rounded-lg bg-[#0070E0] hover:bg-[#005BB8] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Nova cobrança
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 md:pb-12">
        {activeTab === 'charge' ? (
          <ChargeView
            configured={configured}
            statusLoading={statusLoading}
            amountCents={amountCents}
            onAmountChange={setAmountCents}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={(next) => {
              setPaymentMethod(next);
              if (next !== 'credit_card') {
                setInstallments(1);
              }
            }}
            installments={installments}
            onInstallmentsChange={setInstallments}
            description={description}
            onDescriptionChange={setDescription}
            devices={devices}
            selectedDeviceId={selectedDeviceId}
            onOpenTerminalTab={() => setActiveTab('terminal')}
            activeIntent={activeIntent}
            activePix={activePix}
            submitting={submitting}
            cancelling={cancelling}
            chargeError={chargeError}
            onDismissError={() => setChargeError(null)}
            onStartCharge={() => void handleStartCharge()}
            onCancelActive={() => void handleCancelActive()}
            onRefreshActive={() => {
              if (activeIntent) void refreshActiveIntent(activeIntent);
              if (activePix) void refreshActivePix(activePix);
            }}
            onNewCharge={handleNewCharge}
          />
        ) : activeTab === 'history' ? (
          <HistoryView
            configured={configured}
            payments={payments}
            loading={paymentsLoading}
            error={paymentsError}
            onRefresh={() => void loadPayments()}
            onGoToCharge={() => setActiveTab('charge')}
            onGoToTerminal={() => setActiveTab('terminal')}
          />
        ) : (
          <TerminalView
            configured={configured}
            account={account}
            statusError={statusError}
            devices={devices}
            devicesLoading={devicesLoading}
            devicesError={devicesError}
            selectedDeviceId={selectedDeviceId}
            onSelectDevice={persistSelectedDevice}
            onRefresh={() => void loadStatus()}
            onToggleDeviceMode={handleToggleDeviceMode}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation (56px compact, keeping total sticky height low) */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-t border-slate-200 grid grid-cols-3"
      >
        {(
          [
            {id: 'charge', label: 'Cobrar', Icon: Calculator},
            {id: 'history', label: 'Histórico', Icon: History},
            {id: 'terminal', label: 'Maquininha', Icon: SmartphoneNfc},
          ] as const
        ).map(({id, label, Icon}) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                if (id === 'history' && configured) {
                  void loadPayments();
                }
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active ? 'text-[#0070E0]' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={active ? 2.25 : 1.75} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
