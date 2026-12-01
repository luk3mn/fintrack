export type Cents = number;

export type AccountKind = "checking" | "savings" | "credit";

export type PersonType = "PF" | "PJ";

export type Account = {
  id: string;
  itemId: string;
  institution: string;
  name: string;
  subtype?: string;
  kind: AccountKind;
  number?: string;
  balance: Cents;
  currency: string;
  /** CPF (11 digits) or CNPJ (14 digits) informed by the bank. */
  taxNumber?: string;
  personType?: PersonType;
};

export type Transaction = {
  id: string;
  accountId: string;
  date: string;
  description: string;
  amount: Cents;
  category?: string;
  currency?: string;
};

export type Investment = {
  id: string;
  itemId: string;
  name: string;
  type: string;
  subtype?: string;
  issuer?: string;
  institution?: string;
  dueDate?: string;
  balance: Cents;
  profit?: Cents;
  currency: string;
};

export type Connection = {
  id: string;
  status: string;
  institution?: string;
  personType?: "PF" | "PJ";
  displayName?: string;
  lastUpdatedAt?: string;
};
