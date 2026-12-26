import {useState} from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  RefreshCw,
  SmartphoneNfc,
} from 'lucide-react';
import type {MerchantAccount, PointDevice} from '../types';

interface TerminalViewProps {
  configured: boolean;
  account: MerchantAccount | null;
  statusError: string | null;
  devices: PointDevice[];
  devicesLoading: boolean;
  devicesError: string | null;
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  onRefresh: () => void;
  onToggleDeviceMode: (deviceId: string, targetMode: 'PDV' | 'STANDALONE') => Promise<void>;
}

export function TerminalView({
  configured,
  account,
  statusError,
  devices,
  devicesLoading,
  devicesError,
  selectedDeviceId,
  onSelectDevice,
  onRefresh,
  onToggleDeviceMode,
}: TerminalViewProps) {
  const [updatingDeviceId, setUpdatingDeviceId] = useState<string | null>(null);
  const [modeError, setModeError] = useState<string | null>(null);

  const handleModeSwitch = async (device: PointDevice) => {
    const nextMode = device.operating_mode === 'PDV' ? 'STANDALONE' : 'PDV';
    setModeError(null);
    setUpdatingDeviceId(device.id);
    try {
      await onToggleDeviceMode(device.id, nextMode);
    } catch (err) {
      setModeError(err instanceof Error ? err.message : 'Não foi possível alterar o modo da maquininha.');
    } finally {
      setUpdatingDeviceId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <section className="lg:col-span-7 space-y-6">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Maquininhas Point</h2>
            <p className="mt-1 text-sm text-slate-600">
              Escolha qual terminal recebe as cobranças enviadas pelo teclado numérico.
            </p>
          </div>
          {configured && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={devicesLoading}
              className="h-10 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors cursor-pointer flex items-center gap-2 shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${devicesLoading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          )}
        </div>

        {(devicesError || modeError || statusError) && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl border border-red-200 bg-red-50/70 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <span>{modeError || devicesError || statusError}</span>
          </div>
        )}

        {!configured ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Como conectar sua conta Mercado Pago
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Por segurança, suas credenciais ficam exclusivamente no servidor. Nenhum token é
                pedido ou armazenado no navegador.
              </p>
            </div>

            <ol className="space-y-4 text-sm text-slate-700">
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-slate-400 pt-0.5">01</span>
                <span>
                  Acesse o painel de desenvolvedores do Mercado Pago, abra sua aplicação e copie o{' '}
                  <strong className="font-semibold text-slate-900">Access Token</strong> da conta
                  dona da maquininha.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-slate-400 pt-0.5">02</span>
                <span>
                  Adicione a variável de ambiente{' '}
                  <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-900">
                    MERCADO_PAGO_ACCESS_TOKEN
                  </code>{' '}
                  nas configurações de Secrets do ambiente.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-slate-400 pt-0.5">03</span>
                <span>
                  Opcionalmente, defina{' '}
                  <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-900">
                    MERCADO_PAGO_DEVICE_ID
                  </code>{' '}
                  para fixar uma maquininha padrão. Depois de reiniciar, suas maquininhas Point
                  aparecerão automaticamente aqui.
                </span>
              </li>
            </ol>
          </div>
        ) : devicesLoading && devices.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl divide-y divide-slate-100">
            {[0, 1].map((item) => (
              <div key={item} className="p-5 flex items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="h-4 w-48 bg-slate-100 rounded animate-pulse" />
                  <div className="h-3 w-32 bg-slate-100 rounded animate-pulse" />
                </div>
                <div className="h-9 w-24 bg-slate-100 rounded-xl animate-pulse" />
              </div>
            ))}
          </div>
        ) : devices.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-8 text-center">
            <SmartphoneNfc className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="mt-3 text-sm font-medium text-slate-900">
              Nenhuma maquininha Point encontrada
            </p>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Verifique se sua maquininha Point está ligada e vinculada à mesma conta Mercado Pago
              da credencial configurada.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200/90 rounded-2xl divide-y divide-slate-100">
            {devices.map((device) => {
              const isSelected = selectedDeviceId === device.id;
              const isPdv = device.operating_mode === 'PDV';
              const isBusy = updatingDeviceId === device.id;

              return (
                <div
                  key={device.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <SmartphoneNfc className="w-4 h-4 text-slate-500 shrink-0" />
                      <p className="font-mono text-sm font-medium text-slate-900 truncate">
                        {device.id}
                      </p>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Modo {isPdv ? 'PDV (integrado ao sistema)' : 'Standalone (avulso)'}
                      {device.pos_id ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>PDV {device.pos_id}</span>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleModeSwitch(device)}
                      className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap flex items-center gap-1.5"
                    >
                      {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isPdv ? 'Mudar para Standalone' : 'Ativar modo PDV'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectDevice(device.id)}
                      className={`h-9 px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-[#0070E0] text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-900'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{isSelected ? 'Selecionada' : 'Usar esta'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Account Sidebar */}
      <aside className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">Conta Mercado Pago</h3>

        {configured && account ? (
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500">Titular</dt>
              <dd className="font-medium text-slate-900 text-right truncate">{account.fullName}</dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500">E-mail</dt>
              <dd className="text-slate-900 text-right truncate">{account.email || '—'}</dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500">ID da conta</dt>
              <dd className="font-mono tabular-nums text-slate-900">{account.id}</dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500">País</dt>
              <dd className="font-mono text-slate-900">{account.siteId}</dd>
            </div>
          </dl>
        ) : configured ? (
          <p className="text-sm text-slate-600">
            Variável <code className="font-mono text-xs text-slate-900">MERCADO_PAGO_ACCESS_TOKEN</code>{' '}
            definida, mas não foi possível validar a conta agora.
          </p>
        ) : (
          <p className="text-sm text-slate-600 leading-relaxed">
            Aguardando configuração de{' '}
            <code className="font-mono text-xs text-slate-900">MERCADO_PAGO_ACCESS_TOKEN</code> no
            ambiente do servidor.
          </p>
        )}

        <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
          Para cobrar diretamente pelo navegador, a maquininha precisa estar em modo{' '}
          <strong className="font-medium text-slate-700">PDV</strong> e conectada à internet (Wi-Fi
          ou chip).
        </div>
      </aside>
    </div>
  );
}
