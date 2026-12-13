import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { emptyDocument, loadDraft, saveDraft } from '../components/cvBuilder/draft';

vi.mock('../services/api', () => ({ default: { get: vi.fn().mockRejectedValue(new Error('no')) } }));

function LogoutButton() {
  const { logout } = useAuth();
  return <button onClick={logout}>out</button>;
}

describe('AuthContext', () => {
  beforeEach(() => localStorage.clear());

  it('logout deletes the CV draft', async () => {
    saveDraft({ doc: emptyDocument(), template: 'klasik', lang: 'tr', photo: null });
    render(<AuthProvider><LogoutButton /></AuthProvider>);
    await act(async () => { screen.getByText('out').click(); });
    expect(loadDraft()).toBeNull();
  });
});
