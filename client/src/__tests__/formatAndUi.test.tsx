import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { formatINR, paiseToRupees } from '../utils/format';

describe('PennyPilot Frontend Utilities & Auth Pages', () => {
  it('formats paise to INR currency accurately', () => {
    expect(paiseToRupees(125050)).toBe(1250.5);
    expect(formatINR(125050)).toContain('1,250.50');
  });

  it('renders LandingPage with tagline and navigation CTAs', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Track Every Rupee/i)).toBeInTheDocument();
    expect(screen.getByText(/Create Free Account/i)).toBeInTheDocument();
  });

  it('fills demo credentials when clicking Fill on LoginPage', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    const fillBtn = screen.getByRole('button', { name: /fill/i });
    fireEvent.click(fillBtn);

    const emailInput = screen.getByPlaceholderText('you@example.com') as HTMLInputElement;
    expect(emailInput.value).toBe('demo@pennypilot.in');
  });
});
