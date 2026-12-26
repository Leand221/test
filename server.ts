import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import express, {type Request, type Response} from 'express';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MP_API_BASE = 'https://api.mercadopago.com';
const SAFE_ID_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;
const NUMERIC_ID_PATTERN = /^\d{1,32}$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/=\r\n]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function getAccessToken(): string {
  return (process.env.MERCADO_PAGO_ACCESS_TOKEN || '').trim();
}

function getDefaultDeviceId(): string | null {
  const value = (process.env.MERCADO_PAGO_DEVICE_ID || '').trim();
  return value && SAFE_ID_PATTERN.test(value) ? value : null;
}

function sanitizeDescription(input: unknown): string {
  if (typeof input !== 'string') {
    return 'Cobrança Caixa Direto';
  }
  const trimmed = input.replace(/[\r\n\t]+/g, ' ').trim();
  if (!trimmed) {
    return 'Cobrança Caixa Direto';
  }
  return trimmed.slice(0, 60);
}

interface MpFetchOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: Record<string, unknown>;
  idempotencyKey?: string;
}

interface MpApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string | null;
}

function extractMpErrorMessage(payload: unknown, fallbackStatus: number): string {
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return obj.message.trim();
    }
    if (typeof obj.error === 'string' && obj.error.trim()) {
      return obj.error.trim();
    }
    if (Array.isArray(obj.cause) && obj.cause.length > 0) {
      const first = obj.cause[0];
      if (first && typeof first === 'object') {
        const desc = (first as Record<string, unknown>).description;
        if (typeof desc === 'string' && desc.trim()) {
          return desc.trim();
        }
      }
    }
  }
  if (fallbackStatus === 401) {
    return 'Credencial do Mercado Pago inválida ou expirada. Verifique MERCADO_PAGO_ACCESS_TOKEN.';
  }
  if (fallbackStatus === 403) {
    return 'Sua credencial não tem permissão para esta operação no Mercado Pago.';
  }
  if (fallbackStatus === 404) {
    return 'Recurso ou maquininha não encontrada no Mercado Pago.';
  }
  if (fallbackStatus === 409) {
    return 'Já existe uma cobrança pendente nesta maquininha.';
  }
  return `Erro ao comunicar com o Mercado Pago (código ${fallbackStatus}).`;
}

async function mpRequest<T>(apiPath: string, options: MpFetchOptions = {}): Promise<MpApiResult<T>> {
  const token = getAccessToken();
  if (!token) {
    return {
      ok: false,
      status: 503,
      data: null,
      errorMessage: 'Integração não configurada. Adicione MERCADO_PAGO_ACCESS_TOKEN nas variáveis de ambiente do servidor.',
    };
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.idempotencyKey) {
    headers['X-Idempotency-Key'] = options.idempotencyKey;
  }

  try {
    const response = await fetch(`${MP_API_BASE}${apiPath}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(15000),
    });

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data: null,
        errorMessage: extractMpErrorMessage(parsed, response.status),
      };
    }

    return {
      ok: true,
      status: response.status,
      data: parsed as T,
      errorMessage: null,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      data: null,
      errorMessage: isTimeout
        ? 'O Mercado Pago demorou para responder. Tente novamente.'
        : 'Falha de rede ao consultar o Mercado Pago.',
    };
  }
}

function sendNotConfigured(res: Response, extra: Record<string, unknown> = {}): void {
  res.json({
    configured: false,
    defaultDeviceId: getDefaultDeviceId(),
    ...extra,
  });
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '32kb'}));

  app.get('/api/mp/status', async (_req: Request, res: Response) => {
    const token = getAccessToken();
    const defaultDeviceId = getDefaultDeviceId();

    if (!token) {
      sendNotConfigured(res, {account: null});
      return;
    }

    const result = await mpRequest<{
      id: number;
      nickname?: string;
      email?: string;
      first_name?: string;
      last_name?: string;
      site_id?: string;
    }>('/users/me');

    if (!result.ok || !result.data) {
      res.status(result.status >= 400 ? result.status : 502).json({
        configured: true,
        defaultDeviceId,
        account: null,
        error: result.errorMessage,
      });
      return;
    }

    const fullName = [result.data.first_name, result.data.last_name]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(' ')
      .trim();

    res.json({
      configured: true,
      defaultDeviceId,
      account: {
        id: result.data.id,
        nickname: result.data.nickname || 'Conta Mercado Pago',
        email: result.data.email || '',
        fullName: fullName || result.data.nickname || 'Conta Mercado Pago',
        siteId: result.data.site_id || 'MLB',
      },
    });
  });

  app.get('/api/mp/devices', async (_req: Request, res: Response) => {
    if (!getAccessToken()) {
      sendNotConfigured(res, {devices: []});
      return;
    }

    const result = await mpRequest<{
      devices?: Array<{
        id: string;
        pos_id?: number | null;
        store_id?: string | null;
        external_pos_id?: string | null;
        operating_mode?: string;
      }>;
    }>('/point/integration-api/devices?limit=50&offset=0');

    if (!result.ok || !result.data) {
      res.status(result.status >= 400 ? result.status : 502).json({
        configured: true,
        defaultDeviceId: getDefaultDeviceId(),
        devices: [],
        error: result.errorMessage,
      });
      return;
    }

    const devices = Array.isArray(result.data.devices)
      ? result.data.devices.map((device) => ({
          id: String(device.id),
          pos_id: typeof device.pos_id === 'number' ? device.pos_id : null,
          store_id: device.store_id ? String(device.store_id) : null,
          external_pos_id: device.external_pos_id ? String(device.external_pos_id) : null,
          operating_mode: typeof device.operating_mode === 'string' ? device.operating_mode : 'STANDALONE',
        }))
      : [];

    res.json({
      configured: true,
      defaultDeviceId: getDefaultDeviceId(),
      devices,
    });
  });

  app.patch('/api/mp/devices/:deviceId/mode', async (req: Request, res: Response) => {
    if (!getAccessToken()) {
      res.status(503).json({error: 'MERCADO_PAGO_ACCESS_TOKEN não configurado no servidor.'});
      return;
    }

    const deviceId = String(req.params.deviceId || '').trim();
    if (!SAFE_ID_PATTERN.test(deviceId)) {
      res.status(400).json({error: 'Identificador de maquininha inválido.'});
      return;
    }

    const operatingMode = req.body?.operatingMode;
    if (operatingMode !== 'PDV' && operatingMode !== 'STANDALONE') {
      res.status(400).json({error: 'Modo de operação inválido. Use PDV ou STANDALONE.'});
      return;
    }

    const result = await mpRequest<{operating_mode?: string}>(
      `/point/integration-api/devices/${encodeURIComponent(deviceId)}`,
      {
        method: 'PATCH',
        body: {operating_mode: operatingMode},
      },
    );

    if (!result.ok) {
      res.status(result.status >= 400 ? result.status : 502).json({
        error: result.errorMessage,
      });
      return;
    }

    res.json({
      id: deviceId,
      operating_mode: result.data?.operating_mode || operatingMode,
    });
  });

  app.post('/api/mp/point/intents', async (req: Request, res: Response) => {
    if (!getAccessToken()) {
      res.status(503).json({
        error: 'Configure MERCADO_PAGO_ACCESS_TOKEN nas variáveis de ambiente do servidor para cobrar na maquininha.',
      });
      return;
    }

    const deviceId = typeof req.body?.deviceId === 'string' && req.body.deviceId.trim()
      ? req.body.deviceId.trim()
      : getDefaultDeviceId() || '';

    if (!deviceId || !SAFE_ID_PATTERN.test(deviceId)) {
      res.status(400).json({error: 'Selecione uma maquininha Point válida antes de enviar a cobrança.'});
      return;
    }

    const amountCents = Number(req.body?.amountCents);
    if (!Number.isInteger(amountCents) || amountCents < 100 || amountCents > 99_999_999) {
      res.status(400).json({error: 'O valor mínimo para cobrar na maquininha é R$ 1,00.'});
      return;
    }

    const paymentType = req.body?.paymentType;
    if (paymentType !== 'credit_card' && paymentType !== 'debit_card') {
      res.status(400).json({error: 'Forma de pagamento inválida para a maquininha.'});
      return;
    }

    let installments = 1;
    if (paymentType === 'credit_card') {
      const parsedInstallments = Number(req.body?.installments ?? 1);
      if (!Number.isInteger(parsedInstallments) || parsedInstallments < 1 || parsedInstallments > 12) {
        res.status(400).json({error: 'Número de parcelas inválido (1x a 12x).'});
        return;
      }
      installments = parsedInstallments;
    }

    const description = sanitizeDescription(req.body?.description);
    const externalReference = `caixa-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

    const paymentPayload: Record<string, unknown> = {
      type: paymentType,
    };
    if (paymentType === 'credit_card') {
      paymentPayload.installments = installments;
      paymentPayload.installments_cost = 'seller';
    }

    const result = await mpRequest<{
      id: string;
      state?: string;
      amount?: number;
      description?: string;
      payment?: {id?: string | number | null; type?: string; installments?: number};
    }>(`/point/integration-api/devices/${encodeURIComponent(deviceId)}/payment-intents`, {
      method: 'POST',
      idempotencyKey: crypto.randomUUID(),
      body: {
        amount: amountCents,
        description,
        payment: paymentPayload,
        additional_info: {
          external_reference: externalReference,
          print_on_terminal: true,
        },
      },
    });

    if (!result.ok || !result.data?.id) {
      res.status(result.status >= 400 ? result.status : 502).json({
        error: result.errorMessage,
      });
      return;
    }

    res.status(201).json({
      id: String(result.data.id),
      deviceId,
      amountCents,
      description,
      paymentType,
      installments,
      state: result.data.state || 'OPEN',
      paymentId: result.data.payment?.id ? String(result.data.payment.id) : null,
      paymentStatus: null,
      paymentStatusDetail: null,
      createdAt: new Date().toISOString(),
    });
  });

  app.get('/api/mp/point/intents/:intentId', async (req: Request, res: Response) => {
    if (!getAccessToken()) {
      res.status(503).json({error: 'MERCADO_PAGO_ACCESS_TOKEN não configurado no servidor.'});
      return;
    }

    const intentId = String(req.params.intentId || '').trim();
    if (!SAFE_ID_PATTERN.test(intentId)) {
      res.status(400).json({error: 'Identificador de cobrança inválido.'});
      return;
    }

    const result = await mpRequest<{
      id: string;
      state?: string;
      amount?: number;
      description?: string;
      payment?: {id?: string | number | null; type?: string; installments?: number};
    }>(`/point/integration-api/payment-intents/${encodeURIComponent(intentId)}`);

    if (!result.ok || !result.data) {
      res.status(result.status >= 400 ? result.status : 502).json({
        error: result.errorMessage,
      });
      return;
    }

    const paymentId = result.data.payment?.id ? String(result.data.payment.id) : null;
    let paymentStatus: string | null = null;
    let paymentStatusDetail: string | null = null;

    if (paymentId && NUMERIC_ID_PATTERN.test(paymentId)) {
      const paymentResult = await mpRequest<{status?: string; status_detail?: string}>(
        `/v1/payments/${encodeURIComponent(paymentId)}`,
      );
      if (paymentResult.ok && paymentResult.data) {
        paymentStatus = paymentResult.data.status || null;
        paymentStatusDetail = paymentResult.data.status_detail || null;
      }
    }

    res.json({
      id: String(result.data.id),
      state: result.data.state || 'OPEN',
      amountCents: typeof result.data.amount === 'number' ? result.data.amount : null,
      description: result.data.description || 'Cobrança Caixa Direto',
      paymentId,
      paymentStatus,
      paymentStatusDetail,
    });
  });

  app.delete('/api/mp/point/devices/:deviceId/intents/:intentId', async (req: Request, res: Response) => {
    if (!getAccessToken()) {
      res.status(503).json({error: 'MERCADO_PAGO_ACCESS_TOKEN não configurado no servidor.'});
      return;
    }

    const deviceId = String(req.params.deviceId || '').trim();
    const intentId = String(req.params.intentId || '').trim();

    if (!SAFE_ID_PATTERN.test(deviceId) || !SAFE_ID_PATTERN.test(intentId)) {
      res.status(400).json({error: 'Identificador inválido.'});
      return;
    }

    const result = await mpRequest<{id?: string}>(
      `/point/integration-api/devices/${encodeURIComponent(deviceId)}/payment-intents/${encodeURIComponent(intentId)}`,
      {method: 'DELETE'},
    );

    if (!result.ok) {
      res.status(result.status >= 400 ? result.status : 502).json({
        error: result.errorMessage,
      });
      return;
    }

    res.json({cancelled: true, id: intentId});
  });

  app.post('/api/mp/pix', async (req: Request, res: Response) => {
    if (!getAccessToken()) {
      res.status(503).json({
        error: 'Configure MERCADO_PAGO_ACCESS_TOKEN nas variáveis de ambiente do servidor para gerar cobranças Pix.',
      });
      return;
    }

    const amountCents = Number(req.body?.amountCents);
    if (!Number.isInteger(amountCents) || amountCents < 1 || amountCents > 99_999_999) {
      res.status(400).json({error: 'Informe um valor válido maior que R$ 0,00.'});
      return;
    }

    const description = sanitizeDescription(req.body?.description);
    const configuredEmail = (process.env.MERCADO_PAGO_PAYER_EMAIL || '').trim();
    const payerEmail = EMAIL_PATTERN.test(configuredEmail)
      ? configuredEmail
      : 'pagador@mercadopago.com';

    const expirationDate = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    const result = await mpRequest<{
      id: number;
      status?: string;
      status_detail?: string;
      date_of_expiration?: string;
      point_of_interaction?: {
        transaction_data?: {
          qr_code?: string;
          qr_code_base64?: string;
        };
      };
    }>('/v1/payments', {
      method: 'POST',
      idempotencyKey: crypto.randomUUID(),
      body: {
        transaction_amount: Number((amountCents / 100).toFixed(2)),
        description,
        payment_method_id: 'pix',
        date_of_expiration: expirationDate,
        payer: {
          email: payerEmail,
        },
        external_reference: `pix-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      },
    });

    if (!result.ok || !result.data?.id) {
      res.status(result.status >= 400 ? result.status : 502).json({
        error: result.errorMessage,
      });
      return;
    }

    const txData = result.data.point_of_interaction?.transaction_data;
    const rawBase64 = typeof txData?.qr_code_base64 === 'string' ? txData.qr_code_base64.trim() : '';
    const safeBase64 = rawBase64 && BASE64_PATTERN.test(rawBase64) ? rawBase64 : '';

    res.status(201).json({
      id: String(result.data.id),
      amountCents,
      description,
      status: result.data.status || 'pending',
      statusDetail: result.data.status_detail || null,
      qrCode: typeof txData?.qr_code === 'string' ? txData.qr_code : '',
      qrCodeBase64: safeBase64,
      expiresAt: result.data.date_of_expiration || expirationDate,
      createdAt: new Date().toISOString(),
    });
  });

  app.get('/api/mp/payments/:paymentId', async (req: Request, res: Response) => {
    if (!getAccessToken()) {
      res.status(503).json({error: 'MERCADO_PAGO_ACCESS_TOKEN não configurado no servidor.'});
      return;
    }

    const paymentId = String(req.params.paymentId || '').trim();
    if (!NUMERIC_ID_PATTERN.test(paymentId)) {
      res.status(400).json({error: 'ID de pagamento inválido.'});
      return;
    }

    const result = await mpRequest<{
      id: number;
      status?: string;
      status_detail?: string;
      date_approved?: string | null;
      transaction_amount?: number;
    }>(`/v1/payments/${encodeURIComponent(paymentId)}`);

    if (!result.ok || !result.data) {
      res.status(result.status >= 400 ? result.status : 502).json({
        error: result.errorMessage,
      });
      return;
    }

    res.json({
      id: String(result.data.id),
      status: result.data.status || 'pending',
      statusDetail: result.data.status_detail || null,
      dateApproved: result.data.date_approved || null,
      amount: typeof result.data.transaction_amount === 'number' ? result.data.transaction_amount : null,
    });
  });

  app.post('/api/mp/payments/:paymentId/cancel', async (req: Request, res: Response) => {
    if (!getAccessToken()) {
      res.status(503).json({error: 'MERCADO_PAGO_ACCESS_TOKEN não configurado no servidor.'});
      return;
    }

    const paymentId = String(req.params.paymentId || '').trim();
    if (!NUMERIC_ID_PATTERN.test(paymentId)) {
      res.status(400).json({error: 'ID de pagamento inválido.'});
      return;
    }

    const result = await mpRequest<{id?: number; status?: string}>(
      `/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        method: 'PUT',
        body: {status: 'cancelled'},
      },
    );

    if (!result.ok) {
      res.status(result.status >= 400 ? result.status : 502).json({
        error: result.errorMessage,
      });
      return;
    }

    res.json({
      cancelled: true,
      id: paymentId,
      status: result.data?.status || 'cancelled',
    });
  });

  app.get('/api/mp/payments', async (_req: Request, res: Response) => {
    if (!getAccessToken()) {
      sendNotConfigured(res, {payments: [], total: 0});
      return;
    }

    const result = await mpRequest<{
      results?: Array<{
        id: number;
        date_created: string;
        date_approved?: string | null;
        transaction_amount: number;
        status: string;
        status_detail?: string | null;
        payment_method_id?: string;
        payment_type_id?: string;
        installments?: number;
        description?: string;
        external_reference?: string | null;
      }>;
      paging?: {total?: number};
    }>('/v1/payments/search?sort=date_created&criteria=desc&limit=40');

    if (!result.ok || !result.data) {
      res.status(result.status >= 400 ? result.status : 502).json({
        configured: true,
        payments: [],
        total: 0,
        error: result.errorMessage,
      });
      return;
    }

    const payments = Array.isArray(result.data.results)
      ? result.data.results.map((item) => ({
          id: item.id,
          dateCreated: item.date_created,
          dateApproved: item.date_approved || null,
          amount: Number(item.transaction_amount || 0),
          status: item.status || 'pending',
          statusDetail: item.status_detail || null,
          paymentMethodId: item.payment_method_id || 'other',
          paymentTypeId: item.payment_type_id || 'other',
          installments: Number(item.installments || 1),
          description: item.description || 'Cobrança',
          externalReference: item.external_reference || null,
        }))
      : [];

    res.json({
      configured: true,
      payments,
      total: result.data.paging?.total ?? payments.length,
    });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.resolve(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({error: 'Rota não encontrada.'});
          return;
        }
        res.sendFile(indexHtmlPath);
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Caixa Direto listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
