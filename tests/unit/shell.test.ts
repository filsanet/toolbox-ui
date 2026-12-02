import { describe, expect, it } from 'vitest';
import { nextDrawerState } from '../../src/lib/shell-client';

describe('nextDrawerState', () => {
  it('opens on the clicked family when closed', () => {
    expect(nextDrawerState({ open: false, family: null }, 'pdf')).toEqual({ open: true, family: 'pdf' });
  });
  it('switches family when another icon is clicked', () => {
    expect(nextDrawerState({ open: true, family: 'pdf' }, 'audio')).toEqual({ open: true, family: 'audio' });
  });
  it('closes when the focused family is clicked again', () => {
    expect(nextDrawerState({ open: true, family: 'pdf' }, 'pdf')).toEqual({ open: false, family: null });
  });
});
