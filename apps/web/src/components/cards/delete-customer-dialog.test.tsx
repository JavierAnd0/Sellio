import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/actions/cards/customer.actions', () => ({ deleteCustomerAction: vi.fn() }));

import { DeleteCustomerDialog } from './delete-customer-dialog';

const render = (customer: { id: string; name: string | null; phone: string }) =>
  renderToStaticMarkup(
    createElement(DeleteCustomerDialog, { customer, onClose: () => {}, onDeleted: () => {} }),
  );

describe('DeleteCustomerDialog', () => {
  it('is a labelled modal alert dialog that says what deleting does', () => {
    const html = render({ id: 'c1', name: 'Ana García', phone: '+573001234567' });
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="delete-customer-title"');
    expect(html).toContain('¿Borrar a Ana García?');
    expect(html).toContain('+573001234567');
    expect(html).toContain('libera su cupo en tu plan');
    expect(html).toContain('No se puede deshacer.');
    expect(html).toContain('Cancelar');
    expect(html).toContain('Sí, borrar');
  });

  it('names the customer by phone when there is no name', () => {
    const html = render({ id: 'c1', name: null, phone: '+573001234567' });
    expect(html).toContain('¿Borrar a +573001234567?');
  });
});
