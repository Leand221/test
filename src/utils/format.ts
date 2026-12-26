const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const TIME_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

export function formatCents(cents: number): string {
  return BRL_FORMATTER.format(cents / 100);
}

export function formatCurrency(amount: number): string {
  return BRL_FORMATTER.format(amount);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return DATE_TIME_FORMATTER.format(date);
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return TIME_FORMATTER.format(date);
}

export function formatPaymentType(typeId: string, methodId: string, installments: number): string {
  if (methodId === 'pix' || typeId === 'bank_transfer') {
    return 'Pix';
  }
  if (typeId === 'debit_card') {
    return 'Débito';
  }
  if (typeId === 'credit_card') {
    return installments > 1 ? `Crédito ${installments}x` : 'Crédito à vista';
  }
  if (typeId === 'prepaid_card') {
    return 'Pré-pago';
  }
  return methodId ? methodId.toUpperCase() : 'Outro';
}

export function formatPaymentStatus(status: string): {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
} {
  switch (status.toLowerCase()) {
    case 'approved':
      return {label: 'Aprovado', tone: 'success'};
    case 'pending':
    case 'in_process':
    case 'authorized':
      return {label: 'Aguardando', tone: 'warning'};
    case 'rejected':
      return {label: 'Recusado', tone: 'danger'};
    case 'cancelled':
    case 'canceled':
      return {label: 'Cancelado', tone: 'neutral'};
    case 'refunded':
    case 'charged_back':
      return {label: 'Estornado', tone: 'neutral'};
    default:
      return {label: status || 'Desconhecido', tone: 'neutral'};
  }
}

export function formatPointState(state: string, paymentStatus: string | null): {
  label: string;
  description: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  terminal: boolean;
} {
  if (paymentStatus === 'approved') {
    return {
      label: 'Pagamento aprovado',
      description: 'Valor confirmado na sua conta Mercado Pago.',
      tone: 'success',
      terminal: true,
    };
  }
  if (paymentStatus === 'rejected') {
    return {
      label: 'Pagamento recusado',
      description: 'O cartão não foi autorizado. Você pode tentar novamente.',
      tone: 'danger',
      terminal: true,
    };
  }
  if (paymentStatus === 'cancelled' || paymentStatus === 'canceled') {
    return {
      label: 'Pagamento cancelado',
      description: 'A transação foi cancelada.',
      tone: 'neutral',
      terminal: true,
    };
  }

  switch (state.toUpperCase()) {
    case 'OPEN':
      return {
        label: 'Enviado para a maquininha',
        description: 'Aguardando a maquininha exibir o valor na tela.',
        tone: 'warning',
        terminal: false,
      };
    case 'ON_TERMINAL':
      return {
        label: 'Aguardando cartão na maquininha',
        description: 'Peça para o cliente aproximar ou inserir o cartão.',
        tone: 'warning',
        terminal: false,
      };
    case 'PROCESSING':
      return {
        label: 'Processando pagamento',
        description: 'Confirmando a transação com a operadora.',
        tone: 'warning',
        terminal: false,
      };
    case 'PROCESSED':
    case 'FINISHED':
      return {
        label: 'Cobrança finalizada',
        description: 'Transação concluída na maquininha.',
        tone: 'success',
        terminal: true,
      };
    case 'CANCELED':
    case 'CANCELLED':
      return {
        label: 'Cancelada',
        description: 'A cobrança foi cancelada antes de concluir.',
        tone: 'neutral',
        terminal: true,
      };
    case 'ABANDONED':
      return {
        label: 'Tempo esgotado',
        description: 'A operação na maquininha expirou sem conclusão.',
        tone: 'danger',
        terminal: true,
      };
    case 'ERROR':
      return {
        label: 'Erro na maquininha',
        description: 'Não foi possível concluir a transação no terminal.',
        tone: 'danger',
        terminal: true,
      };
    default:
      return {
        label: 'Aguardando confirmação',
        description: 'Consultando o status no Mercado Pago.',
        tone: 'warning',
        terminal: false,
      };
  }
}

export function formatShortDeviceId(deviceId: string): string {
  if (deviceId.length <= 22) {
    return deviceId;
  }
  return `${deviceId.slice(0, 12)}…${deviceId.slice(-6)}`;
}

export function formatDurationSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
