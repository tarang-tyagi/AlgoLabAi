import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../services', () => ({
  services: { assistant: { chat: vi.fn() } },
  errorMessage: (e: unknown) => (e instanceof Error ? e.message : 'Unknown error'),
}));
vi.mock('../../context/ConnectionContext', () => ({
  useConnection: () => ({ mode: 'api', backend: 'available', data: null, dataError: null, recheck: () => {} }),
  backendLabel: () => 'Backend reachable',
}));

import { AssistantProvider } from '../../context/AssistantContext';
import { services } from '../../services';
import { AssistantDock } from './AssistantDock';

const chat = vi.mocked(services.assistant.chat);

function setup() {
  render(
    <MemoryRouter>
      <AssistantProvider>
        <AssistantDock />
      </AssistantProvider>
    </MemoryRouter>,
  );
}

async function openPanel() {
  await userEvent.click(screen.getByRole('button', { name: 'Open AlgoLab Assistant' }));
  return screen.getByLabelText('Message to AlgoLab Assistant');
}

describe('AssistantDock', () => {
  beforeEach(() => chat.mockReset());

  it('opens, sends with Enter, and shows the reply', async () => {
    chat.mockResolvedValue({ conversationId: 'c1', reply: 'Drawdown is a peak-to-trough decline.', source: 'live' });
    setup();
    const input = await openPanel();
    await userEvent.type(input, 'Explain maximum drawdown{Enter}');
    expect(await screen.findByText('Drawdown is a peak-to-trough decline.')).toBeInTheDocument();
    expect(chat).toHaveBeenCalledTimes(1);
    expect(chat.mock.calls[0][0]).toMatchObject({ message: 'Explain maximum drawdown', conversationId: null });
  });

  it('does not send on Shift+Enter', async () => {
    setup();
    const input = await openPanel();
    await userEvent.type(input, 'line one{Shift>}{Enter}{/Shift}line two');
    expect(chat).not.toHaveBeenCalled();
    expect(input).toHaveValue('line one\nline two');
  });

  it('shows an error and allows retry without duplicating the user message', async () => {
    chat.mockRejectedValueOnce(new Error('Cannot reach the server.'));
    chat.mockResolvedValueOnce({ conversationId: 'c1', reply: 'Recovered reply', source: 'live' });
    setup();
    const input = await openPanel();
    await userEvent.type(input, 'hello{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Recovered reply')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('hello')).toHaveLength(1));
  });

  it('keeps send disabled for empty input', async () => {
    setup();
    await openPanel();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
  });
});
