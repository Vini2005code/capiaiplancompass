import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Pricing } from '@/components/capi';
afterEach(cleanup);
describe('Preços definidos para a Capi.ia',()=>{
 it('apresenta os dois preços mensais e a cobrança mensal',()=>{
  render(<Pricing/>);
  expect(screen.getByText('37,90',{exact:false})).toBeTruthy();
  expect(screen.getByText('59,90',{exact:false})).toBeTruthy();
  expect(screen.getAllByText('Cobrança mensal.',{exact:false})).toHaveLength(2);
 });
 it('apresenta o anual como cobrança única e a economia definida',()=>{
  render(<Pricing/>);
  fireEvent.click(screen.getByRole('button',{name:'Anual Economize mais'}));
  expect(screen.getByText('Cobrança única de R$ 346,80 à vista.',{exact:false})).toBeTruthy();
  expect(screen.getByText('Cobrança única de R$ 478,80 à vista.',{exact:false})).toBeTruthy();
  expect(screen.getByText('Economize R$ 108,00/ano.')).toBeTruthy();
  expect(screen.getByText('Economize R$ 240,00/ano.')).toBeTruthy();
  expect(screen.queryByText('Cobrança mensal.',{exact:false})).toBeNull();
 });
});
