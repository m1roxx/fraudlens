import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';

import { baseApi } from '@/shared/api';
import { i18n } from '@/shared/i18n';

import { validateRecording } from '../../lib/validateRecording';
import { UploadRecordingForm } from '../UploadRecordingForm';

function renderForm() {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <UploadRecordingForm />
    </Provider>,
  );
}

const choose = (file: File) =>
  fireEvent.change(screen.getByLabelText('Choose a recording or drop it here'), { target: { files: [file] } });

describe('validateRecording', () => {
  it('accepts supported audio and names the problem otherwise', () => {
    expect(validateRecording({ name: 'Call.WAV', size: 10 })).toBeNull();
    expect(validateRecording({ name: 'notes.txt', size: 10 })).toBe('format');
    expect(validateRecording({ name: 'noextension', size: 10 })).toBe('format');
    expect(validateRecording({ name: 'call.mp3', size: 0 })).toBe('empty');
    expect(validateRecording({ name: 'call.mp3', size: 51 * 1024 * 1024 })).toBe('size');
  });
});

describe('UploadRecordingForm', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('cannot be sent without a file', () => {
    renderForm();
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeDisabled();
  });

  it('shows the chosen recording and lets it be sent', () => {
    renderForm();
    choose(new File(['RIFF'], 'call.wav', { type: 'audio/wav' }));

    expect(screen.getByText('call.wav')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeEnabled();
  });

  it('refuses a file that is not audio before uploading it', () => {
    renderForm();
    choose(new File(['hello'], 'notes.txt', { type: 'text/plain' }));

    expect(screen.getByText('This is not a supported audio file.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeDisabled();
  });
});
