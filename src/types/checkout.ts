export type Address = {
  id: string;
  label: string | null;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  is_default: boolean;
};

export type OrderPreview = {
  confirmationId: string;
  expiresAt: string;
  restaurant: string;
  items: {
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  etaMinutes: number;
  estimatedDeliveryAt: string;
  deliveryAddress: string;
  requiresConfirmation: boolean;
  confirmationReason: string | null;
};
