export type PaymentMethodType = 'credit_card' | 'debit_card' | 'pix';

export type AppTab = 'charge' | 'history' | 'terminal';

export interface MerchantAccount {
  id: number;
  nickname: string;
  email: string;
  fullName: string;
  siteId: string;
}

export interface MpStatusResponse {
  configured: boolean;
  defaultDeviceId: string | null;
  account: MerchantAccount | null;
  error?: string;
}

export interface PointDevice {
  id: string;
  pos_id: number | null;
  store_id: string | null;
  external_pos_id: string | null;
  operating_mode: 'PDV' | 'STANDALONE' | string;
}

export interface DevicesResponse {
  configured: boolean;
  defaultDeviceId: string | null;
  devices: PointDevice[];
  error?: string;
}

export interface PointIntentState {
  id: string;
  deviceId: string;
  amountCents: number;
  description: string;
  paymentType: 'credit_card' | 'debit_card';
  installments: number;
  state: string;
  paymentId: string | null;
  paymentStatus: string | null;
  paymentStatusDetail: string | null;
  createdAt: string;
}

export interface PixChargeState {
  id: string;
  amountCents: number;
  description: string;
  status: string;
  statusDetail: string | null;
  qrCode: string;
  qrCodeBase64: string;
  expiresAt: string | null;
  createdAt: string;
}

export interface PaymentHistoryItem {
  id: number;
  dateCreated: string;
  dateApproved: string | null;
  amount: number;
  status: string;
  statusDetail: string | null;
  paymentMethodId: string;
  paymentTypeId: string;
  installments: number;
  description: string;
  externalReference: string | null;
}

export interface PaymentsListResponse {
  configured: boolean;
  payments: PaymentHistoryItem[];
  total: number;
  error?: string;
}
