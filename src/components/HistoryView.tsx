import {useMemo, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import type {PaymentHistoryItem} from '../types';
import {
  formatCurrency,
  formatDateTime,
  formatPaymentStatus,
  formatPaymentType,
} from '../utils/format';

interface HistoryViewProps {
  configured: boolean;
  payments: PaymentHistoryItem[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onGoToCharge: () => void;
  onGoToTerminal: () => void;
}

type StatusFilter = 'all' | 'approved' | 'pending' | 'cancelled';

export function HistoryView({
  configured,
  payments,
  loading,
  error,
  onRefresh,
  onGoToCharge,
  onGoToTerminal,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');

  const summary = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const approved = payments.filter((p) => p.status === 'approved');
    const approvedToday = approved.filter((p) => p.dateCreated.slice(0, 10) === todayKey);
    const totalToday = approvedToday.reduce((sum, item) => sum + item.amount, 0);
    const totalAllApproved = approved.reduce((sum, item) => sum + item.amount, 0);
    const average = approved.length > 0 ? totalAllApproved / approved.length : 0;

    return {
      totalToday,
      approvedCount: approved.length,
      average,
    };
  }, [payments]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return payments.filter((item) => {
      if (filter === 'approved' && item.status !== 'approved') return false;
      if (filter === 'pending' && item.status !== 'pending' && item.status !== 'in_process' && item.status !== 'authorized') {
        return false;
      }
      if (
        filter === 'cancelled' &&
        item.status !== 'cancelled' &&
        item.status !== 'canceled' &&
        item.status !== 'rejected' &&
        item.status !== 'refunded'
      ) {
        return false;
      }

      if (!query) return true;
      return (
        String(item.id).includes(query) ||
        item.description.toLowerCase().includes(query) ||
        formatPaymentType(item.paymentTypeId, item.paymentMethodId, item.installments)
          .toLowerCase()
          .includes(query)
      );
    });
  }, [payments, filter, search]);

  if (!configured && !loading) {
    return (
      <section className="bg-white border border-slate-200/90 rounded-2xl p-8 sm:p-10 max-w-2xl">
        <h2 className="text-xl font-semibold text-slate-900">Histórico de cobranças</h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Quando sua conta Mercado Pago estiver conectada com{' '}
          <code className="font-mono text-slate-800">MERCADO_PAGO_ACCESS_TOKEN</code>, todas as
          cobranças feitas na maquininha e por Pix aparecerão aqui em tempo real.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onGoToTerminal}
            className="h-10 px-4 rounded-xl bg-[#0070E0] hover:bg-[#005BB8] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Ver instruções de conexão
          </button>
          <button
            type="button"
            onClick={onGoToCharge}
            className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-sm font-medium transition-colors cursor-pointer"
          >
            Voltar ao teclado
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Unboxed Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">Recebido hoje</p>
          <p className="mt-1 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900">
            {formatCurrency(summary.totalToday)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Cobranças aprovadas</p>
          <p className="mt-1 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900">
            {summary.approvedCount}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Ticket médio</p>
          <p className="mt-1 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900">
            {formatCurrency(summary.average)}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit max-w-full overflow-x-auto"
          role="tablist"
          aria-label="Filtrar por status"
        >
          {(
            [
              {id: 'all', label: 'Todas'},
              {id: 'approved', label: 'Aprovadas'},
              {id: 'pending', label: 'Pendentes'},
              {id: 'cancelled', label: 'Canceladas'},
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`h-9 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filter === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por valor, forma ou ID"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0070E0] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Atualizar histórico"
            className="h-10 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors cursor-pointer flex items-center gap-2 shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 p-3.5 rounded-xl border border-red-200 bg-red-50/70 text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-red-700" />
          <span>{error}</span>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
        {loading && payments.length === 0 ? (
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="h-4 w-36 bg-slate-100 rounded animate-pulse" />
                <div className="h-4 w-24 bg-slate-100 rounded animate-pulse hidden sm:block" />
                <div className="h-4 w-20 bg-slate-100 rounded animate-pulse" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">Nenhuma cobrança encontrada</p>
            <p className="mt-1 text-sm text-slate-500">
              {payments.length === 0
                ? 'Envie sua primeira cobrança pelo teclado numérico.'
                : 'Tente alterar o filtro ou termo de busca.'}
            </p>
            {payments.length === 0 && (
              <button
                type="button"
                onClick={onGoToCharge}
                className="mt-4 h-10 px-4 rounded-xl bg-[#0070E0] hover:bg-[#005BB8] text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Nova cobrança
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Data e hora</th>
                  <th className="py-3 px-5">Forma</th>
                  <th className="py-3 px-5 hidden md:table-cell">Descrição</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const statusInfo = formatPaymentStatus(item.status);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <span className="font-mono tabular-nums text-xs text-slate-700">
                          {formatDateTime(item.dateCreated)}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap text-slate-700">
                        {formatPaymentType(item.paymentTypeId, item.paymentMethodId, item.installments)}
                      </td>
                      <td className="py-3.5 px-5 hidden md:table-cell max-w-[260px] truncate text-slate-600">
                        {item.description}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            statusInfo.tone === 'success'
                              ? 'text-emerald-800'
                              : statusInfo.tone === 'warning'
                                ? 'text-amber-800'
                                : statusInfo.tone === 'danger'
                                  ? 'text-red-800'
                                  : 'text-slate-600'
                          }`}
                        >
                          {statusInfo.tone === 'success' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          ) : statusInfo.tone === 'warning' ? (
                            <Clock className="w-3.5 h-3.5 text-amber-700" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-current opacity-80" />
                          )}
                          <span>{statusInfo.label}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap font-mono tabular-nums font-medium text-slate-900">
                        {formatCurrency(item.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
