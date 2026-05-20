export interface Product {
  id: number;
  name: string;
  desc: string;
  price: number;
}

export const CATALOG: Product[] = [
  { id: 1, name: 'Espresso',   desc: 'Doble shot, bien cargado.',  price: 2.50 },
  { id: 2, name: 'Capuccino',  desc: 'Leche vaporizada y cocoa.',  price: 4.00 },
  { id: 3, name: 'Latte',      desc: 'Premium con arte.',          price: 5.50 },
  { id: 4, name: 'Bolsa 250g', desc: 'Café molido para llevar.',   price: 18.00 },
];
