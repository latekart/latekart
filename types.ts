
export enum UserRole {
  CONSUMER = 'CONSUMER',
  ADMIN = 'ADMIN'
}

export interface Address {
  hostel: 'KP7AB';
  block: 'A' | 'B';
  floor: 0 | 1 | 2 | 3 | 4;
  roomNo: string;
  phoneNumber: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  password?: string;
  address?: Address;
  isBlocked?: boolean;
  fcmToken?: string; // Field to store device notification token
}

export interface Product {
  id: string;
  name: string;
  costPrice: number;
  sellingPrice: number;
  quantity: number;
  image: string; // Base64 or URL
  category: string;
}

export enum OrderStatus {
  ORDERED = 'ORDERED',
  PREPARING = 'PREPARING',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED'
}

export enum DeliveryType {
  DELIVERY = 'DELIVERY',
  PICKUP = 'PICKUP'
}

export interface Order {
  id: string;
  userId: string;
  userEmail: string;
  items: {
    productId: string;
    name: string;
    quantity: number;
    price: number;
    image: string;
  }[];
  totalAmount: number;
  deliveryFee: number;
  status: OrderStatus;
  deliveryType: DeliveryType;
  address: Address;
  timestamp: number;
}

export interface StoreConfig {
  isOpen: boolean;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  startTime: number;
  endTime: number;
  pickupLocation?: Partial<Address>;
  pickupInstruction?: string;
  contactUrl?: string;
  lastResetTime?: number;
}

export interface Feedback {
  id: string;
  userId: string;
  email: string;
  comment: string;
  type: 'FEEDBACK' | 'DEMAND';
  timestamp: number;
}
