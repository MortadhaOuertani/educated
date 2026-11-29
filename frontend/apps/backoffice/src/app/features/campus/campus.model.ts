export interface Menu {
  id: string;
  menuDate: string;
  mealType: string;
  items: string | null;
  price: number | null;
  reserved: number;
}

export interface Survey {
  id: string;
  title: string;
  audience: string;
  anonymous: boolean;
  closesAt: string | null;
  responseCount: number;
  questions: { id: string; text: string }[];
}
