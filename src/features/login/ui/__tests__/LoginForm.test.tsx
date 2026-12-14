import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';

import { baseApi } from '@/shared/api';
import { i18n } from '@/shared/i18n';

import { LoginForm } from '../LoginForm';

function renderForm() {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <LoginForm />
    </Provider>,
  );
}

describe('LoginForm', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('explains what is wrong before sending anything', async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter the password.')).toBeInTheDocument();
  });
});
